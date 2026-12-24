import type {
  AdminComment,
  AdminContext,
  AdminReport,
  AdminStats,
  CommentStatus,
  PublicComment,
  ReportDay,
} from "@chimein-js/core";
import { reportDays, SLOT } from "./days.ts";

export interface Row {
  id: string;
  page: string;
  parent_id: string | null;
  reply_to_id: string | null;
  depth: number;
  name: string | null;
  email: string | null;
  body: string;
  status: CommentStatus;
  likes: number;
  locale: string | null;
  ip_hash: string | null;
  created_at: number;
  reviewed_at: number | null;
  /** SHA-256 of the author's delete token. */
  delete_hash: string | null;
  deleted_at: number | null;
  visibility: "public" | "private";
}

export function toPublic(row: Row): PublicComment {
  const comment: PublicComment = {
    id: row.id,
    page: row.page,
    parentId: row.parent_id,
    replyToId: row.reply_to_id,
    depth: row.depth,
    name: row.name,
    body: row.body,
    likes: row.likes,
    createdAt: row.created_at,
  };
  // Left out when false, so an ordinary comment looks the way it always did.
  if (row.deleted_at !== null) {
    comment.deleted = true;
  }
  if (row.visibility === "private") {
    comment.private = true;
  }
  return comment;
}

export function toAdmin(row: Row): AdminComment {
  return {
    ...toPublic(row),
    email: row.email,
    status: row.status,
    locale: row.locale,
    reviewedAt: row.reviewed_at,
    deleted: row.deleted_at !== null,
    private: row.visibility === "private",
  };
}

/**
 * Drops replies whose ancestor is not approved, and the empty place of a deleted comment once no
 * reply is shown below it. Rows must be ordered oldest first, which guarantees a parent is seen
 * before its replies.
 */
export function visible(rows: Array<Row>): Array<Row> {
  const kept = new Set<string>();
  const reachable = rows.filter((row) => {
    const ok = row.parent_id === null || kept.has(row.parent_id);
    if (ok) {
      kept.add(row.id);
    }
    return ok;
  });
  // Newest first, so a reply marks its parent before the parent is looked at.
  const needed = new Set<string>();
  for (const row of reachable.toReversed()) {
    if (row.deleted_at === null || needed.has(row.id)) {
      needed.add(row.id);
      if (row.parent_id !== null) {
        needed.add(row.parent_id);
      }
    }
  }
  return reachable.filter((row) => needed.has(row.id));
}

export async function getRow(db: D1Database, id: string): Promise<Row | null> {
  return db.prepare("SELECT * FROM comments WHERE id = ?").bind(id).first<Row>();
}

export async function approvedForPage(db: D1Database, page: string): Promise<Array<Row>> {
  const { results } = await db
    .prepare(
      "SELECT * FROM comments WHERE page = ? AND status = 'approved' AND visibility = 'public' ORDER BY created_at ASC, rowid ASC",
    )
    .bind(page)
    .all<Row>();
  return visible(results);
}

export async function approvedByPage(db: D1Database): Promise<Map<string, Array<Row>>> {
  const { results } = await db
    .prepare(
      "SELECT * FROM comments WHERE status = 'approved' AND visibility = 'public' ORDER BY created_at ASC, rowid ASC",
    )
    .all<Row>();
  const pages = new Map<string, Array<Row>>();
  for (const row of results) {
    const list = pages.get(row.page);
    if (list) {
      list.push(row);
    } else {
      pages.set(row.page, [row]);
    }
  }
  for (const [page, rows] of pages) {
    pages.set(page, visible(rows));
  }
  return pages;
}

export async function insertComment(db: D1Database, row: Row): Promise<void> {
  await db
    .prepare(
      `INSERT INTO comments (id, page, parent_id, reply_to_id, depth, name, email, body, status, likes, locale, ip_hash, created_at, reviewed_at, delete_hash, deleted_at, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.id,
      row.page,
      row.parent_id,
      row.reply_to_id,
      row.depth,
      row.name,
      row.email,
      row.body,
      row.status,
      row.likes,
      row.locale,
      row.ip_hash,
      row.created_at,
      row.reviewed_at,
      row.delete_hash,
      row.deleted_at,
      row.visibility,
    )
    .run();
}

export async function statuses(
  db: D1Database,
  ids: Array<string>,
): Promise<Record<string, CommentStatus>> {
  if (ids.length === 0) {
    return {};
  }
  const marks = ids.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT id, status FROM comments WHERE id IN (${marks})`)
    .bind(...ids)
    .all<Pick<Row, "id" | "status">>();
  return Object.fromEntries(results.map((row) => [row.id, row.status]));
}

/** Adds or removes one voter's like and returns the new total, or null when the comment is not public. */
export async function setLike(
  db: D1Database,
  id: string,
  voter: string,
  liked: boolean,
): Promise<number | null> {
  const target = await db
    .prepare(
      "SELECT id FROM comments WHERE id = ? AND status = 'approved' AND visibility = 'public' AND deleted_at IS NULL",
    )
    .bind(id)
    .first();
  if (!target) {
    return null;
  }
  const change = liked
    ? db
        .prepare("INSERT OR IGNORE INTO likes (comment_id, voter, created_at) VALUES (?, ?, ?)")
        .bind(id, voter, Date.now())
    : db.prepare("DELETE FROM likes WHERE comment_id = ? AND voter = ?").bind(id, voter);
  // Recounting inside the same batch keeps the cached total correct even when two requests race.
  const [, , total] = await db.batch<{ likes: number }>([
    change,
    db
      .prepare(
        "UPDATE comments SET likes = (SELECT COUNT(*) FROM likes WHERE comment_id = ?1) WHERE id = ?1",
      )
      .bind(id),
    db.prepare("SELECT likes FROM comments WHERE id = ?").bind(id),
  ]);
  return total?.results[0]?.likes ?? 0;
}

export interface ListFilter {
  status: CommentStatus | "all";
  page: string | null;
  /** Only the comments sent to the site owner. */
  privateOnly: boolean;
  limit: number;
  offset: number;
}

const NEWEST_FIRST = "ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?";

function whereClause(where: Array<string>): string {
  return where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
}

interface Conditions {
  where: Array<string>;
  /** Values for the placeholders in `where`, in their order. */
  args: Array<string>;
}

function conditions(filter: ListFilter): Conditions {
  const where: Array<string> = [];
  const args: Array<string> = [];
  if (filter.status !== "all") {
    where.push("status = ?");
    args.push(filter.status);
  }
  if (filter.page !== null) {
    where.push("page = ?");
    args.push(filter.page);
  }
  if (filter.privateOnly) {
    where.push("visibility = 'private'");
  }
  return { where, args };
}

interface AdminList {
  rows: Array<Row>;
  /** How many match the filter, whatever the limit. */
  total: number;
  /** What surrounds the rows, when it was asked for. */
  context: AdminContext | null;
}

export async function listForAdmin(
  db: D1Database,
  filter: ListFilter,
  withContext = false,
): Promise<AdminList> {
  const { where, args } = conditions(filter);
  const clause = whereClause(where);
  const shown = (column: string) => `SELECT ${column} FROM comments ${clause} ${NEWEST_FIRST}`;
  const slice = [...args, filter.limit, filter.offset];
  const queries = [
    db.prepare(shown("*")).bind(...slice),
    db.prepare(`SELECT COUNT(*) AS n FROM comments ${clause}`).bind(...args),
  ];
  if (withContext) {
    queries.push(
      db
        .prepare(`SELECT * FROM comments WHERE id IN (${shown("reply_to_id")}) ORDER BY created_at`)
        .bind(...slice),
      db
        .prepare(
          `SELECT page, COUNT(*) AS n FROM comments ${whereClause([...where, `page IN (${shown("page")})`])} GROUP BY page ORDER BY page`,
        )
        .bind(...args, ...slice),
    );
  }
  // One batch is one transaction: a comment posted meanwhile cannot shift the rows away from
  // what surrounds them.
  const [list, count, parents, pages] = await db.batch<Row & { n: number }>(queries);
  return {
    rows: list?.results ?? [],
    total: count?.results[0]?.n ?? 0,
    context: withContext
      ? {
          parents: (parents?.results ?? []).map(toAdmin),
          pages: (pages?.results ?? []).map((row) => ({ page: row.page, comments: row.n })),
        }
      : null,
  };
}

export async function review(
  db: D1Database,
  id: string,
  status: CommentStatus,
): Promise<Row | null> {
  return db
    .prepare("UPDATE comments SET status = ?, reviewed_at = ? WHERE id = ? RETURNING *")
    .bind(status, Date.now(), id)
    .first<Row>();
}

const SUBTREE =
  "WITH RECURSIVE tree(id) AS (SELECT id FROM comments WHERE id = ?1 UNION ALL SELECT c.id FROM comments c JOIN tree t ON c.parent_id = t.id)";

/** Deletes a comment together with every reply below it. Returns how many comments were removed. */
export async function deleteTree(db: D1Database, id: string): Promise<number> {
  const parent = await db
    .prepare("SELECT parent_id FROM comments WHERE id = ?")
    .bind(id)
    .first<Pick<Row, "parent_id">>();
  const [, removed] = await db.batch([
    db.prepare(`${SUBTREE} DELETE FROM likes WHERE comment_id IN (SELECT id FROM tree)`).bind(id),
    db.prepare(`${SUBTREE} DELETE FROM comments WHERE id IN (SELECT id FROM tree)`).bind(id),
  ]);
  await dropEmptied(db, parent?.parent_id ?? null);
  return removed?.meta.changes ?? 0;
}

/**
 * A deleted comment is kept only for its replies. When the last one goes, so does it, and then
 * the same question is asked of the comment above. Nothing can be posted below a deleted comment,
 * so an empty one stays empty.
 */
export async function dropEmptied(db: D1Database, id: string | null): Promise<void> {
  let next = id;
  while (next !== null) {
    const gone: Pick<Row, "parent_id"> | null = await db
      .prepare(
        "DELETE FROM comments WHERE id = ?1 AND deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM comments child WHERE child.parent_id = ?1) RETURNING parent_id",
      )
      .bind(next)
      .first<Pick<Row, "parent_id">>();
    next = gone?.parent_id ?? null;
  }
}

/**
 * Removes one comment for its author and nothing else. A comment with replies keeps its place as
 * an empty row, because deleting it would take other people's replies along. Returns that row,
 * or null when the comment is gone.
 */
export async function deleteOwn(db: D1Database, id: string, now: number): Promise<Row | null> {
  // One batch is one transaction: a reply posted at the same moment cannot fall between the steps.
  const [, , emptied] = await db.batch<Row>([
    db.prepare("DELETE FROM likes WHERE comment_id = ?").bind(id),
    db
      .prepare(
        "DELETE FROM comments WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM comments child WHERE child.parent_id = ?1)",
      )
      .bind(id),
    db
      .prepare(
        "UPDATE comments SET name = NULL, email = NULL, body = '', likes = 0, delete_hash = NULL, deleted_at = ?2 WHERE id = ?1 RETURNING *",
      )
      .bind(id, now),
  ]);
  return emptied?.results[0] ?? null;
}

export async function stats(db: D1Database): Promise<AdminStats> {
  const [byStatus, pages, hidden] = await db.batch<{ status: CommentStatus; n: number }>([
    db.prepare("SELECT status, COUNT(*) AS n FROM comments GROUP BY status"),
    db.prepare("SELECT 'approved' AS status, COUNT(DISTINCT page) AS n FROM comments"),
    db.prepare(
      "SELECT 'approved' AS status, COUNT(*) AS n FROM comments WHERE visibility = 'private'",
    ),
  ]);
  const result: AdminStats = {
    pending: 0,
    approved: 0,
    rejected: 0,
    private: hidden?.results[0]?.n ?? 0,
    pages: pages?.results[0]?.n ?? 0,
  };
  for (const row of byStatus?.results ?? []) {
    result[row.status] = row.n;
  }
  return result;
}

const TOP_PAGES = 10;

/** Counts what arrived in the last days, today included, split at midnight in the given time zone. */
export async function report(
  db: D1Database,
  days: number,
  timeZone: string,
  now: number,
): Promise<AdminReport> {
  const { since, dayOf, list } = reportDays(days, timeZone, now);
  // A place kept for a deleted comment holds nothing to report.
  const recent = "FROM comments WHERE created_at BETWEEN ? AND ? AND deleted_at IS NULL";
  const [slots, pages, likes] = await db.batch<{
    slot: number;
    status: CommentStatus;
    page: string;
    n: number;
    replies: number;
  }>([
    db
      .prepare(
        `SELECT created_at / ${SLOT} AS slot, status, COUNT(*) AS n, COUNT(parent_id) AS replies ${recent} GROUP BY slot, status`,
      )
      .bind(since, now),
    db
      .prepare(
        `SELECT page, COUNT(*) AS n ${recent} GROUP BY page ORDER BY n DESC, page LIMIT ${TOP_PAGES}`,
      )
      .bind(since, now),
    db.prepare("SELECT COUNT(*) AS n FROM likes WHERE created_at BETWEEN ? AND ?").bind(since, now),
  ]);
  const byDay = new Map<string, ReportDay>();
  for (const day of list) {
    byDay.set(day, { day, pending: 0, approved: 0, rejected: 0 });
  }
  let replies = 0;
  for (const row of slots?.results ?? []) {
    const day = byDay.get(dayOf(row.slot * SLOT));
    if (day) {
      day[row.status] += row.n;
      replies += row.replies;
    }
  }
  return {
    timeZone,
    since,
    days: [...byDay.values()],
    replies,
    likes: likes?.results[0]?.n ?? 0,
    pages: (pages?.results ?? []).map((row) => ({ page: row.page, comments: row.n })),
  };
}
