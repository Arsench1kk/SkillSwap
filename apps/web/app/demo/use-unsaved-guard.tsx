"use client";
import { useEffect, useRef } from "react";
import { useLanguage } from "@/src/i18n/provider";
import workspace from "./demo-workspace.module.css";
import styles from "./demo-profile-studio.module.css";

const copy = {
  en: {
    title: "Unsaved changes",
    stay: "Stay here",
    leave: "Leave without saving",
  },
  ru: {
    title: "Несохранённые изменения",
    stay: "Остаться",
    leave: "Выйти без сохранения",
  },
  kk: {
    title: "Сақталмаған өзгерістер",
    stay: "Осы жерде қалу",
    leave: "Сақтамай шығу",
  },
} as const;

export function UnsavedGuard({
  dirty,
  warning,
}: {
  dirty: boolean;
  warning: string;
}) {
  const { language } = useLanguage();
  const labels = copy[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLAnchorElement | null>(null);
  const bypass = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      if (bypass.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const navigate = (event: MouseEvent) => {
      if (
        bypass.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      )
        return;
      const current = new URL(window.location.href);
      const destination = new URL(anchor.href, current);
      if (
        current.pathname === destination.pathname &&
        current.search === destination.search &&
        current.origin === destination.origin
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      next.current = anchor;
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);
  return (
    <dialog
      ref={dialog}
      className={styles.cropDialog}
      aria-label={labels.title}
      onClose={() => {
        next.current = null;
      }}
    >
      <h2>{labels.title}</h2>
      <p>{warning}</p>
      <button
        type="button"
        className={workspace.primary}
        onClick={() => dialog.current?.close()}
      >
        {labels.stay}
      </button>{" "}
      <button
        type="button"
        className={workspace.secondary}
        onClick={() => {
          const anchor = next.current;
          bypass.current = true;
          dialog.current?.close();
          anchor?.click();
          window.setTimeout(() => {
            bypass.current = false;
          }, 500);
        }}
      >
        {labels.leave}
      </button>
    </dialog>
  );
}
