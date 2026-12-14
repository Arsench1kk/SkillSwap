import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Circle,
  Handshake,
  MoveRight,
} from "lucide-react";
import { type DemoExchange } from "@/src/contracts/demo-exchanges";
import { ArtPortrait, OpenPages, PearlPair, SkillChip } from "./demo-art";
import { useExchangeCopy } from "./demo-exchange-copy";
import { presentedLessonTitle } from "./demo-lesson-title";
import art from "./demo-exchange-spread.module.css";
import { exchangeStatusLabels } from "./demo-exchange-fields";

export function ExchangeSpread({ exchange }: { exchange: DemoExchange }) {
  const t = useExchangeCopy();
  const swap = exchange.kind === "SWAP";
  const count = exchange.lessons.filter(
    ({ status }) => status === "confirmed",
  ).length;
  const full = count === (swap ? 2 : 1);
  const returned = exchange.financialResult?.returned ?? 0;
  const bonus = exchange.financialResult?.bonus ?? 0;
  const transfer = exchange.financialResult?.transfer ?? 0;
  const funded =
    exchange.held > 0 ||
    Boolean(exchange.partnerHeld && exchange.partnerHeld > 0);
  const finished = exchange.status === "completed";
  const accepted =
    exchange.history?.some(({ event }) => event === "offer_accepted") ?? false;
  const heldPreviously = funded || accepted || returned > 0 || finished;
  const lessonTransfer = swap ? 0 : transfer;
  const yours = exchange.lessons.find(({ role }) => role === "teach");
  const theirs = exchange.lessons.find(({ role }) => role === "learn");
  const phase = finished && full ? "closed" : count ? "closing" : "open";
  const self = exchange.self ?? t("demoExchangeYourSide");
  const result = (
    [
      returned > 0 && { label: t("demoExchangeReturned"), amount: returned },
      bonus > 0 && { label: t("demoExchangeBonus"), amount: bonus },
      transfer !== 0 && {
        label: t(
          transfer > 0 ? "demoExchangeTransferIn" : "demoExchangeTransferOut",
        ),
        amount: transfer,
      },
    ] as const
  ).filter((item) => item !== false);
  const milestones = swap
    ? [
        { label: t("demoExchangeTrustHeld"), integrity: heldPreviously },
        { label: t("demoExchangeTrustFirst"), integrity: count > 0 },
        { label: t("demoExchangeTrustSecond"), integrity: full },
        { label: t("demoExchangeTrustReturn"), integrity: returned > 0 },
      ]
    : [
        { label: t("demoExchangeTrustHeld"), integrity: heldPreviously },
        { label: t("demoExchangeTrustLesson"), integrity: full },
        { label: t("demoExchangeTrustPaid"), integrity: lessonTransfer !== 0 },
      ];
  const people = [
    {
      name: self,
      synthetic: exchange.selfSynthetic,
      image: exchange.selfAvatar,
      skill: yours?.skill,
      held: exchange.held,
    },
    {
      name: exchange.partner,
      synthetic: exchange.partnerSynthetic,
      image: exchange.partnerAvatar,
      skill: theirs?.skill,
      held: swap
        ? exchange.partnerHeld
        : !exchange.isInitiator && funded
          ? exchange.cost
          : undefined,
    },
  ];
  return (
    <article className={art.agreement} data-exchange-status={exchange.status}>
      <header className={art.intro}>
        <div>
          <span className={art.kind}>
            {swap ? (
              <Handshake size={17} aria-hidden />
            ) : (
              <MoveRight size={17} aria-hidden />
            )}
            {t(swap ? "demoMatchSwap" : "demoMatchLesson")}
          </span>
          {exchange.goal && <p className={art.goal}>{exchange.goal}</p>}
        </div>
        <p className={art.status} data-status={exchange.status}>
          {t(exchangeStatusLabels[exchange.status])}
        </p>
      </header>
      <OpenPages className={art.spread}>
        {swap && (
          <svg
            className={art.currents}
            aria-hidden="true"
            viewBox="0 0 700 140"
            preserveAspectRatio="none"
            data-stage={phase}
          >
            <path
              d="M20 86C151 10 260 30 350 69S542 122 680 54"
              pathLength="1"
            />
            <path
              d="M680 86C549 10 440 30 350 69S158 122 20 54"
              pathLength="1"
            />
            <circle cx="350" cy="69" r="4" />
          </svg>
        )}
        {people.map((person, index) => (
          <section
            className={art.person}
            data-side={index === 0 ? "self" : "partner"}
            key={index}
          >
            <ArtPortrait
              name={person.name}
              synthetic={person.synthetic}
              image={person.image}
              size="lg"
            />
            <h2>{person.name}</h2>
            {person.skill && (
              <div className={art.taught}>
                <span>
                  {t(
                    index === 0
                      ? "demoWorkspaceYouTeach"
                      : "demoWorkspaceTeaches",
                  )}
                </span>
                <SkillChip skill={presentedLessonTitle(person.skill)} />
              </div>
            )}
            {person.held !== undefined && person.held > 0 && (
              <p className={art.hold}>
                {t("demoWorkspaceReserved")} <strong>{person.held} SC</strong>
              </p>
            )}
          </section>
        ))}
        <div className={art.trust} data-phase={phase} data-confirmed={count}>
          <div
            className={art.pond}
            data-release={returned > 0 || undefined}
            aria-hidden
          >
            <svg
              className={art.wake}
              width="144"
              height="128"
              viewBox="0 0 144 128"
              fill="none"
            >
              <path
                data-complete={count > 0}
                d="M18 64a54 54 0 0 1 108 0"
                pathLength="1"
              />
              <path
                data-complete={full}
                d="M126 64a54 54 0 0 1-108 0"
                pathLength="1"
              />
            </svg>
            <PearlPair
              single={!swap}
              phase={returned > 0 ? "released" : count > 0 ? "closing" : "held"}
              className={art.coins}
            />
          </div>
          <h2>
            {t(swap ? "demoExchangeTrustTitle" : "demoExchangeLessonCost")}
          </h2>
          {!funded && !heldPreviously && (
            <p className={art.hold}>
              {exchange.cost} SC{swap && ` · ${t("demoExchangePerStudent")}`}
            </p>
          )}
        </div>
      </OpenPages>
      <div className={art.milestoneRow}>
        <ol
          className={art.milestones}
          aria-label={t(
            swap ? "demoExchangeTrustTitle" : "demoExchangeLessonCost",
          )}
        >
          {milestones.map(({ label, integrity }) => (
            <li key={label} data-complete={integrity}>
              {integrity ? (
                <Check aria-hidden size={16} />
              ) : (
                <Circle aria-hidden size={13} />
              )}
              <span>{label}</span>
            </li>
          ))}
        </ol>
        <Link href="/demo?view=wallet" className={art.wallet}>
          {t("demoWalletTitle")} <ArrowUpRight size={17} aria-hidden />
        </Link>
      </div>
      {result.length > 0 && (
        <section
          className={art.outcome}
          aria-labelledby="demo-exchange-financial-result"
        >
          <h2 id="demo-exchange-financial-result">{t("demoExchangeResult")}</h2>
          <dl>
            {result.map(({ label, amount }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {amount > 0 ? "+" : "−"}
                  {Math.abs(amount)} SC
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </article>
  );
}
