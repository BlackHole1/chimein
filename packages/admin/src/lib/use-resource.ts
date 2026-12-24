import { useCallback, useEffect, useRef, useState } from "react";

export interface Resource<T> {
  /** The last answer. It stays while a newer one is on its way. */
  data: T | null;
  error: Error | null;
  loading: boolean;
  reload: () => Promise<void>;
}

interface Settled<T> {
  /** The function this answer came from. A different one means a new answer is due. */
  load: (() => Promise<T>) | null;
  data: T | null;
  error: Error | null;
}

/**
 * Loads once per `load` function, so wrap it in useCallback, and again when the reader comes
 * back to the tab.
 */
export function useResource<T>(load: () => Promise<T>): Resource<T> {
  const [settled, setSettled] = useState<Settled<T>>({ load: null, data: null, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const turn = useRef(0);

  const run = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    let data: T | null = null;
    let error: Error | null = null;
    try {
      data = await load();
    } catch (error_) {
      error = error_ as Error;
    }
    // An answer that was overtaken by a later request is dropped.
    if (mine === turn.current) {
      setSettled((before) => ({ load, data: error ? before.data : data, error }));
      setRefreshing(false);
    }
  }, [load]);

  const reload = useCallback(async () => {
    setRefreshing(true);
    await run();
  }, [run]);

  useEffect(() => {
    void run();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      turn.current += 1;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [run, reload]);

  return {
    data: settled.data,
    error: settled.error,
    loading: refreshing || settled.load !== load,
    reload,
  };
}
