import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PublicPageLoading } from "@/components/public-page-loading";
import { isProductDemoDatabase } from "@/src/services/demo/environment";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DemoPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <DemoEntry />
    </Suspense>
  );
}

async function DemoEntry() {
  await connection();
  return <DemoWorkspace persistedProfiles={isProductDemoDatabase()} />;
}
