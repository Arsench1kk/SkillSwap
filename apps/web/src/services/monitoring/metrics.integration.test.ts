import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { pool } from "@/src/db/client";
import {
  collectProductSamples,
  renderPrometheus,
  type Sample,
} from "./metrics";

const value = (
  samples: Sample[],
  name: string,
  labels: Record<string, string>,
) =>
  samples
    .find((sample) => sample.name === name)
    ?.values.find((entry) =>
      Object.entries(labels).every(
        ([key, label]) => entry.labels?.[key] === label,
      ),
    )?.value;

describe.skipIf(!process.env.DATABASE_URL)(
  "product metrics in PostgreSQL",
  () => {
    const marker = randomUUID().slice(0, 8);
    const users: string[] = [];

    async function account(name: string, verified = true) {
      const id = `metrics-${name}-${marker}`;
      users.push(id);
      await pool.query(
        `INSERT INTO "user" (id, name, email, email_verified)
         VALUES ($1, $2, $3, $4)`,
        [id, "Synthetic Metrics", `${id}@example.test`, verified],
      );
      return id;
    }

    async function profile(accountId: string, synthetic = false) {
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO demo_profiles (account_id, details, synthetic, visible)
         VALUES ($1, '{}'::jsonb, $2, true) RETURNING id`,
        [accountId, synthetic],
      );
      return rows[0].id;
    }

    async function event(profileId: string, name: string, daysAgo = 0) {
      await pool.query(
        `INSERT INTO demo_events (event_name, actor_profile_id, properties, dataset, occurred_at)
         VALUES ($1, $2, '{}'::jsonb, 'observed_demo', now() - make_interval(days => $3))`,
        [name, profileId, daysAgo],
      );
    }

    afterAll(async () => {
      // demo_events is append-only; events of deleted profiles join nothing.
      await pool.query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [
        users,
      ]);
      await pool.end();
    });

    it("counts only real accounts and exports no identifiers", async () => {
      const before = await collectProductSamples(pool, []);
      const base = (name: string, labels: Record<string, string>) =>
        value(before, name, labels) ?? 0;

      const today = await account("today");
      const lastWeek = await account("week");
      const team = await account("team");
      const reviewer = await account("reviewer");
      const fixture = await account("fixture");
      await account("unverified", false);

      await event(await profile(today), "offer_sent");
      await event(await profile(lastWeek), "offer_sent", 5);
      await event(await profile(team), "offer_sent");
      await pool.query(`INSERT INTO demo_admins (account_id) VALUES ($1)`, [
        reviewer,
      ]);
      await event(await profile(reviewer), "offer_sent");
      await event(await profile(fixture, true), "offer_sent");

      const samples = await collectProductSamples(pool, [team]);
      const delta = (name: string, labels: Record<string, string>) =>
        (value(samples, name, labels) ?? 0) - base(name, labels);

      expect(delta("skillswap_accounts", { verified: "true" })).toBe(2);
      expect(delta("skillswap_accounts", { verified: "false" })).toBe(1);
      expect(delta("skillswap_active_accounts", { window: "1d" })).toBe(1);
      expect(delta("skillswap_active_accounts", { window: "7d" })).toBe(2);
      expect(delta("skillswap_active_accounts", { window: "30d" })).toBe(2);
      expect(
        delta("skillswap_product_events_total", { event: "offer_sent" }),
      ).toBe(2);
      expect(
        delta("skillswap_product_events_last_day", { event: "offer_sent" }),
      ).toBe(1);
      expect(delta("skillswap_profiles", { state: "visible" })).toBe(2);

      const text = renderPrometheus(samples);
      expect(text).not.toContain(marker);
      expect(text).not.toContain("@");
    });
  },
);
