import type { AdminComment } from "@chimein-js/core";
import type { ButtonProps } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { useDict } from "../i18n/index.ts";

const ACTIONS = ["approve", "reject", "remove"] as const;
export type Action = (typeof ACTIONS)[number];

const HOVER = {
  approve: "hover:text-success-foreground",
  reject: "hover:text-foreground",
  remove: "hover:text-destructive-foreground",
};

/** What can be done with a comment, on its own and as one of several. */
export function offers(comment: AdminComment, action: Action): boolean {
  // Nothing is left of a deleted comment to judge, and rejecting it would hide its replies.
  const judged = !comment.deleted;
  switch (action) {
    case "approve":
      return judged && comment.status !== "approved";
    case "reject":
      // A private comment is not public either way, so there is nothing to refuse.
      return judged && comment.status !== "rejected" && !comment.private;
    case "remove":
      return true;
  }
}

interface Props {
  /** The comments that are acted on. */
  targets: Array<AdminComment>;
  busy: boolean;
  variant: ButtonProps["variant"];
  /** Gets the targets that the action is on offer for. */
  onAct: (action: Action, targets: Array<AdminComment>) => void;
}

/** An action that is not on offer keeps its place, so that a button is always where it was. */
export function Actions({ targets, busy, variant, onAct }: Props) {
  const t = useDict();
  return ACTIONS.map((action) => {
    const open = targets.filter((comment) => offers(comment, action));
    const none = open.length === 0;
    // Private comments are marked as read, as they are never published.
    const asRead = !none && open.every((comment) => comment.private);
    const labels = {
      approve: asRead ? t.list.markRead : t.list.approve,
      reject: t.list.reject,
      remove: t.list.delete,
    };
    return (
      <Button
        aria-hidden={none || undefined}
        className={`${variant === "ghost" ? `text-muted-foreground ${HOVER[action]}` : ""} ${none ? "invisible" : ""}`}
        disabled={busy || none}
        key={action}
        onClick={() => onAct(action, open)}
        size="sm"
        variant={variant}
      >
        {labels[action]}
      </Button>
    );
  });
}
