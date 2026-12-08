import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicPageLoading } from "@/components/public-page-loading";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DemoPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <DemoWorkspace />
    </Suspense>
  );
}
