"use client";

// "What you've got": the gear a visitor with no bank says he owns.
//
// A hand-ticked list, used only by the no-bank budget build on the boss page.
// A ticked item costs 0 there, so the builder can use it and only buys the
// rest. It is NOT a bank: nothing here touches lib/localBank.ts or IndexedDB,
// and once a real bank is loaded the page ignores this list (it stays stored
// and comes back on Disconnect).
//
// Items are owned by NAME, not id. The catalog carries several ids per item
// (Fire cape Normal / Broken / Locked, six ids per Barrows piece, charged and
// uncharged tridents). Ticking a name frees its plain, working version only
// (Normal / Undamaged / Charged / unversioned), so the setup wears that id and
// the wiki calc link and share link carry it, never a Broken or arena copy.
// A name with no plain version frees every id it has.
//
// The list is remembered in localStorage and shared by every boss page. It is
// read with useSyncExternalStore (empty on the server and on the first client
// render), the same pattern as lib/noBankLayout.ts, so there is no effect and
// no hydration mismatch.

import { useSyncExternalStore } from "react";
import { ITEM_CATALOG, type ItemCatalogEntry } from "@/data/items/catalog";
import { COMMON_UNTRADEABLES } from "@/lib/untradeables-common";

export const OWNED_GEAR_KEY = "obh.ownedGear";

// ── The pick list ───────────────────────────────────────────────────────────
// Fixed, the same on every boss whatever style the setup comes out as. Grouped
// the way a player sorts his bank. Order here is the order on screen.

export interface GearGroup {
  id: string;
  label: string;
  names: readonly string[];
}

export const GEAR_GROUPS: readonly GearGroup[] = [
  {
    id: "melee",
    label: "Melee",
    names: [
      "Abyssal whip",
      "Osmumten's fang",
      "Zamorakian hasta",
      "Bandos chestplate",
      "Bandos tassets",
      "Fighter torso",
      "Dragon boots",
      "Berserker ring (i)",
      "Amulet of fury",
      "Slayer helmet (i)",
      "Fire cape",
      "Dragon defender",
      "Barrows gloves",
    ],
  },
  {
    id: "range",
    label: "Range",
    names: [
      "Dragon hunter crossbow",
      "Toxic blowpipe",
      "Armadyl crossbow",
      "Dragon crossbow",
      "Magic shortbow (i)",
      "Necklace of anguish",
      "Ava's assembler",
      "Ava's accumulator",
    ],
  },
  {
    id: "mage",
    label: "Mage",
    names: [
      "Trident of the Swamp",
      "Trident of the Seas",
      "Iban's staff (u)",
      "Occult necklace",
      "Imbued Saradomin cape",
      "Imbued Guthix cape",
      "Imbued Zamorak cape",
    ],
  },
];

export interface GearSet {
  id: string;
  label: string;
  pieces: readonly string[];
}

export const BARROWS_SETS_LABEL = "Barrows sets";

export const BARROWS_SETS: readonly GearSet[] = [
  {
    id: "dharoks",
    label: "Dharok's set",
    pieces: ["Dharok's helm", "Dharok's platebody", "Dharok's platelegs", "Dharok's greataxe"],
  },
  {
    id: "karils",
    label: "Karil's set",
    pieces: ["Karil's coif", "Karil's leathertop", "Karil's leatherskirt", "Karil's crossbow"],
  },
  {
    id: "ahrims",
    label: "Ahrim's set",
    pieces: ["Ahrim's hood", "Ahrim's robetop", "Ahrim's robeskirt", "Ahrim's staff"],
  },
  {
    id: "guthans",
    label: "Guthan's set",
    pieces: ["Guthan's helm", "Guthan's platebody", "Guthan's chainskirt", "Guthan's warspear"],
  },
  {
    id: "veracs",
    label: "Verac's set",
    pieces: ["Verac's helm", "Verac's brassard", "Verac's plateskirt", "Verac's flail"],
  },
  {
    id: "torags",
    label: "Torag's set",
    pieces: ["Torag's helm", "Torag's platebody", "Torag's platelegs", "Torag's hammers"],
  },
];

/** The six god books, taken from the list the old checklist led with. */
export const GOD_BOOKS_GROUP: GearGroup = {
  id: "books",
  label: "God books",
  names: COMMON_UNTRADEABLES.filter((c) => /book/i.test(c.name)).map((c) => c.name),
};

// ── Names and ids ───────────────────────────────────────────────────────────

/** A version that is the plain, working item: shown first for its name. */
const PLAIN_VERSIONS = new Set(["", "Normal", "Undamaged", "Charged"]);

interface NameEntry {
  name: string;
  lower: string;
  /** Every catalog id that shares this name. */
  ids: number[];
  /** The plain, working ids among them (usually one). Empty when none is. */
  plainIds: number[];
  /** The id to draw the icon from (the plain version when there is one). */
  itemId: number;
  /** `itemId` is already a plain version. */
  plain: boolean;
  /** Best offensive bonuses across the name's variants: the search tie-break. */
  offence: number;
}

function offenceOf(it: ItemCatalogEntry): number {
  return (
    Math.max(it.attackStab, it.attackSlash, it.attackCrush, it.attackMagic, it.attackRanged, 0) +
    Math.max(it.str, 0) +
    Math.max(it.rangedStr, 0) +
    Math.max(it.magicStr, 0)
  );
}

let nameIndex: Map<string, NameEntry> | null = null;

function index(): Map<string, NameEntry> {
  if (nameIndex) return nameIndex;
  const m = new Map<string, NameEntry>();
  for (const it of ITEM_CATALOG) {
    const cur = m.get(it.name);
    if (!cur) {
      m.set(it.name, {
        name: it.name,
        lower: it.name.toLowerCase(),
        ids: [it.id],
        plainIds: PLAIN_VERSIONS.has(it.version) ? [it.id] : [],
        itemId: it.id,
        plain: PLAIN_VERSIONS.has(it.version),
        offence: offenceOf(it),
      });
      continue;
    }
    cur.ids.push(it.id);
    if (PLAIN_VERSIONS.has(it.version)) cur.plainIds.push(it.id);
    cur.offence = Math.max(cur.offence, offenceOf(it));
    if (!cur.plain && PLAIN_VERSIONS.has(it.version)) {
      cur.itemId = it.id;
      cur.plain = true;
    }
  }
  nameIndex = m;
  return m;
}

/**
 * The catalog ids that owning `names` frees. For each name: its plain version
 * (Fire cape 6570, not the Broken or Locked one. Dharok's helm 4716, the
 * Undamaged one, not a degrade state. Toxic blowpipe 12926, the Charged one),
 * or every id of that name when none of them is plain. Unknown names are
 * skipped.
 */
export function idsForNames(names: Iterable<string>): Set<number> {
  const idx = index();
  const out = new Set<number>();
  for (const name of names) {
    const entry = idx.get(name);
    if (!entry) continue;
    for (const id of entry.plainIds.length > 0 ? entry.plainIds : entry.ids) out.add(id);
  }
  return out;
}

/** The id to draw a name's icon from, or undefined for an unknown name. */
export function iconIdForName(name: string): number | undefined {
  return index().get(name)?.itemId;
}

// ── Search ──────────────────────────────────────────────────────────────────

export interface OwnableResult {
  name: string;
  itemId: number;
}

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_ROWS = 8;

/** Seasonal and never-released copies of real items: not something he owns. */
const NOT_OWNABLE = /\(deadman\)|unobtainable/i;

/**
 * Wearable items by plain name, one row per name. A name where a word starts
 * with the query comes before one that only contains it, then the stronger
 * item first (so "whip" leads with the Abyssal whip, not a recolour that
 * happens to sort earlier), then the shorter name.
 */
export function searchOwnable(query: string, limit = SEARCH_MAX_ROWS): OwnableResult[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (q.length < SEARCH_MIN_CHARS) return [];
  const hits: Array<{ e: NameEntry; prefix: boolean }> = [];
  for (const e of index().values()) {
    const at = e.lower.indexOf(q);
    if (at < 0) continue;
    if (NOT_OWNABLE.test(e.name)) continue;
    let prefix = false;
    for (let i = at; i >= 0; i = e.lower.indexOf(q, i + 1)) {
      if (i === 0 || !/[a-z0-9']/.test(e.lower[i - 1])) {
        prefix = true;
        break;
      }
    }
    hits.push({ e, prefix });
  }
  hits.sort((a, b) => {
    if (a.prefix !== b.prefix) return a.prefix ? -1 : 1;
    if (a.e.offence !== b.e.offence) return b.e.offence - a.e.offence;
    if (a.e.name.length !== b.e.name.length) return a.e.name.length - b.e.name.length;
    return a.e.name < b.e.name ? -1 : 1;
  });
  return hits.slice(0, limit).map(({ e }) => ({ name: e.name, itemId: e.itemId }));
}

// ── Pure helpers (what the store and the panel are built from) ──────────────

/** Read a stored value. Anything unreadable is an empty list, never a throw. */
export function parseOwnedGear(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { v?: unknown; names?: unknown } | null;
    if (!data || data.v !== 1 || !Array.isArray(data.names)) return [];
    return [...new Set(data.names.filter((n): n is string => typeof n === "string" && n !== ""))];
  } catch {
    return [];
  }
}

export function serializeOwnedGear(names: Iterable<string>): string {
  return JSON.stringify({ v: 1, names: [...names] });
}

export function withNameToggled(owned: ReadonlySet<string>, name: string): Set<string> {
  const next = new Set(owned);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  return next;
}

/** How many of a set's pieces are owned. */
export function setOwnedCount(owned: ReadonlySet<string>, set: GearSet): number {
  return set.pieces.reduce((n, p) => (owned.has(p) ? n + 1 : n), 0);
}

/** A full set gets unticked. Anything less gets completed. */
export function withSetToggled(owned: ReadonlySet<string>, set: GearSet): Set<string> {
  const next = new Set(owned);
  const full = setOwnedCount(owned, set) === set.pieces.length;
  for (const p of set.pieces) {
    if (full) next.delete(p);
    else next.add(p);
  }
  return next;
}

/** The chip text for a set: "Karil's set", or "Karil's set (2 of 4)" part way. */
export function setChipLabel(owned: ReadonlySet<string>, set: GearSet): string {
  const n = setOwnedCount(owned, set);
  return n > 0 && n < set.pieces.length ? `${set.label} (${n} of ${set.pieces.length})` : set.label;
}

const CHIP_NAMES = new Set<string>([
  ...GEAR_GROUPS.flatMap((g) => g.names),
  ...GOD_BOOKS_GROUP.names,
]);

/**
 * Owned names that have no lit chip of their own: things added by search, and
 * pieces of a set that is only partly owned. In the order they were ticked.
 */
export function alsoYours(owned: ReadonlySet<string>): string[] {
  const inFullSet = new Set<string>();
  for (const set of BARROWS_SETS) {
    if (setOwnedCount(owned, set) === set.pieces.length) for (const p of set.pieces) inFullSet.add(p);
  }
  return [...owned].filter((n) => !CHIP_NAMES.has(n) && !inFullSet.has(n));
}

/**
 * How many things he tapped: a full Barrows set is one tap, so it counts as
 * one. Loose pieces and everything else count one each.
 */
export function tapCount(owned: ReadonlySet<string>): number {
  let n = owned.size;
  for (const set of BARROWS_SETS) {
    if (setOwnedCount(owned, set) === set.pieces.length) n -= set.pieces.length - 1;
  }
  return n;
}

/** The last thing tapped in the panel, and the setup as it stood before. */
export interface TapEffectInput {
  /** What was tapped: an item name, or a set's label. */
  label: string;
  /** The tap unticked it. */
  off: boolean;
  dpsBefore: number;
  dpsNow: number;
  /** GP the setup had to buy before and after. */
  costBefore: number;
  costNow: number;
}

/**
 * One line saying what a tap did to the setup, in the numbers the page shows
 * (DPS to two places):
 *   "Dragon defender: +0.15 dps"
 *   "Fire cape off: -0.01 dps"
 *   "Fire cape: same dps, 17.5K less to buy"
 *   "Abyssal whip: no change on this boss"
 */
export function tickEffectText(t: TapEffectInput, fmtGp: (n: number) => string): string {
  const who = t.off ? `${t.label} off` : t.label;
  const cents = Math.round(t.dpsNow * 100) - Math.round(t.dpsBefore * 100);
  if (cents !== 0) {
    return `${who}: ${cents > 0 ? "+" : "-"}${(Math.abs(cents) / 100).toFixed(2)} dps`;
  }
  const saved = Math.round(t.costBefore - t.costNow);
  if (saved > 0) return `${who}: same dps, ${fmtGp(saved)} less to buy`;
  if (saved < 0) return `${who}: same dps, the shopping list changed`;
  return `${who}: no change on this boss`;
}

/**
 * Budget-build price lookup with owned gear on top: an owned id is free, and
 * that is checked BEFORE the market price. The order matters for charged
 * items (Toxic blowpipe, the tridents): the market lookup prices them at their
 * uncharged GE value, so checking it first would charge for a blowpipe he
 * already has.
 */
export function priceWithOwned(
  ownedIds: ReadonlySet<number>,
  marketPrice: (id: number) => number | null,
): (id: number) => number | null {
  return (id) => (ownedIds.has(id) ? 0 : marketPrice(id));
}

// ── The store ───────────────────────────────────────────────────────────────

const EMPTY: ReadonlySet<string> = new Set<string>();

let current: ReadonlySet<string> = EMPTY;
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

function readStored(): ReadonlySet<string> {
  try {
    const names = parseOwnedGear(storage()?.getItem(OWNED_GEAR_KEY));
    return names.length > 0 ? new Set(names) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function emit(): void {
  for (const l of listeners) l();
}

/** Read storage again (another tab changed it, or a test did). */
export function reloadOwnedGear(): void {
  current = readStored();
  loaded = true;
  emit();
}

function snapshot(): ReadonlySet<string> {
  if (!loaded) {
    current = readStored();
    loaded = true;
  }
  return current;
}

function commit(next: ReadonlySet<string>): void {
  current = next.size > 0 ? next : EMPTY;
  loaded = true;
  try {
    const s = storage();
    if (s) {
      if (current.size > 0) s.setItem(OWNED_GEAR_KEY, serializeOwnedGear(current));
      else s.removeItem(OWNED_GEAR_KEY);
    }
  } catch {
    // Storage full or blocked: the ticks still hold for this page load.
  }
  emit();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (!listening && typeof window !== "undefined") {
    listening = true;
    window.addEventListener("storage", (e) => {
      if (e.key === null || e.key === OWNED_GEAR_KEY) reloadOwnedGear();
    });
  }
  return () => {
    listeners.delete(cb);
  };
}

/** The owned names right now (outside React). */
export function getOwnedGear(): ReadonlySet<string> {
  return snapshot();
}

export function toggleOwnedName(name: string): void {
  commit(withNameToggled(snapshot(), name));
}

export function toggleOwnedSet(set: GearSet): void {
  commit(withSetToggled(snapshot(), set));
}

export function clearOwnedGear(): void {
  commit(EMPTY);
}

/**
 * The names ticked as owned. Empty on the server and on the first client
 * render, then whatever this browser has stored.
 */
export function useOwnedGear(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
