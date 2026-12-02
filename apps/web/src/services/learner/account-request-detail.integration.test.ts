import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../../../app/api/account/requests/[id]/route";
import { db, pool } from "@/db/client";
import { authUsers, learnerRequests } from "@/db/schema";
import { ensureAccountParticipant } from "@/domain/account-participants";
import { withdrawParticipantConsent } from "@/domain/participants";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

describe.skipIf(!process.env.DATABASE_URL)(
  "account learner request detail",
  () => {
    afterAll(() => pool.end());

    it("reads and changes only the authenticated learner's own request", async () => {
      async function account() {
        const id = randomUUID();
        await db
          .insert(authUsers)
          .values({ id, email: `${id}@example.test`, name: "Learner" });
        const role = await ensureAccountParticipant(db, {
          authUserId: id,
          role: "learner",
          consentGivenAt: new Date(),
        });
        return { id, participantId: role.participantId };
      }
      const learner = await account();
      const stranger = await account();
      const [stored] = await db
        .insert(learnerRequests)
        .values({
          participantId: learner.participantId,
          taskCategory: "STEM",
          taskDescription: "Fix the chart",
          triedAlready: "Checked its source",
          status: "eligible",
          deadlineAt: new Date(Date.now() + 86_400_000),
          preferredWindows: [],
        })
        .returning({ id: learnerRequests.id });
      const endpoint = `http://localhost/api/account/requests/${stored.id}`;
      const context = { params: Promise.resolve({ id: stored.id }) };
      const get = () => GET(new Request(endpoint), context);
      const cancel = () =>
        POST(
          new Request(endpoint, {
            method: "POST",
            body: JSON.stringify({ action: "cancel" }),
          }),
          context,
        );
      const signIn = (id: string, activeRole = "learner") =>
        getSession.mockResolvedValue({ user: { id, activeRole } });

      expect((await get()).status).toBe(401);
      signIn(stranger.id);
      expect((await get()).status).toBe(404);
      expect((await cancel()).status).toBe(404);
      signIn(learner.id, "mentor");
      expect((await get()).status).toBe(403);
      signIn(learner.id);
      const detail = await get();
      expect(detail.headers.get("cache-control")).toBe("private, no-store");
      const { page } = await detail.json();
      expect(page).toMatchObject({ state: "waiting", task: "Fix the chart" });
      expect(page).not.toHaveProperty("token");
      expect((await cancel()).status).toBe(200);
      await expect((await get()).json()).resolves.toMatchObject({
        page: { state: "cancelled" },
      });
      await withdrawParticipantConsent(db, learner.participantId);
      expect((await get()).status).toBe(403);
      expect((await cancel()).status).toBe(403);
    });
  },
);
