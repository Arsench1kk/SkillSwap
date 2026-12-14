"use client";

import { Camera, ImagePlus, Trash2, X } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState, type PointerEvent } from "react";
import { demoProfileInput } from "@/src/contracts/demo-profile";
import { useLanguage } from "@/src/i18n/provider";
import { studioCopy } from "./profile-studio-copy";
import styles from "./demo-profile-studio.module.css";
import workspace from "./demo-workspace.module.css";

type Point = { x: number; y: number };
type Picture = { url: string; width: number; height: number };

const center = { x: 0.5, y: 0.5 };
const constrain = (n: number) => Math.min(1, Math.max(0, n));

function cropFrame(
  picture: Picture,
  width: number,
  height: number,
  zoom: number,
  position: Point,
) {
  const scale = Math.max(width / picture.width, height / picture.height) * zoom;
  const imageWidth = picture.width * scale;
  const imageHeight = picture.height * scale;
  return {
    width: imageWidth,
    height: imageHeight,
    left: (width - imageWidth) * position.x,
    top: (height - imageHeight) * position.y,
  };
}

function distance(pointers: Map<number, Point>) {
  const [first, second] = [...pointers.values()];
  return first && second
    ? Math.hypot(first.x - second.x, first.y - second.y)
    : 0;
}

export function ProfileCrop({
  kind,
  current,
  onChange,
}: {
  kind: "avatar" | "banner";
  current?: string;
  onChange: (image?: string) => void;
}) {
  const { language } = useLanguage();
  const copy = studioCopy[language];
  const hint = useId();
  const title = useId();
  const [source, setSource] = useState<Picture>();
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState<Point>(center);
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const uploading = useRef(false);
  const width = kind === "avatar" ? 256 : 820;
  const height = kind === "avatar" ? 256 : 260;
  const preview = source
    ? cropFrame(source, width, height, zoom, position)
    : undefined;
  const Icon = kind === "avatar" ? Camera : ImagePlus;

  async function choose(file?: File) {
    if (!file || uploading.current) return;
    setError(false);
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 4 * 1024 * 1024
    ) {
      setError(true);
      return;
    }
    uploading.current = true;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      try {
        if (bitmap.width * bitmap.height > 20_000_000) throw Error();
        const factor = Math.min(
          1,
          1400 / Math.max(bitmap.width, bitmap.height),
        );
        canvas.width = Math.max(1, Math.round(bitmap.width * factor));
        canvas.height = Math.max(1, Math.round(bitmap.height * factor));
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw Error();
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } finally {
        bitmap.close();
      }

      setSource({
        url: canvas.toDataURL("image/jpeg", 0.86),
        width: canvas.width,
        height: canvas.height,
      });
      setPosition(center);
      setZoom(1);
      dialog.current?.showModal();
    } catch {
      setError(true);
    } finally {
      uploading.current = false;
    }
  }

  async function apply() {
    if (!source || !preview || uploading.current) return;
    uploading.current = true;
    try {
      const img = new window.Image();
      img.src = source.url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw Error();
      ctx.drawImage(
        img,
        preview.left,
        preview.top,
        preview.width,
        preview.height,
      );
      for (const quality of [0.79, 0.68, 0.54, 0.45]) {
        const image = canvas.toDataURL("image/jpeg", quality);
        const schema =
          kind === "avatar"
            ? demoProfileInput.shape.avatarImage
            : demoProfileInput.shape.bannerImage;
        if (schema.safeParse(image).success) {
          onChange(image);
          dialog.current?.close();
          return;
        }
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      uploading.current = false;
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!source || !previous) return;
    const before = distance(pointers.current);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const after = distance(pointers.current);
    if (before > 0 && after > 0) {
      setZoom((current) =>
        Math.max(1, Math.min(3, (current * after) / before)),
      );
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const frame = cropFrame(
      source,
      bounds.width,
      bounds.height,
      zoom,
      position,
    );
    const overflowX = frame.width - bounds.width;
    const overflowY = frame.height - bounds.height;
    setPosition((current) => ({
      x:
        overflowX > 0.1
          ? constrain(current.x - (event.clientX - previous.x) / overflowX)
          : current.x,
      y:
        overflowY > 0.1
          ? constrain(current.y - (event.clientY - previous.y) / overflowY)
          : current.y,
    }));
  }

  return (
    <div className={styles.profilePhotoControls} data-kind={kind}>
      <input
        type="file"
        ref={fileInput}
        className={styles.hiddenFile}
        aria-hidden="true"
        tabIndex={-1}
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          void choose(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <button
        type="button"
        className={styles.coverAction}
        aria-label={copy[kind]}
        title={copy[kind]}
        onClick={() => fileInput.current?.click()}
      >
        <Icon size={17} aria-hidden="true" />
        {kind === "banner" && <span>{copy.banner}</span>}
      </button>
      {current && (
        <button
          type="button"
          className={styles.coverAction}
          aria-label={copy.remove}
          title={copy.remove}
          onClick={() => onChange(undefined)}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      )}
      {!source && error && (
        <p className={styles.photoError} role="alert">
          {copy.error}
        </p>
      )}
      <dialog
        ref={dialog}
        className={styles.studioDialog}
        aria-labelledby={title}
        onClose={() => {
          pointers.current.clear();
          setSource(undefined);
          setError(false);
        }}
      >
        <div className={styles.dialogHeader}>
          <h2 id={title}>{copy.crop}</h2>
          <button
            type="button"
            className={styles.iconAction}
            aria-label={copy.close}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.dialogFields}>
          {source && preview && (
            <div
              data-kind={kind}
              className={styles.cropMask}
              tabIndex={0}
              role="group"
              aria-label={copy.align}
              aria-describedby={hint}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pointers.current.set(event.pointerId, {
                  x: event.clientX,
                  y: event.clientY,
                });
              }}
              onPointerMove={move}
              onPointerUp={(event) => pointers.current.delete(event.pointerId)}
              onPointerCancel={(event) =>
                pointers.current.delete(event.pointerId)
              }
              onLostPointerCapture={(event) =>
                pointers.current.delete(event.pointerId)
              }
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const horizontal =
                  event.key === "ArrowLeft"
                    ? 0.04
                    : event.key === "ArrowRight"
                      ? -0.04
                      : 0;
                const vertical =
                  event.key === "ArrowUp"
                    ? 0.04
                    : event.key === "ArrowDown"
                      ? -0.04
                      : 0;
                setPosition(({ x, y }) => ({
                  x: constrain(x + horizontal),
                  y: constrain(y + vertical),
                }));
              }}
            >
              <Image
                src={source.url}
                alt=""
                width={source.width}
                height={source.height}
                draggable={false}
                unoptimized
                style={{
                  position: "absolute",
                  maxWidth: "none",
                  width: `${(preview.width / width) * 100}%`,
                  height: `${(preview.height / height) * 100}%`,
                  left: `${(preview.left / width) * 100}%`,
                  top: `${(preview.top / height) * 100}%`,
                }}
              />
            </div>
          )}
          <p id={hint} className={styles.cropHint}>
            {copy.cropHint}
          </p>
          <label className={styles.zoom}>
            {copy.zoom}
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(event) => setZoom(event.currentTarget.valueAsNumber)}
            />
          </label>
          {error && <p role="alert">{copy.error}</p>}
        </div>
        <div className={styles.dialogFoot}>
          <button
            type="button"
            className={workspace.primary}
            onClick={() => void apply()}
          >
            {copy.apply}
          </button>
        </div>
      </dialog>
    </div>
  );
}
