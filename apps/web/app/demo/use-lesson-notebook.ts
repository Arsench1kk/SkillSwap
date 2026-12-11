"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LessonNotebook,
  LessonReference,
} from "@/src/contracts/learning-workspace";

type NotebookPatch =
  | Pick<LessonNotebook, "notes">
  | Pick<LessonNotebook, "resources">
  | Pick<LessonNotebook, "stages">;

export function useLessonNotebook(
  reference: LessonReference,
  enabled: boolean,
) {
  const { exchange, lesson } = reference;
  const [notebook, setNotebook] = useState<LessonNotebook>();
  const [working, setWorking] = useState(false);
  const [state, setState] = useState<
    "loading" | "ready" | "loadFailed" | "saved" | "saveFailed" | "conflict"
  >("loading");
  const [attempt, setAttempt] = useState(0);
  const saving = useRef(false);
  const saveRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const path = new URLSearchParams({ view: "notebook", exchange, lesson });
    void fetch(`/api/demo/study?${path}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json() as Promise<LessonNotebook>;
      })
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setNotebook(loaded);
        setState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("loadFailed");
      });
    return () => controller.abort();
  }, [attempt, enabled, exchange, lesson]);

  useEffect(() => () => saveRequest.current?.abort(), []);

  const retry = useCallback(() => {
    setState("loading");
    setAttempt((value) => value + 1);
  }, []);

  const save = useCallback(
    async (patch: NotebookPatch) => {
      if (!notebook || saving.current) return false;
      const controller = new AbortController();
      saveRequest.current = controller;
      saving.current = true;
      setWorking(true);
      try {
        const response = await fetch("/api/demo/study", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            action: "notebook",
            exchange,
            lesson,
            revision: notebook.revision,
            patch,
          }),
        });
        if (response.status === 409) {
          setNotebook((await response.json()) as LessonNotebook);
          setState("conflict");
          return false;
        }
        if (!response.ok) throw Error();
        setNotebook((await response.json()) as LessonNotebook);
        setState("saved");
        return true;
      } catch {
        if (!controller.signal.aborted) setState("saveFailed");
        return false;
      } finally {
        saving.current = false;
        saveRequest.current = null;
        if (!controller.signal.aborted) setWorking(false);
      }
    },
    [exchange, lesson, notebook],
  );

  return { notebook, state, working, save, retry };
}

export type LessonNotebookState = ReturnType<typeof useLessonNotebook>;
