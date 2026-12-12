"use client";
import { useId } from "react";
import type { MedalId } from "@/src/contracts/demo-achievements";

const medallion = {
  chapter: {
    outline:
      "M14 48Q14 20 44 15L60 10 78 15Q106 23 106 48V71Q105 99 60 111 15 99 14 71Z",
    symbol:
      "M32 42Q46 39 60 53 73 39 88 42V77Q73 74 60 87 46 74 32 77ZM60 54V86",
    metal: "#8FADC6",
  },
  trust: {
    outline:
      "M60 13C84 13 107 33 107 59S85 107 60 107 13 86 13 59 35 13 60 13Z",
    symbol:
      "M78 43c-17-16-42-4-42 16 0 13 10 23 23 23m-17-6c17 16 42 4 42-16 0-13-10-23-23-23m-2 21 8 3-8 6",
    metal: "#5B9DB0",
  },
  lesson: {
    outline: "M60 12 96 26 109 62 92 93 60 110 28 93 11 62 24 26Z",
    symbol:
      "M28 42q17-9 32 6 15-15 32-6v34q-17-9-32 7-15-16-32-7zM60 48v35m14-45 6-7m-40 7-6-7m26 5v-9",
    metal: "#CCA977",
  },
  reflection: {
    outline:
      "M59 13C87 12 104 31 104 56c0 23-18 47-45 53C33 103 16 81 16 56 16 31 34 12 59 13Z",
    symbol:
      "M34 53c6-15 17-21 26-21s20 6 26 21c0 17-11 29-26 33C45 82 34 70 34 53Zm8 9c8-7 16-3 19 3 6-7 13-8 18-3",
    metal: "#9E91B5",
  },
  connector: {
    outline: "M35 17h50l22 27v32l-22 27H35L13 76V44Z",
    symbol:
      "M35 55a15 15 0 0 1 15-15h12a15 15 0 0 1 0 30H49m36-5a15 15 0 0 1-15 15H58a15 15 0 0 1 0-30h13",
    metal: "#A6A770",
  },
  canvas: {
    outline: "M18 31q1-13 14-14h56q13 1 14 14v56q-1 14-14 16H32q-13-2-14-16Z",
    symbol: "M37 41h25v25H37zM65 62l14 23 13-23Zm11-14 8-11 7 7-11 8M34 84h20",
    metal: "#649DC9",
  },
} satisfies Record<MedalId, { outline: string; symbol: string; metal: string }>;

export function DemoMedal({
  id,
  locked = false,
  size = 110,
}: {
  id: MedalId;
  locked?: boolean;
  size?: number;
}) {
  const key = useId();
  const art = medallion[id];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      data-medal={id}
      data-locked={locked || undefined}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      <defs>
        <linearGradient id={key + "shell"} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#FCFDFF" />
          <stop offset=".43" stopColor="#E9F1F7" />
          <stop offset=".77" stopColor={art.metal} />
          <stop offset="1" stopColor="#CFDDEB" />
        </linearGradient>
        <linearGradient id={key + "rim"} x1="0" x2=".8" y1="0" y2="1">
          <stop stopColor="#FFFFFF" />
          <stop offset=".7" stopColor={art.metal} />
          <stop offset="1" stopColor="#466782" />
        </linearGradient>
      </defs>
      <path
        d={art.outline}
        fill="#29465F"
        opacity=".25"
        transform="translate(0 6)"
      />
      <path
        d={art.outline}
        fill={`url(#${key}shell)`}
        stroke={`url(#${key}rim)`}
        strokeWidth="3"
      />
      <path
        d={art.outline}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2"
        opacity=".84"
        transform="translate(8.4 8.4) scale(.86)"
      />
      <ellipse
        cx="56"
        cy="39"
        rx="27"
        ry="12"
        fill="#FFFFFF"
        opacity=".21"
        transform="rotate(-15 56 39)"
      />
      {id === "trust" ? (
        <image href="/pearl/koi-a.svg" x="27" y="28" width="66" height="64" />
      ) : (
        <path
          d={art.symbol}
          fill="none"
          stroke="#2F526E"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3.1"
        />
      )}
    </svg>
  );
}
