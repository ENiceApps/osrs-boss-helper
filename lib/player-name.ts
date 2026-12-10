"use client";

// The RuneScape name he last looked up, remembered in the browser so the box
// is filled in on the next boss and the next visit. Same pattern as
// lib/your-levels.ts: useSyncExternalStore, empty on the server and the first
// client render, so no effect and no hydration mismatch.

import { useSyncExternalStore } from "react";

export const PLAYER_NAME_KEY = "obh.rsn";

let current = "";
let loaded = false;
let listening = false;
const listeners = new Set<() => void>();

function read(): string {
  try {
    return typeof localStorage === "undefined" ? "" : (localStorage.getItem(PLAYER_NAME_KEY) ?? "");
  } catch {
    return "";
  }
}

function snapshot(): string {
  if (!loaded) {
    current = read();
    loaded = true;
  }
  return current;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!listening && typeof window !== "undefined") {
    listening = true;
    window.addEventListener("storage", (e) => {
      if (e.key === null || e.key === PLAYER_NAME_KEY) {
        current = read();
        loaded = true;
        for (const l of listeners) l();
      }
    });
  }
  return () => {
    listeners.delete(cb);
  };
}

export function setPlayerName(name: string): void {
  if (loaded && current === name) return;
  current = name;
  loaded = true;
  try {
    if (name) localStorage.setItem(PLAYER_NAME_KEY, name);
    else localStorage.removeItem(PLAYER_NAME_KEY);
  } catch {
    // Blocked or full storage: the name still holds for this page load.
  }
  for (const l of listeners) l();
}

export function usePlayerName(): string {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}
