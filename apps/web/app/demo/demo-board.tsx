"use client";

import { UnsavedGuard } from "./use-unsaved-guard";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  ArrowUpRight,
  Circle,
  Crosshair,
  CopyPlus,
  LayoutTemplate,
  Ellipsis,
  Palette,
  Shapes,
  SlidersHorizontal,
  X,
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
  boardBounds,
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
  Crosshair,
  CopyPlus,
  LayoutTemplate,
  Ellipsis,
  Palette,
  Shapes,
  SlidersHorizontal,
  X,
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
type Corner = "nw" | "ne" | "sw" | "se" | "first" | "last";
type Drag = {
  start: Point;
  original?: BoardEntry;
  draft?: BoardObject;
  view: View;
  pan?: boolean;
  handle?: Corner;
};
const base: View = { x: 0, y: 0, scale: 1 };
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const boardCoordinate = (value: number) =>
  clamp(Math.round(value), -4000, 8000);
const dimension = (value: number) => clamp(Math.round(value), 8, 4000);
const zoomLevel = (value: number) => clamp(value, 0.15, 3.5);
const handles = ["nw", "ne", "sw", "se"] as const;
const midPoint = ([a, b]: Point[]): Point => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
];
const span = ([a, b]: Point[]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function resizeObject(
  object: BoardObject,
  handle: Corner,
  dx: number,
  dy: number,
): BoardObject {
  if ((handle === "first" || handle === "last") && object.points) {
    const points = object.points.map(([x, y]): Point => [
      x + object.x,
      y + object.y,
    ]);
    const index = handle === "first" ? 0 : points.length - 1;
    points[index] = [
      boardCoordinate(points[index][0] + dx),
      boardCoordinate(points[index][1] + dy),
    ];
    const x = Math.min(...points.map(([x]) => x));
    const y = Math.min(...points.map(([, y]) => y));
    return {
      ...object,
      x,
      y,
      width: dimension(Math.max(...points.map(([u]) => u)) - x),
      height: dimension(Math.max(...points.map(([, v]) => v)) - y),
      points: points.map(([u, v]) => [
        boardCoordinate(u - x),
        boardCoordinate(v - y),
      ]),
    };
  }
  const west = handle.endsWith("w"),
    north = handle.startsWith("n");
  const width = dimension(object.width + (west ? -dx : dx));
  const height = dimension(object.height + (north ? -dy : dy));
  return {
    ...object,
    width,
    height,
    x: boardCoordinate(west ? object.x + object.width - width : object.x),
    y: boardCoordinate(north ? object.y + object.height - height : object.y),
    points: object.points?.map(([x, y]) => [
      boardCoordinate((x * width) / object.width),
      boardCoordinate((y * height) / object.height),
    ]),
  };
}

function BoardControl({
  label,
  icon: Icon,
  onClick,
  disabled = false,
}: {
  label: string;
  icon: typeof Plus;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={style.icon}
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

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
  const [draftId, setDraftId] = useState<string>();
  const [inspecting, setInspecting] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    version: number;
    object: BoardObject;
    text: string;
  }>();
  const [failedEdit, setFailedEdit] = useState<{
    changes: BoardChange[];
    direction?: "undo" | "redo";
  }>();
  const unsaved = status === "saving" || Boolean(failedEdit);
  const leaveCopy = {
    en: "A board change has not been saved. Leave without saving?",
    ru: "Изменение на доске не сохранено. Выйти без сохранения?",
    kk: "Тақтадағы өзгеріс сақталмады. Сақтамай шығу керек пе?",
  }[language];

  const contacts = useRef(new Map<number, Point>());
  const pinch = useRef<{ fingers: Point[]; view: View } | undefined>(undefined);
  const panPointer = useRef<number | undefined>(undefined);
  const gallery = useRef<HTMLDialogElement>(null);
  const galleryOpener = useRef<HTMLButtonElement>(null);
  const precision = useRef<HTMLDialogElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const textDialog = useRef<HTMLDialogElement>(null);
  const [past, setPast] = useState<Edit[][]>([]);
  const [future, setFuture] = useState<Edit[][]>([]);
  const drag = useRef<Drag | null>(null);
  const request = useRef(false);
  const generation = useRef(0);
  const surface = useRef<SVGSVGElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const selectionControls = useRef<HTMLDivElement>(null);
  const zoomControls = useRef<HTMLDivElement>(null);
  const current = useRef<BoardSnapshot | undefined>(undefined);
  const marker = useId().replaceAll(":", "");
  const ready = snapshot?.editable && status !== "saving" && !failedEdit;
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
          if (!value.editable) setFailedEdit(undefined);
          setStatus((previous) =>
            value.editable && previous === "conflict" ? previous : "saved",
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
    const initialRead = window.setTimeout(
      () => void read(controller.signal),
      0,
    );
    const timer = window.setInterval(() => {
      if (!document.hidden && !drag.current) void read(controller.signal);
    }, 1000);
    return () => {
      controller.abort();
      window.clearTimeout(initialRead);
      window.clearInterval(timer);
    };
  }, [read]);

  async function write(changes: BoardChange[], direction?: "undo" | "redo") {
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
      setFailedEdit(undefined);
      current.current = value;
      setSnapshot(value);
      setStatus(response.ok ? "saved" : "conflict");
      return response.ok ? value : undefined;
    } catch {
      setFailedEdit({ changes, direction });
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
      setFailedEdit(undefined);
      setStatus("conflict");
      return;
    }
    const updated = await write(
      last.map((row) => ({
        id: row.id,
        version: row.version,
        object: direction === "undo" ? row.before : row.after,
      })),
      direction,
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

  function retry() {
    if (!failedEdit) return void read();
    if (failedEdit.direction) return void history(failedEdit.direction);
    void edit(failedEdit.changes);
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

  function panZoom(factor: number) {
    const bounds = surface.current?.getBoundingClientRect();
    const px = (bounds?.width ?? 0) / 2,
      py = (bounds?.height ?? 0) / 2;
    setView((previous) => {
      const scale = zoomLevel(previous.scale * factor);
      return {
        scale,
        x: previous.x + px / previous.scale - px / scale,
        y: previous.y + py / previous.scale - py / scale,
      };
    });
  }

  function fit() {
    const bounds = surface.current?.getBoundingClientRect();
    if (!objects.length || !bounds?.width || !bounds.height) {
      setView(base);
      return;
    }
    const content = boardBounds(objects.map(({ object }) => object!));
    const overlappingTop = (element: HTMLDivElement | null) => {
      const rect = element?.getBoundingClientRect();
      return rect && rect.top < bounds.bottom && rect.bottom > bounds.top
        ? rect.bottom - bounds.top
        : 0;
    };
    const bottomControl = zoomControls.current?.getBoundingClientRect();
    // Selection handles extend 18 screen pixels beyond the object.
    const inset = 24;
    const top =
      Math.max(
        overlappingTop(toolbar.current),
        overlappingTop(selectionControls.current),
      ) + inset;
    const bottom =
      (bottomControl ? bottomControl.top - bounds.top : bounds.height) - inset;
    const safeHeight = Math.max(1, bottom - top);
    const scale = zoomLevel(
      Math.min(
        1,
        Math.max(1, bounds.width - 44) / content.width,
        safeHeight / content.height,
      ),
    );
    setView({
      x: content.left + (content.width - bounds.width / scale) / 2,
      y: content.top + (content.height - (top + bottom) / scale) / 2,
      scale,
    });
  }

  function centerSelection(object: BoardObject) {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds) return;
    setView((previous) => {
      const scale = Math.max(0.8, previous.scale);
      return {
        scale,
        x: object.x + object.width / 2 - bounds.width / (2 * scale),
        y: object.y + object.height / 2 - bounds.height / (2 * scale),
      };
    });
  }

  function localPoint(event: PointerEvent<SVGSVGElement>): Point {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  }

  function world([x, y]: Point, viewport: View): Point {
    return [viewport.x + x / viewport.scale, viewport.y + y / viewport.scale];
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    const local = localPoint(event);
    if (event.pointerType === "touch") {
      contacts.current.set(event.pointerId, local);
      event.currentTarget.setPointerCapture(event.pointerId);
      if (contacts.current.size >= 2) {
        if (contacts.current.size === 2)
          pinch.current = { fingers: [...contacts.current.values()], view };
        drag.current = null;
        setDraft(undefined);
        setDraftId(undefined);
        panPointer.current = undefined;
        return;
      }
    }
    if (!ready && tool !== "hand" && tool !== "select") return;
    const target = event.target as Element;
    const id = target.closest("[data-board-id]")?.getAttribute("data-board-id");
    const entry = objects.find((row) => row.id === id);
    const handle = target.getAttribute("data-resize-handle") as Corner | null;
    const origin = world(local, view);
    if (tool === "eraser") {
      if (entry) void remove(entry);
      return;
    }
    if (
      tool === "hand" ||
      (tool === "select" && !entry && event.pointerType === "touch")
    ) {
      drag.current = { start: origin, view, pan: true };
    } else if (tool === "select") {
      setSelected(entry?.id);
      if (!entry || !ready) return;
      drag.current = {
        start: origin,
        view,
        original: entry,
        draft: entry.object!,
        handle: handle ?? undefined,
      };
    } else {
      setSelected(undefined);
      const kind = tool;
      const draft: BoardObject = {
        kind,
        color,
        stroke,
        x: origin[0],
        y: origin[1],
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
      drag.current = { start: origin, view, draft };
      setDraft(draft);
    }
    panPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const local = localPoint(event);
    if (contacts.current.has(event.pointerId))
      contacts.current.set(event.pointerId, local);
    if (pinch.current) {
      if (contacts.current.size === 2) {
        const { fingers, view: initial } = pinch.current;
        const next = [...contacts.current.values()];
        const scale = zoomLevel(
          (initial.scale * span(next)) / Math.max(1, span(fingers)),
        );
        const [anchorX, anchorY] = world(midPoint(fingers), initial);
        const [x, y] = midPoint(next);
        setView({ x: anchorX - x / scale, y: anchorY - y / scale, scale });
      }
      return;
    }
    const moving = drag.current;
    if (!moving || panPointer.current !== event.pointerId) return;
    const target = world(local, moving.view);
    const dx = target[0] - moving.start[0],
      dy = target[1] - moving.start[1];
    if (moving.pan) {
      setView({ ...moving.view, x: moving.view.x - dx, y: moving.view.y - dy });
      return;
    }
    const object = moving.draft!;
    if (moving.original?.object) {
      const original = moving.original.object;
      moving.draft = moving.handle
        ? resizeObject(original, moving.handle, dx, dy)
        : {
            ...original,
            x: boardCoordinate(original.x + dx),
            y: boardCoordinate(original.y + dy),
          };
    } else if (tool === "pen") {
      const points = object.points!;
      const [lastX, lastY] = points.at(-1)!;
      if (points.length < 400 && Math.hypot(lastX - dx, lastY - dy) > 2) {
        moving.draft = {
          ...object,
          width: dimension(Math.max(Math.abs(dx), object.width)),
          height: dimension(Math.max(Math.abs(dy), object.height)),
          points: [...points, [boardCoordinate(dx), boardCoordinate(dy)]],
        };
      }
    } else if (tool === "arrow") {
      moving.draft = {
        ...object,
        width: dimension(Math.abs(dx)),
        height: dimension(Math.abs(dy)),
        points: [
          [0, 0],
          [boardCoordinate(dx), boardCoordinate(dy)],
        ],
      };
    } else {
      moving.draft = {
        ...object,
        x: boardCoordinate(Math.min(target[0], moving.start[0])),
        y: boardCoordinate(Math.min(target[1], moving.start[1])),
        width: dimension(Math.abs(dx)),
        height: dimension(Math.abs(dy)),
      };
    }
    setDraftId(moving.original?.id);
    setDraft(moving.draft);
  }

  function stop(event: PointerEvent<SVGSVGElement>, cancel = false) {
    contacts.current.delete(event.pointerId);
    if (pinch.current) {
      if (!contacts.current.size) pinch.current = undefined;
      return;
    }
    if (panPointer.current !== event.pointerId) return;
    panPointer.current = undefined;
    const moving = drag.current;
    drag.current = null;
    setDraft(undefined);
    setDraftId(undefined);
    if (cancel || !moving?.draft) return;
    const object = moving.draft;
    if (moving.original) {
      const { id, version, object: before } = moving.original;
      if (
        object.x !== before!.x ||
        object.y !== before!.y ||
        object.width !== before!.width ||
        object.height !== before!.height ||
        object.points !== before!.points
      )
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
        setTool("select");
      }
    });
  }

  function beginText(entry: BoardEntry) {
    if (
      !ready ||
      !entry.object ||
      entry.object.kind === "pen" ||
      entry.object.kind === "arrow"
    )
      return;
    setSelected(entry.id);
    if (status === "conflict") setStatus("saved");
    setEditing({
      id: entry.id,
      version: entry.version,
      object: entry.object,
      text: entry.object.text ?? "",
    });
    textDialog.current?.showModal();
    requestAnimationFrame(() => textInput.current?.focus());
  }

  function activateText(event: MouseEvent<SVGSVGElement>) {
    const objectSelector = "[data-board-id]";
    const object =
      (event.target as Element).closest(objectSelector) ??
      document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest(objectSelector);
    const id = object?.getAttribute("data-board-id");
    const entry = objects.find((row) => row.id === id);
    if (entry) beginText(entry);
  }

  async function updateText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const { id, version, object, text } = editing;
    if (await edit([{ id, version, object: { ...object, text } }]))
      textDialog.current?.close();
  }

  function selectColor(next: BoardObject["color"]) {
    setColor(next);
    if (!active?.object) return;
    void edit([
      {
        id: active.id,
        version: active.version,
        object: { ...active.object, color: next },
      },
    ]);
  }

  function selectStroke(next: number) {
    setStroke(next);
    if (!active?.object) return;
    void edit([
      {
        id: active.id,
        version: active.version,
        object: { ...active.object, stroke: next },
      },
    ]);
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
    if (event.key === "Enter") {
      event.preventDefault();
      beginText(active);
      return;
    }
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
            x: boardCoordinate(active.object.x + delta[0]),
            y: boardCoordinate(active.object.y + delta[1]),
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
          points,
        },
      },
    ]).then((saved) => {
      if (saved) precision.current?.close();
    });
  }

  function paint(
    object: BoardObject,
    id?: string,
    index?: number,
    branch = "preview",
  ) {
    const { x, y, width, height, points, kind, text, stroke, color } = object;
    const chosen = Boolean(id && id === selected);
    const coords: [Corner, Point][] =
      kind === "arrow" && points
        ? [
            ["first", points[0]],
            ["last", points.at(-1)!],
          ]
        : handles.map((handle) => [
            handle,
            [
              handle.endsWith("w") ? 0 : width,
              handle.startsWith("n") ? 0 : height,
            ],
          ]);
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
                ? `url(#arrow-${marker}${index === undefined ? "" : `-${branch}`})`
                : undefined
            }
          />
        )}
        {kind === "text" && (
          <rect width={width} height={height} fill="transparent" />
        )}
        {text && width > 20 && height > 10 && (
          <foreignObject
            x={10}
            y={8}
            width={width - 20}
            height={height - 10}
            className={style.objectText}
          >
            <div>{text}</div>
          </foreignObject>
        )}
        {chosen && (
          <>
            <rect width={width} height={height} className={style.outline} />
            {ready &&
              tool === "select" &&
              coords.map(([handle, [cx, cy]]) => (
                <g key={handle}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={18 / view.scale}
                    fill="transparent"
                    className={style.resizeTarget}
                    data-resize-handle={handle}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={4.5 / view.scale}
                    className={style.resizeDot}
                    pointerEvents="none"
                  />
                </g>
              ))}
          </>
        )}
      </g>
    );
  }

  function diagram(items: BoardObject[], suffix: string) {
    const { left, top, width, height } = boardBounds(items);
    const padding = 16;
    return (
      <svg
        className={style.previewDiagram}
        width={width + padding * 2}
        height={height + padding * 2}
        viewBox={`${left - padding} ${top - padding} ${width + padding * 2} ${height + padding * 2}`}
        aria-hidden="true"
      >
        <defs>
          <marker
            id={`arrow-${marker}-${suffix}`}
            refX="8"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            orient="auto"
          >
            <path d="M0 0L8 4L0 8" fill="context-stroke" />
          </marker>
        </defs>
        {items.map((object, index) => paint(object, undefined, index, suffix))}
      </svg>
    );
  }

  function toolButton(name: Tool) {
    const index = tools.indexOf(name),
      Icon = icons[index];
    return (
      <button
        type="button"
        className={style.icon}
        key={name}
        aria-label={copy.tools[index]}
        title={copy.tools[index]}
        aria-pressed={tool === name}
        disabled={!ready && name !== "hand" && name !== "select"}
        onClick={() => {
          setTool(name);
          const open = document.activeElement?.closest("details");
          if (open) open.open = false;
        }}
      >
        <Icon size={19} aria-hidden="true" />
      </button>
    );
  }

  function visualPalette() {
    return (
      <div className={style.samples} role="group" aria-label={copy.color}>
        {boardColors.map((name, index) => (
          <button
            type="button"
            className={style.colorSample}
            key={name}
            data-color={name}
            aria-label={copy.colors[index]}
            title={copy.colors[index]}
            aria-pressed={(active?.object?.color ?? color) === name}
            disabled={!ready}
            onClick={() => selectColor(name)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
    );
  }

  async function duplicate(entry: BoardEntry) {
    if (!entry.object) return;
    const id = crypto.randomUUID(),
      object = {
        ...entry.object,
        x: boardCoordinate(entry.object.x + 24),
        y: boardCoordinate(entry.object.y + 24),
      };
    if (await edit([{ id, version: 0, object }])) setSelected(id);
  }

  const templateShapes =
    tool === "ellipse" || tool === "rectangle" || tool === "arrow";
  const shapeIcon = templateShapes ? icons[tools.indexOf(tool)] : Shapes;
  const ShapeIcon = shapeIcon;
  const hasSelection = Boolean(active?.object && ready);
  return (
    <section
      className={style.board}
      aria-labelledby="demo-board-title"
      data-skill-board=""
      data-read-only={snapshot && !snapshot.editable ? "true" : undefined}
    >
      <UnsavedGuard dirty={unsaved} warning={leaveCopy} />
      <header className={style.heading}>
        <div className={style.boardTitle}>
          <h2 id="demo-board-title">{copy.title}</h2>
          <span>
            {snapshot && !snapshot.editable ? copy.archive : copy.shared}
          </span>
        </div>
        <div
          className={style.sync}
          data-status={failedEdit ? "failed" : status}
        >
          <span className={style.signal} aria-hidden="true" />
          <p className={style.save} role="status">
            {failedEdit
              ? copy.queued
              : copy[status === "loading" ? "connecting" : status]}
          </p>
          {(failedEdit || status === "failed") && (
            <BoardControl label={copy.retry} icon={Redo2} onClick={retry} />
          )}
        </div>
      </header>

      {proposal && (
        <section className={style.preview} aria-label={copy.preview}>
          <div className={style.previewText}>
            <div>
              <h3>{copy.preview}</h3>
              <strong>{proposal.title}</strong>
            </div>
            <p>{copy.insertionHelp}</p>
            <ol className={style.sr}>
              {proposal.items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ol>
          </div>
          <div
            className={style.proposalDiagram}
            role="group"
            aria-label={proposal.title}
            tabIndex={0}
          >
            {diagram(objectsForProposal(proposal), "preview")}
          </div>
          <div className={style.actions}>
            <button
              className={workspace.primary}
              type="button"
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
              className={workspace.secondary}
              type="button"
              onClick={onProposal}
            >
              {copy.dismiss}
            </button>
          </div>
        </section>
      )}

      <div className={style.workbench}>
        <div
          ref={toolbar}
          className={style.toolbar}
          role="group"
          aria-label={copy.controls}
        >
          {toolButton("select")}
          {toolButton("hand")}
          {toolButton("pen")}
          {toolButton("sticky")}
          <details className={style.menu}>
            <summary
              className={style.icon}
              aria-label={copy.shapes}
              title={copy.shapes}
              data-active={templateShapes}
            >
              <ShapeIcon size={18} aria-hidden="true" />
            </summary>
            <div className={style.menuPanel}>
              {toolButton("rectangle")}
              {toolButton("ellipse")}
              {toolButton("arrow")}
              {toolButton("text")}
              {toolButton("eraser")}
            </div>
          </details>
          <span className={style.separator} />
          <details className={style.menu}>
            <summary
              className={style.icon}
              aria-label={copy.color}
              title={copy.color}
            >
              <Palette size={19} aria-hidden="true" />
            </summary>
            <div className={style.palettePanel}>
              {visualPalette()}
              <label className={style.thickness}>
                {copy.stroke}
                <select
                  aria-label={copy.stroke}
                  value={active?.object?.stroke ?? stroke}
                  onChange={(event) =>
                    selectStroke(Number(event.currentTarget.value))
                  }
                  disabled={!ready}
                >
                  {[1, 2, 3, 5, 8, 12].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
          <span className={style.separator} />
          <div className={`${style.history} ${style.desktopOnly}`}>
            <BoardControl
              label={copy.undo}
              icon={Undo2}
              onClick={() => void history("undo")}
              disabled={!past.length || !ready}
            />
            <BoardControl
              label={copy.redo}
              icon={Redo2}
              onClick={() => void history("redo")}
              disabled={!future.length || !ready}
            />
          </div>
          <button
            type="button"
            className={`${style.icon} ${style.desktopOnly}`}
            aria-label={copy.more}
            title={copy.more}
            ref={galleryOpener}
            onClick={() => gallery.current?.showModal()}
            disabled={!ready}
          >
            <LayoutTemplate size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${style.icon} ${style.desktopOnly}`}
            aria-label={copy.editing}
            title={copy.editing}
            onClick={() => setInspecting((value) => !value)}
            aria-expanded={inspecting}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
          </button>
          <details className={`${style.menu} ${style.mobileOnly}`}>
            <summary
              className={style.icon}
              aria-label={copy.extra}
              title={copy.extra}
            >
              <Ellipsis size={19} aria-hidden="true" />
            </summary>
            <div className={style.morePanel}>
              <button
                type="button"
                className={style.precise}
                disabled={!past.length || !ready}
                onClick={() => void history("undo")}
              >
                <Undo2 size={17} aria-hidden="true" />
                {copy.undo}
              </button>
              <button
                type="button"
                className={style.precise}
                disabled={!future.length || !ready}
                onClick={() => void history("redo")}
              >
                <Redo2 size={17} aria-hidden="true" />
                {copy.redo}
              </button>
              <button
                type="button"
                className={style.precise}
                disabled={!ready}
                onClick={() => gallery.current?.showModal()}
              >
                <LayoutTemplate size={17} aria-hidden="true" />
                {copy.more}
              </button>
              <button
                type="button"
                className={style.precise}
                onClick={() => setInspecting((value) => !value)}
              >
                <SlidersHorizontal size={17} aria-hidden="true" />
                {copy.editing}
              </button>
            </div>
          </details>
        </div>
        <div
          ref={selectionControls}
          className={style.context}
          inert={!hasSelection && !inspecting}
        >
          {hasSelection ? (
            <>
              <b>{copy.tools[tools.indexOf(active!.object!.kind)]}</b>
              {active!.object!.kind !== "pen" &&
                active!.object!.kind !== "arrow" && (
                  <BoardControl
                    label={copy.changeText}
                    icon={Type}
                    onClick={() => beginText(active!)}
                  />
                )}
              <BoardControl
                label={copy.duplicate}
                icon={CopyPlus}
                onClick={() => void duplicate(active!)}
              />
              <BoardControl
                label={copy.locate}
                icon={Crosshair}
                onClick={() => centerSelection(active!.object!)}
              />
              <BoardControl
                label={copy.delete}
                icon={Trash2}
                onClick={() => void remove(active!)}
              />
            </>
          ) : null}
          {inspecting && (
            <label className={style.inspectSelect}>
              <span className={style.sr}>{copy.objects}</span>
              <select
                value={selected ?? ""}
                onChange={(event) => {
                  const value = event.currentTarget.value || undefined;
                  setSelected(value);
                  const object = objects.find(
                    (row) => row.id === value,
                  )?.object;
                  if (object) centerSelection(object);
                }}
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
          )}
          {inspecting && hasSelection && (
            <button
              className={style.precise}
              type="button"
              onClick={() => precision.current?.showModal()}
            >
              {copy.precision}
            </button>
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
            onPointerCancel={(event) => stop(event, true)}
            onDoubleClick={activateText}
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
                  draftId === row.id && draft ? draft : row.object!,
                  row.id,
                ),
              )}
              {draft && !draftId && paint(draft)}
            </g>
          </svg>
          <div ref={zoomControls} className={style.zoom}>
            <BoardControl
              label={copy.minus}
              icon={Minus}
              onClick={() => panZoom(0.8)}
            />
            <span>{Math.round(view.scale * 100)}%</span>
            <BoardControl
              label={copy.plus}
              icon={Plus}
              onClick={() => panZoom(1.25)}
            />
            <BoardControl label={copy.fit} icon={Expand} onClick={fit} />
          </div>
        </div>
      </div>

      <dialog
        ref={gallery}
        className={style.dialog}
        aria-label={copy.more}
        onClose={() => galleryOpener.current?.focus()}
      >
        <div className={style.dialogHeader}>
          <h3>{copy.more}</h3>
          <BoardControl
            label={copy.dismiss}
            icon={X}
            onClick={() => gallery.current?.close()}
          />
        </div>
        <p>{copy.templateHelp}</p>
        <div className={style.gallery}>
          {boardTemplates.map((template, index) => {
            const label = copy.templates[index];
            const items =
              template === "blank"
                ? []
                : objectsForTemplate(template, label, [
                    ...copy.examples[index],
                  ]);
            return (
              <button
                type="button"
                className={style.template}
                key={template}
                onClick={() => {
                  if (template === "blank") {
                    setView(base);
                    setSelected(undefined);
                    setTool("select");
                    gallery.current?.close();
                    return;
                  }
                  void addBoardObjects(items).then((saved) => {
                    if (saved) gallery.current?.close();
                  });
                }}
                disabled={!ready}
              >
                {items.length > 0 ? (
                  diagram(items, template)
                ) : (
                  <span className={style.templateBlank} aria-hidden="true" />
                )}
                <strong>{label}</strong>
              </button>
            );
          })}
        </div>
      </dialog>

      <dialog
        ref={textDialog}
        className={style.dialog}
        aria-label={copy.changeText}
        onClose={() => {
          setEditing(undefined);
          surface.current?.focus({ preventScroll: true });
        }}
      >
        <div className={style.dialogHeader}>
          <h3>{copy.changeText}</h3>
          <BoardControl
            label={copy.dismiss}
            icon={X}
            onClick={() => textDialog.current?.close()}
          />
        </div>
        {editing && (
          <form className={style.textForm} onSubmit={updateText}>
            <label>
              {copy.editText}
              <textarea
                ref={textInput}
                maxLength={400}
                value={editing.text}
                onChange={(event) =>
                  setEditing({ ...editing, text: event.currentTarget.value })
                }
              />
            </label>
            {status === "conflict" && <p role="alert">{copy.conflict}</p>}
            {failedEdit ? (
              <button
                type="button"
                className={workspace.primary}
                onClick={() =>
                  void edit(failedEdit.changes).then((saved) => {
                    if (saved) textDialog.current?.close();
                  })
                }
              >
                {copy.retry}
              </button>
            ) : (
              <button
                type="submit"
                className={workspace.primary}
                disabled={!ready || status === "conflict"}
              >
                {copy.apply}
              </button>
            )}
          </form>
        )}
      </dialog>

      <dialog
        ref={precision}
        className={style.dialog}
        aria-label={copy.precision}
      >
        <div className={style.dialogHeader}>
          <h3>{copy.precision}</h3>
          <BoardControl
            label={copy.dismiss}
            icon={X}
            onClick={() => precision.current?.close()}
          />
        </div>
        {active?.object && (
          <form
            className={style.properties}
            key={`${active.id}-${active.version}`}
            onSubmit={properties}
          >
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
            <button
              className={workspace.primary}
              type="submit"
              disabled={!ready}
            >
              {copy.apply}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
