// Raids 4 (The Fractured Archive) hitpoints by team size.
//
// Bosses: "The minimum scale on this raid is 2, with each additional player
// after the second adding +43.63% HP to the bosses" (wiki, The Fractured
// Archive/Strategies, on the page since 2026-10-24). A solo raid gets the duo
// HP, which is the number in every boss infobox. The 11 Nov "+10% base HP for
// scales 1 and 2" was reverted on 18 Nov, so the infobox HP is still the duo
// HP. That applies to the Dagon'hai Elder and Monks and to the Smorks too:
// each is part of a boss fight.
//
// Inert Guardian: "With 3 players, its health is increased by 45%, with an
// additional 42% per additional player" (wiki, citing Mod Ash, 26 Nov 2026).
// Read additively: 4 players is +87%, 5 is +129%.
//
// Every other side NPC (Jellies, Corpses, Voids, Undead binders, Imps): the
// wiki does not say whether their HP grows, so they keep the infobox HP and
// get no team-size control.
//
// Rounding is not documented; hitpoints are whole, so the result is
// truncated, as the game does for the Theatre of Blood (raid-hp.ts).

export const TFA_MIN_TEAM = 1;
export const TFA_MAX_TEAM = 8;

const TFA_BOSS_SLUGS: ReadonlySet<string> = new Set([
  "archive-guardian",
  "ezekiel",
  "bork",
  "the-smorks",
  "moia",
  "dreadnoth-the-jellied",
  "xarth",
  "dagonhai-elder",
  "dagonhai-monk",
  "ocellus",
]);

export type TeamScalingKind = "boss" | "inert-guardian";

/** How this monster's HP grows with team size, or null when it does not (or nobody knows). */
export function teamScalingFor(slug: string): TeamScalingKind | null {
  if (TFA_BOSS_SLUGS.has(slug)) return "boss";
  if (slug === "inert-guardian") return "inert-guardian";
  return null;
}

/** Clamp a team size to 1-8 whole players. */
export function clampTeamSize(n: number): number {
  if (!Number.isFinite(n)) return TFA_MIN_TEAM;
  return Math.min(TFA_MAX_TEAM, Math.max(TFA_MIN_TEAM, Math.trunc(n)));
}

/**
 * The HP multiplier in hundredths of a percent (10000 = the infobox HP), so the
 * maths stays in whole numbers.
 */
function scaleBasisPoints(kind: TeamScalingKind, teamSize: number): number {
  const n = clampTeamSize(teamSize);
  if (kind === "boss") return 10000 + 4363 * (Math.max(n, 2) - 2);
  return n <= 2 ? 10000 : 14500 + 4200 * (n - 3);
}

/** Hitpoints at this team size. Monsters without known scaling keep their infobox HP. */
export function teamScaledHp(slug: string, baseHp: number, teamSize: number): number {
  const kind = teamScalingFor(slug);
  if (!kind) return baseHp;
  return Math.trunc((baseHp * scaleBasisPoints(kind, teamSize)) / 10000);
}

/** One plain line on how the HP grows, for the team-size control. */
export function teamScalingNote(kind: TeamScalingKind): string {
  return kind === "boss"
    ? "Raids 4 bosses get 43.6% more HP for each player past two. Solo fights the duo HP."
    : "Inert Guardians get 45% more HP at 3 players, and 42% more for each player after that.";
}
