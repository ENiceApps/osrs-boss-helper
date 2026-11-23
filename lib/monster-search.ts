// Boss search, shared by the type-ahead (components/BossSearch.tsx) and the
// /bosses filter box. Pure: no React, no browser.
//
// Two ways to hit a monster:
//   1. Its own name, slug or attributes contain the query (how it always worked).
//   2. The query is a word players use for a raid ("cox", "chambers", "tombs",
//      "raids 4"). Then that raid's bosses come up, last boss first.
// Raid words are only ever compared with the query, never looked for inside
// monster names, so "toad" or "October" can't trip "toa" or "tob".

import { MONSTER_CATALOG, type MonsterCatalogEntry } from "@/data/monsters/catalog";
import {
  HEADLINE_BOSS_SLUGS,
  RAIDS,
  raidForMonster,
  type RaidKey,
} from "@/data/monsters/categories";

export const MAX_SEARCH_RESULTS = 8;

/** A long raid word starts matching once this many characters are typed. */
const MIN_ALIAS_QUERY = 5;

const ALL_RAIDS_HEADER = "The last boss of each raid.";

export interface RaidMatch {
  /** The raid the query names, or "all" for a bare "raid" / "raids". */
  key: RaidKey | "all";
  /** Line shown above the group in the search dropdown. */
  header: string;
  /** The rows to show, in order. */
  slugs: string[];
}

/** Lower-case, trim, squeeze spaces. What name matching has always used. */
function normalise(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Does the query name a raid? Short codes (cox, tob, toa, tfa) only count as
 * the whole query. Longer words count once 5+ characters of them are typed
 * ("chamb", "theat", "raids 1"). A leading "the " is ignored. A bare "raid" or
 * "raids" gives the last boss of each raid.
 */
export function matchRaids(query: string): RaidMatch | null {
  let q = normalise(query);
  if (q.startsWith("the ")) q = q.slice(4).trim();
  if (!q) return null;

  if (q === "raid" || q === "raids") {
    return {
      key: "all",
      header: ALL_RAIDS_HEADER,
      slugs: RAIDS.map((r) => r.order[0]),
    };
  }

  for (const raid of RAIDS) {
    const hit =
      q === raid.key ||
      (q.length >= MIN_ALIAS_QUERY && raid.aliases.some((a) => a.startsWith(q)));
    if (hit) return { key: raid.key, header: raid.header, slugs: raid.order };
  }
  return null;
}

/**
 * Is the query the start of a raid word, even if it is too short to match yet
 * ("tf", "rai", "frac")? The search box uses this to stay quiet instead of
 * saying "nothing called..." one letter before the raid shows up.
 */
export function couldBecomeRaidWord(query: string): boolean {
  let q = normalise(query);
  if (q.startsWith("the ")) q = q.slice(4).trim();
  if (q.length < 2) return false;
  return RAIDS.some((r) => r.key.startsWith(q) || r.aliases.some((a) => a.startsWith(q)));
}

/**
 * /bosses with the default Name sort: the raid's bosses first, in raid order
 * (side monsters after, in the order given), then everything else as it came.
 * Without a raid word the list comes back untouched.
 */
export function raidFirst<T extends MonsterCatalogEntry>(
  list: readonly T[],
  raid: RaidMatch | null,
): T[] {
  if (!raid) return [...list];
  const pos = new Map(raid.slugs.map((s, i) => [s, i]));
  const at = (m: T) => pos.get(m.slug) ?? Number.MAX_SAFE_INTEGER;
  const members = list.filter((m) => isRaidHit(m, raid)).sort((a, b) => at(a) - at(b));
  return [...members, ...list.filter((m) => !isRaidHit(m, raid))];
}

/** Name, slug or attribute contains the (already lower-cased, trimmed) query. */
function nameMatches(m: MonsterCatalogEntry, q: string): boolean {
  return (
    m.name.toLowerCase().includes(q) ||
    m.slug.includes(q) ||
    m.attributes.some((a) => a.toLowerCase().includes(q))
  );
}

/** Is this monster part of what the raid word asked for? */
export function isRaidHit(m: MonsterCatalogEntry, raid: RaidMatch | null): boolean {
  if (!raid) return false;
  return raid.key === "all" ? raid.slugs.includes(m.slug) : raidForMonster(m.slug) === raid.key;
}

/**
 * The one "does this monster match what was typed" test. Pass the result of
 * matchRaids(query) so it is worked out once per query, not once per monster.
 */
export function monsterMatches(
  m: MonsterCatalogEntry,
  query: string,
  raid: RaidMatch | null = matchRaids(query),
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return nameMatches(m, q) || isRaidHit(m, raid);
}

// Lower is better. Names that start with the query beat names that merely
// contain it, bosses beat same-tier slayer mobs, and attribute hits ("demon",
// "dragon") come last so typing a name never gets buried under its kin.
function rank(m: MonsterCatalogEntry, q: string): number {
  const name = m.name.toLowerCase();
  const boss = HEADLINE_BOSS_SLUGS.has(m.slug) ? 0 : 1;
  if (name.startsWith(q)) return 0 + boss;
  if (name.includes(q) || m.slug.includes(q)) return 2 + boss;
  return 4 + boss;
}

export interface MonsterSearchResult {
  rows: MonsterCatalogEntry[];
  /** Set when the query named a raid and at least one of its bosses is listed. */
  raid: RaidMatch | null;
  /** Index in `rows` of the first raid-group row (the header goes above it), or -1. */
  groupStart: number;
}

const NO_RESULT: MonsterSearchResult = { rows: [], raid: null, groupStart: -1 };

/**
 * Type-ahead results, best first, at most `limit` rows.
 *
 * No raid word: name hits ranked as they always were. With a raid word: names
 * that START with the query stay on top, then the raid's bosses in raid order,
 * then the other name hits.
 */
export function searchMonsters(
  query: string,
  limit: number = MAX_SEARCH_RESULTS,
  catalog: readonly MonsterCatalogEntry[] = MONSTER_CATALOG,
): MonsterSearchResult {
  const q = query.trim().toLowerCase();
  if (!q) return NO_RESULT;

  const nameHits = catalog
    .filter((m) => nameMatches(m, q))
    .map((m) => ({ m, r: rank(m, q) }))
    .sort((a, b) => a.r - b.r || a.m.name.localeCompare(b.m.name));

  const raid = matchRaids(query);
  if (!raid) {
    return { rows: nameHits.slice(0, limit).map((x) => x.m), raid: null, groupStart: -1 };
  }

  const starts = nameHits.filter((x) => x.r <= 1).map((x) => x.m);
  const taken = new Set(starts.map((m) => m.slug));
  const group: MonsterCatalogEntry[] = [];
  for (const slug of raid.slugs) {
    if (taken.has(slug)) continue;
    const m = catalog.find((c) => c.slug === slug);
    if (m) {
      group.push(m);
      taken.add(slug);
    }
  }
  const rest = nameHits.filter((x) => !taken.has(x.m.slug)).map((x) => x.m);

  const rows = [...starts, ...group, ...rest].slice(0, limit);
  const groupShown = group.length > 0 && starts.length < rows.length;
  return {
    rows,
    raid: groupShown ? raid : null,
    groupStart: groupShown ? starts.length : -1,
  };
}
