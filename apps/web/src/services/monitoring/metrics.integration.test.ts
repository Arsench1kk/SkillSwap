import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { pool } from "@/src/db/client";
import { collectProductSamples, renderPrometheus } from "./metrics";
import { readProductSnapshot } from "./product-analytics";

describe.skipIf(!process.env.DATABASE_URL)(
  "product metrics in PostgreSQL",
  () => {
    const asOf = new Date("2026-12-13T07:00:00Z");
    const since = new Date("2026-10-01T00:00:00Z");
    const users: string[] = [];
    const agreements: string[] = [];
    const emailMarker = randomUUID();

    async function account(verified = true, id = randomUUID()) {
      await pool.query(
        `INSERT INTO "user" (id, name, email, email_verified, created_at)
       VALUES ($1, 'Synthetic Metrics', $2, $3, '2026-10-01T00:00:00Z')`,
        [id, id + "-" + emailMarker + "@example.test", verified],
      );
      users.push(id);
      return id;
    }

    async function profile(
      owner: string,
      synthetic = false,
      id = randomUUID(),
    ) {
      await pool.query(
        `INSERT INTO demo_profiles (id, account_id, details, synthetic, visible)
       VALUES ($1, $2, '{}'::jsonb, $3, true)`,
        [id, owner, synthetic],
      );
      return id;
    }

    async function wallet(owner: string) {
      const { rows } = await pool.query<{ id: string }>(
        "INSERT INTO demo_wallets (owner_id, available, reserved) VALUES ($1, 0, 0) RETURNING id",
        [owner],
      );
      return rows[0].id;
    }

    async function deal(initiator: string, partner: string) {
      const id = randomUUID();
      const lesson = randomUUID();
      await pool.query(
        `INSERT INTO demo_agreements
       (id, initiator_id, partner_id, initiator_name, partner_name, kind,
        goal, author_id, cost, lessons, expires_at)
       VALUES ($1,$2,$3,'A','B','LESSON','Fixture',$2,100,$4,'2027-01-01')`,
        [
          id,
          initiator,
          partner,
          JSON.stringify([{ id: lesson, teacher: "partner" }]),
        ],
      );
      agreements.push(id);
      return { agreementId: id, sessionId: lesson };
    }

    async function event(
      actor: string,
      kind: string,
      at: string,
      details: Record<string, string> = {},
      dataset = "observed_demo",
    ) {
      await pool.query(
        `INSERT INTO demo_events (event_name, actor_profile_id, properties, dataset, occurred_at)
       VALUES ($1,$2,$3,$4,$5)`,
        [kind, actor, JSON.stringify(details), dataset, at],
      );
    }

    afterEach(async () => {
      await pool.query(
        "DELETE FROM demo_agreements WHERE id = ANY($1::uuid[])",
        [agreements.splice(0)],
      );
      // Append-only events of removed fixture accounts are unresolved and cannot count as real.
      await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [
        users.splice(0),
      ]);
    });
    afterAll(() => pool.end());

    it("counts canonical accounts across wallet, profile and account IDs and uses Almaty calendar bounds", async () => {
      const a = await account();
      const b = await account();
      const c = await account();
      const signupOnly = await account();
      const sessionOnly = await account();
      const receiver = await account();
      const aProfile = await profile(a);
      const aWallet = await wallet(a);
      const receiverWallet = await wallet(receiver);
      const relation = await deal(a, receiver);

      await event(aWallet, "signup_completed", "2026-12-11T06:00:00Z");
      await event(aProfile, "offer_sent", "2026-12-11T07:00:00Z", relation);
      await event(
        receiverWallet,
        "offer_accepted",
        "2026-12-11T09:00:00Z",
        relation,
      );
      await event(
        aWallet,
        "session_confirmed",
        "2026-12-12T20:00:00Z",
        relation,
      );
      await event(
        aWallet,
        "session_confirmed",
        "2026-12-12T20:00:01Z",
        relation,
      );
      await event(
        receiverWallet,
        "session_confirmed",
        "2026-12-12T20:00:10Z",
        relation,
      );
      await event(
        receiverWallet,
        "offer_sent",
        "2026-12-12T20:00:11Z",
        relation,
      );
      await event(aProfile, "match_results_shown", "2026-12-12T19:00:00Z");
      await event(a, "search_performed", "2026-12-12T19:00:01Z");
      await event(b, "search_performed", "2026-12-12T18:59:59Z");
      await event(c, "search_performed", "2026-11-30T18:59:59Z");
      await event(signupOnly, "signup_completed", "2026-12-12T20:00:00Z");
      await event(sessionOnly, "search_performed", "2026-12-13T07:00:00Z");
      await pool.query(
        `INSERT INTO session (id, expires_at, token, user_id, created_at, updated_at)
       VALUES ($1, '2027-01-01', $2, $3, '2026-12-12T20:00:00Z', '2026-12-12T20:00:01Z')`,
        [randomUUID(), randomUUID(), sessionOnly],
      );

      const cohort = {
        excluded: [],
        confirmed: [a, b, c, signupOnly, sessionOnly, receiver],
        since,
      };
      const snapshot = await readProductSnapshot(pool, cohort, asOf);
      expect(snapshot).toMatchObject({
        confirmedReal: 6,
        dau: 1,
        wau: 3,
        mau: 3,
        rolling30d: 4,
        registrations: 2,
        activations: 1,
        lessons: 1,
        offers: 1,
        accepted: 1,
      });
      expect(snapshot.events.signup_completed.total).toBe(2);
      expect(snapshot.events.offer_accepted.total).toBe(1);
      expect(snapshot.events.offer_sent.total).toBe(1);

      const exported = renderPrometheus(
        await collectProductSamples(pool, cohort, asOf),
      );
      for (const id of [
        a,
        aProfile,
        aWallet,
        receiverWallet,
        ...Object.values(relation),
        emailMarker,
      ]) {
        expect(exported).not.toContain(id);
      }
      expect(exported).not.toContain("@");
      expect(exported).toContain('skillswap_active_accounts{window="month"} 3');
      expect(exported).toContain(
        'skillswap_product_exchange_offers{state="accepted_within_24h"} 1',
      );
      const beforeMidnight = await readProductSnapshot(
        pool,
        cohort,
        new Date("2026-12-12T19:00:00Z"),
      );
      expect(beforeMidnight.dau).toBe(0);
      expect(beforeMidnight.mau).toBe(3);
    });

    it("withholds unconfirmed events and excludes QA, synthetic and reviewer accounts even if listed as real", async () => {
      const real = await account();
      const qa = await account();
      const reviewer = await account();
      const synthetic = await account();
      const pending = await account(false);
      const unknown = await account();
      const collision = await account();
      await profile(unknown, false, collision);
      await pool.query("INSERT INTO demo_admins (account_id) VALUES ($1)", [
        reviewer,
      ]);
      await profile(synthetic, true);
      for (const who of [
        qa,
        reviewer,
        synthetic,
        pending,
        unknown,
        collision,
      ]) {
        await event(who, "search_performed", "2026-12-12T21:30:00Z");
      }
      await event(real, "search_performed", "2026-12-12T20:59:59Z");
      await event(
        real,
        "search_performed",
        "2026-12-12T21:30:00Z",
        {},
        "synthetic_history",
      );
      await event(
        real,
        "offer_sent",
        "2026-12-12T21:30:00Z",
        await deal(real, qa),
      );
      await event(
        real,
        "offer_sent",
        "2026-12-12T21:30:00Z",
        await deal(real, unknown),
      );
      await event(randomUUID(), "search_performed", "2026-12-12T21:30:00Z");
      const cohort = {
        excluded: [qa],
        confirmed: [real, qa, reviewer, synthetic, pending, collision],
        since: new Date("2026-12-12T21:00:00Z"),
      };
      const snapshot = await readProductSnapshot(pool, cohort, asOf);
      expect(snapshot).toMatchObject({
        confirmedReal: 2,
        confirmedRecords: 0,
        dau: 0,
        mau: 0,
        offers: 0,
      });
      expect(snapshot.excludedRecords).toBeGreaterThanOrEqual(5);
      expect(snapshot.unclassifiedRecords).toBeGreaterThanOrEqual(5);
      expect(snapshot.unresolvedActorRecords).toBeGreaterThanOrEqual(2);
      const absent = renderPrometheus(
        await collectProductSamples(pool, { ...cohort, since: null }, asOf),
      );
      expect(absent).not.toMatch(
        /skillswap_active_accounts|skillswap_product_registrations/,
      );
    });

    it("only reports retention for a fully observed mature cohort with a later distinct offer", async () => {
      const learner = await account();
      const otherLearner = await account();
      const partner = await account();
      const retained = await deal(learner, partner);
      const repeat = await deal(learner, partner);
      const first = await deal(otherLearner, partner);
      await event(learner, "offer_sent", "2026-10-30T08:00:00Z", retained);
      await event(learner, "offer_sent", "2026-11-03T08:00:00Z", repeat);
      await event(otherLearner, "offer_sent", "2026-10-31T08:00:00Z", first);
      await event(otherLearner, "offer_sent", "2026-11-02T08:00:00Z", first);
      const cohort = {
        confirmed: [learner, otherLearner, partner],
        excluded: [],
        since,
      };
      const samples = await collectProductSamples(pool, cohort, asOf);
      expect(renderPrometheus(samples)).toContain(
        "skillswap_product_offer_retention_ratio 0.5",
      );
      const short = await collectProductSamples(
        pool,
        { ...cohort, since: new Date("2026-10-22T00:00:00Z") },
        asOf,
      );
      expect(renderPrometheus(short)).not.toContain(
        "skillswap_product_offer_retention_ratio",
      );
    });
    it("counts verified non-excluded activity without real cohort coverage", async () => {
      const learner = await account();
      const partner = await account();
      const qa = await account();
      const synthetic = await account();
      const unverified = await account(false);
      const signupOnly = await account();
      const controlledOnly = await account();
      const learnerProfile = await profile(learner);
      const partnerWallet = await wallet(partner);
      const syntheticProfile = await profile(synthetic, true);
      const valid = await deal(partner, learner);
      const mixed = await deal(qa, controlledOnly);
      const midnight = "2026-12-12T19:00:00Z";

      await event(learnerProfile, "search_performed", midnight);
      await event(learner, "match_results_shown", midnight);
      await event(partnerWallet, "session_started", midnight, valid);
      await event(unverified, "search_performed", midnight);
      await event(qa, "offer_sent", midnight, mixed);
      await event(controlledOnly, "offer_accepted", midnight, mixed);
      await event(qa, "search_performed", midnight);
      await event(syntheticProfile, "search_performed", midnight);
      await event(signupOnly, "signup_completed", midnight);
      const controlledId = randomUUID();
      await pool.query(
        `INSERT INTO demo_events (id, actor_profile_id, dataset, event_name, properties, occurred_at)
         VALUES ($1, $2, 'observed_demo', 'search_performed', '{}', $3)`,
        [controlledId, controlledOnly, midnight],
      );

      const cohort = {
        excluded: [qa],
        excludedEvents: [controlledId],
        confirmed: [],
        since: null,
      };
      const snapshot = await readProductSnapshot(pool, cohort, asOf);
      expect(snapshot.coverageStart).toBeNull();
      expect(snapshot.nonExcluded).toMatchObject({
        dau: 2,
        mau: 2,
        daily: { marketplace_searches: 2, match_results: 1 },
      });
      expect(snapshot.nonExcluded.daily.accepted_exchanges).toBeUndefined();
      const text = renderPrometheus(
        await collectProductSamples(pool, cohort, asOf),
      );
      expect(text).toContain(
        'skillswap_analytics_observed_active_accounts{window="day"} 2',
      );
      expect(text).not.toContain('skillswap_active_accounts{window="day"}');
    });

    it("exports observed activity without turning QA or unclassified actions into student results", async () => {
      const qa = await account();
      const student = await account();
      const unknown = await account(false);
      const qaWallet = await wallet(qa);
      const studentProfile = await profile(student);
      const relation = await deal(qa, student);
      const at = "2026-12-12T20:00:00Z";
      await pool.query(
        "UPDATE demo_agreements SET status = 'completed', lessons = $2 WHERE id = $1",
        [
          relation.agreementId,
          JSON.stringify([
            { id: relation.sessionId, teacher: "partner", status: "confirmed" },
          ]),
        ],
      );

      await event(qaWallet, "search_performed", at);
      await event(studentProfile, "search_performed", at);
      await event(unknown, "search_performed", at);
      const matchRequestId = randomUUID();
      await event(studentProfile, "match_results_shown", at, {
        matchRequestId,
        engineMode: "live",
      });
      await event(studentProfile, "match_results_shown", at, {
        matchRequestId,
        engineMode: "live",
      });
      await event(unknown, "match_results_shown", at, {}, "synthetic_history");
      await event(qaWallet, "offer_sent", at, relation);
      await event(studentProfile, "offer_accepted", at, relation);
      await event(qaWallet, "session_confirmed", at, relation);
      await event(qaWallet, "exchange_completed", at, relation);
      await pool.query(
        "INSERT INTO demo_learning_materials (account_id, lesson_id, kind, result) VALUES ($1,$2,'plan','{}')",
        [student, relation.sessionId],
      );

      const cohort = {
        excluded: [qa],
        qa: [qa],
        confirmed: [student, qa, unknown],
        since,
      };
      const snapshot = await readProductSnapshot(pool, cohort, asOf);
      expect(snapshot.observed.marketplace_searches).toMatchObject({
        qa: 1,
        confirmed_real: 1,
        unclassified: 1,
      });
      expect(snapshot.observed.match_results).toMatchObject({
        confirmed_real: 1,
      });
      expect(snapshot.observed.live_match_results).toMatchObject({
        confirmed_real: 1,
      });
      expect(snapshot.observed).toMatchObject({
        exchange_proposals: { qa: 1 },
        accepted_exchanges: { qa: 1 },
        completed_lessons: { qa: 1 },
        completed_sessions: { qa: 1 },
        stored_plans: { unclassified: 1 },
      });
      expect(snapshot).toMatchObject({
        qaAccounts: 1,
        confirmedReal: 1,
        lessons: 0,
        registrations: 0,
      });
      const smoke = renderPrometheus(
        await collectProductSamples(pool, { ...cohort, confirmed: [] }, asOf),
      );
      expect(smoke).toContain(
        'skillswap_analytics_overview{metric="qa_accounts"} 1',
      );
      expect(smoke).toContain(
        'skillswap_analytics_observed_activity{metric="accepted_exchanges",cohort="qa"} 1',
      );
      expect(smoke).not.toContain("skillswap_active_accounts{");
      expect(smoke).not.toContain(qa);
    });
  },
);
