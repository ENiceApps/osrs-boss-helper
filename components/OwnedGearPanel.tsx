"use client";

// "What you've got": the no-bank boss page's way to say which gear you own.
// Tap chips grouped the way a bank is sorted (Melee / Range / Mage), Barrows
// sets as one tap, and a search for anything else. Every tap rebuilds the
// setup above with the ticked gear free. State lives in lib/owned-gear.ts
// (remembered in the browser, shared by every boss page); this component only
// draws it. With a bank loaded the page does not render this at all.

import { useId, useMemo, useRef, useState } from "react";
import { ItemIcon } from "@/components/ItemIcon";
import { CollapsibleSection } from "@/components/ui";
import {
  alsoYours,
  BARROWS_SETS,
  BARROWS_SETS_LABEL,
  clearOwnedGear,
  GEAR_GROUPS,
  GOD_BOOKS_GROUP,
  iconIdForName,
  searchOwnable,
  setChipLabel,
  setOwnedCount,
  toggleOwnedName,
  toggleOwnedSet,
} from "@/lib/owned-gear";
import type { MappingEntry } from "@/types/osrs";

interface Props {
  /** Names ticked as owned (from useOwnedGear). */
  owned: ReadonlySet<string>;
  mapping?: MappingEntry[];
  /** Bring the setup back on screen. The link only shows below `lg`. */
  onBackToSetup?: () => void;
}

// 44px tall below `lg` (thumb), tighter on a desktop where a mouse does the work.
const CHIP =
  "flex w-full min-h-11 lg:min-h-9 items-center gap-1.5 rounded px-2 py-1 text-left text-xs leading-tight osrs-well";
const CHIP_ON = "ring-1 ring-osrs-gold text-osrs-gold";
const CHIP_OFF = "text-osrs-brown hover:ring-1 hover:ring-osrs-brown/40";
const GRID = "grid grid-cols-2 lg:grid-cols-3 gap-1.5";
const GROUP_TITLE = "label-eyebrow text-osrs-brown/70 mb-1";
const TEXT_LINK =
  "min-h-11 px-1 text-sm text-osrs-brown underline decoration-dotted underline-offset-2 hover:text-osrs-gold";

function ItemChip({
  name,
  on,
  mapping,
}: {
  name: string;
  on: boolean;
  mapping?: MappingEntry[];
}) {
  const iconId = iconIdForName(name);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => toggleOwnedName(name)}
      className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
    >
      {iconId !== undefined && (
        <span className="shrink-0" aria-hidden="true">
          <ItemIcon itemId={iconId} size={22} mapping={mapping} nativeTooltip={false} />
        </span>
      )}
      <span className="min-w-0 flex-1 break-words">{name}</span>
    </button>
  );
}

export function OwnedGearPanel({ owned, mapping, onBackToSetup }: Props) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchOwnable(query), [query]);
  const extras = useMemo(() => alsoYours(owned), [owned]);
  const typed = query.trim().length >= 2;

  return (
    <CollapsibleSection
      title="What you've got"
      right={
        owned.size > 0 ? (
          <span className="text-caption text-osrs-gold tabular-nums">{owned.size} ticked</span>
        ) : undefined
      }
    >
      <p className="text-caption text-osrs-muted mb-3">
        Tap what you own. The setup uses it for free and only buys the rest.
      </p>

      <div className="mb-3">
        <label htmlFor={searchId} className={`${GROUP_TITLE} block`}>
          Got something else?
        </label>
        <input
          id={searchId}
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a name, like dragon claws"
          autoComplete="off"
          className="w-full min-h-11 lg:min-h-9 rounded border border-osrs-brown/40 bg-osrs-field px-2 text-base lg:text-sm text-osrs-brown"
        />
        {typed && results.length === 0 && (
          <p className="text-caption text-osrs-muted mt-1.5">
            Nothing by that name. Try a bit more of it.
          </p>
        )}
        {results.length > 0 && (
          <ul className="mt-1.5 space-y-1">
            {results.map((r) => {
              const on = owned.has(r.name);
              return (
                <li key={r.name}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={on ? `${r.name}, ticked` : undefined}
                    onClick={() => {
                      // Already ticked: leave it ticked, a search row only adds.
                      if (!on) toggleOwnedName(r.name);
                      setQuery("");
                      // The row is about to go away. Put the cursor back in
                      // the box so the next item can be typed straight away.
                      searchRef.current?.focus();
                    }}
                    className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
                  >
                    <span className="shrink-0" aria-hidden="true">
                      <ItemIcon itemId={r.itemId} size={22} mapping={mapping} nativeTooltip={false} />
                    </span>
                    <span className="min-w-0 flex-1 break-words">{r.name}</span>
                    {on && <span className="shrink-0 text-caption">ticked</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {extras.length > 0 && (
        <div className="mb-3">
          <h4 className={GROUP_TITLE}>Also yours</h4>
          <ul className={GRID}>
            {extras.map((name) => {
              const iconId = iconIdForName(name);
              return (
                <li key={name}>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() => toggleOwnedName(name)}
                    className={`${CHIP} ${CHIP_ON}`}
                  >
                    {iconId !== undefined && (
                      <span className="shrink-0" aria-hidden="true">
                        <ItemIcon itemId={iconId} size={22} mapping={mapping} nativeTooltip={false} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 break-words">{name}</span>
                    <span className="shrink-0 text-sm" aria-hidden="true">
                      ×
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        {GEAR_GROUPS.map((group) => (
          <div key={group.id}>
            <h4 className={GROUP_TITLE}>{group.label}</h4>
            <ul className={GRID}>
              {group.names.map((name) => (
                <li key={name}>
                  <ItemChip name={name} on={owned.has(name)} mapping={mapping} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <h4 className={GROUP_TITLE}>{BARROWS_SETS_LABEL}</h4>
          <ul className={GRID}>
            {BARROWS_SETS.map((set) => {
              const count = setOwnedCount(owned, set);
              const full = count === set.pieces.length;
              // The body piece stands for the set.
              const iconId = iconIdForName(set.pieces[1]);
              return (
                <li key={set.id}>
                  <button
                    type="button"
                    aria-pressed={full}
                    onClick={() => toggleOwnedSet(set)}
                    className={`${CHIP} ${full ? CHIP_ON : count > 0 ? "ring-1 ring-osrs-gold/50 text-osrs-brown" : CHIP_OFF}`}
                  >
                    {iconId !== undefined && (
                      <span className="shrink-0" aria-hidden="true">
                        <ItemIcon itemId={iconId} size={22} mapping={mapping} nativeTooltip={false} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 break-words">{setChipLabel(owned, set)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <h4 className={GROUP_TITLE}>{GOD_BOOKS_GROUP.label}</h4>
          <ul className={GRID}>
            {GOD_BOOKS_GROUP.names.map((name) => (
              <li key={name}>
                <ItemChip name={name} on={owned.has(name)} mapping={mapping} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(owned.size > 0 || onBackToSetup) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          {owned.size > 0 ? (
            <button type="button" onClick={clearOwnedGear} className={TEXT_LINK}>
              Clear all
            </button>
          ) : (
            <span />
          )}
          {onBackToSetup && (
            <button type="button" onClick={onBackToSetup} className={`${TEXT_LINK} lg:hidden`}>
              Back to the setup ↑
            </button>
          )}
        </div>
      )}
    </CollapsibleSection>
  );
}
