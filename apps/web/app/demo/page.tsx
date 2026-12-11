import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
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
  searchParams: Promise<{ view?: string | string[] }>;
};

export default function DemoPage({ searchParams }: DemoPageProps) {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <DemoEntry searchParams={searchParams} />
    </Suspense>
  );
}

async function DemoEntry({ searchParams }: DemoPageProps) {
  const hasSessionCookie = Boolean(getSessionCookie(await headers()));
  const persistedProfiles = isProductDemoDatabase();
  const rehearsalTools = isRehearsalDemoDatabase();
  if (persistedProfiles && !rehearsalTools) {
    const { view } = await searchParams;
    const views = Array.isArray(view) ? view : [view];
    if (
      views.some(
        (value) =>
          value === "lab" || value === "launch" || value === "analytics",
      )
    ) {
      notFound();
    }
    if (!hasSessionCookie && !views.includes("explore"))
      redirect("/login?entry=demo");
  }
  return (
    <DemoWorkspace
      hasSessionCookie={hasSessionCookie}
      persistedProfiles={persistedProfiles}
      rehearsalTools={rehearsalTools}
      liveAi={persistedProfiles && isDemoLiveAiConfigured()}
    />
  );
}
