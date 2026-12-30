// Monsters whose combat XP per damage differs from the normal rate, keyed by
// catalog slug (or "slug|version" when a boss's phases differ). 1 = normal.
//
// Hand-maintained from each monster's wiki infobox ("XP bonus"): a +X% bonus
// is a 1 + X/100 multiplier on every combat skill's XP. Only entries we have
// checked are listed; the bonus XP that some high-level monsters give is not
// modelled yet, so the XP panel says so for unlisted monsters.

const XP_MULTIPLIER_BY_SLUG: Record<string, number> = {
  // XP bonus -12.5%: 3.5 XP per damage instead of 4.
  // https://oldschool.runescape.wiki/w/Gemstone_Crab
  "gemstone-crab": 0.875,

  // The Fractured Archive, from the boss infoboxes (checked 2026-12-29; the
  // 25 Nov 2026 update added the Archive Guardian, Ezekiel and Ocellus
  // bonuses, and wiki editors corrected Bork and Xarth and filled in the
  // Smorks on 15-19 Dec). The Jellies leave the field blank, so they stay
  // unlisted. The side NPCs below give normal XP (bonus 0).
  "archive-guardian": 1.125,
  ezekiel: 2.425,
  bork: 1.75,
  "the-smorks": 1.425,
  moia: 1.125,
  "dreadnoth-the-jellied": 1.775,
  xarth: 2.725,
  "dagonhai-elder": 1.025,
  "dagonhai-monk": 1.025,
  "imp-dagonhai-trio": 1.075,
  "inert-guardian": 1,
  "undead-binder": 1,
  "corpse-xarth": 1,
  "void-siphon": 1,
  "void-rift": 1,
  "void-augmenter": 1,
};

/** Phase-specific bonuses, keyed "slug|version". Wins over the slug entry. */
const XP_MULTIPLIER_BY_VERSION: Record<string, number> = {
  // Ocellus: +27.5% in Phase 1, +12.5% on the Blade (Phase 2), +85% in
  // Phase 3 (Untethered and Phase 4 are the same Phase 3 NPC).
  // https://oldschool.runescape.wiki/w/Ocellus
  "ocellus|Phase 1": 1.275,
  "ocellus|Phase 2": 1.125,
  "ocellus|Phase 3": 1.85,
  "ocellus|Phase 3 Untethered": 1.85,
  "ocellus|Phase 4": 1.85,
};

/** The monster's XP multiplier, or undefined when we have not checked it. */
export function xpMultiplierFor(slug: string, version?: string): number | undefined {
  if (version !== undefined) {
    const byVersion = XP_MULTIPLIER_BY_VERSION[`${slug}|${version}`];
    if (byVersion !== undefined) return byVersion;
  }
  return XP_MULTIPLIER_BY_SLUG[slug];
}
