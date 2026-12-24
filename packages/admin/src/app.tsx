import type { ChimeinConfig } from "@chimein-js/core";
import { useCallback, useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { ToastProvider } from "@/components/ui/toast";
import { Header } from "./components/header.tsx";
import { LoadError } from "./components/load-error.tsx";
import { DictContext, dicts, pickDict } from "./i18n/index.ts";
import { ApiError, createApi } from "./lib/api.ts";
import type { Api } from "./lib/api.ts";
import { parseRoute, useHash } from "./lib/route.ts";
import { clearToken, readLocale, readToken, saveLocale, saveToken } from "./lib/storage.ts";
import { Comments } from "./pages/comments.tsx";
import { Login } from "./pages/login.tsx";
import { Reports } from "./pages/reports.tsx";

type Session =
  | { state: "checking" }
  /** `expired`: a token that used to work was refused. */
  | { state: "signed-out"; expired: boolean }
  /** The saved token could not be checked, which says nothing about the token. */
  | { state: "failed"; error: Error }
  | { state: "signed-in"; api: Api; config: ChimeinConfig };

/** Rejects when the token does not work. */
async function open(token: string, onExpired: () => void): Promise<Session> {
  // Checked by a client of its own: a token that never worked has not expired.
  const config = await createApi(token).config();
  return { state: "signed-in", api: createApi(token, onExpired), config };
}

/** Signs in with the saved token, if there is one. */
async function resume(onExpired: () => void): Promise<Session> {
  const token = readToken();
  if (token === null) {
    return { state: "signed-out", expired: false };
  }
  try {
    return await open(token, onExpired);
  } catch (error) {
    if (error instanceof ApiError && error.kind === "wrong_token") {
      clearToken();
      return { state: "signed-out", expired: true };
    }
    return { state: "failed", error: error as Error };
  }
}

export function App() {
  const [t, setDict] = useState(() => pickDict([readLocale(), ...navigator.languages]));
  const [session, setSession] = useState<Session>(() =>
    readToken() === null ? { state: "signed-out", expired: false } : { state: "checking" },
  );
  const hash = useHash();

  const expire = useCallback(() => {
    clearToken();
    setSession({ state: "signed-out", expired: true });
  }, []);

  useEffect(() => {
    void resume(expire).then(setSession);
  }, [expire]);

  useEffect(() => {
    document.documentElement.lang = t.locale;
  }, [t]);

  const signIn = async (token: string, remember: boolean) => {
    const opened = await open(token, expire);
    saveToken(token, remember);
    setSession(opened);
  };
  const retry = () => {
    setSession({ state: "checking" });
    void resume(expire).then(setSession);
  };
  const signOut = () => {
    clearToken();
    setSession({ state: "signed-out", expired: false });
  };
  const chooseLocale = (locale: string) => {
    saveLocale(locale);
    setDict(dicts.find((dict) => dict.locale === locale) ?? t);
  };

  const page = () => {
    if (session.state === "checking") {
      return (
        <main className="grid min-h-dvh place-items-center">
          <Spinner aria-label={t.loading} className="size-5 text-muted-foreground" />
        </main>
      );
    }
    if (session.state === "failed") {
      return (
        <main className="mx-auto max-w-md px-4 pt-[18vh]">
          <LoadError error={session.error} onRetry={retry} />
        </main>
      );
    }
    if (session.state === "signed-out") {
      return <Login expired={session.expired} onChooseLocale={chooseLocale} onSignIn={signIn} />;
    }
    const { api, config } = session;
    // Without premoderation nothing waits in the queue, so the list opens on what is public.
    const route = parseRoute(hash, config.premoderation ? "pending" : "approved");
    return (
      <>
        <Header onChooseLocale={chooseLocale} onSignOut={signOut} view={route.view} />
        {route.view === "comments" ? (
          <Comments api={api} config={config} filter={route} />
        ) : (
          <Reports api={api} days={route.days} />
        )}
      </>
    );
  };

  return (
    <DictContext value={t}>
      <ToastProvider>{page()}</ToastProvider>
    </DictContext>
  );
}
