import type { Metadata } from "next";
import { t } from "@/messages/en";
import { LanguageProvider } from "@/src/i18n/provider";
import "./source-sans-3.css";
import "./globals.css";

export const metadata: Metadata = {
  title: t("brand"),
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
