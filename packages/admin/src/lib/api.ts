import type {
  AdminComment,
  AdminContext,
  AdminReport,
  AdminStats,
  ChimeinConfig,
} from "@chimein-js/core";

export const STATUS_FILTERS = ["pending", "approved", "rejected", "all"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export interface ListFilter {
  status: StatusFilter;
  page: string | null;
  privateOnly: boolean;
  offset: number;
}

export interface CommentList extends AdminContext {
  comments: Array<AdminComment>;
  /** How many match the filter, on every page of the list. */
  total: number;
}

/** How many comments one page of the list holds. */
export const PAGE_SIZE = 20;

export type Failure = "wrong_token" | "admin_off" | "not_found" | "unreachable" | "other";

export class ApiError extends Error {
  constructor(
    readonly kind: Failure,
    message: string,
  ) {
    super(message);
  }
}

export interface Api {
  config: () => Promise<ChimeinConfig>;
  stats: () => Promise<AdminStats>;
  report: (days: number) => Promise<AdminReport>;
  list: (filter: ListFilter) => Promise<CommentList>;
  approve: (id: string) => Promise<AdminComment>;
  reject: (id: string) => Promise<AdminComment>;
  /** Deletes a comment with every reply below it and returns how many comments that were. */
  remove: (id: string) => Promise<number>;
}

function failure(status: number): Failure {
  switch (status) {
    case 401:
      return "wrong_token";
    case 404:
      return "not_found";
    case 503:
      return "admin_off";
    default:
      return "other";
  }
}

/** `onWrongToken` runs whenever the Worker refuses the token, so an open page can sign out. */
export function createApi(token: string, onWrongToken?: () => void): Api {
  async function call<T>(method: string, path: string, query = new URLSearchParams()) {
    // The page lives at /admin/ and so does its API, whatever prefix the Worker sits behind.
    const url = new URL(path, document.baseURI);
    url.search = query.toString();
    url.hash = "";
    let response: Response;
    let body: T & { error?: { message?: string } };
    try {
      response = await fetch(url, { method, headers: { authorization: `Bearer ${token}` } });
      body = (await response.json()) as typeof body;
    } catch {
      throw new ApiError("unreachable", "The Worker did not answer.");
    }
    if (!response.ok) {
      if (response.status === 401) {
        onWrongToken?.();
      }
      throw new ApiError(
        failure(response.status),
        body.error?.message ?? `HTTP ${response.status}`,
      );
    }
    return body as T;
  }

  const review = async (id: string, action: "approve" | "reject") =>
    (await call<{ comment: AdminComment }>("POST", `comments/${id}/${action}`)).comment;

  return {
    config: async () => (await call<{ config: ChimeinConfig }>("GET", "config")).config,
    stats: async () => call<AdminStats>("GET", "stats"),
    report: async (days) => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return call<AdminReport>("GET", "report", new URLSearchParams({ days: String(days), tz }));
    },
    list: async ({ status, page, privateOnly, offset }) => {
      const query = new URLSearchParams({
        status,
        limit: String(PAGE_SIZE),
        offset: String(offset),
        context: "1",
      });
      if (page !== null) {
        query.set("page", page);
      }
      if (privateOnly) {
        query.set("private", "1");
      }
      return call<CommentList>("GET", "comments", query);
    },
    approve: async (id) => review(id, "approve"),
    reject: async (id) => review(id, "reject"),
    remove: async (id) => (await call<{ deleted: number }>("DELETE", `comments/${id}`)).deleted,
  };
}

export interface Settled<T> {
  /** One answer per item that worked. */
  done: Array<T>;
  /** The first thing that went wrong, if anything did. */
  error: Error | null;
  failed: number;
}

const AT_ONCE = 5;

/**
 * Runs an action on several comments, a few at a time. One that is gone already is not a failure:
 * deleting a comment takes its replies along, and they may be next in line.
 */
export async function settle<T>(
  ids: Array<string>,
  action: (id: string) => Promise<T>,
): Promise<Settled<T>> {
  const result: Settled<T> = { done: [], error: null, failed: 0 };
  for (let index = 0; index < ids.length; index += AT_ONCE) {
    const batch = ids.slice(index, index + AT_ONCE);
    for (const outcome of await Promise.allSettled(batch.map(async (id) => action(id)))) {
      if (outcome.status === "fulfilled") {
        result.done.push(outcome.value);
      } else if (!(outcome.reason instanceof ApiError && outcome.reason.kind === "not_found")) {
        result.failed += 1;
        result.error ??= outcome.reason as Error;
      }
    }
  }
  return result;
}
