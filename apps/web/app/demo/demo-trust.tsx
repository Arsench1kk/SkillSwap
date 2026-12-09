"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import styles from "./demo-workspace.module.css";

const reasons = {
  misleading: "demoTrustMisleading",
  inappropriate: "demoTrustInappropriate",
  other: "demoTrustOther",
} as const;

type Review = {
  id: string;
  kind: "skill" | "report";
  subject: string;
  state: "pending" | "approved" | "dismissed";
  profileName: string;
};

export function DemoTrustForm({
  profileId,
  skills,
}: {
  profileId?: string;
  skills?: string[];
}) {
  const t = useTranslations();
  const [state, setState] = useState<"idle" | "pending" | "success" | "error">(
    "idle",
  );
  const [reviews, setReviews] = useState<Review[]>([]);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (profileId) return;
    const controller = new AbortController();
    void fetch("/api/demo/trust", { signal: controller.signal })
      .then(async (response) => {
        if (response.ok && !controller.signal.aborted)
          setReviews((await response.json()).reviews);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [profileId, version]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "pending") return;
    const subject = new FormData(event.currentTarget).get("subject");
    setState("pending");
    try {
      const response = await fetch("/api/demo/trust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          profileId
            ? { kind: "report", profileId, reason: subject }
            : { kind: "skill", skill: subject },
        ),
      });
      if (!response.ok) throw new Error();
      setState("success");
      setVersion((value) => value + 1);
    } catch {
      setState("error");
    }
  }

  return (
    <details className={styles.profileDetails}>
      <summary>{t(profileId ? "demoTrustReport" : "demoTrustRequest")}</summary>
      {!profileId && <p className={styles.subtle}>{t("demoTrustDemoHint")}</p>}
      <form onSubmit={(event) => void submit(event)}>
        <label className={fields.field}>
          {t(profileId ? "demoTrustReason" : "demoTrustSkill")}
          <select name="subject" required disabled={state === "pending"}>
            {profileId
              ? Object.entries(reasons).map(([code, key]) => (
                  <option key={code} value={code}>
                    {t(key)}
                  </option>
                ))
              : skills?.map((skill) => (
                  <option key={skill} value={skill}>
                    {skill}
                  </option>
                ))}
          </select>
        </label>
        <button
          type="submit"
          className={styles.secondary}
          disabled={state === "pending"}
        >
          {t(profileId ? "demoTrustReport" : "demoTrustRequest")}
        </button>
        {state === "success" && <p role="status">{t("demoTrustSent")}</p>}
        {state === "error" && <p role="alert">{t("demoTrustError")}</p>}
      </form>
      {!profileId && reviews.some(({ kind }) => kind === "skill") && (
        <ul className={styles.skillList}>
          {reviews
            .filter(({ kind }) => kind === "skill")
            .map((review) => (
              <li key={review.id}>
                {review.subject} ·{" "}
                {t(
                  review.state === "pending"
                    ? "demoTrustPending"
                    : review.state === "approved"
                      ? "demoTrustVerified"
                      : "demoTrustDeclined",
                )}
              </li>
            ))}
        </ul>
      )}
    </details>
  );
}

export function DemoTrustQueue() {
  const t = useTranslations();
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/demo/trust?queue=1", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        if (!controller.signal.aborted)
          setReviews((await response.json()).reviews);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  async function review(id: string, decision: "approved" | "dismissed") {
    if (pending) return;
    setPending(id);
    setError(false);
    try {
      const response = await fetch("/api/demo/trust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "review", id, decision }),
      });
      if (!response.ok) throw new Error();
      setReviews(
        (current) => current?.filter((entry) => entry.id !== id) ?? null,
      );
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <header className={styles.lead}>
        <h1>{t("demoTrustTitle")}</h1>
        <p>{t("demoTrustDemoHint")}</p>
      </header>
      {error && (
        <p role="alert">
          {t("demoTrustError")}{" "}
          <button
            className={styles.secondary}
            onClick={() => {
              setError(false);
              setAttempt((n) => n + 1);
            }}
            type="button"
          >
            {t("prototypeRetry")}
          </button>
        </p>
      )}
      {!reviews && !error && <p role="status">{t("loading")}</p>}
      {reviews?.length === 0 && <p role="status">{t("demoTrustEmpty")}</p>}
      {reviews?.map(({ id, kind, profileName, subject }) => (
        <section key={id} className={styles.panel}>
          <h2>{profileName}</h2>
          <p>
            {kind === "skill"
              ? subject
              : t(reasons[subject as keyof typeof reasons] ?? "demoTrustOther")}
          </p>
          <div className={styles.quickActions}>
            <button
              type="button"
              disabled={pending !== null}
              className={styles.primary}
              onClick={() => void review(id, "approved")}
            >
              {t("demoTrustApprove")}
            </button>
            <button
              type="button"
              disabled={pending !== null}
              className={styles.secondary}
              onClick={() => void review(id, "dismissed")}
            >
              {t("demoTrustDismiss")}
            </button>
          </div>
        </section>
      ))}
    </>
  );
}
