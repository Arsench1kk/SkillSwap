import { getServerTranslator } from "@/src/i18n/server";
import { landingDocument } from "./landing/document";

export async function GET() {
  const { locale, t } = await getServerTranslator();
  return new Response(await landingDocument(locale, t), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Language": locale,
    },
  });
}
