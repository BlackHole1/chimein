import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { explain, useDict } from "../i18n/index.ts";

export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const t = useDict();
  return (
    <Alert variant="error">
      <CircleAlertIcon aria-hidden="true" />
      <AlertTitle>{t.loadFailed}</AlertTitle>
      <AlertDescription>{explain(error, t)}</AlertDescription>
      <AlertAction>
        <Button onClick={onRetry} size="sm" variant="outline">
          {t.retry}
        </Button>
      </AlertAction>
    </Alert>
  );
}
