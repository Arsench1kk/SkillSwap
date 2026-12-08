import {
  exchangeRules,
  type DemoExchange,
} from "@/src/contracts/demo-exchanges";
import type { MessageKey } from "@/messages/en";
import { kazakhstanLocalTimeToUtc } from "@/src/domain/time";
import { useTranslations } from "@/src/i18n/provider";
import fields from "./demo-profiles.module.css";
import styles from "./demo-exchange.module.css";

export const exchangeStatusLabels = {
  proposed: "demoExchangeStatusProposed",
  scheduled: "demoExchangeStatusScheduled",
  in_progress: "demoExchangeStatusProgress",
  disputed: "demoExchangeStatusDisputed",
  completed: "demoExchangeStatusCompleted",
  cancelled: "demoExchangeStatusCancelled",
  declined: "demoExchangeStatusDeclined",
  expired: "demoExchangeStatusExpired",
  resolved: "demoExchangeStatusResolved",
} as const satisfies Record<DemoExchange["status"], MessageKey>;

export const exchangeLessonLabels = {
  scheduled: "demoExchangeLessonScheduled",
  started: "demoExchangeLessonStarted",
  awaiting: "demoExchangeLessonAwaiting",
  confirmed: "demoExchangeLessonConfirmed",
  cancelled: "demoExchangeStatusCancelled",
} as const satisfies Record<
  DemoExchange["lessons"][number]["status"],
  MessageKey
>;

export function exchangeHref(id: string) {
  return `/demo?${new URLSearchParams({ view: "exchanges", id })}`;
}

export function roomHref(exchange: string, lesson: string) {
  return `/demo?${new URLSearchParams({ view: "room", exchange, lesson })}`;
}

export async function exchangeError(response: Response): Promise<MessageKey> {
  const body: { error?: string } = await response.json().catch(() => ({}));
  switch (body.error) {
    case "insufficient_coins":
      return "demoExchangeFundsError";
    case "time_conflict":
      return "demoExchangeConflictError";
    case "changed":
      return "demoExchangeChangedError";
    case "not_allowed":
      return "demoExchangeNotAllowed";
    case "partner_unavailable":
      return "demoExchangePartnerUnavailable";
    case "invalid_offer":
      return "demoExchangeInvalidOffer";
    default:
      return "demoExchangeSaveError";
  }
}

export function parseExchangeSlots(
  values: readonly string[],
): { slots: string[] } | { error: MessageKey } {
  const dates = values.map(kazakhstanLocalTimeToUtc);
  const now = Date.now();
  const lesson = exchangeRules.minutes * 60_000;
  const windowEnds = now + exchangeRules.fulfillmentHours * 3_600_000;
  if (
    !dates.every(
      (date): date is Date =>
        date !== null &&
        date.getTime() > now &&
        date.getTime() + lesson <= windowEnds,
    )
  )
    return { error: "demoExchangeInvalidTime" };
  if (
    dates.length === 2 &&
    Math.abs(dates[0].getTime() - dates[1].getTime()) < lesson
  )
    return { error: "demoExchangeOverlappingTimes" };
  return { slots: dates.map((date) => date.toISOString()) };
}

export function ExchangeSlots({
  lessons,
  values,
  onChange,
}: {
  lessons: readonly { skill: string; role: "teach" | "learn" }[];
  values: readonly string[];
  onChange: (index: number, value: string) => void;
}) {
  const t = useTranslations();
  return (
    <fieldset
      className={fields.optionGroup}
      aria-describedby="demo-exchange-timezone"
    >
      <legend>{t("demoExchangeLessonTimes")}</legend>
      <p id="demo-exchange-timezone" className={fields.hint}>
        {t("demoProfileTimeZone")}{" "}
        {t("demoExchangeTimeWindow").replace(
          "{days}",
          String(exchangeRules.fulfillmentHours / 24),
        )}
      </p>
      <div className={styles.times}>
        {lessons.map(({ skill, role }, index) => (
          <label className={fields.field} key={role}>
            <span>
              {t(
                role === "teach"
                  ? "demoExchangeTeachTime"
                  : "demoExchangeLearnTime",
              )}{" "}
              · {skill}
            </span>
            <input
              required
              type="datetime-local"
              step={60}
              value={values[index] ?? ""}
              onChange={(event) => onChange(index, event.currentTarget.value)}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
