"use client";

import { useId, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import styles from "./demo-exchange.module.css";

export function TimeWheel({
  label,
  options,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIndex = options.indexOf(value) + 1;
  const current = useRef({ options, onChange, value, disabled, selectedIndex });

  useLayoutEffect(() => {
    current.current = { options, onChange, value, disabled, selectedIndex };
  });

  useLayoutEffect(() => {
    const wheel = list.current;
    if (wheel) wheel.scrollTop = selectedIndex * (wheel.clientHeight / 3);
    return () => {
      if (scrollTimer.current !== null) clearTimeout(scrollTimer.current);
    };
  }, [selectedIndex]);

  function select(index: number) {
    const state = current.current;
    if (state.disabled || index < 1 || index > state.options.length) return;
    const next = state.options[index - 1];
    if (next !== state.value) state.onChange(next);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const next = {
      ArrowDown: Math.min(options.length, selectedIndex + 1),
      ArrowUp: Math.max(1, selectedIndex - 1),
      Home: 1,
      End: options.length,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  }

  function handleScroll(wheel: HTMLDivElement) {
    if (scrollTimer.current !== null) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      scrollTimer.current = null;
      const index = Math.round(wheel.scrollTop / (wheel.clientHeight / 3));
      const selected = current.current.selectedIndex;
      if (index === 0 && selected !== 0) {
        wheel.scrollTop = selected * (wheel.clientHeight / 3);
        return;
      }
      select(index);
    }, 150);
  }

  return (
    <div className={styles.timeWheel}>
      <span id={id}>{label}</span>
      <div className={styles.wheelFrame}>
        <div
          ref={list}
          className={styles.wheelList}
          role="listbox"
          aria-labelledby={id}
          aria-activedescendant={selectedIndex ? `${id}-${value}` : undefined}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : 0}
          onKeyDown={disabled ? undefined : handleKey}
          onScroll={
            disabled ? undefined : (event) => handleScroll(event.currentTarget)
          }
        >
          <div className={styles.wheelOption} aria-hidden="true">
            —
          </div>
          {options.map((option, index) => (
            <div
              key={option}
              id={`${id}-${option}`}
              className={styles.wheelOption}
              role="option"
              aria-selected={option === value}
              onClick={
                disabled
                  ? undefined
                  : () => {
                      list.current?.focus({ preventScroll: true });
                      select(index + 1);
                    }
              }
            >
              {option}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
