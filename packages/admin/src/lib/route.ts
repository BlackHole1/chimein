import { useSyncExternalStore } from "react";
import { STATUS_FILTERS } from "./api.ts";
import type { ListFilter, StatusFilter } from "./api.ts";

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export type Route = ({ view: "comments" } & ListFilter) | { view: "reports"; days: Range };

/**
 * Routes live in the hash: /admin/comments and the like are the API, so a path would collide
 * with it. The page opens on the reports.
 */
export function parseRoute(hash: string, fallback: StatusFilter): Route {
  const [path = "", search = ""] = hash.replace(/^#/, "").split("?", 2);
  const query = new URLSearchParams(search);
  if (path !== "/comments") {
    return {
      view: "reports",
      days: RANGES.find((days) => days === Number(query.get("days"))) ?? 30,
    };
  }
  const offset = Number(query.get("offset"));
  return {
    view: "comments",
    status: STATUS_FILTERS.find((status) => status === query.get("status")) ?? fallback,
    page: query.get("page"),
    privateOnly: query.get("private") === "1",
    offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
  };
}

export function reportsHref(days: Range = 30): string {
  return `#/reports?days=${days}`;
}

export function commentsHref(filter: Partial<ListFilter> = {}): string {
  const query = new URLSearchParams();
  if (filter.status) {
    query.set("status", filter.status);
  }
  if (filter.page !== undefined && filter.page !== null) {
    query.set("page", filter.page);
  }
  if (filter.privateOnly) {
    query.set("private", "1");
  }
  if (filter.offset) {
    query.set("offset", String(filter.offset));
  }
  const search = query.toString();
  return search === "" ? "#/comments" : `#/comments?${search}`;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
