// Game-progression categories for the boss browser. The vendor monster data has
// no reliable "difficulty" or "is a boss" field (its is_slayer_monster flag is
// over-inclusive), so these are hand-classified with OSRS knowledge.
//
// "Primary" category is mutually exclusive — every monster has exactly one:
//   early / mid / late  = non-raid bosses by rough account progression
//   cox / tob / toa / tfa = the four raids, grouped by raid (all encounters)
//   npc                  = catch-all: Slayer creatures, quest NPCs, Colosseum
//                          waves, skilling bosses, event/joke entries, etc.
//
// "Slayer" is a SEPARATE cross-cutting tag (see SLAYER_BOSSES), not a primary
// category — a Slayer boss still has a primary tier (e.g. Vorkath is Mid game
// AND a Slayer boss). It includes bosses that count toward a Slayer task even
// when not directly assigned (Vorkath → blue dragon, Tormented Demon → greater
// demon, Demonic gorilla → black demon, …).
//
// This is pure data — edit the maps freely.

export type MonsterCategory = "early" | "mid" | "late" | "cox" | "tob" | "toa" | "tfa" | "npc";

export const CATEGORY_LABELS: Record<MonsterCategory, string> = {
  early: "Early game",
  mid: "Mid game",
  late: "Late game",
  cox: "CoX",
  tob: "ToB",
  toa: "ToA",
  tfa: "TFA",
  npc: "Non-boss NPC",
};

// slug → primary category for known standalone / raid bosses.
const BOSS_CATEGORY: Record<string, Exclude<MonsterCategory, "npc">> = {
  // --- Early game (first bosses, low gear) ---
  "giant-mole": "early",
  "scurrius": "early",
  "king-black-dragon": "early",
  "deranged-archaeologist": "early",
  "the-mimic": "early",
  "amoxliatl": "early",

  // --- Mid game ---
  "vorkath": "mid",
  "zulrah": "mid",
  "kalphite-queen": "mid",
  "sarachnis": "mid",
  "dagannoth-rex": "mid",
  "dagannoth-prime": "mid",
  "dagannoth-supreme": "mid",
  "general-graardor": "mid",
  "kril-tsutsaroth": "mid",
  "commander-zilyana": "mid",
  "kreearra": "mid",
  "callisto": "mid",
  "artio": "mid",
  "venenatis": "mid",
  "spindel": "mid",
  "vetion": "mid",
  "scorpia": "mid",
  "chaos-fanatic": "mid",
  "crazy-archaeologist": "mid",
  "chaos-elemental": "mid",
  "phantom-muspah": "mid",
  "the-hueycoatl": "mid",
  "mad-angel": "mid", // Wyrmscraig cathedral golem (2026-07-29), post-Fallen From Grace
  // Sotfa Forest group boss (released 2026-08-12): needs 10+ players, HP scales
  // with the group, and the wiki calls it a boss
  // (https://oldschool.runescape.wiki/w/Vampyre_Snail). Not a Slayer creature, so
  // it is deliberately NOT in SLAYER_BOSSES below.
  "vampyre-snail": "mid",
  "tztok-jad": "mid",
  "blood-moon": "mid",
  "blue-moon": "mid",
  "eclipse-moon": "mid",
  "branda-the-fire-queen": "mid",
  "eldric-the-ice-king": "mid",
  "crystalline-hunllef": "mid",
  "cerberus": "mid",
  "abyssal-sire": "mid",
  "kraken": "mid",
  "thermonuclear-smoke-devil": "mid",
  "skotizo": "mid",
  "dawn": "mid", // Grotesque Guardians
  "dusk": "mid", // Grotesque Guardians

  // --- Late / end game ---
  "nex": "late",
  "corporeal-beast": "late",
  "the-nightmare": "late",
  "phosanis-nightmare": "late",
  "vardorvis": "late",
  "duke-sucellus": "late",
  "the-leviathan": "late",
  "the-whisperer": "late",
  "tzkal-zuk": "late",
  "yama": "late",
  "corrupted-hunllef": "late",
  "sol-heredit": "late",
  "doom-of-mokhaiotl": "late",
  "alchemical-hydra": "late",
  "araxxor": "late",
  "maggot-king": "late", // Blood Moon Rises solo boss (Phosani's–Inferno tier)

  // --- Chambers of Xeric (CoX) ---
  "great-olm": "cox",
  "tekton": "cox",
  "vasa-nistirio": "cox",
  "vespula": "cox",
  "muttadile": "cox",
  "guardian-chambers-of-xeric": "cox",
  "abyssal-portal": "cox",

  // --- Theatre of Blood (ToB) ---
  "verzik-vitur": "tob",
  "the-maiden-of-sugadinti": "tob",
  "pestilent-bloat": "tob",
  "nylocas-vasilias": "tob",
  "nylocas-matomenos": "tob",
  "nylocas-prinkipas": "tob",
  "sotetseg": "tob",
  "xarpus": "tob",

  // --- Tombs of Amascut (ToA) ---
  "tumekens-warden": "toa",
  "elidinis-warden": "toa",
  "akkha": "toa",
  "ba-ba": "toa",
  "zebak": "toa",
  "obelisk-tombs-of-amascut": "toa",

  // --- The Fractured Archive (TFA, Raids 4 — 2026-10-20) ---
  // Hand-authored in data/monsters/supplemental.ts until weirdgloop ships them.
  // The Dagon'hai Elder / Monks join once the wiki publishes their stats.
  "archive-guardian": "tfa",
  "ezekiel": "tfa",
  "bork": "tfa",
  "the-smorks": "tfa",
  "moia": "tfa",
  "dreadnoth-the-jellied": "tfa",
  "xarth": "tfa",
  "dagonhai-elder": "tfa",
  "dagonhai-monk": "tfa",
  "ocellus": "tfa",
  // Side NPCs (2026-11-01): what players hit besides the boss in each room.
  "inert-guardian": "tfa", // added 2026-12-10
  "undead-binder": "tfa",
  "jelly-dreadnoth": "tfa",
  "corpse-xarth": "tfa",
  "void-siphon": "tfa",
  "void-rift": "tfa",
  "void-augmenter": "tfa",
  "imp-dagonhai-trio": "tfa",
};

// Cross-cutting tag: bosses you can kill on a Slayer task — directly assigned
// (Cerberus, Hydra, …) OR counting toward another creature's task (Vorkath as a
// blue dragon, Tormented Demon as a greater demon, Demonic gorilla as a black
// demon, Basilisk Knight as a basilisk, Kalphite Queen as a kalphite).
const SLAYER_BOSSES = new Set<string>([
  // Directly-assigned Slayer bosses
  "cerberus",
  "alchemical-hydra",
  "abyssal-sire",
  "kraken",
  "thermonuclear-smoke-devil",
  "dawn",
  "dusk",
  "skotizo",
  "araxxor",
  "maggot-king", // assigned as a boss task by Konar/Nieve/Duradel
  // Count toward another creature's Slayer task
  "vorkath", // blue dragon
  "tormented-demon", // greater demon
  "demonic-gorilla", // black demon
  "kalphite-queen", // kalphite
  "basilisk-knight", // basilisk
]);

// Headline / commonly-farmed bosses: the default "Bosses" view on /bosses and
// the tie-breaker that floats bosses above same-named slayer mobs in search.
// Matched against the catalog at use sites, so a renamed slug simply drops out.
export const HEADLINE_BOSS_SLUGS: ReadonlySet<string> = new Set([
  // Baseline tools
  "combat-dummy",
  "ditto",
  // Solo staples
  "vorkath",
  "zulrah",
  "scurrius",
  "giant-mole",
  "araxxor",
  "phantom-muspah",
  "amoxliatl",
  "the-hueycoatl",
  "yama",
  "maggot-king",
  "mad-angel",
  // Slayer bosses
  "alchemical-hydra",
  "abyssal-sire",
  "cerberus",
  "kraken",
  "thermonuclear-smoke-devil",
  "kalphite-queen",
  "sarachnis",
  // Dagannoth Kings
  "dagannoth-rex",
  "dagannoth-prime",
  "dagannoth-supreme",
  // God Wars
  "general-graardor",
  "kril-tsutsaroth",
  "commander-zilyana",
  "kreearra",
  "nex",
  // Desert Treasure II
  "vardorvis",
  "duke-sucellus",
  "the-leviathan",
  "the-whisperer",
  // Wilderness
  "callisto",
  "venenatis",
  "vetion",
  // Other high-end / raids
  "corporeal-beast",
  "the-nightmare",
  "great-olm",
  "verzik-vitur",
  "ocellus",
  "tztok-jad",
  "tzkal-zuk",
]);

export type RaidKey = "cox" | "tob" | "toa" | "tfa";

export interface RaidInfo {
  /** Also the short code players type ("cox", "tob", ...). */
  key: RaidKey;
  name: string;
  /** One line shown above the raid's bosses in the search dropdown. */
  header: string;
  /** Longer words players use for the raid, lower case (lib/monster-search.ts). */
  aliases: string[];
  /** Hand-written order for search: the last boss first, then the rooms in
   *  fight order, side monsters after. Slugs missing from the catalog drop out. */
  order: string[];
}

export const RAIDS: readonly RaidInfo[] = [
  {
    key: "cox",
    name: "Chambers of Xeric",
    header: "Chambers of Xeric: Olm is the last boss, the rest are rooms.",
    aliases: ["chambers", "chambers of xeric", "xeric", "raids 1", "raid 1", "raids1"],
    order: [
      "great-olm",
      "tekton",
      "vasa-nistirio",
      "vespula",
      "muttadile",
      "guardian-chambers-of-xeric",
      "abyssal-portal",
    ],
  },
  {
    key: "tob",
    name: "Theatre of Blood",
    header: "Theatre of Blood: Verzik is the last boss, the rest are rooms.",
    aliases: ["theatre", "theater", "theatre of blood", "theater of blood", "raids 2", "raid 2", "raids2"],
    order: [
      "verzik-vitur",
      "the-maiden-of-sugadinti",
      "pestilent-bloat",
      "nylocas-vasilias",
      "sotetseg",
      "xarpus",
      "nylocas-prinkipas",
      "nylocas-matomenos",
    ],
  },
  {
    key: "toa",
    name: "Tombs of Amascut",
    header: "Tombs of Amascut: the Wardens are the last boss, the rest are rooms.",
    aliases: ["tombs", "tombs of amascut", "amascut", "raids 3", "raid 3", "raids3"],
    order: [
      "tumekens-warden",
      "elidinis-warden",
      "akkha",
      "ba-ba",
      "zebak",
      "obelisk-tombs-of-amascut",
    ],
  },
  {
    key: "tfa",
    name: "The Fractured Archive",
    header: "The Fractured Archive: Ocellus is the last boss, the rest are rooms.",
    aliases: ["fractured", "fractured archive", "archive", "raids 4", "raid 4", "raids4"],
    // Ocellus (the last boss) first, then the fight order the home page uses.
    order: [
      "ocellus",
      "archive-guardian",
      "ezekiel",
      "bork",
      "the-smorks",
      "moia",
      "dreadnoth-the-jellied",
      "dagonhai-elder",
      "dagonhai-monk",
      "xarth",
    ],
  },
];

/** Which raid a monster belongs to, or null for everything else. */
export function raidForMonster(slug: string): RaidKey | null {
  const c = BOSS_CATEGORY[slug];
  return c === "cox" || c === "tob" || c === "toa" || c === "tfa" ? c : null;
}

/** Primary (mutually-exclusive) category for a slug; unmapped = non-boss NPC. */
export function categoryForMonster(slug: string): MonsterCategory {
  return BOSS_CATEGORY[slug] ?? "npc";
}

/** True iff this boss is killable on a Slayer task (a cross-cutting tag). */
export function isSlayerBoss(slug: string): boolean {
  return SLAYER_BOSSES.has(slug);
}
