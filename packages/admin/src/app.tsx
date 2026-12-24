import type { ChimeinConfig } from "@chimein-js/core";
import { useCallback, useEffect, useRef, useState } from "react";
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

  /**
   * Signing in, signing out and checking the saved token each begin a turn. What still comes in
   * from an earlier one, such as the refusal of a token that was replaced since, is ignored.
   */
  const turn = useRef(0);

  const signOut = useCallback((expired: boolean) => {
    turn.current += 1;
    clearToken();
    setSession({ state: "signed-out", expired });
  }, []);

  /** Opens a session and shows how that went, unless something else happened meanwhile. */
  const enter = useCallback(
    async (
      opening: (onExpired: () => void) => Promise<Session>,
      onEntered: (next: Session) => void,
    ) => {
      turn.current += 1;
      const mine = turn.current;
      const next = await opening(() => {
        if (mine === turn.current) {
          signOut(true);
        }
      });
      if (mine === turn.current) {
        onEntered(next);
        setSession(next);
      }
    },
    [signOut],
  );

  const resumeSaved = useCallback(async () => {
    await enter(resume, (next) => {
      if (next.state === "signed-out") {
        clearToken();
      }
    });
  }, [enter]);

  useEffect(() => {
    void resumeSaved();
  }, [resumeSaved]);

  useEffect(() => {
    document.documentElement.lang = t.locale;
  }, [t]);

  const signIn = async (token: string, remember: boolean) => {
    await enter(
      async (onExpired) => open(token, onExpired),
      () => saveToken(token, remember),
    );
  };
  const retry = () => {
    setSession({ state: "checking" });
    void resumeSaved();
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
        <Header onChooseLocale={chooseLocale} onSignOut={() => signOut(false)} view={route.view} />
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
