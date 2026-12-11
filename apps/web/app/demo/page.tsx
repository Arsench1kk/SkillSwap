import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { requireAccountSession } from "@/src/lib/account-session";
import { AccountAccessError } from "@/src/domain/account-participants";
import { isDemoAdmin } from "@/src/services/demo/exchanges";
import { PublicPageLoading } from "@/components/public-page-loading";
import {
  isProductDemoDatabase,
  isRehearsalDemoDatabase,
} from "@/src/services/demo/environment";
import { isDemoLiveAiConfigured } from "@/src/services/demo/ai-mode";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { viewportFit: "cover" };

type DemoPageProps = {
  searchParams: Promise<{
    view?: string | string[];
    section?: string;
    workspace?: string;
  }>;
};

export default function DemoPage({ searchParams }: DemoPageProps) {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <DemoEntry searchParams={searchParams} />
    </Suspense>
  );
}

async function DemoEntry({ searchParams }: DemoPageProps) {
  const requestHeaders = await headers();
  const hasSessionCookie = Boolean(getSessionCookie(requestHeaders));
  const persistedProfiles = isProductDemoDatabase();
  const rehearsalTools = isRehearsalDemoDatabase();
  let reviewerAccountId: string | undefined;
  if (persistedProfiles) {
    const { view, section, workspace } = await searchParams;
    const views = Array.isArray(view) ? view : [view];
    if (
      !rehearsalTools &&
      views.some(
        (value) =>
          value === "lab" || value === "launch" || value === "analytics",
      )
    ) {
      notFound();
    }
    const languageSettings =
      views.includes("settings") && section === "language";
    const reviewerRoute =
      (languageSettings && workspace === "reviewer") ||
      views.some(
        (value) =>
          value === "trust" || value === "disputes" || value === "analytics",
      );
    if (reviewerRoute) {
      const session = await requireAccountSession(requestHeaders).catch(
        (error: unknown) => {
          if (error instanceof AccountAccessError) return null;
          throw error;
        },
      );
      if (!session) redirect("/login?entry=demo");
      if (!(await isDemoAdmin(session.authUserId))) notFound();
      reviewerAccountId = session.authUserId;
    } else if (
      !rehearsalTools &&
      !hasSessionCookie &&
      !languageSettings &&
      !views.includes("explore")
    ) {
      redirect("/login?entry=demo");
    }
  }
  return (
    <DemoWorkspace
      hasSessionCookie={hasSessionCookie}
      persistedProfiles={persistedProfiles}
      rehearsalTools={rehearsalTools}
      reviewerAccountId={reviewerAccountId}
      liveAi={persistedProfiles && isDemoLiveAiConfigured()}
    />
  );
}
