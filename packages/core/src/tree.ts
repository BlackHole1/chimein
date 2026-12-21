import type { PublicComment } from "./types.ts";

export interface CommentNode extends PublicComment {
  replies: Array<CommentNode>;
}

/** Turns the flat API list into a tree. Comments whose parent is missing are dropped. */
export function buildTree(
  comments: Array<PublicComment>,
  sort: "oldest" | "newest" = "oldest",
): Array<CommentNode> {
  const nodes = new Map<string, CommentNode>();
  for (const comment of comments) {
    nodes.set(comment.id, { ...comment, replies: [] });
  }

  const roots: Array<CommentNode> = [];
  for (const node of nodes.values()) {
    if (node.parentId === null) {
      roots.push(node);
    } else {
      nodes.get(node.parentId)?.replies.push(node);
    }
  }

  const byAge = (a: CommentNode, b: CommentNode) =>
    a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  for (const node of nodes.values()) {
    node.replies.sort(byAge);
  }
  roots.sort(byAge);
  if (sort === "newest") {
    roots.reverse();
  }
  return roots;
}

/** A cheap fingerprint of what is on screen, used to skip re-rendering when the baked HTML is already current. */
export function revision(comments: Array<PublicComment>): string {
  let hash = 0x81_1c_9d_c5;
  const sorted = [...comments].sort((a, b) => a.id.localeCompare(b.id));
  for (const comment of sorted) {
    const flags = (comment.deleted ? "d" : "") + (comment.private ? "p" : "");
    const part = `${comment.id}:${comment.likes}:${comment.status ?? ""}${flags};`;
    for (let i = 0; i < part.length; i++) {
      hash ^= part.charCodeAt(i);
      hash = Math.imul(hash, 0x01_00_01_93);
    }
  }
  return (hash >>> 0).toString(36);
}
