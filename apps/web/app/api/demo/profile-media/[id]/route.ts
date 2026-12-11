import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/src/db/client";
import { demoProfiles } from "@/src/db/demo-schema";
import { requireAccountSession } from "@/src/lib/account-session";
import { isProductDemoDatabase } from "@/src/services/demo/environment";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const miss = () => new Response(null, { status: 404 });
  if (!isProductDemoDatabase()) return miss();
  const id = z.uuid().safeParse((await params).id);
  const kind = z
    .enum(["avatar", "banner"])
    .safeParse(new URL(request.url).searchParams.get("kind"));
  if (!id.success || !kind.success) return miss();
  const [profile] = await db
    .select()
    .from(demoProfiles)
    .where(eq(demoProfiles.id, id.data));
  if (!profile) return miss();
  if (!profile.visible) {
    const auth = await requireAccountSession(request.headers).catch(() => null);
    if (!auth || auth.authUserId !== profile.accountId) return miss();
  }
  const value =
    kind.data === "avatar"
      ? profile.details.avatarImage
      : profile.details.bannerImage;
  if (!value) return miss();
  const bytes = Buffer.from(value.split(",")[1], "base64");
  if (
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes.at(-2) !== 255 ||
    bytes.at(-1) !== 217
  )
    return miss();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
