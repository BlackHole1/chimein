// The home page: the working comment box in the hero and the moderation demo.
import { mount } from "@chimein-js/widget";
import { DEMO_API, OWNER_API, startDemoServer } from "../demo/server.ts";
import type { DemoServer, QueueItem } from "../demo/server.ts";
import { conversation, ownerConversation } from "../lib/sample.ts";
import "./site.ts";

const locale = document.documentElement.lang;

function heroDemo(): void {
  const section = document.querySelector<HTMLElement>("[data-demo] .chimein");
  if (!section) {
    return;
  }
  startDemoServer(DEMO_API, conversation(locale), { premoderation: false });
  mount(section, { api: DEMO_API });
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-demo] [data-theme-name]"),
  );
  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const other of buttons) {
        other.setAttribute("aria-pressed", String(other === button));
      }
      section.dataset.chimeinTheme = button.dataset.themeName;
      button.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
}

/** Attaches a fresh widget to a copy of the section, which is what a reload of the page does. */
function reload(stage: HTMLElement): void {
  const old = stage.querySelector<HTMLElement>(".chimein");
  if (!old) {
    return;
  }
  const next = old.cloneNode(true) as HTMLElement;
  old.replaceWith(next);
  mount(next, { api: OWNER_API });
}

function queueEntry(
  item: QueueItem,
  template: HTMLTemplateElement,
  review: (status: "approved" | "rejected") => void,
): Node {
  const entry = template.content.cloneNode(true) as DocumentFragment;
  const name = entry.querySelector("[data-name]");
  if (name && item.name) {
    name.textContent = item.name;
  }
  const body = entry.querySelector("[data-body]");
  if (body) {
    body.textContent = item.body;
  }
  entry.querySelector("[data-secret]")?.toggleAttribute("hidden", !item.private);
  entry.querySelector("[data-pending]")?.toggleAttribute("hidden", item.status !== "pending");
  for (const button of entry.querySelectorAll<HTMLButtonElement>("[data-review]")) {
    button.hidden = item.status !== "pending";
    button.addEventListener("click", () => {
      review(button.dataset.review === "approved" ? "approved" : "rejected");
    });
  }
  return entry;
}

function showQueue(server: DemoServer, stage: HTMLElement): void {
  const list = document.querySelector<HTMLElement>("[data-queue]");
  const template = document.querySelector<HTMLTemplateElement>("[data-queue-item]");
  const empty = document.querySelector<HTMLElement>("[data-queue-empty]");
  if (!list || !template) {
    return;
  }
  const items = server.queue();
  empty?.toggleAttribute("hidden", items.length > 0);
  list.replaceChildren(
    ...items.map((item) =>
      queueEntry(item, template, (status) => {
        server.review(item.id, status);
        reload(stage);
      }),
    ),
  );
}

function ownerDemo(): void {
  const stage = document.querySelector<HTMLElement>("[data-owner]");
  if (!stage) {
    return;
  }
  const server = startDemoServer(OWNER_API, ownerConversation(locale));
  reload(stage);
  server.subscribe(() => showQueue(server, stage));
  showQueue(server, stage);
  for (const input of document.querySelectorAll<HTMLInputElement>("[data-config]")) {
    const key = input.dataset.config;
    // A browser may restore the switches of the last visit, but the Worker starts anew.
    input.checked = input.defaultChecked;
    input.addEventListener("change", () => {
      if (key === "premoderation" || key === "privateComments" || key === "selfDelete") {
        server.configure({ [key]: input.checked });
        reload(stage);
      }
    });
  }
}

heroDemo();
ownerDemo();
