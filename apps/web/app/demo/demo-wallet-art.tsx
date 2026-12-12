"use client";

import { useDemoPreferences } from "./demo-preferences";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./demo-wallet.module.css";

export function WalletPearl({
  title,
  pulse = 0,
}: {
  title: string;
  pulse?: number;
}) {
  const { settings } = useDemoPreferences();
  const iframe = useRef<HTMLIFrameElement>(null);
  const [enable, setEnable] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setEnable(!motion.matches);
    const status = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== iframe.current?.contentWindow
      )
        return;
      if (event.data?.type === "skillswap-wallet-coin-ready") setReady(true);
      if (event.data?.type === "skillswap-wallet-coin-fallback")
        setReady(false);
    };
    sync();
    motion.addEventListener("change", sync);
    window.addEventListener("message", status);
    return () => {
      motion.removeEventListener("change", sync);
      window.removeEventListener("message", status);
    };
  }, []);

  return (
    <figure
      className={styles.pearlScene}
      data-model-ready={enable && ready && !settings.motion}
    >
      <span
        key={pulse}
        className={styles.waterRings}
        data-credit={pulse > 0}
        aria-hidden="true"
      />
      <Image
        className={styles.pearlStill}
        src="/pearl/satin-pearl.webp"
        alt=""
        loading="eager"
        width={300}
        height={300}
        unoptimized
      />
      {enable && !settings.motion && (
        <iframe
          ref={iframe}
          title={title}
          src="/demo-art/coin.html"
          loading="lazy"
          tabIndex={-1}
        />
      )}
    </figure>
  );
}
