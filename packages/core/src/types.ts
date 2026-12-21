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
}

/** A comment as exposed by the admin API. */
export interface AdminComment extends PublicComment {
  email: string | null;
  status: CommentStatus;
  locale: string | null;
  reviewedAt: number | null;
}

export interface CommentInput {
  page: string;
  body: string;
  name?: string | null;
  email?: string | null;
  /** Id of the comment being replied to. */
  replyTo?: string | null;
  locale?: string | null;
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
  | "rate_limited"
  | "not_found"
  | "unauthorized"
  | "bad_request";
