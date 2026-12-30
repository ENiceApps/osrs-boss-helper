"use client";

// "Is it safe to show the no-bank layout yet?"
//
// The boss page lays itself out differently when no bank is loaded (an
// invitation row, the stat table folded, the budget box under the loadout).
// A returning visitor has no bank for the first moments of every page load:
// lib/localBank.ts restores their cached bank from IndexedDB a few
// milliseconds after the first render. Keying the layout on `bank === null`
// alone made that layout flash in and then out for them.
//
// So this hook answers false on the server and on the first client render, and
// turns true only once we know whether a cached bank exists:
//   - none (or IndexedDB is unavailable): true straight away.
//   - one exists: stay false. The store is about to emit it, and with a bank
//     loaded the no-bank layout is off anyway. A timeout turns it true in case
//     the store never does (the cache was unreadable for it).
//
// The bank store does not say when its restore has finished, and it is not
// changed for this. The check below reads the same record the store reads.
// The three names MUST match lib/localBank.ts (IDB_NAME, IDB_STORE,
// IDB_BANK_KEY), and the open call creates the object store the same way, so
// whichever of the two opens the database first leaves it in the same shape.

import { useSyncExternalStore } from "react";

const IDB_NAME = "osrs-boss-helper";
const IDB_STORE = "handles";
const IDB_BANK_KEY = "lastBank";

/** How long to wait for the store to hand over a cached bank we saw. */
const GIVE_UP_MS = 3000;

let settled = false;
let started = false;
const listeners = new Set<() => void>();

function settle(): void {
  if (settled) return;
  settled = true;
  for (const l of listeners) l();
}

function cachedBankExists(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(IDB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(IDB_STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const get = db.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(IDB_BANK_KEY);
        get.onsuccess = () => {
          const rec = get.result as { bank?: unknown } | undefined;
          db.close();
          resolve(Boolean(rec?.bank));
        };
        get.onerror = () => {
          db.close();
          reject(get.error);
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    };
  });
}

async function start(): Promise<void> {
  try {
    if (!(await cachedBankExists())) {
      settle();
      return;
    }
  } catch {
    // No IndexedDB (private mode): the store starts idle too, so no bank is coming.
    settle();
    return;
  }
  setTimeout(settle, GIVE_UP_MS);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!started) {
    started = true;
    void start();
  }
  return () => {
    listeners.delete(cb);
  };
}

/**
 * True once it is known that no cached bank is about to be restored. False on
 * the server and on the first client render. Use it together with
 * `bank === null` to decide on the no-bank layout.
 */
export function useBankRestoreSettled(): boolean {
  return useSyncExternalStore(subscribe, () => settled, () => false);
}
