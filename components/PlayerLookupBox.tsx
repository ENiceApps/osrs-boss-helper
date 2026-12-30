"use client";

// Top of "Your levels": type your RuneScape name, get your combat levels from
// the hiscores (WikiSync fills gaps), your kill count for this boss, and a
// short WikiSync summary. The levels go into the same store as typed ones
// (lib/your-levels.ts), so everything below and on the page follows.

import { useState } from "react";
import {
  agoText,
  cleanPlayerName,
  combatLevel,
  hiscoreActivityName,
  lookupSkills,
  type PlayerLookup,
} from "@/lib/player-lookup";
import { setPlayerName, usePlayerName } from "@/lib/player-name";
import { applyLookedUpLevels, NINETY_NINES, type YourLevels } from "@/lib/your-levels";

interface Props {
  levels: YourLevels;
  /** The boss page's monster, for its kill count. */
  monsterName?: string;
  /** Set on a raid boss: the raid's hiscore entry is the one to show. */
  raidName?: string | null;
  /** Called after levels are filled in (the panel clears its field drafts). */
  onFilled?: () => void;
}

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; text: string }
  | { kind: "done"; lines: string[] };

const fmt = (n: number) => n.toLocaleString("en-US");

/** The lines shown after a lookup. Exported for tests. */
export function resultLines(
  p: PlayerLookup,
  filled: boolean,
  monsterName: string | undefined,
  raidName: string | null | undefined,
  now: number,
): string[] {
  const lines: string[] = [];
  const skills = lookupSkills(p, NINETY_NINES);
  if (filled && skills) {
    const total = p.hiscores?.totalLevel;
    lines.push(
      `Filled in ${p.name}'s levels. Combat ${combatLevel(skills)}${total ? `, total ${fmt(total)}` : ""}.`,
    );
  } else {
    lines.push(`Found ${p.name}, but no combat levels, so the ones below didn't change.`);
  }

  if (p.hiscores && monsterName) {
    // Every hiscore entry name, ranked or not, so "not ranked yet" can be told
    // apart from "the hiscores don't track this boss".
    const entry = hiscoreActivityName(HISCORE_BOSS_NAMES, monsterName, raidName);
    if (entry) {
      const kc = p.hiscores.activities[entry];
      const noun = raidName ? "completions" : "kills";
      lines.push(
        kc !== undefined
          ? `${entry}: ${fmt(kc)} ${kc === 1 ? noun.slice(0, -1) : noun}.`
          : `Not on the ${entry} hiscores yet (they start at a few kills).`,
      );
    }
  }

  const ws = p.wikisync;
  if (ws) {
    const when = ws.syncedAt ? `, synced ${agoText(ws.syncedAt, now)}` : "";
    lines.push(
      `WikiSync${when}: ${ws.questsDone}/${ws.questsTotal} quests, ` +
        `${ws.diaryTiersDone}/${ws.diaryTiersTotal} diaries, ${fmt(ws.combatTasksDone)} combat tasks.`,
    );
    if (ws.kingsRansomDone === false) lines.push("King's Ransom isn't done, so Piety is off.");
  } else {
    lines.push("Not on WikiSync. Its RuneLite plugin adds your quests and diaries here.");
  }
  return lines;
}

/** Boss and raid entries on the OSRS hiscores (index_lite.json, 2026-12). */
export const HISCORE_BOSS_NAMES: readonly string[] = [
  "Abyssal Sire", "Alchemical Hydra", "Amoxliatl", "Araxxor", "Artio", "Barrows Chests",
  "Brutus", "Bryophyta", "Callisto", "Calvar'ion", "Cerberus", "Chambers of Xeric",
  "Chaos Elemental", "Chaos Fanatic", "Commander Zilyana", "Corporeal Beast",
  "Crazy Archaeologist", "Dagannoth Prime", "Dagannoth Rex", "Dagannoth Supreme",
  "Deranged Archaeologist", "Doom of Mokhaiotl", "Duke Sucellus", "General Graardor",
  "Giant Mole", "Grotesque Guardians", "Hespori", "Kalphite Queen", "King Black Dragon",
  "Kraken", "Kree'Arra", "K'ril Tsutsaroth", "Mad Angel", "Maggot King", "Mimic", "Nex",
  "Nightmare", "Phosani's Nightmare", "Obor", "Phantom Muspah", "Sarachnis", "Scorpia",
  "Scurrius", "Shellbane Gryphon", "Skotizo", "Sol Heredit", "Spindel", "Tempoross",
  "The Gauntlet", "The Corrupted Gauntlet", "The Hueycoatl", "The Leviathan",
  "The Royal Titans", "The Whisperer", "Theatre of Blood", "The Fractured Archive",
  "Thermonuclear Smoke Devil", "Tombs of Amascut", "TzKal-Zuk", "TzTok-Jad", "Vardorvis",
  "Venenatis", "Vet'ion", "Vorkath", "Wintertodt", "Yama", "Zalcano", "Zulrah",
];

const CHIP = "min-h-11 lg:min-h-9 rounded px-3 text-xs leading-tight osrs-well";

export function PlayerLookupBox({ levels, monsterName, raidName, onFilled }: Props) {
  const stored = usePlayerName();
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const value = draft ?? stored;

  async function lookUp() {
    const name = cleanPlayerName(value);
    if (!name) {
      setState({
        kind: "error",
        text: "That isn't a RuneScape name. Names are up to 12 letters, numbers, spaces, - or _.",
      });
      return;
    }
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/player?name=${encodeURIComponent(name)}`);
      if (res.status === 404) {
        setState({
          kind: "error",
          text: `Couldn't find ${name} on the hiscores or WikiSync. Check the spelling?`,
        });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const p = (await res.json()) as PlayerLookup;
      setPlayerName(name);
      setDraft(null);
      const skills = lookupSkills(p, levels.skills ?? NINETY_NINES);
      if (skills) {
        applyLookedUpLevels(skills, p.wikisync?.kingsRansomDone === false ? ["piety"] : []);
        onFilled?.();
      }
      setState({
        kind: "done",
        lines: resultLines(p, skills !== null, monsterName, raidName, Date.now()),
      });
    } catch {
      setState({
        kind: "error",
        text: "The hiscores didn't answer. Try again in a minute, or type your levels below.",
      });
    }
  }

  return (
    <div className="mb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookUp();
        }}
        className="flex gap-1.5"
      >
        <label htmlFor="player-lookup-name" className="sr-only">
          Your RuneScape name
        </label>
        <input
          id="player-lookup-name"
          type="text"
          placeholder="Your RuneScape name"
          maxLength={12}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          value={value}
          onChange={(e) => setDraft(e.target.value)}
          className="min-w-0 flex-1 min-h-11 lg:min-h-9 rounded border border-osrs-brown/40 bg-osrs-field px-2 text-base lg:text-sm text-osrs-brown"
        />
        <button
          type="submit"
          disabled={state.kind === "loading"}
          className={`${CHIP} text-osrs-gold ring-1 ring-osrs-gold disabled:opacity-60`}
        >
          {state.kind === "loading" ? "Looking up…" : "Look up"}
        </button>
      </form>
      <div role="status" className="mt-1.5 text-caption text-osrs-muted">
        {state.kind === "idle" && <p>Fills in your levels from the hiscores.</p>}
        {state.kind === "error" && <p>{state.text}</p>}
        {state.kind === "done" && (
          <ul className="space-y-0.5">
            {state.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
