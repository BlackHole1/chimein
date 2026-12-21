import type { PublicComment } from "@chimein-js/core";

export interface StoreData {
  /** The visitor's own comments that are still pending or were rejected. */
  mine: Array<PublicComment>;
  /** Ids of comments this browser has liked. */
  liked: Array<string>;
  /** Remembered as it is typed, so nobody retypes their name. */
  author: { name?: string; email?: string };
  /** Comment id to the token that deletes it. The Worker hands one out with every post. */
  tokens: Record<string, string>;
}

/** Old tokens go first once there are this many, so the entry cannot grow without end. */
export const MAX_TOKENS = 300;

const empty = (): StoreData => ({ mine: [], liked: [], author: {}, tokens: {} });

/** The object stored under a key, or null when there is none. Throws when storage is blocked. */
function readObject(key: string): Record<string, unknown> | null {
  const raw = localStorage.getItem(key);
  const parsed: unknown = raw ? JSON.parse(raw) : null;
  return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
}

/** localStorage wrapper that degrades to memory when storage is blocked (private mode, strict settings). */
export class Store {
  data: StoreData;
  /** False once a write failed: from then on memory is the only copy and must not be replaced. */
  private persistent = true;

  constructor(private readonly key: string) {
    this.data = this.read() ?? empty();
  }

  private read(): StoreData | null {
    try {
      const parsed: Partial<StoreData> = readObject(this.key) ?? {};
      return {
        mine: Array.isArray(parsed.mine) ? parsed.mine : [],
        liked: Array.isArray(parsed.liked) ? parsed.liked : [],
        author: parsed.author && typeof parsed.author === "object" ? parsed.author : {},
        tokens: parsed.tokens && typeof parsed.tokens === "object" ? parsed.tokens : {},
      };
    } catch {
      return null;
    }
  }

  /**
   * Changes the stored data. It starts from what is in storage right now, so likes and pending
   * comments that another tab saved in the meantime survive.
   */
  update(change: (data: StoreData) => void): void {
    if (this.persistent) {
      this.data = this.read() ?? this.data;
    }
    change(this.data);
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Storage is unavailable. The session keeps working from memory.
      this.persistent = false;
    }
  }
}

interface Draft {
  body: string;
  at: number;
}

const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Comment text that was typed on one page and not sent yet, so a reload does not lose it.
 * Kept under its own key because it is written on every keystroke. The target is "" for the
 * main form and the id of the comment being answered for a reply.
 */
export class Drafts {
  private memory = new Map<string, Draft>();

  constructor(private readonly key: string) {}

  private read(): Map<string, Draft> {
    try {
      const parsed = readObject(this.key);
      if (!parsed) {
        return this.memory;
      }
      const fresh = new Map<string, Draft>();
      for (const [target, value] of Object.entries(parsed)) {
        const { body, at } = (value ?? {}) as Partial<Draft>;
        if (typeof body === "string" && typeof at === "number" && Date.now() - at < DRAFT_TTL_MS) {
          fresh.set(target, { body, at });
        }
      }
      return fresh;
    } catch {
      return this.memory;
    }
  }

  get(target: string): string {
    return this.read().get(target)?.body ?? "";
  }

  /** An empty body forgets the draft. */
  set(target: string, body: string): void {
    const drafts = this.read();
    if (body.trim()) {
      drafts.set(target, { body, at: Date.now() });
    } else {
      drafts.delete(target);
    }
    this.memory = drafts;
    try {
      if (drafts.size > 0) {
        localStorage.setItem(this.key, JSON.stringify(Object.fromEntries(drafts)));
      } else {
        localStorage.removeItem(this.key);
      }
    } catch {
      // Storage is unavailable. The draft lives as long as the page does.
    }
  }

  /** The comment whose reply was typed last, if any. */
  latestReply(): string | null {
    const replies = [...this.read()].filter(([target]) => target !== "");
    replies.sort(([, a], [, b]) => b.at - a.at);
    return replies[0]?.[0] ?? null;
  }
}
