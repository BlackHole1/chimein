export type CommentStatus = "pending" | "approved" | "rejected";

/** A comment as exposed by the public API. Never contains the email. */
export interface PublicComment {
  id: string;
  page: string;
  /** Structural parent inside the thread (after depth flattening). */
  parentId: string | null;
  /** The comment that was actually replied to. Differs from parentId once the thread is flattened. */
  replyToId: string | null;
  depth: number;
  name: string | null;
  body: string;
  likes: number;
  /** Unix epoch in milliseconds. */
  createdAt: number;
  /** Only set by the widget for the visitor's own not yet approved comments. */
  status?: CommentStatus;
  /** The author deleted it, and it stays as an empty placeholder because it has replies. */
  deleted?: boolean;
  /** Sent to the site owner only. Never part of a public list: only its author's browser holds it. */
  private?: boolean;
}

/** A comment as exposed by the admin API. */
export interface AdminComment extends PublicComment {
  email: string | null;
  status: CommentStatus;
  locale: string | null;
  reviewedAt: number | null;
  deleted: boolean;
  private: boolean;
}

/** What the admin page shows around a list of comments, answered to `context=1`. */
export interface AdminContext {
  /** The comments that the replies in the list answer. */
  parents: Array<AdminComment>;
  /** How many comments match the filter on each page of the site that the list touches. */
  pages: Array<{ page: string; comments: number }>;
}

/** Totals over everything that is stored. */
export interface AdminStats {
  pending: number;
  approved: number;
  rejected: number;
  /** Comments sent to the site owner only, whatever their status. */
  private: number;
  pages: number;
}

/** The comments that arrived on one day, by the status they have now. */
export interface ReportDay {
  /** Calendar day in the time zone of the report, as YYYY-MM-DD. */
  day: string;
  pending: number;
  approved: number;
  rejected: number;
}

/** What happened in the last days. Comments that were deleted since are not in it. */
export interface AdminReport {
  timeZone: string;
  /** Start of the first day. Unix epoch in milliseconds. */
  since: number;
  /** One entry per day, oldest first, today last. Quiet days are included. */
  days: Array<ReportDay>;
  /** How many of the comments are replies. */
  replies: number;
  likes: number;
  /** The pages with the most comments, at most 10. */
  pages: Array<{ page: string; comments: number }>;
}

export interface CommentInput {
  page: string;
  body: string;
  name?: string | null;
  email?: string | null;
  /** Id of the comment being replied to. */
  replyTo?: string | null;
  locale?: string | null;
  /** Send it to the site owner only. Needs privateComments in the config. */
  private?: boolean;
}

export type ErrorCode =
  | "too_short"
  | "too_long"
  | "name_required"
  | "name_too_long"
  | "email_required"
  | "email_invalid"
  | "page_required"
  | "parent_not_found"
  | "replies_disabled"
  | "likes_disabled"
  | "delete_disabled"
  | "private_disabled"
  | "forbidden"
  | "rate_limited"
  | "not_found"
  | "unauthorized"
  | "bad_request";
