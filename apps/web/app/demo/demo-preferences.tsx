"use client";
import {
  createContext,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Locale } from "@/src/i18n/config";
import { studioCopy } from "./profile-studio-copy";
import { useLanguage } from "@/src/i18n/provider";
import styles from "./demo-activity.module.css";

const sharedEvent = "skillswap:workspace-preferences";
const PreferenceAccount = createContext("guest");
export function DemoPreferenceProvider({
  account,
  children,
}: {
  account?: string;
  children: ReactNode;
}) {
  return (
    <PreferenceAccount.Provider value={account ?? "guest"}>
      {children}
    </PreferenceAccount.Provider>
  );
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(sharedEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(sharedEvent, callback);
  };
}
type Options = { motion?: boolean; context?: boolean; reply?: Locale };
export function useDemoPreferences() {
  const account = useContext(PreferenceAccount);
  const key = "skillswap:workspace-preferences:" + account;
  const json = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? "{}";
      } catch {
        return "{}";
      }
    },
    () => "{}",
  );
  let settings: Options;
  try {
    settings = JSON.parse(json) ?? {};
  } catch {
    settings = {};
  }
  function update(options: Options) {
    try {
      localStorage.setItem(key, JSON.stringify({ ...settings, ...options }));
      window.dispatchEvent(new Event(sharedEvent));
    } catch {}
  }
  return { settings, update, account };
}
export function PreferenceFields({
  section,
}: {
  section: "appearance" | "companion";
}) {
  const { language } = useLanguage();
  const copy = studioCopy[language];
  const { settings, update, account } = useDemoPreferences();
  const sidebar = "skillswap:pearl-sidebar:" + account;
  const layout = useSyncExternalStore(
    (callback) => {
      window.addEventListener("skillswap:pearl-sidebar", callback);
      window.addEventListener("storage", callback);
      return () => {
        window.removeEventListener("skillswap:pearl-sidebar", callback);
        window.removeEventListener("storage", callback);
      };
    },
    () => {
      try {
        return localStorage.getItem(sidebar) ?? "expanded";
      } catch {
        return "expanded";
      }
    },
    () => "expanded",
  );
  const options = {
    en: ["Expanded", "Compact", "Hidden"],
    ru: ["Раскрыта", "Компактная", "Скрыта"],
    kk: ["Ашық", "Ықшам", "Жасырын"],
  }[language];
  return (
    <section className={styles.preferences}>
      <h2>{section === "appearance" ? copy.appearance : copy.ai}</h2>
      {section === "appearance" ? (
        <>
          <label>
            {copy.layout}
            <select
              value={layout}
              onChange={(event) => {
                try {
                  localStorage.setItem(sidebar, event.currentTarget.value);
                  window.dispatchEvent(new Event("skillswap:pearl-sidebar"));
                } catch {}
              }}
            >
              {["expanded", "compact", "hidden"].map((mode, index) => (
                <option key={mode} value={mode}>
                  {options[index]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.motion ?? false}
              onChange={(event) =>
                update({ motion: event.currentTarget.checked })
              }
            />
            {copy.motion}
          </label>
        </>
      ) : (
        <>
          <label>
            <input
              type="checkbox"
              checked={settings.context ?? true}
              onChange={(event) =>
                update({ context: event.currentTarget.checked })
              }
            />
            {copy.context}
          </label>
          <label>
            {copy.response}
            <select
              value={settings.reply ?? language}
              onChange={(event) =>
                update({ reply: event.currentTarget.value as Locale })
              }
            >
              <option value="en">English</option>
              <option value="ru">Русский</option>
              <option value="kk">Қазақша</option>
            </select>
          </label>
        </>
      )}
    </section>
  );
}
