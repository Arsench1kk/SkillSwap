import type { DemoExchange } from "@/src/contracts/demo-exchanges";

type Agreement = Pick<
  DemoExchange,
  "status" | "needsDecision" | "cancellation" | "deadlineAt"
>;

export function agreementQueue(agreement: Agreement) {
  const { status, needsDecision, cancellation, deadlineAt } = agreement;
  const proposed = status === "proposed";
  const active =
    status === "scheduled" ||
    status === "in_progress" ||
    status === "disputed" ||
    (proposed && deadlineAt !== null);
  const canCancel =
    status === "scheduled" || status === "in_progress" || (proposed && active);
  const needsReply =
    (proposed && needsDecision) ||
    (canCancel && cancellation === "requested_by_partner");
  const awaitingPartner =
    (proposed && !needsDecision) ||
    (canCancel && cancellation === "requested_by_you");

  return {
    needsReply,
    awaitingPartner,
    active,
    history: !active && !proposed,
    priority: needsReply ? 0 : awaitingPartner ? 1 : active ? 2 : 3,
  };
}

export function agreementDecision(
  agreement: Pick<
    DemoExchange,
    "status" | "revision" | "held" | "partnerHeld" | "deadlineAt"
  >,
) {
  const proposed = agreement.status === "proposed";
  return {
    revised: proposed && agreement.revision > 1,
    previouslyFunded: proposed && agreement.deadlineAt !== null,
    ownReserve: agreement.held,
    partnerReserve: agreement.partnerHeld,
  };
}
