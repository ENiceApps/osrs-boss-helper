"use client";

// "Your levels": the combat levels a visitor with no bank types in, and which
// of Piety, Rigour and Augury he has unlocked.
//
// Without a bank the page used to assume 99s and the best prayer for every
// number on it. These are the same kind of hand-entered facts as the gear in
// lib/owned-gear.ts: used only when no bank is loaded, remembered in
// localStorage, shared by every boss page, and ignored (but kept) once a real
// bank brings its own levels. Nothing here touches lib/localBank.ts.
//
// Read with useSyncExternalStore, empty on the server and on the first client
// render, so there is no effect and no hydration mismatch.

import { useSyncExternalStore } from "react";
import {
  bestUsablePrayer,
  defaultPrayerFor,
  NEEDS_UNLOCK,
  type SwitchableUnlock,
} from "@/data/prayers";
import type { CombatStyle, Skills } from "@/types/osrs";

export const LEVELS_KEY = "obh.levels";

/** The seven combat skills, in the order the fields show them. */
export const LEVEL_FIELDS: ReadonlyArray<{ key: keyof Skills; label: string; short: string }> = [
  { key: "attack", label: "Attack", short: "Att" },
  { key: "strength", label: "Strength", short: "Str" },
  { key: "defence", label: "Defence", short: "Def" },
  { key: "ranged", label: "Ranged", short: "Rng" },
  { key: "magic", label: "Magic", short: "Mag" },
  { key: "hitpoints", label: "Hitpoints", short: "HP" },
  { key: "prayer", label: "Prayer", short: "Pray" },
];

/** The three prayers he can say he has not unlocked. */
export const UNLOCK_CHIPS: ReadonlyArray<{ id: SwitchableUnlock; label: string }> = [
  { id: "piety", label: "Piety" },
  { id: "rigour", label: "Rigour" },
  { id: "augury", label: "Augury" },
];

function allAt(level: number, prayer: number): Skills {
  return {
    attack: level,
    strength: level,
    defence: level,
    ranged: level,
    magic: level,
    hitpoints: level,
    prayer,
  };
}

/** What the page assumes when nothing is typed. */
export const NINETY_NINES: Skills = allAt(99, 99);

export interface LevelPreset {
  id: string;
  label: string;
  skills: Skills;
}

/** One tap sets all seven. Prayer sits at the level that opens Augury,
 *  Rigour and Piety in turn, since that is what the level is trained for. */
export const LEVEL_PRESETS: readonly LevelPreset[] = [
  { id: "99", label: "99s", skills: NINETY_NINES },
  { id: "90", label: "Base 90s", skills: allAt(90, 77) },
  { id: "80", label: "Base 80s", skills: allAt(80, 74) },
  { id: "70", label: "Base 70s", skills: allAt(70, 70) },
];

/** What is stored: nothing typed means `skills` is undefined (99s). */
export interface YourLevels {
  skills?: Skills;
  locked: readonly SwitchableUnlock[];
}

export const NO_LEVELS: YourLevels = { locked: [] };

// ── Pure helpers ────────────────────────────────────────────────────────────

/**
 * A typed level: whole number from 1 to 99. Anything else (empty, letters,
 * 0, 120) is null and gets ignored by the caller.
 */
export function clampLevel(raw: unknown): number | null {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,2}$/.test(text)) return null;
  const n = Number(text);
  return n >= 1 && n <= 99 ? n : null;
}

/**
 * What a level field shows while he types: digits only, three at most. Three
 * digits ("100", "120") is not a level, so it is never taken and the old value
 * comes back on blur. Cutting it to two would quietly turn "100" into 10.
 */
export function levelDraft(text: string): string {
  return text.replace(/\D/g, "").slice(0, 3);
}

function sameSkills(a: Skills, b: Skills): boolean {
  return LEVEL_FIELDS.every(({ key }) => a[key] === b[key]);
}

/** All 99s is the same as never having typed anything. */
function tidy(skills: Skills | undefined, locked: readonly SwitchableUnlock[]): YourLevels {
  const order = UNLOCK_CHIPS.map((c) => c.id).filter((id) => locked.includes(id));
  const kept = skills && !sameSkills(skills, NINETY_NINES) ? skills : undefined;
  if (!kept && order.length === 0) return NO_LEVELS;
  return kept ? { skills: kept, locked: order } : { locked: order };
}

/** Same levels and the same unlocks. */
export function sameLevels(a: YourLevels, b: YourLevels): boolean {
  if (a === b) return true;
  if ((a.skills === undefined) !== (b.skills === undefined)) return false;
  if (a.skills && b.skills && !sameSkills(a.skills, b.skills)) return false;
  return a.locked.length === b.locked.length && a.locked.every((id, i) => id === b.locked[i]);
}

/** Has he said anything at all (levels or an unlock)? */
export function levelsAreSet(l: YourLevels): boolean {
  return l.skills !== undefined || l.locked.length > 0;
}

/** Read a stored value. Anything unreadable is "nothing typed", never a throw. */
export function parseYourLevels(raw: string | null | undefined): YourLevels {
  if (!raw) return NO_LEVELS;
  try {
    const data = JSON.parse(raw) as { v?: unknown; skills?: unknown; locked?: unknown } | null;
    if (!data || data.v !== 1) return NO_LEVELS;
    let skills: Skills | undefined;
    if (data.skills && typeof data.skills === "object") {
      const src = data.skills as Record<string, unknown>;
      const out = { ...NINETY_NINES };
      let ok = true;
      for (const { key } of LEVEL_FIELDS) {
        const n = clampLevel(src[key]);
        if (n === null) ok = false;
        else out[key] = n;
      }
      // One bad level and the whole set is dropped: half of someone's levels
      // mixed with 99s would be a number for nobody.
      if (ok) skills = out;
    }
    const locked = Array.isArray(data.locked)
      ? UNLOCK_CHIPS.map((c) => c.id).filter((id) => (data.locked as unknown[]).includes(id))
      : [];
    return tidy(skills, locked);
  } catch {
    return NO_LEVELS;
  }
}

export function serializeYourLevels(l: YourLevels): string {
  return JSON.stringify({ v: 1, ...(l.skills ? { skills: l.skills } : {}), locked: l.locked });
}

export function withLevel(l: YourLevels, key: keyof Skills, level: number): YourLevels {
  return tidy({ ...(l.skills ?? NINETY_NINES), [key]: level }, l.locked);
}

export function withPreset(l: YourLevels, preset: LevelPreset): YourLevels {
  return tidy({ ...preset.skills }, l.locked);
}

export function withUnlockToggled(l: YourLevels, id: SwitchableUnlock): YourLevels {
  const locked = l.locked.includes(id) ? l.locked.filter((x) => x !== id) : [...l.locked, id];
  return tidy(l.skills, locked);
}

/** The badge on the folded section: "88 Att · 90 Str". */
export function levelsBadge(l: YourLevels): string | null {
  if (!levelsAreSet(l)) return null;
  const s = l.skills ?? NINETY_NINES;
  return `${s.attack} Att · ${s.strength} Str`;
}

const STYLE_WORD: Record<CombatStyle, string> = { melee: "melee", ranged: "ranged", magic: "magic" };

/**
 * One line per style that is not praying its best prayer, saying why and what
 * it uses in its place:
 *   "No Rigour, so ranged uses Eagle Eye."
 *   "Piety needs 70 Prayer, so melee uses Chivalry."
 */
export function prayerFallbackLines(l: YourLevels): string[] {
  const prayerLevel = (l.skills ?? NINETY_NINES).prayer;
  const locked = new Set(l.locked);
  const out: string[] = [];
  for (const style of ["melee", "ranged", "magic"] as const) {
    const best = defaultPrayerFor(style);
    const used = bestUsablePrayer(style, prayerLevel, locked);
    if (used.id === best.id) continue;
    const unlock = NEEDS_UNLOCK[best.id];
    const usedText = used.id === "none" ? "no prayer" : used.name;
    const why =
      unlock !== undefined && unlock !== "never" && locked.has(unlock)
        ? `No ${best.name}`
        : `${best.name} needs ${best.level} Prayer`;
    out.push(`${why}, so ${STYLE_WORD[style]} uses ${usedText}.`);
  }
  return out;
}

// ── The store ───────────────────────────────────────────────────────────────

let current: YourLevels = NO_LEVELS;
let loaded = false;
let listening = false;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // Blocked storage (some private modes) throws on access.
    return null;
  }
}

function readStored(): YourLevels {
  try {
    return parseYourLevels(storage()?.getItem(LEVELS_KEY));
  } catch {
    return NO_LEVELS;
  }
}

function emit(): void {
  for (const l of listeners) l();
}

/** Read storage again (another tab changed it, or a test did). */
export function reloadYourLevels(): void {
  current = readStored();
  loaded = true;
  emit();
}

function snapshot(): YourLevels {
  if (!loaded) {
    current = readStored();
    loaded = true;
  }
  return current;
}

function commit(next: YourLevels): void {
  // Nothing changed (a blur on an untouched field, the preset already on):
  // keep the same object, so the page does not rebuild the setup for nothing.
  if (loaded && sameLevels(current, next)) return;
  current = next;
  loaded = true;
  try {
    const s = storage();
    if (s) {
      if (levelsAreSet(current)) s.setItem(LEVELS_KEY, serializeYourLevels(current));
      else s.removeItem(LEVELS_KEY);
    }
  } catch {
    // Storage full or blocked: the levels still hold for this page load.
  }
  emit();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!listening && typeof window !== "undefined") {
    listening = true;
    window.addEventListener("storage", (e) => {
      if (e.key === null || e.key === LEVELS_KEY) reloadYourLevels();
    });
  }
  return () => {
    listeners.delete(cb);
  };
}

/** The typed levels right now (outside React). */
export function getYourLevels(): YourLevels {
  return snapshot();
}

export function setLevel(key: keyof Skills, level: number): void {
  commit(withLevel(snapshot(), key, level));
}

export function applyLevelPreset(preset: LevelPreset): void {
  commit(withPreset(snapshot(), preset));
}

export function toggleUnlock(id: SwitchableUnlock): void {
  commit(withUnlockToggled(snapshot(), id));
}

/**
 * All seven at once, from a lookup by name. `lock` adds unlocks he is known
 * not to have (no King's Ransom: no Piety); ones he set himself stay.
 */
export function applyLookedUpLevels(skills: Skills, lock: readonly SwitchableUnlock[] = []): void {
  const cur = snapshot();
  commit(tidy({ ...skills }, [...cur.locked, ...lock.filter((id) => !cur.locked.includes(id))]));
}

/** Back to 99s with everything unlocked. */
export function clearYourLevels(): void {
  commit(NO_LEVELS);
}

/**
 * What he typed. Nothing on the server and on the first client render, then
 * whatever this browser has stored.
 */
export function useYourLevels(): YourLevels {
  return useSyncExternalStore(subscribe, snapshot, () => NO_LEVELS);
}
