import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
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
  await connection();
  const persistedProfiles = isProductDemoDatabase();
  return (
    <DemoWorkspace
      persistedProfiles={persistedProfiles}
      liveAi={persistedProfiles && isDemoLiveAiConfigured()}
    />
  );
}
