import { useCallback, useEffect, useRef, useState } from "react";

export interface Resource<T> {
  /** The last answer. It stays while a newer one is on its way. */
  data: T | null;
  /** `data` is what an earlier `load` found, shown until the current one has an answer. */
  stale: boolean;
  error: Error | null;
  loading: boolean;
  /** Always runs the current `load`, also when it is called from an earlier render. */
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
  /** Null once the component is gone, when there is nothing left to load for. */
  const current = useRef<(() => Promise<T>) | null>(null);

  const run = useCallback(async () => {
    const source = current.current;
    if (source === null) {
      return;
    }
    turn.current += 1;
    const mine = turn.current;
    let data: T | null = null;
    let error: Error | null = null;
    try {
      data = await source();
    } catch (error_) {
      error = error_ as Error;
    }
    // An answer that was overtaken by a later request is dropped.
    if (mine === turn.current) {
      setSettled((before) => ({
        load: source,
        // After a failure the last answer still helps, unless it answered something else.
        data: error && before.load === source ? before.data : data,
        error,
      }));
      setRefreshing(false);
    }
  }, []);

  const reload = useCallback(async () => {
    setRefreshing(true);
    await run();
  }, [run]);

  useEffect(() => {
    current.current = load;
    void run();
    return () => {
      current.current = null;
      turn.current += 1;
    };
  }, [load, run]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const outdated = settled.load !== load;
  return {
    data: settled.data,
    stale: outdated && settled.data !== null,
    error: settled.error,
    loading: refreshing || outdated,
    reload,
  };
}
