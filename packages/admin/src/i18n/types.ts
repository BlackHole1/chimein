import type { CommentStatus } from "@chimein-js/core";
import type { Failure, StatusFilter } from "../lib/api.ts";

export interface Dict {
  /** BCP 47 tag, also the value of the lang attribute. */
  locale: string;
  /** The language, in the language itself. */
  name: string;
  nav: { comments: string; reports: string; menu: string; language: string; signOut: string };
  login: {
    intro: string;
    token: string;
    hint: string;
    show: string;
    hide: string;
    remember: string;
    submit: string;
    /** The token stopped working while the page was open. */
    expired: string;
  };
  errors: Record<Exclude<Failure, "other" | "not_found">, string>;
  loadFailed: string;
  retry: string;
  loading: string;
  status: Record<StatusFilter, string>;
  list: {
    filter: string;
    privateOnly: string;
    /** Leads from the comments of one page back to those of all pages. */
    clearPage: string;
    selectAll: string;
    select: (name: string) => string;
    selected: (n: number) => string;
    unselect: string;
    anonymous: string;
    private: string;
    /** Shown in place of the text of a comment its author deleted. */
    deleted: string;
    /** Said before the comment that a reply answers. */
    replyTo: (name: string) => string;
    parentGone: string;
    /** How many comments of this status one page of the site has. */
    onPage: (n: number, status: StatusFilter) => string;
    /** Leads to the comments of one page when the list holds only some of them. */
    seeAll: (n: number) => string;
    /** Opens the page of the site itself. */
    openPage: string;
    more: string;
    less: string;
    likes: (n: number) => string;
    approve: string;
    reject: string;
    delete: string;
    /** Approves a private comment, which takes it out of the queue and publishes nothing. */
    markRead: string;
    range: (from: number, to: number, total: number) => string;
    previous: string;
    next: string;
  };
  empty: {
    pending: string;
    /** Said below an empty queue when comments are published without review. */
    unmoderated: string;
    other: string;
    otherHint: string;
  };
  done: {
    approved: (n: number) => string;
    rejected: (n: number) => string;
    deleted: (n: number) => string;
    failed: (n: number) => string;
  };
  confirm: {
    title: (n: number) => string;
    body: string;
    cancel: string;
    delete: string;
  };
  report: {
    totals: string;
    private: string;
    pages: string;
    range: string;
    days: (n: number) => string;
    received: string;
    comments: (n: number) => string;
    replies: (n: number) => string;
    likes: (n: number) => string;
    breakdown: (n: number, status: CommentStatus) => string;
    chart: string;
    day: string;
    topPages: string;
    page: string;
    quiet: string;
  };
}
