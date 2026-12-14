"use client";

import { useDemoPreferences } from "./demo-preferences";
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
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  companionDiagramKind,
  type CompanionReply,
} from "@/src/contracts/demo-companion";
import type { LessonReference } from "@/src/contracts/learning-workspace";
import { useLanguage } from "@/src/i18n/provider";
import { KoiMotion } from "./demo-art";
import type { BoardProposal } from "./demo-board-model";
import { DemoAiFallbackHint } from "./demo-ai-controls";
import { companionCopy } from "./demo-companion-copy";
import css from "./demo-companion.module.css";
import workspace from "./demo-workspace.module.css";

type Phase = "before" | "during" | "after";
type Props = {
  liveAi: boolean;
  liveBoard?: boolean;
  reference?: LessonReference;
  skill?: string;
  phase?: Phase;
  onBoard?: (proposal: BoardProposal) => void;
  onMatch?: () => void;
};
type Turn = { prompt: string; result: CompanionReply; context: string };
const packReply = (answer: CompanionReply) =>
  [answer.title, answer.body, ...answer.items].join("\n");

function useConversation() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return {
    turns,
    setTurns,
    saved,
    setSaved,
    checked,
    setChecked,
    drafts,
    setDrafts,
  };
}

const ConversationContext = createContext<ReturnType<
  typeof useConversation
> | null>(null);

export function DemoCompanionProvider({ children }: { children: ReactNode }) {
  const state = useConversation();
  return (
    <ConversationContext.Provider value={state}>
      {children}
    </ConversationContext.Provider>
  );
}

export function DemoCompanion({
  liveAi,
  liveBoard = liveAi,
  reference,
  skill,
  phase,
  onBoard,
  onMatch,
}: Props) {
  const { language } = useLanguage();
  const copy = companionCopy[language];
  const id = useId();
  const local = useConversation();
  const {
    turns,
    setTurns,
    saved,
    setSaved,
    checked,
    setChecked,
    drafts,
    setDrafts,
  } = useContext(ConversationContext) ?? local;
  const { settings } = useDemoPreferences();
  const [contextChoice, setInclude] = useState<boolean>();
  const include = Boolean(
    reference && (contextChoice ?? settings.context ?? true),
  );
  const [status, setStatus] = useState<"idle" | "sending" | "error" | "unsafe">(
    "idle",
  );
  const [feedback, setFeedback] = useState("");
  const pending = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const remains = turns.at(-1);
  const context =
    include && reference ? `${reference.exchange}/${reference.lesson}` : "";
  const phaseLabel = phase ? copy[phase] : undefined;
  const draftKey = reference
    ? `${reference.exchange}/${reference.lesson}`
    : "general";
  const prompt = drafts[draftKey] ?? "";

  function setPrompt(text: string) {
    setDrafts((previous) => ({ ...previous, [draftKey]: text }));
  }

  function toggleCheck(key: string) {
    setChecked((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function request(message: string) {
    const text = message.trim();
    if (text.length < 2 || pending.current) return;
    pending.current = true;
    setStatus("sending");
    setFeedback("");
    setPrompt(text);
    const recent = turns.filter((turn) => turn.context === context).slice(-5);
    try {
      const response = await fetch("/api/demo/companion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: (companionDiagramKind(text) ? liveBoard : liveAi)
            ? "live"
            : "local",
          locale: settings.reply ?? language,
          prompt: text,
          previous: recent.map((turn) => turn.prompt),
          previousReply: recent.at(-1)?.result.id,
          context: include ? reference : undefined,
        }),
      });
      if (response.status === 400) {
        setStatus("unsafe");
        return;
      }
      if (!response.ok) throw Error();
      const result: CompanionReply = await response.json();
      setTurns((previous) => [
        ...previous.slice(-19),
        { prompt: text, result, context },
      ]);
      setStatus("idle");
      if (!result.fallback) setPrompt("");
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
          {(liveAi || liveBoard) && <p>{copy.accuracy}</p>}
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
            <span>
              {include
                ? [phaseLabel, copy.contextOn].filter(Boolean).join(" · ")
                : copy.contextOff}
            </span>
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
              <p className={css.source}>
                {result.mode === "live"
                  ? copy.live
                  : result.fallback
                    ? copy.fallback
                    : result.localOnly
                      ? copy.local
                      : copy.demo}
              </p>
              <DemoAiFallbackHint fallback={result.fallback} />
              <h3>{result.title}</h3>
              <p>{result.body}</p>
              <ol data-answer={result.kind}>
                {result.items.map((item, index) => (
                  <li key={index}>
                    {result.kind === "checklist" ? (
                      <label className={css.checkItem}>
                        <input
                          type="checkbox"
                          checked={checked.has(`${result.id}/${index}`)}
                          onChange={() => toggleCheck(`${result.id}/${index}`)}
                        />
                        <span>{item}</span>
                      </label>
                    ) : (
                      item
                    )}
                  </li>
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
                {!result.limited && (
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
                )}
                {onBoard &&
                  !result.localOnly &&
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
        <Link className={css.match} href="/demo?view=match" onClick={onMatch}>
          {copy.match} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

export function DemoCompanionLauncher({
  iconOnly = false,
  liveAi,
  liveBoard = liveAi,
  reference,
  skill,
  phase,
  onBoard,
}: Props & { iconOnly?: boolean }) {
  const copy = companionCopy[useLanguage().language];
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function show() {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    if (window.matchMedia("(max-width: 767px)").matches) panel.showModal();
    else panel.show();
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      const panel = dialog.current;
      if (
        event.key === "Escape" &&
        panel?.open &&
        !panel.matches(":modal") &&
        !document.querySelector("dialog:modal, [popover]:popover-open")
      )
        panel.close();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={css.launcher}
        aria-label={copy.open}
        title={copy.open}
        aria-expanded={open}
        onClick={show}
      >
        <Image
          src="/pearl/koi-a.svg"
          width={26}
          height={26}
          alt=""
          unoptimized
        />
        {!iconOnly && <span>{copy.title}</span>}
      </button>
      <dialog
        className={css.drawer}
        ref={dialog}
        aria-label={copy.title}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        <button
          type="button"
          className={`${css.icon} ${css.close}`}
          aria-label={copy.close}
          onClick={() => dialog.current?.close()}
        >
          <X size={22} aria-hidden="true" />
        </button>
        {open && (
          <DemoCompanion
            liveAi={liveAi}
            liveBoard={liveBoard}
            reference={reference}
            skill={skill}
            phase={phase}
            onMatch={() => dialog.current?.close()}
            onBoard={
              onBoard &&
              ((proposal) => {
                if (dialog.current?.matches(":modal")) dialog.current.close();
                onBoard(proposal);
              })
            }
          />
        )}
      </dialog>
    </>
  );
}
