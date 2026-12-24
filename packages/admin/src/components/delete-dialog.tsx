import { useRef } from "react";
import type { RefObject } from "react";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useDict } from "../i18n/index.ts";

interface Props {
  open: boolean;
  /** How many comments were picked. */
  count: number;
  /** Takes the focus once the comment is gone, and the button that opened the dialog with it. */
  list: RefObject<HTMLElement | null>;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteDialog({ open, count, list, onClose, onConfirm }: Props) {
  const t = useDict();
  const confirmed = useRef(false);
  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <AlertDialogPopup
        className="max-w-md"
        finalFocus={() => {
          const target = confirmed.current ? list.current : true;
          confirmed.current = false;
          return target;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base">{t.confirm.title(count)}</AlertDialogTitle>
          <AlertDialogDescription>{t.confirm.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="ghost" />}>
            {t.confirm.cancel}
          </AlertDialogClose>
          <Button
            onClick={() => {
              confirmed.current = true;
              onConfirm();
            }}
            variant="destructive"
          >
            {t.confirm.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
