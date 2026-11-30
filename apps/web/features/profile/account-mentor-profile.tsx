"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  mentorCities,
  type OwnedMentorProfile,
} from "@/contracts/mentor-profile";
import type { MessageKey } from "@/messages/en";
import { useTranslations } from "@/src/i18n/provider";
import styles from "@/app/prototype/prototype.module.css";
import profileStyles from "./prototype-profile.module.css";

const endpoint = "/api/account/mentor-profile";
const cityLabels = {
  almaty: "prototypeAlmaty",
  astana: "prototypeAstana",
} as const;

export function AccountMentorProfile() {
  const t = useTranslations();
  const [profile, setProfile] = useState<OwnedMentorProfile | null>();
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          profile: OwnedMentorProfile | null;
        };
        if (!controller.signal.aborted) setProfile(data.profile);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  async function change(
    input:
      | { action: "publish" | "hide" }
      | {
          action: "save";
          displayName: string;
          city: string;
          experience: string;
        },
  ) {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await response.json()) as {
        profile?: OwnedMentorProfile;
        error?: string;
      };
      if (!response.ok || !data.profile) {
        setError(
          data.error === "invalid_profile"
            ? "mentorProfileInvalid"
            : data.error === "profile_restricted"
              ? "mentorProfileRestricted"
              : data.error === "profile_not_ready"
                ? "mentorProfileRequirements"
                : "mentorProfileSaveFailed",
        );
        return;
      }
      setProfile(data.profile);
      setEditing(false);
      setSaved(true);
    } catch {
      setError("mentorProfileSaveFailed");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void change({
      action: "save",
      displayName: String(form.get("displayName") ?? ""),
      city: String(form.get("city") ?? ""),
      experience: String(form.get("experience") ?? ""),
    });
  }

  if (loadError)
    return (
      <section className={profileStyles.profileView}>
        <p role="alert">{t("mentorProfileLoadFailed")}</p>
        <button
          className={styles.secondaryButton}
          onClick={() => {
            setLoadError(false);
            setRetry((attempt) => attempt + 1);
          }}
        >
          {t("prototypeRetry")}
        </button>
      </section>
    );
  if (profile === undefined)
    return <p role="status">{t("mentorProfileLoading")}</p>;
  if (profile === null)
    return (
      <section className={profileStyles.profileView}>
        <h1>{t("prototypeNavProfile")}</h1>
        <p>{t("mentorJoinIntro")}</p>
        <Link className={styles.primaryButton} href="/mentor/join">
          {t("mentorJoinTitle")}
        </Link>
      </section>
    );

  const published = profile.publication === "published";
  return (
    <section className={profileStyles.profileView}>
      <h1>{t("prototypeNavProfile")}</h1>
      {editing ? (
        <form
          className={profileStyles.profileForm}
          onSubmit={save}
          aria-busy={busy}
        >
          <label className={styles.fieldLabel}>
            {t("mentorDisplayName")}
            <input
              name="displayName"
              defaultValue={profile.displayName ?? ""}
              maxLength={60}
              required
              disabled={busy}
            />
          </label>
          <label className={styles.fieldLabel}>
            {t("mentorProfileCity")}
            <select
              name="city"
              defaultValue={profile.city ?? ""}
              required
              disabled={busy}
            >
              <option value="" disabled>
                {t("mentorProfileCitySelect")}
              </option>
              {mentorCities.map((city) => (
                <option key={city} value={city}>
                  {t(cityLabels[city])}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.fieldLabel}>
            {t("prototypeAbout")}
            <textarea
              name="experience"
              defaultValue={profile.experience ?? ""}
              maxLength={280}
              rows={3}
              disabled={busy}
            />
          </label>
          <div className={styles.formActions}>
            <button
              className={styles.secondaryButton}
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
            >
              {t("prototypeCancel")}
            </button>
            <button
              className={styles.primaryButton}
              type="submit"
              disabled={busy}
            >
              {t("prototypeSave")}
            </button>
          </div>
        </form>
      ) : (
        <section className={profileStyles.profileSection}>
          <h2>{profile.displayName || t("prototypeProfileAddDetails")}</h2>
          {profile.city && <p>{t(cityLabels[profile.city])}</p>}
          {profile.experience && <p>{profile.experience}</p>}
          <button
            className={styles.secondaryButton}
            disabled={busy}
            onClick={() => {
              setEditing(true);
              setError(null);
              setSaved(false);
            }}
          >
            {t("profileEditAction")}
          </button>
        </section>
      )}
      {error && <p role="alert">{t(error)}</p>}
      {saved && <p role="status">{t("prototypeSaved")}</p>}
      <section className={profileStyles.profileSection}>
        <h2>{t("mentorProfileVerifiedSkills")}</h2>
        {profile.skills.length === 0 ? (
          <p>{t("mentorProfileNoVerifiedSkills")}</p>
        ) : (
          <ul className={profileStyles.profileSkillList}>
            {profile.skills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        )}
      </section>
      <section className={profileStyles.profileSection} aria-busy={busy}>
        <h2>{t("mentorProfileVisibility")}</h2>
        <p>
          {t(
            profile.publication === "restricted"
              ? "mentorProfileRestricted"
              : published
                ? "mentorProfilePublished"
                : "mentorProfileHidden",
          )}
        </p>
        {profile.publication === "hidden" && !profile.canPublish && (
          <p>{t("mentorProfileRequirements")}</p>
        )}
        <div className={styles.formActions}>
          {published && (
            <Link
              className={styles.secondaryButton}
              href={`/mentor/profile/${profile.publicId}`}
              prefetch={false}
            >
              {t("mentorProfileOpenPublic")}
            </Link>
          )}
          {(published || profile.canPublish) && (
            <button
              className={
                published ? styles.secondaryButton : styles.primaryButton
              }
              disabled={busy || editing}
              onClick={() =>
                void change({ action: published ? "hide" : "publish" })
              }
            >
              {t(published ? "mentorProfileHide" : "mentorProfilePublish")}
            </button>
          )}
        </div>
      </section>
    </section>
  );
}
