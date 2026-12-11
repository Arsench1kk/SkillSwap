"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Expand,
  Hand,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import {
  boardColors,
  type BoardChange,
  type BoardEntry,
  type BoardObject,
  type BoardSnapshot,
  type LessonReference,
} from "@/src/contracts/learning-workspace";
import { useLanguage } from "@/src/i18n/provider";
import { boardCopy } from "./demo-board-copy";
import {
  boardTemplates,
  objectsForProposal,
  objectsForTemplate,
  type BoardProposal,
} from "./demo-board-model";
import style from "./demo-board.module.css";
import workspace from "./demo-workspace.module.css";

const tools = [
  "select",
  "hand",
  "pen",
  "eraser",
  "text",
  "rectangle",
  "ellipse",
  "arrow",
  "sticky",
] as const;
const icons = [
  MousePointer2,
  Hand,
  Pencil,
  Eraser,
  Type,
  Square,
  Circle,
  ArrowUpRight,
  StickyNote,
];
type Tool = (typeof tools)[number];
type Point = [number, number];
type View = { x: number; y: number; scale: number };
type Edit = {
  id: string;
  before: BoardObject | null;
  after: BoardObject | null;
  version: number;
};
type Drag = {
  start: Point;
  original?: BoardEntry;
  draft?: BoardObject;
  view?: View;
};
const base: View = { x: 0, y: 0, scale: 1 };

export function DemoBoard({
  reference,
  proposal,
  onProposal,
}: {
  reference: LessonReference;
  proposal?: BoardProposal;
  onProposal: () => void;
}) {
  const { language } = useLanguage(),
    copy = boardCopy[language];
  const url =
    "/api/demo/study?" + new URLSearchParams({ view: "board", ...reference });
  const [snapshot, setSnapshot] = useState<BoardSnapshot>();
  const [status, setStatus] = useState<
    "loading" | "saved" | "saving" | "failed" | "conflict"
  >("loading");
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState<BoardObject["color"]>("blue");
  const [stroke, setStroke] = useState(3);
  const [selected, setSelected] = useState<string>();
  const [view, setView] = useState(base);
  const [draft, setDraft] = useState<BoardObject>();
  const [inspecting, setInspecting] = useState(false);
  const [past, setPast] = useState<Edit[][]>([]);
  const [future, setFuture] = useState<Edit[][]>([]);
  const drag = useRef<Drag | null>(null);
  const request = useRef(false);
  const generation = useRef(0);
  const surface = useRef<SVGSVGElement>(null);
  const current = useRef<BoardSnapshot | undefined>(undefined);
  const marker = useId().replaceAll(":", "");
  const ready = snapshot?.editable && status !== "saving";
  const objects = (snapshot?.entries ?? []).filter((entry) => entry.object);
  const active = objects.find((entry) => entry.id === selected);

  const read = useCallback(
    async (signal?: AbortSignal) => {
      if (request.current) return;
      const started = generation.current;
      try {
        const response = await fetch(url, { cache: "no-store", signal });
        if (!response.ok) throw Error();
        const value: BoardSnapshot = await response.json();
        if (
          !signal?.aborted &&
          !request.current &&
          started === generation.current
        ) {
          current.current = value;
          setSnapshot(value);
          setStatus((previous) =>
            previous === "conflict" ? previous : "saved",
          );
        }
      } catch {
        if (!signal?.aborted && !request.current) setStatus("failed");
      }
    },
    [url],
  );

  useEffect(() => {
    const controller = new AbortController();
    void read(controller.signal);
    const timer = window.setInterval(() => {
      if (!document.hidden && !drag.current) void read(controller.signal);
    }, 1000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [read]);

  async function write(changes: BoardChange[]) {
    if (!current.current?.editable || request.current) return;
    request.current = true;
    generation.current++;
    setStatus("saving");
    try {
      const response = await fetch("/api/demo/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "board", ...reference, changes }),
      });
      if (!response.ok && response.status !== 409) throw Error();
      const value: BoardSnapshot = await response.json();
      current.current = value;
      setSnapshot(value);
      setStatus(response.ok ? "saved" : "conflict");
      return response.ok ? value : undefined;
    } catch {
      setStatus("failed");
    } finally {
      request.current = false;
    }
  }

  async function edit(changes: BoardChange[]) {
    const before = current.current;
    const updated = await write(changes);
    if (!updated) return false;
    const history = changes.map(({ id, object }) => ({
      id,
      before: before?.entries.find((row) => row.id === id)?.object ?? null,
      after: object,
      version: updated.entries.find((row) => row.id === id)!.version,
    }));
    setPast((previous) => [...previous.slice(-29), history]);
    setFuture([]);
    return true;
  }

  async function history(direction: "undo" | "redo") {
    const history = direction === "undo" ? past : future;
    const last = history.at(-1);
    if (!last) return;
    const changed = last.some(
      (change) =>
        current.current?.entries.find((row) => row.id === change.id)
          ?.version !== change.version,
    );
    if (changed) {
      setStatus("conflict");
      return;
    }
    const updated = await write(
      last.map((row) => ({
        id: row.id,
        version: row.version,
        object: direction === "undo" ? row.before : row.after,
      })),
    );
    if (!updated) return;
    const reroute = last.map((row) => ({
      ...row,
      version: updated.entries.find((entry) => entry.id === row.id)!.version,
    }));
    const source = direction === "undo" ? setPast : setFuture;
    const target = direction === "undo" ? setFuture : setPast;
    source((previous) => {
      const remaining = previous.slice(0, -1);
      for (const applied of reroute) {
        for (let index = remaining.length - 1; index >= 0; index--) {
          const row = remaining[index].find((edit) => edit.id === applied.id);
          if (!row) continue;
          const expected = direction === "undo" ? row.after : row.before;
          const actual = direction === "undo" ? applied.before : applied.after;
          if (JSON.stringify(expected) === JSON.stringify(actual))
            remaining[index] = remaining[index].map((edit) =>
              edit.id === applied.id
                ? { ...edit, version: applied.version }
                : edit,
            );
          break;
        }
      }
      return remaining;
    });
    target((previous) => [...previous, reroute]);
  }

  async function remove(entry: BoardEntry) {
    if (await edit([{ id: entry.id, version: entry.version, object: null }]))
      setSelected(undefined);
  }

  async function addBoardObjects(items: BoardObject[]) {
    if (!items.length) return false;
    const shift = objects.length
      ? Math.min(
          4000,
          Math.max(...objects.map(({ object }) => object!.x + object!.width)) +
            40,
        )
      : 0;
    const changes = items.map((item) => ({
      id: crypto.randomUUID(),
      version: 0,
      object: { ...item, x: item.x + shift },
    }));
    const stored = await edit(changes);
    if (stored) {
      setSelected(
        changes.find((row) => row.object.kind === "sticky")?.id ??
          changes[0].id,
      );
      setView({ x: shift, y: 0, scale: 1 });
    }
    return stored;
  }

  function panZoom(scale: number) {
    setView((previous) => ({
      ...previous,
      scale: Math.max(0.28, Math.min(3, previous.scale * scale)),
    }));
  }
  function fit() {
    if (!objects.length) {
      setView(base);
      return;
    }
    const items = objects.map(({ object }) => object!);
    const x = Math.min(...items.map((o) => o.x)) - 28;
    const y = Math.min(...items.map((o) => o.y)) - 28;
    const w = Math.max(...items.map((o) => o.x + o.width)) - x + 28;
    const h = Math.max(...items.map((o) => o.y + o.height)) - y + 28;
    const bounds = surface.current!.getBoundingClientRect();
    const canvasW = bounds.width > 0 ? bounds.width : 720;
    setView({ x, y, scale: Math.min(1, canvasW / w, 500 / h) });
  }

  function point(event: PointerEvent<SVGSVGElement>, viewport = view): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      viewport.x + (event.clientX - rect.left) / viewport.scale,
      viewport.y + (event.clientY - rect.top) / viewport.scale,
    ];
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || (!ready && tool !== "hand" && tool !== "select"))
      return;
    const id = (event.target as Element)
      .closest("[data-board-id]")
      ?.getAttribute("data-board-id");
    const entry = objects.find((row) => row.id === id);
    const start = point(event);
    if (tool === "eraser") {
      if (entry) void remove(entry);
      return;
    }
    if (tool === "hand") {
      drag.current = { start, view };
    } else if (tool === "select") {
      setSelected(entry?.id);
      if (!entry || !ready) return;
      setInspecting(false);
      drag.current = { start, original: entry, draft: entry.object! };
    } else {
      setSelected(undefined);
      const kind = tool;
      const draft: BoardObject = {
        kind,
        color,
        stroke,
        x: start[0],
        y: start[1],
        width: 8,
        height: 8,
        ...(kind === "pen" || kind === "arrow"
          ? {
              points: [
                [0, 0],
                [1, 1],
              ] as Point[],
            }
          : {}),
      };
      drag.current = { start, draft };
      setDraft(draft);
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const moving = drag.current;
    if (!moving) return;
    const target = point(event, moving.view ?? view);
    const dx = target[0] - moving.start[0],
      dy = target[1] - moving.start[1];
    if (moving.view) {
      setView({ ...moving.view, x: moving.view.x - dx, y: moving.view.y - dy });
      return;
    }
    const object = moving.draft!;
    if (moving.original?.object) {
      const original = moving.original.object;
      moving.draft = {
        ...object,
        x: Math.round(original.x + dx),
        y: Math.round(original.y + dy),
      };
    } else if (tool === "pen") {
      const points = object.points!;
      const [lastX, lastY] = points.at(-1)!;
      if (points.length < 400 && Math.hypot(lastX - dx, lastY - dy) > 2) {
        const next: [number, number][] = [
          ...points,
          [Math.round(dx), Math.round(dy)],
        ];
        moving.draft = {
          ...object,
          width: Math.max(8, Math.abs(dx), object.width),
          height: Math.max(8, Math.abs(dy), object.height),
          points: next,
        };
      }
    } else if (tool === "arrow") {
      moving.draft = {
        ...object,
        width: Math.max(8, Math.abs(dx)),
        height: Math.max(8, Math.abs(dy)),
        points: [
          [0, 0],
          [Math.round(dx), Math.round(dy)],
        ],
      };
    } else {
      moving.draft = {
        ...object,
        x: Math.min(target[0], moving.start[0]),
        y: Math.min(target[1], moving.start[1]),
        width: Math.max(8, Math.abs(dx)),
        height: Math.max(8, Math.abs(dy)),
      };
    }
    setDraft(moving.draft);
  }

  function stop() {
    const moving = drag.current;
    drag.current = null;
    setDraft(undefined);
    if (!moving?.draft) return;
    const object = moving.draft;
    if (moving.original) {
      const { id, version, object: before } = moving.original;
      if (object.x !== before!.x || object.y !== before!.y)
        void edit([{ id, version, object }]);
      return;
    }
    const id = crypto.randomUUID();
    if (object.kind !== "pen" && object.kind !== "arrow") {
      object.width = object.width <= 8 ? 145 : Math.max(48, object.width);
      object.height = object.height <= 8 ? 82 : Math.max(28, object.height);
    }
    void edit([{ id, version: 0, object }]).then((stored) => {
      if (stored) {
        setSelected(id);
        if (object.kind === "text" || object.kind === "sticky")
          setInspecting(true);
        setTool("select");
      }
    });
  }

  function handleKey(event: KeyboardEvent<SVGSVGElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      void history(event.shiftKey ? "redo" : "undo");
      return;
    }
    if (
      event.key === "Enter" &&
      ready &&
      tool !== "select" &&
      tool !== "hand" &&
      tool !== "eraser"
    ) {
      event.preventDefault();
      const id = crypto.randomUUID();
      const kind = tool;
      const point: Point = [Math.round(view.x + 30), Math.round(view.y + 45)];
      const object: BoardObject = {
        kind,
        color,
        stroke,
        x: point[0],
        y: point[1],
        width: 135,
        height: 70,
        ...(kind === "arrow" || kind === "pen"
          ? {
              points: [
                [0, 0],
                [100, 45],
              ] as Point[],
            }
          : {}),
      };
      void edit([{ id, version: 0, object }]).then((saved) => {
        if (saved) {
          setTool("select");
          setSelected(id);
          setInspecting(true);
        }
      });
      return;
    }
    if (!active?.object || !ready) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      void remove(active);
      return;
    }
    const offset: Record<string, Point> = {
      ArrowLeft: [-8, 0],
      ArrowRight: [8, 0],
      ArrowUp: [0, -8],
      ArrowDown: [0, 8],
    };
    const delta = offset[event.key];
    if (delta) {
      event.preventDefault();
      void edit([
        {
          id: active.id,
          version: active.version,
          object: {
            ...active.object,
            x: active.object.x + delta[0],
            y: active.object.y + delta[1],
          },
        },
      ]);
    }
  }

  function properties(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active?.object) return;
    const data = new FormData(event.currentTarget);
    const width = Number(data.get("width")),
      height = Number(data.get("height"));
    const { object } = active;
    const points = object.points?.map(([x, y]): Point => [
      (x * width) / object.width,
      (y * height) / object.height,
    ]);
    void edit([
      {
        id: active.id,
        version: active.version,
        object: {
          ...object,
          x: Number(data.get("x")),
          y: Number(data.get("y")),
          width,
          height,
          color: data.get("color") as BoardObject["color"],
          stroke: Number(data.get("stroke")),
          text: String(data.get("text") ?? ""),
          points,
        },
      },
    ]);
  }

  function paint(object: BoardObject, id?: string, index?: number) {
    const { x, y, width, height, points, kind, text, stroke, color } = object;
    const chosen = id === selected;
    const lines = text
      ?.split(" ")
      .reduce<string[]>(
        (rows, word) => {
          if (
            (rows.at(-1)?.length ?? 0) + word.length >
            Math.max(10, Math.floor(width / 8))
          )
            rows.push(word);
          else rows[rows.length - 1] += (rows.at(-1) ? " " : "") + word;
          return rows;
        },
        [""],
      )
      .slice(0, Math.max(1, Math.floor((height - 12) / 17)));
    return (
      <g
        key={id ?? index ?? "draft"}
        transform={`translate(${x} ${y})`}
        data-board-id={id}
        data-board-kind={kind}
        data-board-text={text}
        data-color={color}
        className={style.object}
      >
        <title>{text || copy.tools[tools.indexOf(kind)]}</title>
        {kind === "sticky" || kind === "rectangle" ? (
          <rect
            width={width}
            height={height}
            rx={kind === "sticky" ? 3 : 8}
            className={kind === "sticky" ? style.sticky : style.shape}
            strokeWidth={stroke}
          />
        ) : null}
        {kind === "ellipse" && (
          <ellipse
            cx={width / 2}
            cy={height / 2}
            rx={width / 2}
            ry={height / 2}
            className={style.shape}
            strokeWidth={stroke}
          />
        )}
        {(kind === "pen" || kind === "arrow") && (
          <polyline
            points={points?.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke="var(--board-strong)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd={
              kind === "arrow"
                ? `url(#arrow-${marker}${index === undefined ? "" : "-preview"})`
                : undefined
            }
          />
        )}
        {kind === "text" && (
          <rect width={width} height={height} fill="transparent" />
        )}
        {lines?.map((line, index) => (
          <text key={index} x={kind === "text" ? 2 : 10} y={19 + index * 17}>
            {line}
          </text>
        ))}
        {id && chosen && (
          <rect width={width} height={height} className={style.outline} />
        )}
      </g>
    );
  }

  function renderControl(
    label: string,
    Icon: typeof Plus,
    run: () => void,
    disabled = false,
  ) {
    return (
      <button
        className={style.icon}
        type="button"
        aria-label={label}
        title={label}
        onClick={run}
        disabled={disabled}
      >
        <Icon size={18} aria-hidden="true" />
      </button>
    );
  }

  return (
    <section className={style.board} aria-labelledby="demo-board-title">
      <header className={style.heading}>
        <div>
          <h2 id="demo-board-title">{copy.title}</h2>
          <p>{snapshot && !snapshot.editable ? copy.archive : copy.shared}</p>
        </div>
        <p className={style.save} role="status">
          {copy[status === "loading" ? "connecting" : status]}
        </p>
        {status === "failed" &&
          renderControl(copy.retry, Redo2, () => void read())}
      </header>
      {proposal && (
        <section className={style.preview} aria-label={copy.preview}>
          <h3>{copy.preview}</h3>
          <strong>{proposal.title}</strong>
          <svg
            className={style.previewDiagram}
            viewBox={`0 0 510 ${Math.max(220, ...objectsForProposal(proposal).map(({ y, height }) => y + height + 16))}`}
            aria-hidden="true"
          >
            <defs>
              <marker
                id={`arrow-${marker}-preview`}
                refX="8"
                refY="4"
                markerWidth="8"
                markerHeight="8"
                orient="auto"
              >
                <path d="M0 0L8 4L0 8" fill="context-stroke" />
              </marker>
            </defs>
            {objectsForProposal(proposal).map((object, index) =>
              paint(object, undefined, index),
            )}
          </svg>
          <ol className={style.sr}>
            {proposal.items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ol>
          <div className={style.actions}>
            <button
              type="button"
              className={workspace.primary}
              disabled={!ready}
              onClick={() =>
                void addBoardObjects(objectsForProposal(proposal)).then(
                  (saved) => {
                    if (saved) onProposal();
                  },
                )
              }
            >
              {copy.insert}
            </button>
            <button
              type="button"
              className={workspace.secondary}
              onClick={onProposal}
            >
              {copy.dismiss}
            </button>
          </div>
        </section>
      )}
      <div className={style.workbench}>
        <div className={style.toolbar}>
          {icons.map((Icon, index) => {
            const name = tools[index];
            return (
              <button
                className={style.icon}
                key={name}
                type="button"
                aria-label={copy.tools[index]}
                title={copy.tools[index]}
                aria-pressed={tool === name}
                onClick={() => setTool(name)}
                disabled={name !== "select" && name !== "hand" && !ready}
              >
                <Icon size={18} aria-hidden="true" />
              </button>
            );
          })}
          <span className={style.separator} />
          <label className={style.swatch} title={copy.color}>
            <span className={style.sr}>{copy.color}</span>
            <select
              value={color}
              onChange={(event) =>
                setColor(event.currentTarget.value as BoardObject["color"])
              }
              data-color={color}
              disabled={!ready}
            >
              {boardColors.map((name, index) => (
                <option value={name} key={name}>
                  {copy.colors[index]}
                </option>
              ))}
            </select>
          </label>
          <label className={style.thickness} title={copy.stroke}>
            <span className={style.sr}>{copy.stroke}</span>
            <select
              value={stroke}
              onChange={(event) => setStroke(Number(event.currentTarget.value))}
              disabled={!ready}
            >
              {[1, 2, 3, 5, 8, 12].map((number) => (
                <option key={number}>{number}</option>
              ))}
            </select>
          </label>
          {renderControl(
            copy.undo,
            Undo2,
            () => void history("undo"),
            !past.length || !ready,
          )}
          {renderControl(
            copy.redo,
            Redo2,
            () => void history("redo"),
            !future.length || !ready,
          )}
          {renderControl(
            copy.delete,
            Trash2,
            () => {
              if (active) void remove(active);
            },
            !active || !ready,
          )}
        </div>
        <div className={style.canvas}>
          {snapshot && !objects.length && !draft && (
            <p className={style.empty}>{copy.empty}</p>
          )}
          <svg
            tabIndex={0}
            className={style.surface}
            data-tool={tool}
            aria-label={copy.space}
            ref={surface}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={stop}
            onPointerCancel={() => {
              drag.current = null;
              setDraft(undefined);
            }}
            onKeyDown={handleKey}
          >
            <defs>
              <marker
                id={`arrow-${marker}`}
                refX="8"
                refY="4"
                markerWidth="8"
                markerHeight="8"
                orient="auto"
              >
                <path d="M0 0L8 4L0 8" fill="context-stroke" />
              </marker>
            </defs>
            <g
              transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}
            >
              {objects.map((row) =>
                paint(
                  drag.current?.original?.id === row.id && draft
                    ? draft
                    : row.object!,
                  row.id,
                ),
              )}
              {draft && !drag.current?.original && paint(draft)}
            </g>
          </svg>
          <div className={style.zoom}>
            {renderControl(copy.minus, Minus, () => panZoom(0.8))}
            <span>{Math.round(view.scale * 100)}%</span>
            {renderControl(copy.plus, Plus, () => panZoom(1.25))}
            {renderControl(copy.fit, Expand, fit)}
          </div>
        </div>
      </div>
      <div className={style.under}>
        <details className={style.tools}>
          <summary>{copy.more}</summary>
          <p>{copy.templateHelp}</p>
          <div className={style.actions}>
            {boardTemplates.map((template, index) => (
              <button
                key={template}
                type="button"
                className={workspace.secondary}
                disabled={!ready}
                onClick={() => {
                  if (template === "blank") {
                    setView(base);
                    setSelected(undefined);
                    setTool("select");
                    return;
                  }
                  void addBoardObjects(
                    objectsForTemplate(template, copy.templates[index], [
                      ...copy.examples[index],
                    ]),
                  );
                }}
              >
                {copy.templates[index]}
              </button>
            ))}
          </div>
        </details>
        <details
          className={style.tools}
          open={inspecting}
          onToggle={(event) => setInspecting(event.currentTarget.open)}
        >
          <summary>{copy.editing}</summary>
          <label className={style.inspectSelect}>
            {copy.objects}
            <select
              value={selected ?? ""}
              onChange={(event) =>
                setSelected(event.currentTarget.value || undefined)
              }
            >
              <option value="">{copy.choose}</option>
              {objects.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {item.object?.text ||
                    `${copy.tools[tools.indexOf(item.object!.kind)]} ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
          {active?.object && ready && (
            <form
              className={style.properties}
              key={`${active.id}-${active.version}`}
              onSubmit={properties}
            >
              {active.object.kind !== "pen" &&
                active.object.kind !== "arrow" && (
                  <label className={style.full}>
                    {copy.editText}
                    <textarea
                      name="text"
                      maxLength={400}
                      defaultValue={active.object.text}
                    />
                  </label>
                )}
              {[
                [copy.x, "x", active.object.x, -4000, 8000],
                [copy.y, "y", active.object.y, -4000, 8000],
                [copy.width, "width", active.object.width, 8, 4000],
                [copy.height, "height", active.object.height, 8, 4000],
              ].map(([label, name, value, min, max]) => (
                <label key={name}>
                  {label}
                  <input
                    type="number"
                    name={String(name)}
                    defaultValue={Math.round(Number(value))}
                    min={min}
                    max={max}
                    required
                  />
                </label>
              ))}
              <label>
                {copy.color}
                <select name="color" defaultValue={active.object.color}>
                  {boardColors.map((name, index) => (
                    <option value={name} key={name}>
                      {copy.colors[index]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {copy.stroke}
                <input
                  name="stroke"
                  type="number"
                  min="1"
                  max="12"
                  defaultValue={active.object.stroke}
                  required
                />
              </label>
              <button className={workspace.primary} type="submit">
                {copy.apply}
              </button>
            </form>
          )}
        </details>
      </div>
    </section>
  );
}
