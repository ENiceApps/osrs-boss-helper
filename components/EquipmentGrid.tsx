"use client";

// The equipment "paper-doll" grid — one cell per worn slot (head, cape, weapon,
// body, …) showing each item's icon. Items the player doesn't own are faded;
// manually-edited slots get a gold outline. When clickable, a slot shows a
// "why this item" card: on hover or keyboard focus beside the slot (a click
// then opens the item picker), and on a touch tap in the page under the doll
// (with a "Swap this item" button for the picker). Used by LoadoutPanel and
// HybridPanel.

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ItemIcon } from "./ItemIcon";
import { fmtGp } from "@/lib/format";
import { usePrices, priceForItem } from "@/lib/prices";
import type { SlotExplanation } from "@/lib/loadout-explain";
import type { SlotAlternative } from "@/lib/slot-alternatives";
import type { ItemCatalogEntry } from "@/data/items/catalog";
import type { LoadoutSet, LoadoutSlotKey, LoadoutSlotComputed } from "@/types/loadout";
import type { MappingEntry } from "@/types/osrs";

interface Props {
  /** Undefined renders an all-empty doll (the not-connected placeholder). */
  set?: LoadoutSet;
  /** Ownership fading only applies when this is non-empty (bank known). */
  ownedItemIds?: Set<number>;
  mapping?: MappingEntry[];
  /** When set, slots become clickable and call this on click. */
  onSlotClick?: (slot: LoadoutSlotKey) => void;
  /** Slot cell size in px. Icons render 12px smaller. */
  slotSize?: number;
  /** Slots the user has manually overridden — marked with a gold outline. */
  editedSlots?: ReadonlySet<LoadoutSlotKey>;
  /**
   * Per-slot "why this item" details. When provided, hovering/focusing a slot
   * shows a rich tooltip card instead of the native title attribute, and a
   * touch tap pins the same card under the doll.
   */
  slotDetails?: Partial<Record<LoadoutSlotKey, SlotExplanation>>;
  /**
   * Ranked "next best options" for a slot. Called lazily for the hovered or
   * pinned slot only (candidate scoring re-runs the DPS engine). When provided
   * together with `onAlternativePick`, the card grows a clickable alternatives
   * list.
   */
  slotAlternatives?: (slot: LoadoutSlotKey) => SlotAlternative[];
  /** Apply an alternative to the loadout (same effect as picking it in the modal). */
  onAlternativePick?: (slot: LoadoutSlotKey, item: ItemCatalogEntry) => void;
}

const ALL_SLOTS: LoadoutSlotKey[] = [
  "head",
  "cape",
  "neck",
  "ammo",
  "weapon",
  "body",
  "shield",
  "legs",
  "hands",
  "feet",
  "ring",
];

const AREA_NAMES: Record<LoadoutSlotKey, string> = {
  head: "head",
  cape: "cape",
  neck: "neck",
  ammo: "ammo",
  weapon: "weap",
  body: "body",
  shield: "shld",
  legs: "legs",
  hands: "hand",
  feet: "feet",
  ring: "ring",
};

// Tooltips open toward the page's whitespace: right-column slots flip left so
// the card stays over the panel instead of colliding with the results rail.
const RIGHT_COLUMN: ReadonlySet<LoadoutSlotKey> = new Set(["ammo", "shield", "ring"]);

/**
 * Heading over a slot's alternatives. The weapon's list holds the weapon swap
 * alone (the rest of the gear stays as it is), which is not the same as
 * switching to another style's whole setup, so it says so.
 */
function alternativesHeadingFor(slot: LoadoutSlotKey): string | undefined {
  return slot === "weapon" ? "if you swap only the weapon" : undefined;
}

/** Identifies what the doll is wearing, so a pinned card closes when it changes. */
function setSignature(set: LoadoutSet | undefined): string {
  if (!set) return "";
  return `${set.style}:${ALL_SLOTS.map((slot) => set.slots[slot]?.itemId ?? 0).join(",")}`;
}

/**
 * The body of the "why this item" card: name, ownership, price, stat line,
 * DPS contribution, target-specific reasons and the next-best list. Shared by
 * the hover tooltip beside a slot and the touch card under the doll; each
 * caller owns the outer box and passes its own footer.
 */
function SlotWhyCard({
  piece,
  owned,
  hasBank,
  gp,
  detail,
  alternatives,
  onAlternativePick,
  mapping,
  footer,
  roomy = false,
  alternativesHeading = "next best options",
}: {
  piece: LoadoutSlotComputed;
  owned: boolean;
  hasBank: boolean;
  gp: number | null;
  detail?: SlotExplanation;
  /** Empty hides the next-best list. */
  alternatives: SlotAlternative[];
  onAlternativePick?: (item: ItemCatalogEntry) => void;
  mapping?: MappingEntry[];
  footer?: ReactNode;
  /** Thumb-sized next-best rows, for the touch card. The hover card stays dense. */
  roomy?: boolean;
  /** Heading over the alternatives list. */
  alternativesHeading?: string;
}) {
  return (
    <>
      <div className="text-caption font-semibold text-osrs-brown leading-snug">
        {piece.itemName}
        {hasBank && (
          <span
            className={`ml-1.5 font-normal ${
              owned ? "text-status-owned" : "text-status-missing"
            }`}
          >
            {owned ? "owned" : "missing"}
          </span>
        )}
      </div>
      {gp !== null && (
        <div className="text-caption text-osrs-muted mt-0.5">
          {fmtGp(gp)} <span className="text-osrs-gold/70">gp</span>
        </div>
      )}
      {detail?.bonusLine && (
        <div className="text-caption text-osrs-muted mt-0.5">{detail.bonusLine}</div>
      )}
      {detail?.vsBank ? (
        <div className="text-caption text-osrs-brown mt-1">
          <span
            className={`font-semibold ${
              detail.vsBank.dpsDelta >= 0 ? "text-status-owned" : "text-status-missing"
            }`}
          >
            {detail.vsBank.dpsDelta >= 0 ? "+" : ""}
            {detail.vsBank.dpsDelta.toFixed(2)} DPS
          </span>{" "}
          vs {detail.vsBank.vsItemName ?? "leaving this slot empty"}
        </div>
      ) : (
        detail?.marginalDps !== undefined && (
          <div className="text-caption text-osrs-brown mt-1">
            <span className="font-semibold text-status-owned">
              +{detail.marginalDps.toFixed(2)} DPS
            </span>{" "}
            vs leaving this slot empty
          </div>
        )
      )}
      {detail?.reasons.map((reason) => (
        <div key={reason} className="text-caption text-osrs-gold mt-0.5 leading-snug">
          ★ {reason}
        </div>
      ))}
      {alternatives.length > 0 && onAlternativePick && (
        <div className="mt-1.5 border-t border-osrs-brown/20 pt-1.5">
          <div className="label-eyebrow text-osrs-muted mb-0.5">{alternativesHeading}</div>
          {alternatives.map((alt) => (
            <button
              key={alt.item.id}
              type="button"
              onClick={() => onAlternativePick(alt.item)}
              title={`Swap to ${alt.item.name}`}
              className={`w-full flex items-center rounded text-left cursor-pointer hover:bg-osrs-gold/10 ${
                roomy ? "min-h-11 gap-2 px-1.5 py-2" : "gap-1.5 px-1 py-0.5"
              }`}
            >
              <ItemIcon
                itemId={alt.item.id}
                size={roomy ? 24 : 18}
                mapping={mapping}
                // Title feeds the wiki-filename icon fallback for
                // items the GE mapping doesn't cover; the row's own
                // hover title carries the meaning, so no native tip.
                title={alt.item.name}
                nativeTooltip={false}
              />
              <span className="flex-1 min-w-0 truncate text-caption text-osrs-brown">
                {alt.item.name}
              </span>
              <span
                className={`shrink-0 tabular-nums text-caption font-semibold ${
                  alt.delta >= -0.005 ? "text-status-owned" : "text-status-missing"
                }`}
                title="DPS change vs the current loadout"
              >
                {alt.delta >= 0 ? "+" : "−"}
                {Math.abs(alt.delta).toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      )}
      {footer}
    </>
  );
}

/**
 * The bare OSRS paper-doll equipment grid, shared by every surface that shows
 * a loadout. No panel chrome — callers own the card, heading, and surrounding
 * context. With `slotDetails`, each slot grows a hover/focus tooltip
 * explaining what the item contributes and why it was picked; on touch the
 * same card opens under the doll instead.
 */
// The touch why-card opens under the doll, which on a phone is often below the
// fold: the tap looked like it did nothing. Bring it into view when it mounts
// (only a touch pin mounts it), by the least scroll that shows it ("nearest":
// no movement at all when it is already fully on screen). A module-level
// function, so React calls it on mount only, not on every render.
function scrollCardIntoView(el: HTMLElement | null) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
}

export function EquipmentGrid({
  set,
  ownedItemIds,
  mapping,
  onSlotClick,
  slotSize = 48,
  editedSlots,
  slotDetails,
  slotAlternatives,
  onAlternativePick,
}: Props) {
  const { data: prices } = usePrices();
  // Only fade missing items when we actually know what the player owns —
  // otherwise every slot would render greyed-out by default.
  const hasBank = (ownedItemIds?.size ?? 0) > 0;
  const clickable = Boolean(onSlotClick);
  // Touch has no hover, so a tap on a filled slot pins its why-card under the
  // doll instead of jumping straight into the picker. Needs both the details
  // (something to show) and the click handler (somewhere to swap) — without
  // either, taps behave exactly as clicks always have.
  const canPin = clickable && Boolean(slotDetails);
  // State-driven (not CSS :hover) so focus shows tooltips too, and only one
  // card can ever be open.
  const [hoverSlot, setHoverSlot] = useState<LoadoutSlotKey | null>(null);
  // The slot pinned by a touch tap, with the loadout it was pinned on: when
  // the doll's gear changes the pin no longer matches and the card closes.
  const [pinned, setPinned] = useState<{ slot: LoadoutSlotKey; signature: string } | null>(null);
  const signature = setSignature(set);
  // Drop the pin for real once it no longer matches (state adjusted during
  // render, not in an effect): a pin that was only hidden would come back
  // when "Refresh loadout" restores the gear it was made on.
  if (pinned && (!canPin || pinned.signature !== signature || !set?.slots[pinned.slot])) {
    setPinned(null);
  }
  const pinnedSlot = pinned?.slot ?? null;
  // What kind of pointer pressed last, read per event in the click handler:
  // a touch laptop can tap one slot and mouse-click the next.
  const lastPointerType = useRef<string>("mouse");
  // Next-best options for the hovered slot only — each candidate is a DPS
  // engine run, so this is deliberately lazy rather than precomputed per slot.
  const alternatives = useMemo<SlotAlternative[]>(() => {
    if (!hoverSlot || !slotAlternatives || !set?.slots[hoverSlot]) return [];
    return slotAlternatives(hoverSlot);
  }, [hoverSlot, slotAlternatives, set]);
  // Same, for the slot pinned by touch.
  const pinnedAlternatives = useMemo<SlotAlternative[]>(() => {
    if (!pinnedSlot || !slotAlternatives || !set?.slots[pinnedSlot]) return [];
    return slotAlternatives(pinnedSlot);
  }, [pinnedSlot, slotAlternatives, set]);
  const pinnedPiece = pinnedSlot ? set?.slots[pinnedSlot] : undefined;
  return (
    <>
      <div
        className="grid mx-auto"
        style={{
          gridTemplateAreas: `
          ".    head .   "
          "cape neck ammo"
          "weap body shld"
          ".    legs .   "
          "hand feet ring"
        `,
          gridTemplateColumns: `${slotSize}px ${slotSize}px ${slotSize}px`,
          gap: "6px",
          justifyContent: "center",
        }}
      >
        {ALL_SLOTS.map((slot) => {
          const piece = set?.slots[slot];
          const owned = piece ? (ownedItemIds?.has(piece.itemId) ?? false) : false;
          const edited = editedSlots?.has(slot) ?? false;
          const detail = piece ? slotDetails?.[slot] : undefined;
          const labelBase = piece
            ? hasBank
              ? `${piece.itemName} (${owned ? "owned" : "missing"})`
              : piece.itemName
            : `${slot} (empty)`;
          // A filled slot with details answers a tap with the why-card and a
          // click with the picker, so the label promises neither one alone.
          const label = !clickable
            ? labelBase
            : canPin && piece
              ? `${labelBase}. See why it was picked, or change it`
              : `${labelBase}. Click to change`;
          const isPinned = pinnedSlot === slot;
          const className = [
            "osrs-slot flex items-center justify-center",
            piece ? "" : "osrs-slot-empty",
            clickable ? "cursor-pointer hover:ring-2 hover:ring-osrs-gold/60" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const Element = clickable ? "button" : "div";
          // A slot pinned by touch shows its card under the doll — never a
          // second copy beside the slot.
          const showTooltip =
            hoverSlot === slot && !isPinned && Boolean(slotDetails) && Boolean(piece);
          // The tooltip only takes pointer events when it has clickable
          // alternatives — a passive card must not block hovers on neighbours.
          const interactive =
            showTooltip && alternatives.length > 0 && Boolean(onAlternativePick);
          return (
            <div
              key={slot}
              className="relative"
              style={{ gridArea: AREA_NAMES[slot], width: slotSize, height: slotSize }}
              // Hover/focus lives on the wrapper (not the slot button) so the
              // pointer — or the tab focus — can travel into the tooltip's
              // alternative rows without the card closing under it. Pointer
              // events (not mouse events) so a touch tap, which also fires an
              // emulated mouseenter, never opens the hover card.
              onPointerDown={(e) => {
                lastPointerType.current = e.pointerType;
              }}
              // Enter/Space on a slot is not a tap, even right after one.
              onKeyDown={() => {
                lastPointerType.current = "mouse";
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setHoverSlot(slot);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") setHoverSlot((s) => (s === slot ? null : s));
              }}
              onFocus={(e) => {
                // Keyboard focus only: a tap or click also focuses the button,
                // and on touch that would open the hover card next to the
                // pinned one.
                if (e.target.matches(":focus-visible")) setHoverSlot(slot);
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setHoverSlot((s) => (s === slot ? null : s));
                }
              }}
            >
              <Element
                type={clickable ? "button" : undefined}
                onClick={
                  clickable
                    ? () => {
                        const touch = lastPointerType.current !== "mouse";
                        // Touch on a filled slot: show the why first. The same
                        // slot again closes it, another slot switches. Empty
                        // slots have nothing to explain, so they go straight
                        // to the picker, as does every mouse click.
                        if (touch && canPin && piece) {
                          setHoverSlot(null);
                          setPinned(isPinned ? null : { slot, signature });
                          return;
                        }
                        onSlotClick?.(slot);
                      }
                    : undefined
                }
                className={className}
                style={{
                  width: slotSize,
                  height: slotSize,
                  // Inline outline rather than box-shadow: .osrs-slot's bevel is
                  // built from inset box-shadows, which a ring would overwrite.
                  outline: edited ? "2px solid var(--color-osrs-gold)" : undefined,
                  outlineOffset: edited ? "-1px" : undefined,
                  // The slot whose card is open under the doll: a gold ring
                  // outside the cell. Inline, with the bevel repeated, because
                  // .osrs-slot's own box-shadow would replace a ring class.
                  boxShadow: isPinned
                    ? "inset 1px 1px 0 #3a414c, inset -1px -1px 0 #0a0c0f, 0 0 0 3px var(--color-osrs-gold)"
                    : undefined,
                }}
                // Native title only when there's no rich tooltip — both at once
                // would double up.
                title={slotDetails ? undefined : label}
                aria-label={label}
                aria-describedby={showTooltip && detail ? `slot-tip-${slot}` : undefined}
                aria-expanded={canPin && piece ? isPinned : undefined}
              >
                {piece && (
                  <ItemIcon
                    itemId={piece.itemId}
                    size={slotSize - 12}
                    mapping={mapping}
                    faded={hasBank && !owned}
                    title={piece.itemName}
                    // The rich hover card already names the item — a native
                    // tooltip on top of it would double up.
                    nativeTooltip={!slotDetails}
                  />
                )}
              </Element>

              {showTooltip && piece && (
                <div
                  id={`slot-tip-${slot}`}
                  role="tooltip"
                  // The gap to the slot is padding (not margin) so an interactive
                  // card stays hovered while the pointer crosses it.
                  className={`absolute top-0 z-20 w-56 osrs-panel rounded p-2.5 text-left shadow-lg ${
                    interactive ? "" : "pointer-events-none"
                  } ${
                    RIGHT_COLUMN.has(slot)
                      ? "right-full mr-2 before:absolute before:top-0 before:bottom-0 before:left-full before:w-2 before:content-['']"
                      : "left-full ml-2 before:absolute before:top-0 before:bottom-0 before:right-full before:w-2 before:content-['']"
                  }`}
                >
                  <SlotWhyCard
                    piece={piece}
                    owned={owned}
                    hasBank={hasBank}
                    gp={priceForItem(prices, piece.itemId)}
                    detail={detail}
                    alternatives={alternatives}
                    alternativesHeading={alternativesHeadingFor(slot)}
                    onAlternativePick={
                      onAlternativePick ? (item) => onAlternativePick(slot, item) : undefined
                    }
                    mapping={mapping}
                    footer={
                      clickable && (
                        <div className="text-caption text-osrs-muted italic mt-1">
                          click slot for all options
                        </div>
                      )
                    }
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* The touch version of the why-card: in the page under the doll, full
          width, so nothing overflows a phone screen. Swapping is one explicit
          button away. */}
      {pinnedSlot && pinnedPiece && (
        <div
          // Keyed by slot so switching to another slot mounts a fresh card and
          // the scroll below runs again.
          key={pinnedSlot}
          ref={scrollCardIntoView}
          role="region"
          aria-label={`Why ${pinnedPiece.itemName}`}
          className="mt-3 osrs-panel rounded p-2.5 text-left"
        >
          <SlotWhyCard
            piece={pinnedPiece}
            owned={ownedItemIds?.has(pinnedPiece.itemId) ?? false}
            hasBank={hasBank}
            gp={priceForItem(prices, pinnedPiece.itemId)}
            detail={slotDetails?.[pinnedSlot]}
            alternatives={pinnedAlternatives}
            alternativesHeading={alternativesHeadingFor(pinnedSlot)}
            onAlternativePick={
              onAlternativePick ? (item) => onAlternativePick(pinnedSlot, item) : undefined
            }
            mapping={mapping}
            roomy
            footer={
              <button
                type="button"
                onClick={() => onSlotClick?.(pinnedSlot)}
                className="mt-2 w-full min-h-11 rounded border border-osrs-gold/60 px-2 py-2.5 text-sm font-semibold text-osrs-gold cursor-pointer hover:bg-osrs-gold/10"
              >
                Swap this item
              </button>
            }
          />
        </div>
      )}
    </>
  );
}
