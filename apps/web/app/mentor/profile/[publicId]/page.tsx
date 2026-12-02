import { messages } from "@/messages/en";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { PublicPageLoading } from "@/components/public-page-loading";
import { db } from "@/db/client";
import { PublishedProfileRequestLink } from "@/features/profile/published-profile-request-link";
import { getServerTranslator } from "@/src/i18n/server";
import { getPublishedMentorProfile } from "@/services/profile/published-mentor-profiles";

export const metadata = {
  title: messages.mentorProfileVisibility,
  robots: { index: false },
};

export default function Page({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <PublicMentorProfile params={params} />
    </Suspense>
  );
}

async function PublicMentorProfile({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  await connection();
  const { t } = await getServerTranslator();
  const id = z.uuid().safeParse((await params).publicId);
  if (!id.success) notFound();
  const profile = await getPublishedMentorProfile(db, id.data);
  if (!profile) notFound();

  return (
    <main className="public-page">
      <div className="public-content">
        <Link href="/" className="public-brand">
          {t("brand")}
        </Link>
        <article className="public-panel">
          <h1 className="public-title">{profile.displayName}</h1>
          <p className="public-copy">
            {profile.city === "almaty"
              ? t("prototypeAlmaty")
              : t("prototypeAstana")}
          </p>
          {profile.experience && (
            <p className="public-copy">{profile.experience}</p>
          )}
          <section
            className="status-details"
            aria-labelledby="public-profile-skills"
          >
            <h2 id="public-profile-skills" className="public-section-title">
              {t("mentorProfileVerifiedSkills")}
            </h2>
            <ul>
              {profile.skills.map((skill) => (
                <li key={skill}>{skill}</li>
              ))}
            </ul>
          </section>
          <PublishedProfileRequestLink publicId={profile.publicId} />
        </article>
      </div>
    </main>
  );
}
