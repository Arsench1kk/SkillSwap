"use client";

import { useSyncExternalStore } from "react";

const noopSubscription = () => () => {};
const isBrowser = () => true;
const isServer = () => false;

/** A server-rendered control can use this before accepting input. */
export function useHydrated() {
  return useSyncExternalStore(noopSubscription, isBrowser, isServer);
}
