// Looking a player up by their RuneScape name: the official hiscores and
// WikiSync (the wiki's RuneLite plugin). The server route
// (app/api/player/route.ts) fetches both and boils them down with the pure
// helpers here; the "Your levels" panel shows the result and fills the levels.
//
// Nothing here runs in the browser against those hosts: the route does the
// fetching, so the hosts never see the visitor and we control the User-Agent.

import type { Skills } from "@/types/osrs";

/** An OSRS display name: 1 to 12 letters, digits, spaces, - or _. */
const NAME_RE = /^[A-Za-z0-9 _-]{1,12}$/;

/**
 * Tidy a typed name, or null if it can't be one. Runs of spaces collapse and
 * the ends are trimmed; the game treats "_", "-" and " " as the same.
 */
export function cleanPlayerName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/[ \s]+/g, " ").trim();
  return NAME_RE.test(name) ? name : null;
}

const COMBAT_KEYS: ReadonlyArray<keyof Skills> = [
  "attack",
  "strength",
  "defence",
  "ranged",
  "magic",
  "hitpoints",
  "prayer",
];

// ── Hiscores ────────────────────────────────────────────────────────────────

interface HiscoreSkill {
  name: string;
  level: number;
  xp: number;
  rank: number;
}
interface HiscoreActivity {
  name: string;
  score: number;
  rank: number;
}

export interface Hiscores {
  /** Combat levels the hiscores rank. A skill below the ranking floor is missing. */
  skills: Partial<Skills>;
  totalLevel: number | null;
  /** Kill counts and scores by hiscore name, ranked entries only. */
  activities: Record<string, number>;
}

/** The hiscores' index_lite.json, boiled down. Junk gives null. */
export function parseHiscores(data: unknown): Hiscores | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { skills?: unknown; activities?: unknown };
  if (!Array.isArray(d.skills)) return null;
  const skills: Partial<Skills> = {};
  let totalLevel: number | null = null;
  for (const s of d.skills as HiscoreSkill[]) {
    if (!s || typeof s.name !== "string" || typeof s.level !== "number") continue;
    // Unranked: rank -1 and xp -1. The level shown then is a placeholder.
    if (s.rank < 0 && s.xp < 0) continue;
    if (s.name === "Overall") {
      totalLevel = s.level;
      continue;
    }
    const key = s.name.toLowerCase() as keyof Skills;
    if (COMBAT_KEYS.includes(key) && s.level >= 1 && s.level <= 99) skills[key] = s.level;
  }
  const activities: Record<string, number> = {};
  if (Array.isArray(d.activities)) {
    for (const a of d.activities as HiscoreActivity[]) {
      if (a && typeof a.name === "string" && typeof a.score === "number" && a.score >= 0) {
        activities[a.name] = a.score;
      }
    }
  }
  return { skills, totalLevel, activities };
}

// ── WikiSync ────────────────────────────────────────────────────────────────

export interface WikiSync {
  /** When the plugin last sent data (ISO). */
  syncedAt: string | null;
  skills: Partial<Skills>;
  questsDone: number;
  questsTotal: number;
  /** Diary tiers complete, out of `diaryTiersTotal`. */
  diaryTiersDone: number;
  diaryTiersTotal: number;
  combatTasksDone: number;
  /** King's Ransom done? It unlocks Piety (with Knight Waves). null: unknown. */
  kingsRansomDone: boolean | null;
}

/** sync.runescape.wiki's player JSON, boiled down. Junk gives null. */
export function parseWikiSync(data: unknown): WikiSync | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!d.levels || typeof d.levels !== "object") return null;

  const skills: Partial<Skills> = {};
  const levels = d.levels as Record<string, unknown>;
  for (const key of COMBAT_KEYS) {
    const name = key[0].toUpperCase() + key.slice(1);
    const n = levels[name];
    if (typeof n === "number" && n >= 1 && n <= 99) skills[key] = n;
  }

  let questsDone = 0;
  let questsTotal = 0;
  let kingsRansomDone: boolean | null = null;
  if (d.quests && typeof d.quests === "object") {
    for (const [name, state] of Object.entries(d.quests as Record<string, unknown>)) {
      // "." is a placeholder key in the payload, not a quest.
      if (name === "." || typeof state !== "number") continue;
      questsTotal++;
      if (state === 2) questsDone++;
      if (name === "King's Ransom") kingsRansomDone = state === 2;
    }
  }

  let diaryTiersDone = 0;
  let diaryTiersTotal = 0;
  if (d.achievement_diaries && typeof d.achievement_diaries === "object") {
    for (const area of Object.values(d.achievement_diaries as Record<string, unknown>)) {
      if (!area || typeof area !== "object") continue;
      for (const tier of Object.values(area as Record<string, unknown>)) {
        if (!tier || typeof tier !== "object") continue;
        diaryTiersTotal++;
        if ((tier as { complete?: unknown }).complete === true) diaryTiersDone++;
      }
    }
  }

  return {
    syncedAt: typeof d.timestamp === "string" ? d.timestamp : null,
    skills,
    questsDone,
    questsTotal,
    diaryTiersDone,
    diaryTiersTotal,
    combatTasksDone: Array.isArray(d.combat_achievements) ? d.combat_achievements.length : 0,
    kingsRansomDone,
  };
}

// ── What the route returns ──────────────────────────────────────────────────

export interface PlayerLookup {
  name: string;
  hiscores: Hiscores | null;
  wikisync: WikiSync | null;
}

/**
 * The seven combat levels from the lookup, hiscores first (they are live),
 * WikiSync for anything the hiscores don't rank. A skill neither has keeps
 * `fallback`. null when neither source had a single combat level.
 */
export function lookupSkills(p: PlayerLookup, fallback: Skills): Skills | null {
  const out = { ...fallback };
  let found = 0;
  for (const key of COMBAT_KEYS) {
    const n = p.hiscores?.skills[key] ?? p.wikisync?.skills[key];
    if (n !== undefined) {
      out[key] = n;
      found++;
    }
  }
  return found > 0 ? out : null;
}

/** OSRS combat level from the seven levels. */
export function combatLevel(s: Skills): number {
  const base = 0.25 * (s.defence + s.hitpoints + Math.floor(s.prayer / 2));
  const melee = 0.325 * (s.attack + s.strength);
  const range = 0.325 * Math.floor((s.ranged * 3) / 2);
  const mage = 0.325 * Math.floor((s.magic * 3) / 2);
  return Math.floor(base + Math.max(melee, range, mage));
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/^the /, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * The hiscore entry for a boss page: the raid's entry for a raid boss, else
 * the one named like the boss. null when the hiscores don't track it.
 */
export function hiscoreActivityName(
  activityNames: readonly string[],
  monsterName: string,
  raidName?: string | null,
): string | null {
  const want = norm(raidName ?? monsterName);
  return activityNames.find((a) => norm(a) === want) ?? null;
}

/** "3 days ago", "2 hours ago", "just now". */
export function agoText(iso: string, now: number): string {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const mins = Math.floor(ms / 60000);
  if (mins < 2) return "just now";
  const hours = Math.floor(mins / 60);
  if (hours < 1) return `${mins} minutes ago`;
  const days = Math.floor(hours / 24);
  if (days < 1) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  return days === 1 ? "yesterday" : `${days} days ago`;
}
