import {
  configRevision,
  countPublic,
  createContext,
  defaultConfig,
  errorMessage,
  localeSettings,
  normalizeInput,
  renderForm,
  renderList,
  renderSection,
  revision,
  toPublicConfig,
  validateComment,
} from "@chimein-js/core";
import type { CommentStatus, LocaleSettings, PublicComment, PublicConfig } from "@chimein-js/core";
import { followPage } from "./scheme.ts";
import { Drafts, MAX_TOKENS, Store } from "./store.ts";
import "./styles/index.css";

export interface MountOptions {
  /** Origin of the chimein Worker. Defaults to the data-api attribute. */
  api?: string;
  /** Key of the page. Defaults to data-page, then location.pathname. */
  page?: string;
  /** BCP 47 tag. Defaults to the element's or the document's lang attribute. */
  locale?: string;
  /** Layout. One of the built-in themes, "plaintext" by default. */
  theme?: string;
  /** Pins one palette. Without it the section follows the page with the light and dark palettes. */
  palette?: string;
  /** Palette for a light page. Defaults to "github-light". */
  light?: string;
  /** Palette for a dark page. Defaults to "github-dark". */
  dark?: string;
  /** Paints the palette's own background behind the section. */
  boxed?: boolean;
  /**
   * False hides the delete button on this page. That is all it does: the Worker keeps accepting
   * deletions until selfDelete is turned off in its own config.
   */
  selfDelete?: boolean;
}

const REFRESH_AFTER_MS = 60_000;
const DISARM_AFTER_MS = 4000;
const mounted = new WeakMap<HTMLElement, Chimein>();
let errorIds = 0;
let leaving = false;

type Field = HTMLInputElement | HTMLTextAreaElement;

function isCheckbox(field: unknown): field is HTMLInputElement {
  return field instanceof HTMLInputElement && field.type === "checkbox";
}

class Chimein {
  private readonly api: string;
  private readonly page: string;
  private readonly locale: string | null;
  private readonly store: Store;
  private readonly drafts: Drafts;
  private reopened = false;
  private config: PublicConfig | null = null;
  private comments: Array<PublicComment> = [];
  private loadedAt = 0;

  constructor(
    private readonly el: HTMLElement,
    options: MountOptions,
  ) {
    this.api = (options.api ?? el.dataset.api ?? "").replace(/\/+$/, "");
    this.page = options.page ?? el.dataset.page ?? location.pathname;
    this.locale =
      options.locale ?? el.getAttribute("lang") ?? (document.documentElement.lang || null);
    for (const name of ["theme", "palette", "light", "dark"] as const) {
      const value = options[name];
      if (value) {
        el.setAttribute(`data-chimein-${name}`, value);
      }
    }
    el.toggleAttribute(
      "data-chimein-boxed",
      options.boxed ?? el.hasAttribute("data-chimein-boxed"),
    );
    if (options.selfDelete === false) {
      el.dataset.selfDelete = "off";
    }
    followPage(el);
    this.store = new Store(`chimein:${this.api}`);
    this.drafts = new Drafts(`chimein:${this.api}:draft:${this.page}`);

    el.addEventListener("submit", (event) => void this.onSubmit(event));
    el.addEventListener("click", (event) => this.onClick(event));
    el.addEventListener("keydown", (event) => this.onKeydown(event));
    el.addEventListener("input", (event) => {
      this.clearError(event.target as Element);
      this.remember(event.target);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - this.loadedAt > REFRESH_AFTER_MS) {
        void this.load();
      }
    });

    this.decorate();
    void this.load();
  }

  private get settings(): LocaleSettings {
    return localeSettings(this.config ?? defaultConfig, this.locale);
  }

  /** The visitor's own unapproved comments on this page whose parent is still on screen. */
  private get mine(): Array<PublicComment> {
    const known = new Set(this.comments.map((comment) => comment.id));
    return this.store.data.mine.filter(
      (comment) =>
        comment.page === this.page && (comment.parentId === null || known.has(comment.parentId)),
    );
  }

  private get all(): Array<PublicComment> {
    return [...this.comments, ...this.mine];
  }

  async load(): Promise<void> {
    if (!this.api) {
      console.error("chimein: missing data-api attribute");
      return;
    }
    try {
      const response = await fetch(
        `${this.api}/api/comments?page=${encodeURIComponent(this.page)}`,
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        config: PublicConfig;
        comments: Array<PublicComment>;
      };
      this.config = data.config;
      this.comments = data.comments;
      this.loadedAt = Date.now();
      await this.syncMine();
      this.render();
      this.reopenReply();
      this.revealTarget();
    } catch (error) {
      // The baked HTML stays readable. Posting will report the problem if it persists.
      console.error("chimein: could not load comments", error);
    }
  }

  /** Asks the server what became of the visitor's pending comments. */
  private async syncMine(): Promise<void> {
    const pending = this.store.data.mine.filter((comment) => comment.page === this.page);
    if (pending.length === 0) {
      return;
    }
    try {
      const ids = pending.map((comment) => comment.id).slice(0, 50);
      const response = await fetch(`${this.api}/api/status?ids=${ids.join(",")}`);
      if (!response.ok) {
        return;
      }
      const { statuses } = (await response.json()) as { statuses: Record<string, CommentStatus> };
      this.store.update((data) => {
        data.mine = data.mine.flatMap((comment) => {
          if (!ids.includes(comment.id)) {
            return [comment];
          }
          const status = statuses[comment.id];
          // Missing ones were deleted. Approved ones now arrive with everyone else's, except a
          // private one: it is never in that list, so this copy is the only one its author has.
          if (status === undefined) {
            delete data.tokens[comment.id];
            return [];
          }
          if (status === "approved" && !comment.private) {
            return [];
          }
          return [{ ...comment, status }];
        });
      });
    } catch {
      // Keep showing the last known state.
    }
  }

  private render(): void {
    if (!this.config) {
      return;
    }
    const all = this.all;
    const ctx = createContext(this.config, all, this.locale);
    const list = this.el.querySelector<HTMLElement>("[data-chimein-list]");
    const current = configRevision(this.config, ctx.settings.locale);
    const drafts = this.captureDrafts();

    if (!list || this.el.dataset.configRev !== current) {
      const template = document.createElement("template");
      template.innerHTML = renderSection(
        { config: this.config, comments: all },
        {
          page: this.page,
          api: this.api,
          locale: this.locale,
        },
      );
      const section = template.content.firstElementChild!;
      for (const attribute of Array.from(section.attributes)) {
        if (attribute.name !== "class") {
          this.el.setAttribute(attribute.name, attribute.value);
        }
      }
      this.el.classList.add("chimein");
      this.el.replaceChildren(...Array.from(section.childNodes));
    } else if (list.dataset.rev !== revision(all)) {
      list.outerHTML = renderList(all, ctx);
    } else {
      return;
    }

    const count = this.el.querySelector("[data-chimein-count]");
    if (count) {
      count.textContent = String(countPublic(all) || "");
    }
    this.decorate();
    this.restoreDrafts(drafts);
  }

  /** Applies everything that only this browser knows: given likes, the remembered name and drafts. */
  private decorate(): void {
    const liked = new Set(this.store.data.liked);
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-action="like"]')) {
      const id = button.closest<HTMLElement>("[data-id]")?.dataset.id ?? "";
      button.setAttribute("aria-pressed", String(liked.has(id)));
    }
    const tokens = this.store.data.tokens;
    const offered = this.el.dataset.selfDelete !== "off";
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-action="delete"]')) {
      const id = button.closest<HTMLElement>("[data-id]")?.dataset.id ?? "";
      button.hidden = !(offered && Object.hasOwn(tokens, id));
    }
    for (const form of this.el.querySelectorAll<HTMLFormElement>("[data-chimein-form]")) {
      this.prefill(form);
    }
  }

  private prefill(form: HTMLFormElement): void {
    const { name, email } = this.store.data.author;
    const set = (field: string, value?: string) => {
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement && input.value === "" && value) {
        input.value = value;
      }
    };
    set("name", name);
    set("email", email);
    const body = form.elements.namedItem("body");
    if (body instanceof HTMLTextAreaElement && body.value === "") {
      body.value = this.drafts.get(form.dataset.replyTo ?? "");
    }
    for (const field of form.querySelectorAll<Field>("textarea, input:not(.chimein-hp)")) {
      if (!field.hasAttribute("aria-invalid")) {
        field.setAttribute("aria-invalid", "false");
      }
    }
  }

  /** Saves what is being typed, so a reload or a closed tab does not lose it. */
  private remember(target: EventTarget | null): void {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      return;
    }
    const form = target.closest<HTMLFormElement>("[data-chimein-form]");
    const field = target.name;
    if (!form) {
      return;
    }
    if (field === "body") {
      this.drafts.set(form.dataset.replyTo ?? "", target.value);
    } else if (field === "name" || field === "email") {
      this.store.update((data) => {
        data.author = { ...data.author, [field]: target.value.trim() || undefined };
      });
    }
  }

  /** After a reload, brings back the reply the visitor was in the middle of. */
  private reopenReply(): void {
    if (this.reopened) {
      return;
    }
    this.reopened = true;
    const id = this.drafts.latestReply();
    if (!id || this.el.querySelector("[data-chimein-form][data-reply-to]")) {
      return;
    }
    // Only where replying is still offered: the comment may be gone or the depth limit lowered.
    if (this.el.querySelector(`#chimein-${CSS.escape(id)} > .chimein-item [data-action="reply"]`)) {
      this.openReply(id, false);
    }
  }

  private captureDrafts(): Array<{
    replyTo: string | null;
    values: Record<string, string>;
    focused: string | null;
  }> {
    return Array.from(this.el.querySelectorAll<HTMLFormElement>("[data-chimein-form]"), (form) => {
      const active = document.activeElement;
      return {
        replyTo: form.dataset.replyTo ?? null,
        values: Object.fromEntries(
          Array.from(form.querySelectorAll<Field>("[name]"), (field) => [
            field.name,
            isCheckbox(field) ? (field.checked ? "1" : "") : field.value,
          ]),
        ),
        focused:
          active instanceof HTMLElement && form.contains(active)
            ? active.getAttribute("name")
            : null,
      };
    });
  }

  private restoreDrafts(drafts: ReturnType<Chimein["captureDrafts"]>): void {
    for (const draft of drafts) {
      const form = draft.replyTo === null ? this.mainForm() : this.openReply(draft.replyTo, false);
      if (!form) {
        continue;
      }
      for (const [name, value] of Object.entries(draft.values)) {
        const field = form.elements.namedItem(name);
        if (isCheckbox(field)) {
          field.checked = value === "1";
        } else if (
          (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
          value
        ) {
          field.value = value;
        }
      }
      if (draft.focused) {
        (form.elements.namedItem(draft.focused) as HTMLElement | null)?.focus();
      }
    }
  }

  private mainForm(): HTMLFormElement | null {
    return this.el.querySelector<HTMLFormElement>("[data-chimein-form]:not([data-reply-to])");
  }

  private openReply(id: string, focus = true): HTMLFormElement | null {
    if (!this.config) {
      return null;
    }
    const item = this.el.querySelector<HTMLElement>(`#chimein-${CSS.escape(id)} > .chimein-item`);
    const target = this.comments.find((comment) => comment.id === id);
    if (!item || !target) {
      return null;
    }
    for (const open of this.el.querySelectorAll("[data-chimein-form][data-reply-to]")) {
      open.remove();
    }
    item.insertAdjacentHTML(
      "afterend",
      renderForm(createContext(this.config, this.all, this.locale), target),
    );
    const form = item.nextElementSibling as HTMLFormElement;
    this.prefill(form);
    if (focus) {
      form.querySelector<HTMLTextAreaElement>("textarea")?.focus();
    }
    return form;
  }

  private onClick(event: Event): void {
    const button = (event.target as Element).closest<HTMLElement>("[data-action]");
    if (!button || !this.el.contains(button)) {
      return;
    }
    const id = button.closest<HTMLElement>("[data-id]")?.dataset.id;
    switch (button.dataset.action) {
      case "like":
        if (id) {
          void this.toggleLike(id, button);
        }
        break;
      case "reply":
        if (id) {
          this.openReply(id);
        }
        break;
      case "cancel": {
        const form = button.closest("form");
        const origin = form?.parentElement?.querySelector<HTMLElement>(
          ':scope > .chimein-item [data-action="reply"]',
        );
        this.drafts.set(form?.dataset.replyTo ?? "", "");
        form?.remove();
        origin?.focus();
        break;
      }
      case "dismiss":
        this.forget(id ?? "");
        this.render();
        break;
      case "delete":
        if (id) {
          void this.deleteOwn(id, button);
        }
        break;
      default:
        break;
    }
  }

  /** Drops everything this browser keeps about one comment. */
  private forget(id: string): void {
    this.store.update((data) => {
      data.mine = data.mine.filter((comment) => comment.id !== id);
      delete data.tokens[id];
    });
    this.comments = this.comments.filter((comment) => comment.id !== id);
  }

  /** The first click arms the button and asks, the second one deletes. */
  private async deleteOwn(id: string, button: HTMLElement): Promise<void> {
    const strings = this.settings.strings;
    const disarm = () => {
      delete button.dataset.armed;
      button.textContent = strings.delete;
    };
    if (button.dataset.busy) {
      return;
    }
    if (!button.dataset.armed) {
      button.dataset.armed = "1";
      button.textContent = strings.deleteConfirm;
      setTimeout(() => {
        if (!button.dataset.busy) {
          disarm();
        }
      }, DISARM_AFTER_MS);
      return;
    }
    button.dataset.busy = "1";
    try {
      const response = await fetch(`${this.api}/api/comments/${id}`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${this.store.data.tokens[id] ?? ""}` },
      });
      // 404: a moderator was faster. Either way the comment is gone.
      if (!response.ok && response.status !== 404) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { removed?: boolean; comment?: PublicComment };
      const placeholder = response.ok && data.removed === false ? data.comment : undefined;
      this.forget(id);
      if (placeholder) {
        // It has replies, so it stays in the thread without its text.
        this.comments.push(placeholder);
      }
      this.render();
    } catch {
      delete button.dataset.busy;
      delete button.dataset.armed;
      button.textContent = strings.errorDelete;
      setTimeout(disarm, DISARM_AFTER_MS);
    }
  }

  private onKeydown(event: KeyboardEvent): void {
    // Enter stays a plain newline so IME composition is never interrupted. Ctrl/Cmd+Enter sends.
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) {
      return;
    }
    if (!(event.target instanceof HTMLTextAreaElement)) {
      return;
    }
    event.preventDefault();
    event.target.form?.requestSubmit();
  }

  private async toggleLike(id: string, button: HTMLElement): Promise<void> {
    if (button.dataset.busy) {
      return;
    }
    const liked = this.store.data.liked.includes(id);
    const next = !liked;
    const comment = this.comments.find((item) => item.id === id);
    const before = comment?.likes ?? 0;
    const paint = (pressed: boolean, likes: number) => {
      button.setAttribute("aria-pressed", String(pressed));
      const count = button.querySelector(".chimein-like-count");
      if (count) {
        count.textContent = likes > 0 ? String(likes) : "";
      }
    };
    const remember = (value: boolean) => {
      this.store.update((data) => {
        const others = data.liked.filter((item) => item !== id);
        data.liked = value ? [...others, id] : others;
      });
    };
    button.dataset.busy = "1";
    paint(next, Math.max(0, before + (next ? 1 : -1)));
    // Saved before the request so the heart stays filled even if the visitor leaves right away.
    remember(next);
    try {
      const response = await fetch(`${this.api}/api/comments/${id}/like`, {
        method: next ? "POST" : "DELETE",
        // Lets the request finish even when the visitor navigates away mid-flight.
        keepalive: true,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const { likes } = (await response.json()) as { likes: number };
      if (comment) {
        comment.likes = likes;
      }
      paint(next, likes);
      const list = this.el.querySelector<HTMLElement>("[data-chimein-list]");
      if (list) {
        list.dataset.rev = revision(this.all);
      }
    } catch {
      // A request cut off by navigation still reaches the server (keepalive) but rejects here first.
      // Waiting a moment tells the two apart: on a page that is going away this timer never fires.
      setTimeout(() => {
        if (leaving) {
          return;
        }
        remember(liked);
        paint(liked, before);
      }, 400);
    } finally {
      delete button.dataset.busy;
    }
  }

  private async onSubmit(event: Event): Promise<void> {
    const form = (event.target as Element).closest<HTMLFormElement>("[data-chimein-form]");
    if (!form) {
      return;
    }
    event.preventDefault();
    if (form.dataset.busy) {
      return;
    }

    const value = (name: string): string => {
      const field = form.elements.namedItem(name);
      return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
        ? field.value
        : "";
    };
    const settings = this.settings;
    const rules = this.config ?? toPublicConfig(defaultConfig);
    const secret = form.elements.namedItem("private");
    const input = normalizeInput(
      {
        page: this.page,
        body: value("body"),
        name: value("name"),
        email: value("email"),
        replyTo: form.dataset.replyTo ?? null,
        private: isCheckbox(secret) && secret.checked,
      },
      rules,
    );
    // Without a loaded config the baked form may be outdated, so the server decides alone.
    const invalid = this.config ? validateComment(input, rules, settings) : null;
    if (invalid) {
      this.showError(form, errorMessage(invalid, settings.strings), invalid.field);
      return;
    }

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const label = submit?.textContent ?? "";
    form.dataset.busy = "1";
    if (submit) {
      submit.disabled = true;
      submit.textContent = settings.strings.submitting;
    }
    try {
      const response = await fetch(
        `${this.api}/api/comments?locale=${encodeURIComponent(settings.locale)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...input, locale: settings.locale, website: value("website") }),
        },
      );
      const data = (await response.json()) as {
        comment?: PublicComment;
        token?: string;
        error?: { code: string; message: string; field?: string | null };
      };
      if (!response.ok || !data.comment) {
        this.showError(
          form,
          data.error?.message ?? settings.strings.errorNetwork,
          data.error?.field ?? null,
        );
        return;
      }
      this.accept(form, data.comment, data.token, input.name, input.email);
    } catch {
      this.showError(form, settings.strings.errorNetwork, null);
    } finally {
      delete form.dataset.busy;
      if (submit) {
        submit.disabled = false;
        submit.textContent = label;
      }
    }
  }

  private accept(
    form: HTMLFormElement,
    comment: PublicComment,
    token: string | undefined,
    name: string | null,
    email: string | null,
  ): void {
    // A private comment is never in the public list, so it lives with the visitor's own ones.
    const published =
      !comment.private && (comment.status === "approved" || comment.status === undefined);
    this.store.update((data) => {
      data.author = { name: name ?? undefined, email: email ?? undefined };
      if (!published) {
        data.mine.push(comment);
      }
      if (token) {
        const kept = Object.entries(data.tokens).slice(1 - MAX_TOKENS);
        data.tokens = Object.fromEntries([...kept, [comment.id, token]]);
      }
    });
    if (published) {
      const { status: _status, ...rest } = comment;
      this.comments.push(rest);
    }
    this.drafts.set(form.dataset.replyTo ?? "", "");

    if (form.dataset.replyTo) {
      form.remove();
    } else {
      const body = form.elements.namedItem("body");
      if (body instanceof HTMLTextAreaElement) {
        body.value = "";
      }
      const secret = form.elements.namedItem("private");
      if (isCheckbox(secret)) {
        secret.checked = false;
      }
      this.clearError(form);
    }
    this.render();

    const added = this.el.querySelector<HTMLElement>(`#chimein-${CSS.escape(comment.id)}`);
    if (added) {
      added.dataset.new = "";
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      added.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
      const item = added.querySelector<HTMLElement>(".chimein-item");
      if (item) {
        // Moving focus to the new comment is what tells screen reader users that posting worked.
        item.tabIndex = -1;
        item.focus({ preventScroll: true });
      }
    }
  }

  private showError(
    form: HTMLFormElement,
    message: string,
    fieldName: string | null | undefined,
  ): void {
    const box = form.querySelector<HTMLElement>(".chimein-error");
    if (!box) {
      return;
    }
    box.id ||= `chimein-error-${++errorIds}`;
    box.textContent = message;
    box.hidden = false;
    const field = fieldName ? form.elements.namedItem(fieldName) : null;
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", box.id);
      field.focus();
    }
  }

  private clearError(target: Element): void {
    const form = target.closest<HTMLFormElement>("[data-chimein-form]");
    const box = form?.querySelector<HTMLElement>(".chimein-error");
    if (!form || !box || box.hidden) {
      return;
    }
    box.hidden = true;
    box.textContent = "";
    for (const field of form.querySelectorAll('[aria-invalid="true"]')) {
      field.setAttribute("aria-invalid", "false");
      field.removeAttribute("aria-describedby");
    }
  }

  /** Honors links such as /post/#chimein-abc that point at a comment newer than the baked HTML. */
  private revealTarget(): void {
    if (!location.hash.startsWith("#chimein-")) {
      return;
    }
    const target = document.getElementById(location.hash.slice(1));
    if (target && this.el.contains(target)) {
      target.scrollIntoView({ block: "center" });
    }
  }
}

/** Activates one comment section. Safe to call twice on the same element. */
export function mount(el: HTMLElement, options: MountOptions = {}): void {
  if (mounted.has(el)) {
    return;
  }
  mounted.set(el, new Chimein(el, options));
}

/** Activates every element that carries a data-chimein attribute. */
export function mountAll(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-chimein]")) {
    mount(el);
  }
}

if (typeof document !== "undefined") {
  addEventListener("pagehide", () => {
    leaving = true;
  });
  addEventListener("pageshow", () => {
    leaving = false;
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountAll(), { once: true });
  } else {
    mountAll();
  }
}
