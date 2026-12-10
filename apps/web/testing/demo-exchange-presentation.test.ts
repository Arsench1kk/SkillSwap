import { describe, expect, it } from "vitest";
import {
  agreementDecision,
  agreementQueue,
} from "../app/demo/demo-exchange-presentation";

const first = {
  status: "proposed",
  needsDecision: true,
  cancellation: "none",
  deadlineAt: null,
} as const;
describe("agreement presentation", () => {
  it("prioritizes the current responder after a counteroffer", () => {
    expect(agreementQueue(first).priority).toBe(0);
    expect(agreementQueue({ ...first, needsDecision: false }).priority).toBe(1);
  });
  it("keeps a cancellation in both action and active filters with one priority", () => {
    expect(
      agreementQueue({
        ...first,
        status: "scheduled",
        needsDecision: false,
        cancellation: "requested_by_partner",
      }),
    ).toMatchObject({ needsReply: true, active: true, priority: 0 });
    expect(
      agreementQueue({
        ...first,
        status: "cancelled",
        cancellation: "requested_by_partner",
      }),
    ).toMatchObject({ history: true, needsReply: false });
  });
  it("distinguishes a funded revision from an unfunded counter without inferring the other balance", () => {
    const counter = { ...first, revision: 2, held: 0 };
    expect(agreementDecision(counter)).toMatchObject({
      revised: true,
      previouslyFunded: false,
      partnerReserve: undefined,
    });
    expect(
      agreementDecision({
        ...counter,
        deadlineAt: "2027-01-02T12:00:00Z",
        partnerHeld: 100,
      }),
    ).toMatchObject({
      previouslyFunded: true,
      ownReserve: 0,
      partnerReserve: 100,
    });
  });
});
