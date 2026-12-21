import type { AdminComment, CommentStatus, PublicComment } from "@chimein-js/core";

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
}

export function toPublic(row: Row): PublicComment {
  return {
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
}

export function toAdmin(row: Row): AdminComment {
  return {
    ...toPublic(row),
    email: row.email,
    status: row.status,
    locale: row.locale,
    reviewedAt: row.reviewed_at,
  };
}

/**
 * Drops replies whose ancestor is not approved. Rows must be ordered oldest first,
 * which guarantees a parent is seen before its replies.
 */
export function visible(rows: Array<Row>): Array<Row> {
  const kept = new Set<string>();
  return rows.filter((row) => {
    const ok = row.parent_id === null || kept.has(row.parent_id);
    if (ok) {
      kept.add(row.id);
    }
    return ok;
  });
}

export async function getRow(db: D1Database, id: string): Promise<Row | null> {
  return db.prepare("SELECT * FROM comments WHERE id = ?").bind(id).first<Row>();
}

export async function approvedForPage(db: D1Database, page: string): Promise<Array<Row>> {
  const { results } = await db
    .prepare(
      "SELECT * FROM comments WHERE page = ? AND status = 'approved' ORDER BY created_at ASC, rowid ASC",
    )
    .bind(page)
    .all<Row>();
  return visible(results);
}

export async function approvedByPage(db: D1Database): Promise<Map<string, Array<Row>>> {
  const { results } = await db
    .prepare("SELECT * FROM comments WHERE status = 'approved' ORDER BY created_at ASC, rowid ASC")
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
      `INSERT INTO comments (id, page, parent_id, reply_to_id, depth, name, email, body, status, likes, locale, ip_hash, created_at, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    .prepare("SELECT id FROM comments WHERE id = ? AND status = 'approved'")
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
  limit: number;
  offset: number;
}

export async function listForAdmin(
  db: D1Database,
  filter: ListFilter,
): Promise<{ rows: Array<Row>; total: number }> {
  const where: Array<string> = [];
  const args: Array<unknown> = [];
  if (filter.status !== "all") {
    where.push("status = ?");
    args.push(filter.status);
  }
  if (filter.page !== null) {
    where.push("page = ?");
    args.push(filter.page);
  }
  const clause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const [list, count] = await db.batch<Row & { n: number }>([
    db
      .prepare(
        `SELECT * FROM comments ${clause} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`,
      )
      .bind(...args, filter.limit, filter.offset),
    db.prepare(`SELECT COUNT(*) AS n FROM comments ${clause}`).bind(...args),
  ]);
  return { rows: list?.results ?? [], total: count?.results[0]?.n ?? 0 };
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
  const [, removed] = await db.batch([
    db.prepare(`${SUBTREE} DELETE FROM likes WHERE comment_id IN (SELECT id FROM tree)`).bind(id),
    db.prepare(`${SUBTREE} DELETE FROM comments WHERE id IN (SELECT id FROM tree)`).bind(id),
  ]);
  return removed?.meta.changes ?? 0;
}

export async function stats(
  db: D1Database,
): Promise<{ pending: number; approved: number; rejected: number; pages: number }> {
  const [byStatus, pages] = await db.batch<{ status: CommentStatus; n: number }>([
    db.prepare("SELECT status, COUNT(*) AS n FROM comments GROUP BY status"),
    db.prepare("SELECT 'approved' AS status, COUNT(DISTINCT page) AS n FROM comments"),
  ]);
  const result = { pending: 0, approved: 0, rejected: 0, pages: pages?.results[0]?.n ?? 0 };
  for (const row of byStatus?.results ?? []) {
    result[row.status] = row.n;
  }
  return result;
}
