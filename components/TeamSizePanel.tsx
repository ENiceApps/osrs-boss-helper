"use client";

// Team-size picker for Raids 4 targets whose HP grows with the team (see
// data/monsters/team-scaling.ts). Same pill row as the boss-phase picker. The
// pick scales the target's HP for the whole page, and the kill time splits it
// across the team.

import { TFA_MAX_TEAM, TFA_MIN_TEAM, type TeamScalingKind } from "@/data/monsters/team-scaling";

interface Props {
  kind: TeamScalingKind;
  teamSize: number;
  /** HP in the wiki infobox (the duo HP). */
  baseHp: number;
  /** HP at the chosen team size. */
  scaledHp: number;
  onChange: (n: number) => void;
}

const SIZES = Array.from({ length: TFA_MAX_TEAM - TFA_MIN_TEAM + 1 }, (_, i) => TFA_MIN_TEAM + i);

function teamLabel(n: number): string {
  if (n === 1) return "Solo";
  if (n === 2) return "Duo";
  return `${n} players`;
}

export function TeamSizePanel({ kind, teamSize, baseHp, scaledHp, onChange }: Props) {
  const hpLine =
    scaledHp === baseHp
      ? `${teamLabel(teamSize)}: ${scaledHp} HP${teamSize === 1 ? ", same as a duo" : ""}.`
      : `${teamLabel(teamSize)}: ${scaledHp} HP (${baseHp} in a duo).`;
  const rule =
    kind === "boss"
      ? "Raids 4 bosses get 43.6% more HP for each player past two."
      : "Inert Guardians get 45% more HP at 3 players, then 42% more for each extra player.";
  const source =
    kind === "boss"
      ? "https://oldschool.runescape.wiki/w/The_Fractured_Archive/Strategies#Layout"
      : "https://oldschool.runescape.wiki/w/Inert_Guardian";

  return (
    <div className="osrs-panel rounded px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="label-eyebrow">Team size</span>
        <div className="grid grid-cols-8 gap-1 w-full max-w-sm" role="radiogroup" aria-label="Team size">
          {SIZES.map((n) => {
            const isActive = n === teamSize;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-label={teamLabel(n)}
                onClick={() => onChange(n)}
                className={`min-h-11 rounded border text-sm font-semibold tabular-nums ${
                  isActive
                    ? "bg-osrs-gold border-osrs-gold text-background"
                    : "bg-parchment-dark/10 border-osrs-brown/40 text-osrs-brown hover:border-osrs-gold/60"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-caption text-osrs-muted mt-1.5">
        {hpLine} {rule}
        {teamSize > 1 && " Kill time assumes everyone hits as hard as you."}{" "}
        <a href={source} target="_blank" rel="noreferrer" className="text-osrs-gold hover:underline">
          Wiki ↗
        </a>
      </p>
    </div>
  );
}
