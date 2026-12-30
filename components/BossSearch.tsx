"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CATEGORY_LABELS,
  HEADLINE_BOSS_SLUGS,
  raidForMonster,
} from "@/data/monsters/categories";
import { couldBecomeRaidWord, searchMonsters } from "@/lib/monster-search";
import { WeaknessBadge } from "@/components/ui";

/**
 * Type-ahead picker (home page, and /bank once a bank is loaded) over every boss and slayer monster.
 * The dropdown narrows as you type (name / attribute, or a raid word like
 * "cox" or "tombs", see lib/monster-search.ts), with full keyboard support,
 * and navigates to /boss/[slug] on Enter or click. For people who already
 * know what they want to fight. The browsable grid lives at /bosses.
 */
export function BossSearch({
  autoFocus = true,
}: {
  /** Put the cursor in the box when it appears. On by default (the home page);
   *  the bank page turns it off on touch screens so the keyboard stays down. */
  autoFocus?: boolean;
} = {}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  const { rows: matches, raid, groupStart } = useMemo(() => searchMonsters(query), [query]);

  const typed = query.trim();
  const showList = open && matches.length > 0;
  // Something was typed and nothing came back: say so instead of going blank.
  // Not while the word could still turn into a raid ("frac", "rai"), or the
  // line would flash up one letter before the raid does.
  const showEmpty =
    open && typed !== "" && matches.length === 0 && !couldBecomeRaidWord(query);

  function go(slug: string) {
    router.push(`/boss/${slug}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!showList) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const m = matches[highlight] ?? matches[0];
      if (m) go(m.slug);
    }
  }

  return (
    <div className="relative w-full">
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls="boss-search-listbox"
        aria-autocomplete="list"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlight(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Delay close so a click on an option registers first.
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        placeholder="Boss, raid or slayer task?"
        className="w-full osrs-panel rounded px-4 py-3 text-lg text-osrs-brown placeholder:text-osrs-muted"
        autoFocus={autoFocus}
      />

      {showList && (
        <ul
          id="boss-search-listbox"
          role="listbox"
          className="absolute z-20 mt-1 w-full osrs-panel rounded overflow-hidden shadow-lg"
        >
          {matches.map((m, i) => {
            const raidKey = raidForMonster(m.slug);
            return (
              <Fragment key={m.slug}>
                {/* One line above a raid's bosses. Not an option, so the arrow
                    keys walk straight past it. */}
                {raid && i === groupStart && (
                  <li
                    role="presentation"
                    className="px-4 py-2 text-caption text-osrs-muted border-b border-osrs-brown/15"
                  >
                    {raid.header}
                  </li>
                )}
                <li role="option" aria-selected={i === highlight}>
                  <button
                    type="button"
                    // onMouseDown fires before the input's onBlur, so navigation
                    // isn't cancelled by the blur-close timeout.
                    onMouseDown={(e) => {
                      e.preventDefault();
                      go(m.slug);
                    }}
                    onMouseEnter={() => setHighlight(i)}
                    className={`w-full min-h-11 text-left px-4 py-2 flex items-center justify-between gap-3 ${
                      i === highlight ? "bg-osrs-gold/20" : ""
                    }`}
                  >
                    <span className="font-semibold text-osrs-brown truncate">
                      {m.name}
                      {m.version && (
                        <span className="text-xs font-normal text-osrs-muted ml-1">
                          ({m.version})
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {raidKey ? (
                        <span className="text-caption font-semibold text-osrs-muted">
                          {CATEGORY_LABELS[raidKey]}
                        </span>
                      ) : (
                        m.isSlayerMonster &&
                        !HEADLINE_BOSS_SLUGS.has(m.slug) && (
                          <span className="label-eyebrow text-osrs-muted">slayer</span>
                        )
                      )}
                      {/* Raid rooms and props have no combat level; "cb 0" just reads wrong. */}
                      {m.combatLevel > 0 && (
                        <span className="text-caption text-osrs-muted">
                          cb {m.combatLevel}
                        </span>
                      )}
                      {/* Phones give the room to the name instead. */}
                      {m.weakness && (
                        <span className="hidden sm:inline-flex">
                          <WeaknessBadge
                            element={m.weakness.element}
                            severity={m.weakness.severity}
                          />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              </Fragment>
            );
          })}
        </ul>
      )}

      {showEmpty && (
        <div
          role="status"
          // Keep the cursor in the box when the line is pressed, so the
          // blur-close doesn't pull the link away mid-click.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 mt-1 w-full osrs-panel rounded shadow-lg overflow-hidden"
        >
          {/* The whole line is the link, so it is easy to hit with a thumb. */}
          <Link
            href="/bosses?category=all"
            className="flex min-h-11 w-full items-center px-4 py-3 text-sm text-osrs-brown hover:bg-osrs-gold/10"
          >
            <span>
              Nothing called &quot;{typed}&quot;. Try{" "}
              <span className="text-osrs-gold underline">the full list</span>!
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
