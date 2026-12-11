"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { useLanguage } from "@/src/i18n/provider";
import { studioCopy } from "./profile-studio-copy";
import styles from "./demo-profile-studio.module.css";
import workspace from "./demo-workspace.module.css";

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
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState(50);
  const preview = useRef<HTMLDialogElement>(null);
  async function choose(file?: File) {
    if (!file) return;
    setError(false);
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 4 * 1024 * 1024
    ) {
      setError(true);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 20_000_000) {
        bitmap.close();
        setError(true);
        return;
      }
      const canvas = document.createElement("canvas");
      const factor = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * factor);
      canvas.height = Math.round(bitmap.height * factor);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      setSource(canvas.toDataURL("image/jpeg", 0.86));
      setPosition(50);
      setZoom(1);
      preview.current?.showModal();
    } catch {
      setError(true);
    }
  }
  async function crop() {
    try {
      const img = new window.Image();
      img.src = source;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = kind === "avatar" ? 256 : 820;
      canvas.height = kind === "avatar" ? 256 : 260;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      const scale =
        Math.max(canvas.width / img.width, canvas.height / img.height) * zoom;
      const w = img.width * scale,
        h = img.height * scale;
      ctx.drawImage(
        img,
        ((canvas.width - w) * position) / 100,
        ((canvas.height - h) * position) / 100,
        w,
        h,
      );
      onChange(canvas.toDataURL("image/jpeg", 0.76));
      preview.current?.close();
    } catch {
      setError(true);
    }
  }
  return (
    <div className={styles.cropField}>
      <label>
        <strong>{copy[kind]}</strong>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            void choose(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
      </label>
      {current && (
        <button
          type="button"
          className={workspace.secondary}
          onClick={() => onChange(undefined)}
        >
          {copy.remove}
        </button>
      )}
      {error && <p role="alert">{copy.error}</p>}
      <dialog
        ref={preview}
        className={styles.cropDialog}
        aria-label={copy.crop}
      >
        <h2>{copy.crop}</h2>
        {source && (
          <div data-kind={kind} className={styles.cropMask}>
            <Image
              src={source}
              alt=""
              fill
              unoptimized
              style={{
                objectFit: "cover",
                transform: `scale(${zoom})`,
                objectPosition: `${position}% ${position}%`,
                transformOrigin: `${position}% ${position}%`,
              }}
            />
          </div>
        )}
        <label>
          {copy.zoom}
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(e.currentTarget.valueAsNumber)}
          />
        </label>
        <label>
          {copy.align}
          <input
            type="range"
            min={0}
            max={100}
            value={position}
            onChange={(e) => setPosition(e.currentTarget.valueAsNumber)}
          />
        </label>
        <div>
          <button
            type="button"
            className={workspace.primary}
            onClick={() => void crop()}
          >
            {copy.apply}
          </button>
          <button
            type="button"
            className={workspace.secondary}
            onClick={() => preview.current?.close()}
          >
            {copy.cancel}
          </button>
        </div>
      </dialog>
    </div>
  );
}
