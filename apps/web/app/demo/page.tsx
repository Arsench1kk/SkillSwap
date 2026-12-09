import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { PublicPageLoading } from "@/components/public-page-loading";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { isDemoLiveAiConfigured } from "@/src/services/demo/ai-mode";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { viewportFit: "cover" };

export default function DemoPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <DemoEntry />
    </Suspense>
  );
}

async function DemoEntry() {
  const hasSessionCookie = Boolean(getSessionCookie(await headers()));
  const persistedProfiles = isProductDemoDatabase();
  return (
    <DemoWorkspace
      hasSessionCookie={hasSessionCookie}
      persistedProfiles={persistedProfiles}
      liveAi={persistedProfiles && isDemoLiveAiConfigured()}
    />
  );
}
