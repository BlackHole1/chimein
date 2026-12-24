import { EyeIcon, EyeOffIcon, LanguagesIcon } from "lucide-react";
import { useState } from "react";
import type { SyntheticEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Menu, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { LanguageItems } from "../components/language-items.tsx";
import { explain, useDict } from "../i18n/index.ts";

interface Props {
  expired: boolean;
  onChooseLocale: (locale: string) => void;
  /** Rejects when the token does not work. */
  onSignIn: (token: string, remember: boolean) => Promise<void>;
}

export function Login({ expired, onChooseLocale, onSignIn }: Props) {
  const t = useDict();
  const [token, setToken] = useState("");
  const [remember, setRemember] = useState(false);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSignIn(token.trim(), remember);
    } catch (error_) {
      setError(error_ as Error);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-4 pt-[14vh] pb-10">
      <h1 className="font-semibold text-2xl">chimein</h1>
      <p className="mt-1 text-muted-foreground text-sm">{t.login.intro}</p>
      {expired && error === null && (
        <Alert className="mt-6" variant="warning">
          <AlertDescription>{t.login.expired}</AlertDescription>
        </Alert>
      )}
      <form className="mt-8 flex flex-col gap-5" onSubmit={(event) => void submit(event)}>
        <Field invalid={error !== null} name="token">
          <FieldLabel>{t.login.token}</FieldLabel>
          <InputGroup>
            <InputGroupInput
              autoCapitalize="none"
              autoComplete="current-password"
              autoFocus
              enterKeyHint="go"
              id="token"
              onChange={(event) => {
                setToken(event.target.value);
                setError(null);
              }}
              required
              spellCheck={false}
              type={shown ? "text" : "password"}
              value={token}
            />
            <InputGroupAddon align="inline-end">
              <Button
                aria-label={shown ? t.login.hide : t.login.show}
                onClick={() => setShown(!shown)}
                size="icon-xs"
                variant="ghost"
              >
                {shown ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
              </Button>
            </InputGroupAddon>
          </InputGroup>
          {error === null ? (
            <FieldDescription>{t.login.hint}</FieldDescription>
          ) : (
            <FieldError match>{explain(error, t)}</FieldError>
          )}
        </Field>
        <Label>
          <Checkbox checked={remember} onCheckedChange={setRemember} />
          {t.login.remember}
        </Label>
        <Button loading={busy} type="submit">
          {t.login.submit}
        </Button>
      </form>
      <Menu>
        <MenuTrigger
          render={
            <Button
              className="-ms-2.5 mt-4 self-start text-muted-foreground"
              size="sm"
              variant="ghost"
            />
          }
        >
          <LanguagesIcon aria-hidden="true" />
          {t.name}
        </MenuTrigger>
        <MenuPopup>
          <LanguageItems onChoose={onChooseLocale} />
        </MenuPopup>
      </Menu>
    </main>
  );
}
