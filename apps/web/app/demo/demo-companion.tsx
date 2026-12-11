"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Check,
  Clipboard,
  PencilRuler,
  Send,
  X,
} from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import type { CompanionReply } from "@/src/contracts/demo-companion";
import type { LessonReference } from "@/src/contracts/learning-workspace";
import { useLanguage } from "@/src/i18n/provider";
import { DemoAiSource } from "./demo-ai-controls";
import { KoiMotion } from "./demo-art";
import type { BoardProposal } from "./demo-board-model";
import { companionCopy } from "./demo-companion-copy";
import css from "./demo-companion.module.css";
import workspace from "./demo-workspace.module.css";

type Props = {
  liveAi: boolean;
  reference?: LessonReference;
  skill?: string;
  onBoard?: (proposal: BoardProposal) => void;
};
type Turn = { prompt: string; result: CompanionReply };
const packReply = (answer: CompanionReply) =>
  [answer.title, answer.body, ...answer.items].join("\n");

export function DemoCompanion({ liveAi, reference, skill, onBoard }: Props) {
  const { language } = useLanguage();
  const copy = companionCopy[language];
  const id = useId();
  const [include, setInclude] = useState(!!reference);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [prompt, setPrompt] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "error" | "unsafe">(
    "idle",
  );
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [feedback, setFeedback] = useState("");
  const pending = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const remains = turns.at(-1);

  async function request(message: string) {
    const text = message.trim();
    if (text.length < 2 || pending.current) return;
    pending.current = true;
    setStatus("sending");
    setFeedback("");
    setPrompt(text);
    try {
      const response = await fetch("/api/demo/companion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: liveAi ? "live" : "local",
          locale: language,
          prompt: text,
          previous: turns.slice(-5).map((turn) => turn.prompt),
          context: include ? reference : undefined,
        }),
      });
      if (response.status === 400) {
        setStatus("unsafe");
        return;
      }
      if (!response.ok) throw Error();
      const result: CompanionReply = await response.json();
      setTurns((previous) => [...previous, { prompt: text, result }]);
      setStatus("idle");
      setPrompt("");
      requestAnimationFrame(() => {
        if (log.current) log.current.scrollTop = log.current.scrollHeight;
        input.current?.focus({ preventScroll: true });
      });
    } catch {
      setStatus("error");
    } finally {
      pending.current = false;
    }
  }

  async function save(answer: CompanionReply) {
    try {
      const response = await fetch("/api/demo/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", id: answer.id }),
      });
      if (!response.ok) throw Error();
      setSaved((previous) => new Set([...previous, answer.id]));
      setFeedback(copy.saved);
    } catch {
      setFeedback(copy.savedError);
    }
  }
  async function copyAnswer(answer: CompanionReply) {
    try {
      await window.navigator.clipboard.writeText(packReply(answer));
      setFeedback(copy.copied);
    } catch {
      setFeedback(copy.copyFailed);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void request(prompt);
  }
  return (
    <section className={css.panel} aria-labelledby={`${id}-title`}>
      <header className={css.header}>
        <Image
          src="/pearl/koi-a.svg"
          width={40}
          height={40}
          alt=""
          unoptimized
        />
        <div>
          <h2 id={`${id}-title`}>{copy.title}</h2>
          <p>{copy.intro}</p>
        </div>
      </header>
      {reference ? (
        <label className={css.context}>
          <input
            type="checkbox"
            checked={include}
            onChange={(event) => setInclude(event.currentTarget.checked)}
          />
          <span>
            <strong>
              {copy.context}
              {include && skill ? ` · ${skill}` : ""}
            </strong>
            <span>{include ? copy.contextOn : copy.contextOff}</span>
          </span>
        </label>
      ) : (
        <p className={css.general}>{copy.between}</p>
      )}
      <div
        className={css.conversation}
        role="log"
        aria-label={copy.chat}
        ref={log}
      >
        {turns.map(({ prompt, result }) => (
          <div className={css.turn} key={result.id}>
            <p className={css.question}>{prompt}</p>
            <article className={css.reply}>
              <DemoAiSource mode={result.mode} fallback={result.fallback} />
              <h3>{result.title}</h3>
              <p>{result.body}</p>
              <ol data-answer={result.kind}>
                {result.items.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ol>
              <div className={css.controls}>
                <button
                  type="button"
                  aria-label={copy.copy}
                  title={copy.copy}
                  className={css.icon}
                  onClick={() => void copyAnswer(result)}
                >
                  <Clipboard size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-pressed={saved.has(result.id)}
                  aria-label={copy.save}
                  title={copy.save}
                  className={css.icon}
                  disabled={saved.has(result.id)}
                  onClick={() => void save(result)}
                >
                  {saved.has(result.id) ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <Bookmark size={18} aria-hidden="true" />
                  )}
                </button>
                {onBoard &&
                  (result.kind === "mindmap" ||
                    result.kind === "flowchart" ||
                    result.kind === "cards" ||
                    result.kind === "practice") && (
                    <button
                      type="button"
                      className={workspace.secondary}
                      onClick={() =>
                        onBoard({
                          title: result.title,
                          kind: result.kind as BoardProposal["kind"],
                          items: result.items,
                        })
                      }
                    >
                      <PencilRuler size={17} aria-hidden="true" />
                      {copy.board}
                    </button>
                  )}
              </div>
            </article>
          </div>
        ))}
        {status === "sending" && (
          <div className={css.waiting}>
            <KoiMotion pending />
            <p role="status">{copy.sending}</p>
          </div>
        )}
      </div>
      {!remains && status !== "sending" && (
        <div className={css.starters}>
          {copy.starters.map((starter) => (
            <button
              className={workspace.secondary}
              key={starter}
              type="button"
              onClick={() => void request(starter)}
            >
              {starter}
            </button>
          ))}
        </div>
      )}
      {status === "error" && (
        <div className={css.error} role="alert">
          {copy.error}{" "}
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => void request(prompt)}
          >
            {copy.retry}
          </button>
        </div>
      )}
      {status === "unsafe" && (
        <p className={css.error} role="alert">
          {copy.unsafe}
        </p>
      )}
      {feedback && (
        <p className={css.message} role="status">
          {feedback}
        </p>
      )}
      <form onSubmit={submit} className={css.compose}>
        <label htmlFor={`${id}-prompt`}>{copy.goal}</label>
        <div>
          <textarea
            id={`${id}-prompt`}
            ref={input}
            placeholder={copy.example}
            value={prompt}
            onChange={(event) => setPrompt(event.currentTarget.value)}
            minLength={2}
            maxLength={360}
            rows={2}
            required
          />
          <button
            aria-label={copy.send}
            title={copy.send}
            className={workspace.primary}
            type="submit"
            disabled={status === "sending" || prompt.trim().length < 2}
          >
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
      </form>
      {!reference && (
        <Link className={css.match} href="/demo?view=match">
          {copy.match} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

export function DemoCompanionLauncher({ liveAi }: { liveAi: boolean }) {
  const copy = companionCopy[useLanguage().language];
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className={css.launcher}
        onClick={() => dialog.current?.showModal()}
      >
        <Image
          src="/pearl/koi-a.svg"
          width={26}
          height={26}
          alt=""
          unoptimized
        />
        {copy.open}
      </button>
      <dialog className={css.drawer} ref={dialog} aria-label={copy.title}>
        <button
          type="button"
          className={`${css.icon} ${css.close}`}
          aria-label={copy.close}
          onClick={() => dialog.current?.close()}
        >
          <X size={22} aria-hidden="true" />
        </button>
        <DemoCompanion liveAi={liveAi} />
      </dialog>
    </>
  );
}
