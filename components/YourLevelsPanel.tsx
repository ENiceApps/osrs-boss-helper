"use client";

// "Your levels": the no-bank boss page's way to say what your combat levels
// are and which of Piety, Rigour and Augury you have. The line under the setup
// says "99 stats" and links here. State lives in lib/your-levels.ts
// (remembered in the browser, shared by every boss page), this component only
// draws it. With a bank loaded the page does not render this at all.

import { useRef, useState } from "react";
import { CollapsibleSection } from "@/components/ui";
import { PlayerLookupBox } from "@/components/PlayerLookupBox";
import {
  applyLevelPreset,
  clampLevel,
  clearYourLevels,
  LEVEL_FIELDS,
  LEVEL_PRESETS,
  levelDraft,
  levelsAreSet,
  levelsBadge,
  NINETY_NINES,
  prayerFallbackLines,
  setLevel,
  toggleUnlock,
  UNLOCK_CHIPS,
  type YourLevels,
} from "@/lib/your-levels";
import type { Skills } from "@/types/osrs";

interface Props {
  /** What he has typed (from useYourLevels). */
  levels: YourLevels;
  /** Id on the section, so the line under the setup can scroll to it. */
  id?: string;
  /** Open state, held by the page so that line can open the section. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The boss page's monster and raid, for the kill count after a lookup. */
  monsterName?: string;
  raidName?: string | null;
}

// 44px tall below `lg` (thumb), tighter on a desktop where a mouse does the work.
const CHIP =
  "min-h-11 lg:min-h-9 rounded px-3 text-xs leading-tight osrs-well";
const CHIP_ON = "ring-1 ring-osrs-gold text-osrs-gold";
const CHIP_OFF = "text-osrs-brown hover:ring-1 hover:ring-osrs-brown/40";
const GROUP_TITLE = "label-eyebrow text-osrs-brown/70 mb-1";
const TEXT_LINK =
  "min-h-11 px-1 text-sm text-osrs-brown underline decoration-dotted underline-offset-2 hover:text-osrs-gold";

/** How long after the last key a typed level is taken as meant. */
const TYPING_PAUSE_MS = 700;

export function YourLevelsPanel({
  levels,
  id,
  open,
  onOpenChange,
  monsterName,
  raidName,
}: Props) {
  // What is in a field while he is typing in it. A level is only taken on
  // blur, Enter or a short pause, so "8" on the way to "88" never rebuilds the
  // setup for a level 8 account.
  const [drafts, setDrafts] = useState<Partial<Record<keyof Skills, string>>>({});
  const timers = useRef<Partial<Record<keyof Skills, number>>>({});

  const skills = levels.skills ?? NINETY_NINES;
  const badge = levelsBadge(levels);
  const lines = prayerFallbackLines(levels);
  const locked = new Set(levels.locked);

  function dropDraft(key: keyof Skills) {
    window.clearTimeout(timers.current[key]);
    setDrafts((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  /** Take what is typed if it is a level. Junk is dropped and the old value shows again. */
  function take(key: keyof Skills, text: string) {
    const level = clampLevel(text);
    if (level !== null) setLevel(key, level);
    dropDraft(key);
  }

  function onType(key: keyof Skills, raw: string) {
    const text = levelDraft(raw);
    setDrafts((prev) => ({ ...prev, [key]: text }));
    window.clearTimeout(timers.current[key]);
    // Two digits is a whole level, so take it after a short pause. One digit
    // might be half of one ("8" on the way to "88"), so that waits for blur
    // or Enter.
    if (text.length === 2 && clampLevel(text) !== null) {
      timers.current[key] = window.setTimeout(() => take(key, text), TYPING_PAUSE_MS);
    }
  }

  function clearDrafts() {
    for (const t of Object.values(timers.current)) window.clearTimeout(t);
    setDrafts({});
  }

  return (
    <CollapsibleSection
      id={id}
      open={open}
      onOpenChange={onOpenChange}
      className="scroll-mt-14"
      title="Your levels"
      right={
        badge ? <span className="text-caption text-osrs-gold tabular-nums">{badge}</span> : undefined
      }
    >
      <p className="text-caption text-osrs-muted mb-3">
        Look up your name, type them in, or pick the closest. Every number on the page uses them.
      </p>

      <PlayerLookupBox
        levels={levels}
        monsterName={monsterName}
        raidName={raidName}
        onFilled={() => clearDrafts()}
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {LEVEL_PRESETS.map((preset) => {
          const on = LEVEL_FIELDS.every(({ key }) => skills[key] === preset.skills[key]);
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                clearDrafts();
                applyLevelPreset(preset);
              }}
              className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1.5 lg:grid-cols-4">
        {LEVEL_FIELDS.map(({ key, label }) => {
          const fieldId = `${id ?? "levels"}-${key}`;
          return (
            <div key={key}>
              <label htmlFor={fieldId} className={`${GROUP_TITLE} block`}>
                {label}
              </label>
              <input
                id={fieldId}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                autoComplete="off"
                value={drafts[key] ?? String(skills[key])}
                onChange={(e) => onType(key, e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={(e) => take(key, e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") take(key, e.currentTarget.value);
                }}
                className="w-full min-h-11 lg:min-h-9 rounded border border-osrs-brown/40 bg-osrs-field px-2 text-base lg:text-sm text-osrs-brown tabular-nums"
              />
            </div>
          );
        })}
      </div>

      <div>
        <h4 className={GROUP_TITLE}>Prayers you&apos;ve unlocked</h4>
        <div className="flex flex-wrap gap-1.5">
          {UNLOCK_CHIPS.map((chip) => {
            const on = !locked.has(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleUnlock(chip.id)}
                className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        {lines.length > 0 && (
          <ul className="mt-1.5 space-y-0.5 text-caption text-osrs-muted" role="status">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>

      {levelsAreSet(levels) && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => {
              clearDrafts();
              clearYourLevels();
            }}
            className={TEXT_LINK}
          >
            Back to 99s
          </button>
        </div>
      )}
    </CollapsibleSection>
  );
}
