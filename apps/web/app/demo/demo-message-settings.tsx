"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { MessagePrivacy } from "@/src/contracts/demo-communications";
import { useLanguage } from "@/src/i18n/provider";
import styles from "./demo-workspace.module.css";
import fields from "./demo-activity.module.css";

const labels = {
  en: [
    "Message privacy",
    "Who can start a conversation",
    "All participants",
    "New contacts send a request",
    "Learning partners only",
    "Save preferences",
    "Preferences saved",
    "Could not update preferences",
    "Blocked participants",
    "Unblock",
  ],
  ru: [
    "Конфиденциальность сообщений",
    "Кто может начать переписку",
    "Все участники",
    "Новые собеседники отправляют запрос",
    "Только партнёры по обучению",
    "Сохранить настройки",
    "Настройки сохранены",
    "Не удалось обновить настройки",
    "Заблокированные участники",
    "Разблокировать",
  ],
  kk: [
    "Хабарлардың құпиялығы",
    "Кім әңгіме бастай алады",
    "Барлық қатысушы",
    "Жаңа қатысушылар сұрау жібереді",
    "Тек оқу серіктері",
    "Баптауларды сақтау",
    "Баптаулар сақталды",
    "Баптауларды өзгерту мүмкін болмады",
    "Бұғатталған қатысушылар",
    "Бұғаттан шығару",
  ],
};
type Preferences = {
  privacy: MessagePrivacy;
  blocked: { id: string; partner: string }[];
};
const endpoint = "/api/demo/message-preferences";
export function DemoMessageSettings() {
  const { language, translate: t } = useLanguage();
  const [
    title,
    label,
    everyone,
    requests,
    partners,
    save,
    success,
    error,
    blocks,
    unblock,
  ] = labels[language];
  const [data, setData] = useState<Preferences>();
  const [selected, setSelected] = useState<MessagePrivacy>();
  const [status, setStatus] = useState<"busy" | "saved" | "error">();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const value: Preferences = await response.json();
        if (!controller.signal.aborted) {
          setData(value);
          setSelected(value.privacy);
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }
    void read();
    return () => controller.abort();
  }, [attempt]);
  async function change(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setStatus("busy");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privacy: selected }),
      });
      if (!response.ok) throw Error();
      setData(await response.json());
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }
  async function restore(id: string) {
    setStatus("busy");
    try {
      const response = await fetch("/api/demo/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: id, action: "unblock" }),
      });
      if (!response.ok) throw Error();
      setData(
        (previous) =>
          previous && {
            ...previous,
            blocked: previous.blocked.filter((entry) => entry.id !== id),
          },
      );
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }
  return (
    <section className={fields.preferences} id="message-privacy">
      <h2>{title}</h2>
      {!data && status !== "error" && <p role="status">{t("loading")}</p>}
      {status === "error" && (
        <p role="alert">
          {error}{" "}
          {!data && (
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                setStatus(undefined);
                retry((value) => value + 1);
              }}
            >
              {t("prototypeRetry")}
            </button>
          )}
        </p>
      )}
      {data && (
        <form onSubmit={change} className={fields.form}>
          <fieldset className={fields.choices} disabled={status === "busy"}>
            <legend>{label}</legend>
            {(["everyone", "requests", "partners"] as const).map(
              (mode, index) => (
                <label key={mode}>
                  <input
                    type="radio"
                    name="message-privacy"
                    checked={selected === mode}
                    onChange={() => {
                      setSelected(mode);
                      setStatus(undefined);
                    }}
                  />
                  <span>{[everyone, requests, partners][index]}</span>
                </label>
              ),
            )}
          </fieldset>
          <div className={fields.actions}>
            <button
              type="submit"
              className={styles.primary}
              disabled={status === "busy" || selected === data.privacy}
            >
              {save}
            </button>
            {status === "saved" && <p role="status">{success}</p>}
          </div>
        </form>
      )}
      {data && data.blocked.length > 0 && (
        <>
          <h3>{blocks}</h3>
          <ul className={fields.blocked}>
            {data.blocked.map((entry) => (
              <li key={entry.id}>
                <span>{entry.partner}</span>
                <button
                  className={styles.secondary}
                  type="button"
                  disabled={status === "busy"}
                  onClick={() => void restore(entry.id)}
                >
                  {unblock}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
