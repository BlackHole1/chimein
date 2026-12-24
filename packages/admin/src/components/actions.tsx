import type { ButtonProps } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { useDict } from "../i18n/index.ts";

export type Action = "approve" | "reject" | "remove";

const HOVER = {
  approve: "hover:text-success-foreground",
  reject: "hover:text-foreground",
  remove: "hover:text-destructive-foreground",
};

interface Props {
  /** The ones on offer. The others keep their place, so that a button is always where it was. */
  offered: Record<Action, boolean>;
  /** Private comments are marked as read, as they are never published. */
  asRead?: boolean;
  busy: boolean;
  variant: ButtonProps["variant"];
  onAct: (action: Action) => void;
}

export function Actions({ offered, asRead = false, busy, variant, onAct }: Props) {
  const t = useDict();
  const labels = {
    approve: asRead ? t.list.markRead : t.list.approve,
    reject: t.list.reject,
    remove: t.list.delete,
  };
  return (["approve", "reject", "remove"] as const).map((action) =>
    offered[action] ? (
      <Button
        className={variant === "ghost" ? `text-muted-foreground ${HOVER[action]}` : ""}
        disabled={busy}
        key={action}
        onClick={() => onAct(action)}
        size="sm"
        variant={variant}
      >
        {labels[action]}
      </Button>
    ) : (
      <span
        aria-hidden="true"
        className="invisible px-2.5 font-medium text-sm max-sm:hidden"
        key={action}
      >
        {labels[action]}
      </span>
    ),
  );
}
