"use client";

import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronRight,
  WandSparkles,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SkillCoinMark } from "@/components/pearl/primitives";
import type { DemoExchange } from "@/src/contracts/demo-exchanges";
import type { DemoPublicProfile } from "@/src/contracts/demo-profile";
import { useLanguage, useTranslations } from "@/src/i18n/provider";
import { formatKazakhstanTime } from "@/src/domain/time";
import {
  demoSessionExchangeHref,
  demoSessionRoomHref,
  demoSessionStatusKey,
} from "./demo-sessions";
import {
  ArtPortrait,
  ExchangeDirection,
  KoiMotion,
  OpenPages,
  SkillChip,
  TrustCircle,
} from "./demo-art";
import { presentedLessonTitle } from "./demo-lesson-title";
import { demoHomeCopy } from "./demo-home-art-copy";
import styles from "./demo-workspace.module.css";
import home from "./demo-home.module.css";

type Lesson = DemoExchange["lessons"][number];
type LessonContext = { exchange: DemoExchange; lesson: Lesson };
type HomeContext =
  | { kind: "idle" }
  | { kind: "upcoming"; next: LessonContext }
  | { kind: "active"; exchange: DemoExchange; next?: Lesson }
  | { kind: "completed"; exchange: DemoExchange };
type HomeData = {
  context: HomeContext;
  upcoming?: LessonContext;
  confirmed: Lesson[];
};

function homeData(exchanges: DemoExchange[], now: number): HomeData {
  const confirmed = exchanges.flatMap(({ lessons }) =>
    lessons.filter(({ status }) => status === "confirmed"),
  );
  const open = exchanges.filter(
    ({ status }) => status === "scheduled" || status === "in_progress",
  );
  const remaining = open
    .flatMap((exchange) =>
      exchange.lessons.map((lesson) => ({ exchange, lesson })),
    )
    .filter(
      ({ lesson }) =>
        lesson.status === "scheduled" ||
        lesson.status === "started" ||
        lesson.status === "awaiting",
    )
    .sort((first, second) =>
      first.lesson.startsAt.localeCompare(second.lesson.startsAt),
    );
  const upcoming = remaining.find(
    ({ lesson }) =>
      lesson.status === "scheduled" && Date.parse(lesson.startsAt) >= now,
  );
  const underway =
    remaining.find(
      ({ lesson }) => lesson.status === "awaiting" && lesson.role === "learn",
    ) ??
    remaining.find(({ lesson }) => lesson.status !== "scheduled") ??
    remaining.find(({ exchange }) => exchange.status === "in_progress");
  const decision = exchanges.find(
    ({ needsDecision, cancellation }) =>
      needsDecision || cancellation === "requested_by_partner",
  );
  const waiting =
    exchanges.find(
      ({ status }) => status === "disputed" || status === "proposed",
    ) ??
    open.find((exchange) =>
      remaining.some((item) => item.exchange.id === exchange.id),
    );
  // Compare the last recorded lesson of a completed exchange using its prepared times.
  const completed = exchanges
    .filter(({ status }) => status === "completed")
    .sort((first, second) =>
      latestLessonTime(second).localeCompare(latestLessonTime(first)),
    )[0];

  let context: HomeContext = { kind: "idle" };
  if (decision) context = { kind: "active", exchange: decision };
  else if (underway) {
    context = {
      kind: "active",
      exchange: underway.exchange,
      next: underway.lesson,
    };
  } else if (upcoming) context = { kind: "upcoming", next: upcoming };
  else if (waiting) context = { kind: "active", exchange: waiting };
  else if (completed) context = { kind: "completed", exchange: completed };
  return { context, upcoming, confirmed };
}

function latestLessonTime(exchange: DemoExchange): string {
  return exchange.lessons.reduce(
    (latest, { startsAt }) => (startsAt > latest ? startsAt : latest),
    exchange.createdAt,
  );
}

export function DemoHomeActivity({
  matchHref,
  recommendations,
  rewards,
  student,
}: {
  matchHref?: string;
  recommendations?: ReactNode;
  rewards?: ReactNode;
  student?: { name: string; synthetic?: boolean };
} = {}) {
  const { language, translate: t } = useLanguage();
  const [state, setState] = useState<HomeData | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isHome = Boolean(matchHref);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/demo/exchanges", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { exchanges }: { exchanges: DemoExchange[] } =
          await response.json();
        const data = homeData(exchanges, Date.now());
        if (isHome && data.context.kind === "completed") {
          const summary = data.context.exchange;
          try {
            const detail = await fetch(
              `/api/demo/exchanges/${encodeURIComponent(summary.id)}`,
              {
                cache: "no-store",
                signal: controller.signal,
              },
            );
            if (detail.ok) {
              const { exchange }: { exchange: DemoExchange } =
                await detail.json();
              data.context = {
                kind: "completed",
                exchange: {
                  ...exchange,
                  partnerSynthetic: summary.partnerSynthetic,
                  partnerAvatar: summary.partnerAvatar,
                },
              };
            }
          } catch {
            // The completed summary and Wallet link are still available.
          }
        }
        if (!controller.signal.aborted) setState(data);
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, isHome]);

  if (state === null) {
    return (
      <div className={home.loading} role="status">
        <p>{t("demoSessionListLoading")}</p>
        <span aria-hidden="true" />
      </div>
    );
  }

  if (state === "error") {
    return (
      <section className={home.notice}>
        <p role="alert">{t("demoSessionListUnavailable")}</p>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            setState(null);
            setAttempt((value) => value + 1);
          }}
        >
          {t("prototypeRetry")}
        </button>
      </section>
    );
  }

  if (!matchHref) {
    return (
      <div className={styles.homeGrid}>
        <section className={styles.panel} aria-labelledby="demo-home-next">
          <h2 id="demo-home-next">{t("demoHomeNextSession")}</h2>
          {state.upcoming ? (
            <>
              <p>{state.upcoming.exchange.partner}</p>
              <Upcoming next={state.upcoming} />
            </>
          ) : (
            <p>{t("demoHomeNoSession")}</p>
          )}
        </section>
        <LearningProgress
          confirmed={state.confirmed}
          upcoming={state.upcoming}
        />
      </div>
    );
  }

  return (
    <>
      <HomeStage
        context={state.context}
        matchHref={matchHref}
        student={student}
      />
      {state.context.kind === "idle" && recommendations}
      {(state.confirmed.length > 0 || state.context.kind !== "idle") && (
        <LearningProgress
          confirmed={state.confirmed}
          upcoming={
            state.context.kind === "active" &&
            state.context.next?.id !== state.upcoming?.lesson.id
              ? state.upcoming
              : undefined
          }
        />
      )}
      {state.context.kind !== "idle" && (
        <AiShortcut
          matchHref={matchHref}
          label={demoHomeCopy(language).improveMatch}
        />
      )}
      {state.context.kind === "completed" && rewards}
    </>
  );
}

type Student = { name: string; synthetic?: boolean };

export function HomePrompt({
  setupHref,
  matchHref,
}: {
  setupHref?: string;
  matchHref: string;
}) {
  const { language, translate: t } = useLanguage();
  const copy = demoHomeCopy(language);
  return (
    <>
      <section
        className={home.prompt}
        data-home-state={setupHref ? "new" : "idle"}
        aria-labelledby="demo-home-focus"
      >
        <div className={home.promptCopy}>
          <h2 id="demo-home-focus">
            {t(setupHref ? "demoHomeWelcomeTitle" : "demoHomeDiscoveryTitle")}
          </h2>
          <p>
            {t(setupHref ? "demoHomeWelcomeText" : "demoHomeDiscoveryText")}
          </p>
          {/* A profile comes first for new accounts. After that, AI Match
              with the learner's first goal is the main way forward; Explore
              stays one tap away in the recommendations below and the nav. */}
          <Link className={styles.primary} href={setupHref ?? matchHref}>
            {!setupHref && <WandSparkles size={18} aria-hidden="true" />}
            {t(setupHref ? "demoWorkspaceStartProfile" : "demoMatchSubmit")}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className={home.promptArt}>
          <KoiMotion pending={false} />
          {setupHref && (
            <AiShortcut matchHref={matchHref} label={copy.improveMatch} />
          )}
        </div>
      </section>
      {setupHref && <CatalogStarter />}
    </>
  );
}

export function AiShortcut({
  matchHref,
  label,
}: {
  matchHref: string;
  label: string;
}) {
  const t = useTranslations();
  return (
    <Link className={home.aiEntry} href={matchHref}>
      <WandSparkles size={20} aria-hidden="true" />
      <span className={home.aiCopy}>
        <strong>{t("demoMatchTitle")}</strong>
        <span>{label}</span>
      </span>
      <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );
}

function CatalogStarter() {
  const { language, translate: t } = useLanguage();
  const copy = demoHomeCopy(language);
  const [profiles, setProfiles] = useState<DemoPublicProfile[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/demo/catalog", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data: { profiles: DemoPublicProfile[] } = await response.json();
        if (controller.signal.aborted) return;
        const skills = new Set<string>();
        const starters = data.profiles.filter((profile) => {
          const skill = profile.teachSkills[0]?.name;
          if (!skill || skills.has(skill)) return false;
          skills.add(skill);
          return true;
        });
        setProfiles(starters.slice(0, 3));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!profiles.length) return null;
  return (
    <section
      className={home.recommendationSection}
      aria-labelledby="home-starters"
    >
      <header className={home.sectionHeading}>
        <h2 id="home-starters">{copy.starters}</h2>
        <Link className={home.textAction} href="/demo?view=explore">
          {t("demoWorkspaceExplore")}{" "}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>
      <ul className={home.starters}>
        {profiles.map((profile) => (
          <li key={profile.id}>
            <Link
              href={`/demo?view=explore&profile=${encodeURIComponent(profile.id)}`}
            >
              <ArtPortrait
                name={profile.displayName}
                synthetic={profile.synthetic}
                size="sm"
              />
              <div>
                <strong>{profile.displayName}</strong>
                <SkillChip skill={profile.teachSkills[0].name} tone="learn" />
              </div>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HomeStage({
  context,
  matchHref,
  student,
}: {
  context: HomeContext;
  matchHref: string;
  student?: Student;
}) {
  const t = useTranslations();
  if (context.kind === "idle") return <HomePrompt matchHref={matchHref} />;
  if (context.kind === "upcoming") {
    const { exchange, lesson } = context.next;
    return (
      <section
        className={home.session}
        data-home-state="upcoming"
        aria-labelledby="demo-home-focus"
      >
        <div className={home.sessionCopy}>
          <p className={home.meta}>
            <CalendarDays size={18} aria-hidden="true" />{" "}
            {t("demoHomeNextSession")}
          </p>
          <h2 id="demo-home-focus">{presentedLessonTitle(lesson.skill)}</h2>
          <p className={home.role}>
            {t(exchange.kind === "SWAP" ? "demoMatchSwap" : "demoMatchLesson")}{" "}
            ·{" "}
            {t(
              lesson.role === "learn"
                ? "demoWorkspaceYouLearn"
                : "demoWorkspaceYouTeach",
            )}
          </p>
          <Upcoming next={context.next} />
        </div>
        <div className={home.sessionPartner}>
          <ArtPortrait
            name={exchange.partner}
            synthetic={exchange.partnerSynthetic}
            image={exchange.partnerAvatar}
            size="lg"
          />
          <strong>{exchange.partner}</strong>
          <SkillChip
            skill={presentedLessonTitle(lesson.skill)}
            tone={lesson.role === "learn" ? "learn" : "offer"}
          />
        </div>
      </section>
    );
  }
  if (context.kind === "active") {
    return (
      <ActiveExchange
        exchange={context.exchange}
        next={context.next}
        student={student}
      />
    );
  }
  return (
    <CompletedExchange exchange={context.exchange} matchHref={matchHref} />
  );
}

function UpcomingTime({ lesson }: { lesson: Lesson }) {
  const { language } = useLanguage();
  return (
    <time dateTime={lesson.startsAt}>
      {formatKazakhstanTime(new Date(lesson.startsAt), language)}
    </time>
  );
}

function Upcoming({ next: { exchange, lesson } }: { next: LessonContext }) {
  const t = useTranslations();
  return (
    <>
      <p className={home.timeLine}>
        <UpcomingTime lesson={lesson} />
      </p>
      <div className={home.actions}>
        <Link
          className={styles.primary}
          href={demoSessionRoomHref(exchange.id, lesson.id)}
        >
          {t("demoHomePrepareLesson")}{" "}
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link className={home.textAction} href="/demo?view=sessions">
          {t("demoSessionListTitle")}
        </Link>
      </div>
    </>
  );
}

function ActiveExchange({
  exchange,
  next,
  student,
}: {
  exchange: DemoExchange;
  next?: Lesson;
  student?: Student;
}) {
  const { language, translate: t } = useLanguage();
  const copy = demoHomeCopy(language);
  const title =
    exchange.status === "disputed"
      ? "demoExchangeStatusDisputed"
      : exchange.status === "proposed"
        ? exchange.needsDecision
          ? "demoHomeReviewProposal"
          : "demoExchangeStatusProposed"
        : "demoHomeActiveTitle";
  const progress = exchange.lessons.filter(
    ({ status }) => status === "confirmed",
  ).length;
  const status =
    exchange.status === "proposed"
      ? exchange.needsDecision
        ? "demoExchangeYourDecision"
        : "demoExchangeWaiting"
      : exchange.status === "disputed"
        ? "demoExchangeDisputeHeld"
        : undefined;
  const exchangeHref = demoSessionExchangeHref(exchange.id);
  const canOpenRoom = next && exchange.cancellation !== "requested_by_partner";

  return (
    <section
      className={home.active}
      data-home-state="active"
      aria-labelledby="demo-home-focus"
    >
      <div className={home.activeCopy}>
        <p className={home.meta}>
          <ArrowLeftRight size={18} aria-hidden="true" />{" "}
          {t(exchange.kind === "SWAP" ? "demoMatchSwap" : "demoMatchLesson")}
        </p>
        <h2 id="demo-home-focus">{t(title)}</h2>
        {status && <p>{t(status)}</p>}
        {next && (
          <p className={home.nextLesson}>
            <span>
              {copy.supportedNext}{" "}
              <strong>{presentedLessonTitle(next.skill)}</strong>
            </span>
            <UpcomingTime lesson={next} />
          </p>
        )}
        {exchange.held > 0 && (
          <p className={home.timeLine}>
            <SkillCoinMark size={16} /> {t("demoExchangeYourReserve")}{" "}
            <strong>{exchange.held} SC</strong>
          </p>
        )}
        <div className={home.actions}>
          <Link
            className={styles.primary}
            href={
              canOpenRoom
                ? demoSessionRoomHref(exchange.id, next.id)
                : exchangeHref
            }
          >
            {t(
              canOpenRoom
                ? next.status === "awaiting" && next.role === "learn"
                  ? "demoHomeReviewLesson"
                  : "demoExchangeOpenRoom"
                : exchange.needsDecision
                  ? "demoHomeReviewProposal"
                  : "demoExchangeView",
            )}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          {canOpenRoom && (
            <Link className={home.textAction} href={exchangeHref}>
              {t("demoExchangeView")}
            </Link>
          )}
        </div>
      </div>
      {exchange.kind === "SWAP" ? (
        <div className={home.exchangeBook}>
          <OpenPages className={home.bookStage}>
            <ExchangePages exchange={exchange} student={student} />
            <ExchangeDirection className={home.bookDirection} />
          </OpenPages>
          {exchange.status !== "proposed" && (
            <div className={home.trust}>
              <TrustCircle
                confirmed={progress}
                total={exchange.lessons.length}
                label={copy.progress}
                showCount={false}
              />
              <p>
                <strong>{copy.progress}</strong>
                <span>
                  {progress}/{exchange.lessons.length}{" "}
                  {t("demoHomeConfirmedLessons")}
                </span>
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className={home.sessionPartner}>
          <ArtPortrait
            name={exchange.partner}
            synthetic={exchange.partnerSynthetic}
            image={exchange.partnerAvatar}
            size="lg"
          />
          <strong>{exchange.partner}</strong>
          {exchange.lessons[0] && (
            <SkillChip
              skill={presentedLessonTitle(exchange.lessons[0].skill)}
            />
          )}
        </div>
      )}
    </section>
  );
}

function ExchangePages({
  exchange,
  student,
}: {
  exchange: DemoExchange;
  student?: Student;
}) {
  const t = useTranslations();
  return (
    <ul className={home.pages} aria-label={t("demoExchangeLessons")}>
      {[...exchange.lessons]
        .sort((first, second) => second.role.localeCompare(first.role))
        .map((lesson) => {
          const isMine = lesson.role === "teach";
          const name = isMine
            ? (student?.name ?? exchange.self ?? t("demoWorkspaceYouTeach"))
            : exchange.partner;
          const synthetic = isMine
            ? student?.synthetic
            : exchange.partnerSynthetic;
          return (
            <li key={lesson.id}>
              <div className={home.bookIdentity}>
                <ArtPortrait name={name} synthetic={synthetic} size="lg" />
                <strong>{name}</strong>
              </div>
              <span>
                {t(isMine ? "demoWorkspaceYouTeach" : "demoWorkspaceYouLearn")}
              </span>
              <SkillChip
                skill={presentedLessonTitle(lesson.skill)}
                tone={isMine ? "offer" : "learn"}
              />
              {exchange.status !== "proposed" && (
                <p className={home.lessonStatus}>
                  {lesson.status === "confirmed" && (
                    <Check size={16} aria-hidden="true" />
                  )}
                  {t(demoSessionStatusKey(exchange, lesson))}
                </p>
              )}
            </li>
          );
        })}
    </ul>
  );
}

function CompletedExchange({
  exchange,
  matchHref,
}: {
  exchange: DemoExchange;
  matchHref: string;
}) {
  const t = useTranslations();
  const learning = exchange.lessons.find(
    ({ role, status }) => role === "learn" && status === "confirmed",
  );
  const result = exchange.financialResult;
  const coinRows = [
    ["demoWalletCoinsReleased", result?.returned],
    ["demoWalletSwapBonus", result?.bonus],
    ["demoWalletLessonTransfer", result?.transfer],
  ] as const;
  return (
    <section
      className={home.completed}
      data-home-state="completed"
      aria-labelledby="demo-home-focus"
    >
      <div className={home.activeCopy}>
        <p className={home.meta}>
          <Check size={18} aria-hidden="true" /> {t("demoHomeCompletedTitle")}
        </p>
        <h2 id="demo-home-focus">
          {learning?.skill ?? t("demoHomeCompletedTitle")}
        </h2>
        <p className={home.learner}>
          <ArtPortrait
            name={exchange.partner}
            synthetic={exchange.partnerSynthetic}
            image={exchange.partnerAvatar}
            size="sm"
          />
          <span>{exchange.partner}</span>
        </p>
        <div className={home.actions}>
          {learning && (
            <Link
              className={styles.primary}
              href={`/demo?view=feedback&exchange=${encodeURIComponent(exchange.id)}&lesson=${encodeURIComponent(learning.id)}`}
            >
              {t("demoFeedbackTitle")}{" "}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          )}
          <Link
            className={learning ? home.textAction : styles.primary}
            href={matchHref}
          >
            {t("demoHomeNextGoal")}
          </Link>
        </div>
      </div>
      <div className={home.settlement}>
        <Image
          className={home.pearl}
          src="/pearl/satin-pearl.webp"
          width={96}
          height={96}
          loading="eager"
          alt=""
        />
        {coinRows.some(([, value]) => Boolean(value)) && (
          <dl className={home.coinStats}>
            {coinRows.map(([label, value]) =>
              value ? (
                <div key={label}>
                  <dt>{t(label)}</dt>
                  <dd>
                    {value > 0 ? "+" : ""}
                    {value} SC
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        )}
        <Link className={home.textAction} href="/demo?view=wallet">
          <SkillCoinMark size={16} /> {t("demoLearningWallet")}{" "}
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function LearningProgress({
  confirmed,
  upcoming,
}: {
  confirmed: Lesson[];
  upcoming?: LessonContext;
}) {
  const { language, translate: t } = useLanguage();
  const copy = demoHomeCopy(language);
  const taken = confirmed.filter(({ role }) => role === "learn");
  const taught = confirmed.length - taken.length;
  const learned = [...new Set(taken.map(({ skill }) => skill))];
  return (
    <section
      className={home.learningProgress}
      aria-labelledby="demo-home-progress"
    >
      <header className={home.sectionHeading}>
        <h2 id="demo-home-progress">{t("demoHomeProgress")}</h2>
        {confirmed.length > 0 && (
          <Link
            className={home.textAction}
            href="/demo?view=sessions&scope=past"
          >
            {t("demoSessionPast")} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
      </header>
      <div className={home.progressBody}>
        {confirmed.length > 0 ? (
          <div className={home.progressHistory}>
            <dl className={home.progressStats}>
              <div>
                <dt>{t("demoHomeLearned")}</dt>
                <dd>{taken.length}</dd>
              </div>
              <div>
                <dt>{t("demoHomeTaught")}</dt>
                <dd>{taught}</dd>
              </div>
            </dl>
            {learned.length > 0 && (
              <ul
                aria-label={copy.completedSkills}
                className={home.progressSkills}
              >
                {learned.map((skill) => (
                  <li key={skill}>
                    <SkillChip
                      skill={presentedLessonTitle(skill)}
                      tone="learn"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p>{t("demoHomeNoProgress")}</p>
        )}
        {upcoming && (
          <Link
            className={home.progressNext}
            href={demoSessionRoomHref(upcoming.exchange.id, upcoming.lesson.id)}
          >
            <CalendarDays size={20} aria-hidden="true" />
            <span>
              <small>{copy.supportedNext}</small>
              <strong>{presentedLessonTitle(upcoming.lesson.skill)}</strong>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}
