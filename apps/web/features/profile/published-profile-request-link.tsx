"use client";

import Link from "next/link";
import { authClient } from "@/src/lib/auth-client";
import { useTranslations } from "@/src/i18n/provider";

export function PublishedProfileRequestLink({
  publicId,
}: {
  publicId: string;
}) {
  const { data } = authClient.useSession();
  const t = useTranslations();

  if (data?.user?.activeRole !== "learner") return null;
  return (
    <Link
      className="public-button"
      href={`/prototype?mentor=${encodeURIComponent(publicId)}`}
    >
      {t("prototypeDescribeTask")}
    </Link>
  );
}
