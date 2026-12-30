"use client";

// "What you've got": the no-bank boss page's way to say which gear you own.
// Tap chips grouped the way a bank is sorted (Melee / Range / Mage), Barrows
// sets as one tap, and a search for anything else. Every tap rebuilds the
// setup above with the ticked gear free. State lives in lib/owned-gear.ts
// (remembered in the browser, shared by every boss page); this component only
// draws it. With a bank loaded the page does not render this at all.
//
// A strip at the top of the open panel stays on screen while he ticks: the
// setup's DPS, what is left to buy, and what the last tap did. So he never has
// to scroll up to see whether a tick mattered.

import { useId, useMemo, useRef, useState } from "react";
import { ItemIcon } from "@/components/ItemIcon";
import { CollapsibleSection } from "@/components/ui";
import { fmtGp } from "@/lib/format";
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
  tapCount,
  tickEffectText,
  toggleOwnedName,
  toggleOwnedSet,
  type GearSet,
} from "@/lib/owned-gear";
import type { MappingEntry } from "@/types/osrs";

interface Props {
  /** Names ticked as owned (from useOwnedGear). */
  owned: ReadonlySet<string>;
  mapping?: MappingEntry[];
  /** Bring the setup back on screen. */
  onBackToSetup?: () => void;
  /** Id on the section, so the line under the setup can scroll to it. */
  id?: string;
  /** Open state, held by the page so that line can open the panel. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The setup on screen right now, for the strip. */
  setup: SetupNow;
}

export interface SetupNow {
  /** Headline DPS. Undefined when there is no setup to show. */
  dps?: number;
  /** GP the setup still has to buy. */
  toBuyGp?: number;
  /** The setup is being worked out. */
  loading: boolean;
  /**
   * Everything else the setup depends on (boss, phase, budget, mode, task...).
   * When it changes, the last tap's "+0.15 dps" is no longer about that tap,
   * so the line goes.
   */
  context: string;
}

/** The last chip tapped and how the setup stood just before. */
interface LastTap {
  label: string;
  off: boolean;
  dpsBefore: number;
  costBefore: number;
  context: string;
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
  onTap,
}: {
  name: string;
  on: boolean;
  mapping?: MappingEntry[];
  onTap: (name: string, wasOn: boolean) => void;
}) {
  const iconId = iconIdForName(name);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onTap(name, on)}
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

export function OwnedGearPanel({
  owned,
  mapping,
  onBackToSetup,
  id,
  open,
  onOpenChange,
  setup,
}: Props) {
  const [query, setQuery] = useState("");
  const [lastTap, setLastTap] = useState<LastTap | null>(null);
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchOwnable(query), [query]);
  const extras = useMemo(() => alsoYours(owned), [owned]);
  const typed = query.trim().length >= 2;
  const ticked = tapCount(owned);

  // Remember the setup as it stands, then make the change. The store update
  // rebuilds the setup in the same pass, so the strip can compare the two.
  function remember(label: string, off: boolean) {
    setLastTap(
      setup.dps === undefined
        ? null
        : { label, off, dpsBefore: setup.dps, costBefore: setup.toBuyGp ?? 0, context: setup.context },
    );
  }
  function tapName(name: string, wasOn: boolean) {
    remember(name, wasOn);
    toggleOwnedName(name);
  }
  function tapSet(set: GearSet, wasFull: boolean) {
    remember(set.label, wasFull);
    toggleOwnedSet(set);
  }

  const effect =
    lastTap && !setup.loading && setup.dps !== undefined && lastTap.context === setup.context
      ? tickEffectText(
          {
            label: lastTap.label,
            off: lastTap.off,
            dpsBefore: lastTap.dpsBefore,
            dpsNow: setup.dps,
            costBefore: lastTap.costBefore,
            costNow: setup.toBuyGp ?? 0,
          },
          fmtGp,
        )
      : null;

  return (
    <CollapsibleSection
      id={id}
      open={open}
      onOpenChange={onOpenChange}
      className="scroll-mt-14"
      title="What you've got"
      right={
        ticked > 0 ? (
          <span className="text-caption text-osrs-gold tabular-nums">{ticked} ticked</span>
        ) : undefined
      }
    >
      {/* Sticks under the site header (49px) while the panel scrolls past.
          Below `lg` the fixed Feedback pill floats over the right end of this
          band once it is stuck, so everything stays left of it (the right
          padding) and the link sits under the numbers, not beside them. Its
          44px hit area reaches up over the text, which is not tappable. */}
      <div
        className="sticky top-[49px] z-10 -mx-4 mb-3 flex flex-col items-start gap-x-2 border-y border-osrs-gold/30 py-1 pl-4 pr-[150px] lg:flex-row lg:items-center lg:pr-4"
        style={{ background: "var(--color-parchment)" }}
      >
        <div className="min-w-0 text-sm leading-tight lg:flex-1" role="status">
          {setup.loading ? (
            <p className="text-osrs-brown">Working it out...</p>
          ) : setup.dps !== undefined ? (
            <p className="font-semibold text-osrs-gold tabular-nums">
              {setup.dps.toFixed(2)} dps
              <span className="font-normal text-osrs-brown">
                {" · "}
                {setup.toBuyGp ? `${fmtGp(setup.toBuyGp)} to buy` : "nothing to buy"}
              </span>
            </p>
          ) : null}
          {effect && <p className="text-caption text-osrs-muted">{effect}</p>}
        </div>
        {onBackToSetup && (
          <button
            type="button"
            onClick={onBackToSetup}
            className="-ml-1 -mt-6 shrink-0 px-1 pb-1 pt-6 text-sm leading-4 text-osrs-brown underline decoration-dotted underline-offset-2 hover:text-osrs-gold lg:mt-0 lg:min-h-11 lg:py-0"
          >
            See the setup ↑
          </button>
        )}
      </div>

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
                      if (!on) tapName(r.name, false);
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
                    onClick={() => tapName(name, true)}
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
                  <ItemChip name={name} on={owned.has(name)} mapping={mapping} onTap={tapName} />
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
                    onClick={() => tapSet(set, full)}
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
                <ItemChip name={name} on={owned.has(name)} mapping={mapping} onTap={tapName} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {owned.size > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => {
              setLastTap(null);
              clearOwnedGear();
            }}
            className={TEXT_LINK}
          >
            Clear all
          </button>
        </div>
      )}
    </CollapsibleSection>
  );
}
