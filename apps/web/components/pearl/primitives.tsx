"use client";

import Image from "next/image";
import {
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import styles from "./pearl.module.css";

export type AvatarProps = {
  name: string;
  image?: string | null;
  portrait?: "aisha" | "arsen";
  loading?: boolean;
  label?: string;
};

export function Avatar({ name, image, portrait, loading, label }: AvatarProps) {
  const [failedImage, setFailedImage] = useState<string>();
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
  return (
    <span
      className={styles.avatar}
      data-avatar
      data-portrait={loading ? undefined : portrait}
      data-loading={loading || undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {!loading &&
        (portrait ? null : image && image !== failedImage ? (
          // Third-party account URLs are optional and are never passed to the Next image proxy.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedImage(image)}
          />
        ) : (
          initials || "?"
        ))}
    </span>
  );
}

export function SkillCoinMark({ size = 20 }: { size?: 16 | 20 | 24 }) {
  return (
    <Image
      className={styles.mark}
      src="/pearl/skillcoin-koi.svg"
      alt=""
      width={size}
      height={size}
    />
  );
}

export function PearlButton({
  variant = "primary",
  busy,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet";
  busy?: boolean;
}) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      className={[styles.button, className].filter(Boolean).join(" ")}
      data-variant={variant}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
    >
      {children}
    </button>
  );
}

export function PearlBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger";
}) {
  return (
    <span className={styles.badge} data-tone={tone}>
      {children}
    </span>
  );
}

export function PearlDisclosure({
  label,
  children,
  trigger,
  className,
  active,
  deferContent = false,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  className?: string;
  active?: boolean;
  deferContent?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={className}>
      <button
        type="button"
        ref={button}
        className={styles.iconButton}
        aria-label={label}
        aria-controls={id}
        aria-expanded={expanded}
        data-active={active || undefined}
        popoverTarget={id}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        className={styles.popover}
        popover="auto"
        id={id}
        role="group"
        aria-label={label}
        onToggle={(event) => {
          const open = event.currentTarget.matches(":popover-open");
          setExpanded(open);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          panel.current?.hidePopover();
          button.current?.focus();
        }}
        onClick={(event) => {
          if (!(event.target instanceof Element)) return;
          const item = event.target.closest("a,[data-close-disclosure]");
          if (!item) return;
          panel.current?.hidePopover();
          if (item.hasAttribute("data-close-disclosure"))
            button.current?.focus();
        }}
      >
        {(!deferContent || expanded) && children}
      </div>
    </div>
  );
}
