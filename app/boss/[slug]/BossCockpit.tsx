"use client";

// The client "cockpit" that EVERY boss page shares — rendered by the thin
// server component in page.tsx (which owns routing, notFound, and per-boss SEO
// metadata). It loads the player's live bank (or a demo bank), runs the bank
// optimizer for the chosen boss, and wires together the setup / loadout /
// results panels, the budget modes, manual slot edits, the spell & prayer
// pickers, mechanics, spec weapons, and shareable links. Most cross-panel state
// lives here and flows down to the panels as props.

import Link from "next/link";
import { notFound } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MONSTER_BY_SLUG, type MonsterCatalogEntry } from "@/data/monsters/catalog";
import { computeSetDps, SKILLS_AT_99, SOULREAPER_AXE_IDS, wikiMaxHitForSet } from "@/lib/recommend";
import { findUpgrades, recommendedSellToFund, type BudgetMode } from "@/lib/optimize/budget";
import { bestLoadoutForBudget } from "@/lib/optimize/budget-build";
import { itemScore, meetsRequirements, loadoutSlotFor } from "@/lib/optimize/bank";
import { applyCombatBoost, bankBoostResolver, boostFromBank } from "@/lib/dps/boost";
import { describeBoltProc, resolveBoltProc } from "@/lib/dps/bolts";
import { BOLT_EFFECT_BY_ITEM_ID } from "@/data/items/bolt-procs";
import { mechanicsForBoss } from "@/data/bosses/mechanics";
import { requiresMeleeReach2, styleImmunityNote } from "@/data/monsters/melee-reach";
import { isWildernessBoss } from "@/data/monsters/wilderness";
import { evaluateMechanics } from "@/lib/mechanics";
import { setupMechanicConflicts } from "@/lib/setup-mechanics";
import { activeBonusesForTarget } from "@/lib/loadout";
import { demonbaneVulnerabilityFor } from "@/data/monsters/demonbane-vulnerability";
import { explainPhases, explainPick, explainSlots } from "@/lib/loadout-explain";
import { rankSlotAlternatives, type SlotAlternative } from "@/lib/slot-alternatives";
import { compareSlotsVsReference, type SlotVsBank } from "@/lib/loadout-compare";
import { useMapping, usePrices, priceForItem } from "@/lib/prices";
import { useLiveBank } from "@/lib/liveBank";
import { BankConnect } from "@/components/BankConnect";
import { NoBankBanner } from "@/components/NoBankBanner";
import { SetupPanel, budgetModeLabel } from "@/components/SetupPanel";
import { BudgetControl, BUDGET_INPUT_ID } from "@/components/BudgetControl";
import { setupBasisParts } from "@/lib/untradeables-common";
import { idsForNames, priceWithOwned, useOwnedGear } from "@/lib/owned-gear";
import { fmtGp } from "@/lib/format";
import { useBankRestoreSettled } from "@/lib/noBankLayout";
import { SellSelectionPanel, type SellableItem } from "@/components/SellSelectionPanel";
import { OwnedUntradeablesPanel, type UntradeableSlotGroup } from "@/components/OwnedUntradeablesPanel";
import { OwnedGearPanel } from "@/components/OwnedGearPanel";
import { YourLevelsPanel } from "@/components/YourLevelsPanel";
import { RAIDS, raidForMonster } from "@/data/monsters/categories";
import { levelsAreSet, useYourLevels } from "@/lib/your-levels";
import { PlayerStatsPanel } from "@/components/PlayerStatsPanel";
import { LoadoutPanel, type LoadoutTab } from "@/components/LoadoutPanel";
import { ResultsPanel } from "@/components/ResultsPanel";
import { MobileResultSummary } from "@/components/MobileResultSummary";
import { PRAYER_POTION_4_ID, SARADOMIN_BREW_4_ID } from "@/data/prayer-drain";
import { MechanicsPanel } from "@/components/MechanicsPanel";
import { HybridPanel } from "@/components/HybridPanel";
import { ItemPickerModal } from "@/components/ItemPickerModal";
import { SpellPickerModal } from "@/components/SpellPickerModal";
import { PrayerPickerModal } from "@/components/PrayerPickerModal";
import { bestUsablePrayer, defaultPrayerFor, prayerById, DEFAULT_PRAYER_ID } from "@/data/prayers";
import { SpecWeaponsPanel } from "@/components/SpecWeaponsPanel";
import { MetaChip, WeaknessBadge, AttributePill, CollapsibleSection, MobileCollapsible } from "@/components/ui";
import { BossStatsPanel } from "@/components/BossStatsPanel";
import { BossPhasePanel } from "@/components/BossPhasePanel";
import { TeamSizePanel } from "@/components/TeamSizePanel";
import { clampTeamSize, teamScaledHp, teamScalingFor } from "@/data/monsters/team-scaling";

/** The last Raids 4 team size picked, kept between boss pages. */
const TEAM_SIZE_STORAGE_KEY = "bh:tfa-team-size";
import { applyPhase, phaseOptionsFor, statPhaseNote } from "@/lib/phases";
import { DittoEditorPanel } from "@/components/DittoEditorPanel";
import { wikiIconUrl, wikiPageUrl } from "@/lib/icons";
import { applyOverrides, hasOverrides, findCatalogItem, dartsForBlowpipe } from "@/lib/loadout-edit";
import { INTERNAL_AMMO_WEAPONS } from "@/data/items/internal-ammo-weapons";
import { setPresetOverrides, type SetPreset } from "@/lib/set-presets";
import { checkAmmoCompatWithCategory } from "@/data/ammo-compatibility";
import { IMBUED_SLAYER_HELM_IDS, SLAYER_HEAD_IDS } from "@/data/items/slayer-helm";
import { UNCHARGED_PRICE_ID } from "@/data/items/charged-items";
import { NON_PVE_UNTRADEABLE_IDS } from "@/data/items/non-pve-untradeables";
import { openInWikiCalc } from "@/lib/wiki-export";
import { encodeLoadout, decodeLoadout } from "@/lib/share-link";
import { ITEM_CATALOG, type ItemCatalogEntry } from "@/data/items/catalog";
import { SPELLS_BY_NAME, type SpellEntry } from "@/data/spells/catalog";
import type { LoadoutSlotKey } from "@/types/loadout";
import type { BankContents, CombatStyle, ItemId } from "@/types/osrs";
import { WEAPON_STYLES, combatStyleFor, type WeaponStyleOption } from "@/data/weapon-styles";
import { xpMultiplierFor } from "@/data/monsters/xp-multiplier";

// Comparison-tab ids: the budget-mode best, or the best build per style.
type LoadoutTabId = "best" | CombatStyle;
const STYLE_TABS: CombatStyle[] = ["melee", "ranged", "magic"];

// Anchor the phone-only result summary links down to.
const RESULTS_ID = "results";
// The Loadout panel, so "Back to the setup" can bring its top on screen.
const LOADOUT_ID = "loadout";
const OWNED_GEAR_ID = "owned-gear";
const YOUR_LEVELS_ID = "your-levels";

/** Best style per phase id (null = nothing buildable there), tagged with the
 *  boss and the optimizer closure that produced it, so an answer for other
 *  inputs is never shown as current and never shown on another boss. */
interface PhaseStyles {
  slug: string;
  run: (target: MonsterCatalogEntry) => unknown;
  styles: Record<string, CombatStyle | null>;
}

/** Run `work` when the browser is idle (soon after, where it can't say). */
function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(work, { timeout: 300 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(work, 0);
  return () => window.clearTimeout(handle);
}

/** Share-link helper: only encode prayer picks that differ from the default. */
function encodeNonDefaultPrayers(
  prayerIds: Record<CombatStyle, string>,
): Partial<Record<CombatStyle, string>> | undefined {
  const out: Partial<Record<CombatStyle, string>> = {};
  for (const style of STYLE_TABS) {
    if (prayerIds[style] !== DEFAULT_PRAYER_ID[style]) out[style] = prayerIds[style];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// Stable empty pools for the "not connected" state. We deliberately show an
// EMPTY equipment/optimizer state until the plugin syncs, rather than invent a
// loadout from sample data — a first-time visitor should never see gear or DPS
// that isn't really theirs.
const EMPTY_ITEM_IDS = new Set<ItemId>();
const EMPTY_BANK: BankContents = { tagName: "", itemIds: EMPTY_ITEM_IDS };
const NO_OWNED_IDS: ReadonlySet<number> = new Set<number>();

// Some catalog entries use a degraded/variant item id (Barrows "100/75/…",
// degrade states, ornament ids) that the GE prices don't key — yet the item IS
// tradeable under its base id. Map catalog id → name so Budget mode can fall
// back to the same-named tradeable GE id rather than treating it as untradeable.
const NAME_BY_ID = new Map<number, string>(ITEM_CATALOG.map((it) => [it.id, it.name]));

/** Price for a catalog id: its own GE price, else its same-named tradeable
 *  variant's price (degraded Barrows/Moon/spear ids), else null. */
function priceForCatalogId(
  prices: Parameters<typeof priceForItem>[0],
  geIdByName: Map<string, number>,
  id: number,
): number | null {
  const direct = priceForItem(prices, id);
  if (direct !== null) return direct;
  const name = NAME_BY_ID.get(id);
  const geId = name !== undefined ? geIdByName.get(name) : undefined;
  return geId !== undefined && geId !== id ? priceForItem(prices, geId) : null;
}

export function BossCockpit({ slug }: { slug: string }) {
  // The server page already 404s unknown slugs; this guard is defensive.
  const baseMonster = MONSTER_BY_SLUG[slug];
  if (!baseMonster) notFound();

  // "Ditto" is the theoretical-boss sandbox: its stats are editable at runtime.
  // We hold an editable copy in state seeded from the catalog defaults and feed
  // THAT to the whole cockpit, so every memo recomputes as the user tweaks. For
  // every other boss `monster` is just the static catalog entry.
  const isDitto = slug === "ditto";
  const [dittoMonster, setDittoMonster] = useState<MonsterCatalogEntry>(baseMonster);

  // Boss phase (Zulrah's forms, Verzik's phases, Tormented Demon's shield…).
  // The selection is keyed by slug so a client-side navigation to another boss
  // can never carry a stale phase across. Empty options = fight has one state.
  const phaseOptions = useMemo(() => phaseOptionsFor(baseMonster), [baseMonster]);
  const [phaseSel, setPhaseSel] = useState<{ slug: string; id: string } | null>(null);
  const activePhase =
    (phaseSel?.slug === slug
      ? phaseOptions.find((o) => o.id === phaseSel.id)
      : undefined) ?? phaseOptions[0];
  const phasedMonster = useMemo(
    () => applyPhase(baseMonster, activePhase),
    [baseMonster, activePhase],
  );
  // Raids 4 team size: bosses (and the Inert Guardian) get more HP per player.
  // Not keyed by slug on purpose: a raid keeps its team from boss to boss.
  // Targets without known scaling ignore it and show no picker.
  const teamScaling = isDitto ? null : teamScalingFor(slug);
  const [teamSize, setTeamSize] = useState(1);
  const chooseTeamSize = useCallback((n: number) => {
    setTeamSize(n);
    try {
      localStorage.setItem(TEAM_SIZE_STORAGE_KEY, String(n));
    } catch {
      // Storage blocked: the pick still applies to this page.
    }
  }, []);
  const effectiveTeam = teamScaling ? teamSize : 1;
  const monster = useMemo(() => {
    if (isDitto) return dittoMonster;
    const hp = teamScaledHp(phasedMonster.slug, phasedMonster.hp, effectiveTeam);
    return hp === phasedMonster.hp ? phasedMonster : { ...phasedMonster, hp };
  }, [isDitto, dittoMonster, phasedMonster, effectiveTeam]);
  // The phase picker's "HP … · Def …" hints follow the team size too.
  const phaseOptionsShown = useMemo(
    () =>
      effectiveTeam === 1
        ? phaseOptions
        : phaseOptions.map((o) =>
            o.stats
              ? { ...o, note: statPhaseNote(o.stats, teamScaledHp(slug, o.stats.hp, effectiveTeam)) }
              : o,
          ),
    [phaseOptions, effectiveTeam, slug],
  );
  const raidKey = raidForMonster(slug);
  const raidName = raidKey ? (RAIDS.find((r) => r.key === raidKey)?.name ?? null) : null;

  // Local bank bridge — see lib/liveBank.ts / lib/localBank.ts. `live` reads the
  // bank file the RuneLite plugin writes on this machine; until you connect that
  // file, `bank` is null and the page runs in Budget mode (no fabricated loadout).
  const live = useLiveBank();
  const bank: BankContents | null = live.bank;
  // The no-bank LAYOUT (invitation row, folded stats, budget under the loadout,
  // the assumptions line, the untradeables list moved up) only once we know no
  // cached bank is about to arrive. False on the server and on the first client
  // render, so a returning visitor never sees that layout flash in and out
  // while their bank is being restored. `bank === null` on its own still
  // decides what is true about the data (Budget mode, 99s).
  const restoreSettled = useBankRestoreSettled();
  const noBank = bank === null && restoreSettled;
  const [gpManual, setGpManual] = useState(500_000_000);
  // Live GP overrides the manual GP input when the plugin has reported one.
  const gp = live.gp ?? gpManual;
  // Budget mode + sell threshold drive the optimizer; they live here (not in
  // a panel) because the setup rail sets them and the loadout/results columns
  // consume the output. Every change recomputes immediately — no apply button.
  // null = the player hasn't picked a mode yet, so follow the bank: "own-only"
  // once a bank is connected, "budget" until then (a first-time visitor gets the
  // budget slider to play with). The bank loads async, so this has to be derived
  // rather than seeded once. An explicit pick (or a share link) wins from then on.
  const [modePicked, setMode] = useState<BudgetMode | null>(null);
  const modeRaw: BudgetMode = modePicked ?? (bank ? "own-only" : "budget");
  // Sell-to-fund: ids of bank items the player has chosen to liquidate. Seeded
  // from the optimizer's recommendation (see the reseed effect below).
  const [sellSelections, setSellSelections] = useState<Set<number>>(new Set());
  // Upgrade path: items the player toggled OFF (won't buy). Stored with their
  // name so the "excluded" list can render without a catalog lookup. Re-planning
  // happens automatically via the budgetResult memo (excludedItemIds dep).
  const [excludedUpgrades, setExcludedUpgrades] = useState<{ itemId: number; name: string }[]>([]);
  const toggleExcludedUpgrade = useCallback((itemId: number, name: string) => {
    setExcludedUpgrades((prev) =>
      prev.some((e) => e.itemId === itemId)
        ? prev.filter((e) => e.itemId !== itemId)
        : [...prev, { itemId, name }],
    );
  }, []);
  // Budget mode: from-scratch spend, independent of wallet GP. Starts at 10M —
  // a friendly mid-range default a new player can dial up or down right away.
  const [budgetGp, setBudgetGp] = useState(10_000_000);
  // Budget mode: ids of non-tradeable items the player has checked as OWNED.
  // Default empty (own none → all-buyable build); checking an item lets the
  // optimizer use it for free in its slot.
  const [ownedUntradeables, setOwnedUntradeables] = useState<Set<number>>(new Set());
  // No bank: the gear ticked in "What you've got" (lib/owned-gear.ts), owned by
  // name, remembered in the browser and shared by every boss page. A loaded
  // bank wins completely: the stored ticks are not read into any with-bank
  // mode (Budget mode there keeps the session list above) and they come back
  // on Disconnect. Nothing here writes to the bank store.
  // Keyed on `noBank`, not `bank === null`: while a cached bank may still be
  // on its way the stored ticks stay out, so a returning bank user never sees
  // a setup built from old ticks before their bank lands.
  const ownedGear = useOwnedGear();
  // "What you've got" open or folded. Held here because the line under the
  // setup and the no-bank mode message both open it.
  const [ownedGearOpen, setOwnedGearOpen] = useState(false);
  const ownedIds = useMemo<ReadonlySet<number>>(
    () => (noBank ? idsForNames(ownedGear) : ownedUntradeables),
    [noBank, ownedGear, ownedUntradeables],
  );
  // Ticks are stored but it is not yet known whether a cached bank is coming.
  // Building now would show the full unticked shop setup for a second or two
  // and then swap it, so the page holds its loading state instead: next comes
  // either the ticked setup (no bank) or the bank's own page.
  // No bank: the levels typed into "Your levels" (lib/your-levels.ts) and the
  // prayers he says he has not unlocked. Same rules as the ticked gear: used
  // only with no bank, kept when one loads, back on Disconnect.
  const yourLevels = useYourLevels();
  const [yourLevelsOpen, setYourLevelsOpen] = useState(false);
  const yourLevelsSet = levelsAreSet(yourLevels);
  const ticksPending =
    bank === null && !restoreSettled && (ownedGear.size > 0 || yourLevelsSet);
  // Slayer-task assumption. Defaults on (the common bossing context) — gates the
  // imbued black mask / slayer helmet bonus through the optimizer and recompute.
  // null = he has not touched the box (or opened a share link that sets it),
  // so follow the bank: on with one, as it always was, and off without. With no
  // bank the first number should not lean on a task he never said he is on.
  const [taskPicked, setTaskPicked] = useState<boolean | null>(null);
  const onTask = taskPicked ?? bank !== null;
  // Trip assumptions for the kills/hr + supply + profit estimates. These are
  // the player-specific factors a calculator can't know, so they're adjustable:
  //  - uptime: share of the hour actually fighting (vs banking/walking/downtime)
  //  - protection prayer: whether a Protect-from prayer runs alongside the offensive one
  //  - brews/hr: food the player actually drinks (damage taken varies wildly per player)
  const [combatUptime, setCombatUptime] = useState(1); // 0..1, default theoretical max
  const [useProtectionPrayer, setUseProtectionPrayer] = useState(true);
  const [brewsPerHour, setBrewsPerHour] = useState(0);
  // Soulreaper axe: assume max 5 stacks (+30% Strength level). Only shown when
  // the axe is in the active loadout's weapon slot.
  const [soulreaperMaxStacks, setSoulreaperMaxStacks] = useState(false);
  // Ruby bolt special: whether the 20%-of-HP proc counts toward DPS and bolt
  // rankings. Defaults ON (the wiki calc's assumption); OFF values ruby bolts
  // on raw stats only, so the optimizer stops auto-picking them for the proc.
  // Shown when ruby bolts are equipped — and kept visible while OFF so the
  // control can't vanish after unchecking swaps the bolts out.
  const [rubyProcEnabled, setRubyProcEnabled] = useState(true);
  // Mark of Darkness: boosts demonbane spells vs demons (acc 20%→40%, +25% dmg;
  // Purging staff doubles both). Defaults OFF — the wiki calc's default. Shown
  // when the displayed loadout casts a demonbane spell (kept visible while ON).
  const [markOfDarkness, setMarkOfDarkness] = useState(false);
  // Dharok's set: current HP for the missing-HP max-hit multiplier. undefined
  // means "full HP" (no bonus). Only shown when the full Dharok set is detected.
  const [dharokCurrentHp, setDharokCurrentHp] = useState<number | undefined>(undefined);
  // Per-slot gear overrides on top of the optimizer's best setup. "Reset"
  // clears this map.
  const [overrides, setOverrides] = useState<
    Partial<Record<LoadoutSlotKey, ItemCatalogEntry | null>>
  >({});
  // Which slot the user clicked → opens ItemPickerModal. null = closed.
  const [pickerSlot, setPickerSlot] = useState<LoadoutSlotKey | null>(null);
  // Manually chosen combat spell (magic loadouts). null = auto-pick by optimizer.
  const [spellOverride, setSpellOverride] = useState<SpellEntry | null>(null);
  const [spellPickerOpen, setSpellPickerOpen] = useState(false);
  // Attack style picked in the Combat XP panel (Chop / Slash / Block ...).
  // null = the optimizer's style. Tied to the weapon it was picked for, so a
  // weapon swap or a tab change drops it without an effect.
  const [styleOverride, setStyleOverride] = useState<
    { weaponId: number | undefined; option: WeaponStyleOption } | null
  >(null);
  // Dart loaded in a blowpipe. undefined = whatever the editor resolves (the
  // optimizer's pick, or the best dart when a pipe is swapped in by hand);
  // an item = the player's pick; null = pipe deliberately left empty.
  const [dartOverride, setDartOverride] = useState<ItemCatalogEntry | null | undefined>(undefined);
  const [dartPickerOpen, setDartPickerOpen] = useState(false);
  // Chosen offensive prayer per combat style. Defaults to the best (Piety /
  // Rigour / Augury); the player can pick a weaker one via the results-rail
  // prayer row, which re-runs DPS and the prayer-pot supply cost.
  // Only what he picked himself (or a share link did). Styles with no pick
  // follow `prayerIds` below.
  const [prayerPicks, setPrayerPicks] = useState<Partial<Record<CombatStyle, string>>>({});
  const [prayerPickerOpen, setPrayerPickerOpen] = useState(false);

  const { data: mapping } = useMapping();
  const { data: prices, error: pricesError } = usePrices();

  // GE id keyed by item NAME — lets Budget mode price a catalog entry whose own
  // (degraded/variant) id has no GE price via its same-named tradeable base.
  const geIdByName = useMemo(() => {
    const m = new Map<string, number>();
    if (mapping) for (const e of mapping) if (!m.has(e.name)) m.set(e.name, e.id);
    return m;
  }, [mapping]);

  // Skills come from the live RuneLite plugin when connected, else default 99s.
  // With no bank, the levels he typed stand in for them.
  const skills = live.skills ?? (bank === null ? yourLevels.skills : undefined) ?? SKILLS_AT_99;
  // The offensive prayer in use per style: his pick, else the default. With a
  // bank the default is the best one (Piety / Rigour / Augury), as it always
  // was. With no bank it is the best one he can switch on: at or under his
  // Prayer level, and not one he said he has not unlocked.
  const prayerIds = useMemo<Record<CombatStyle, string>>(() => {
    const locked = new Set(yourLevels.locked);
    const pick = (style: CombatStyle) =>
      prayerPicks[style] ??
      (bank === null ? bestUsablePrayer(style, skills.prayer ?? 99, locked).id : DEFAULT_PRAYER_ID[style]);
    return { melee: pick("melee"), ranged: pick("ranged"), magic: pick("magic") };
  }, [prayerPicks, bank, skills.prayer, yourLevels.locked]);
  const mechanics = useMemo(() => mechanicsForBoss(monster), [monster]);

  // DPS reflects a boost potion ONLY if the player actually owns one for the
  // loadout's style — resolved from the bank, best owned potion wins.
  const boostResolver = useMemo(
    () => bankBoostResolver(bank?.itemIds ?? EMPTY_ITEM_IDS),
    [bank],
  );

  const mechanicEvaluations = useMemo(() => {
    if (!mechanics) return [];
    return evaluateMechanics(mechanics, bank ?? EMPTY_BANK);
  }, [mechanics, bank]);

  const ownedItemIds = useMemo(
    () =>
      bank ? new Set(Array.from(bank.itemIds).map((id) => Number(id))) : new Set<number>(),
    [bank],
  );

  // The on-task bonus can only apply to monsters that are actual Slayer
  // assignments — never for e.g. Corporeal Beast. So the checkbox is disabled
  // (and the bonus forced off) for non-Slayer monsters regardless of its state.
  const effectiveOnTask = onTask && monster.isSlayerMonster;

  // Some bosses can only be meleed with a 2-tile reach weapon — flying monsters
  // (Kree'arra, Dawn, Vespula) and terrain-gapped ones (Zulrah). The optimizer
  // drops normal-melee weapons for them. Stable per boss.
  const meleeReach2 = requiresMeleeReach2(monster);
  // Why a style does nothing here (melee: immune, or out of reach without a
  // halberd; any style but a pickaxe vs the CoX Guardians), shown on that
  // style's empty tab. Stable per boss/phase.
  const immunityNotes = useMemo(
    () => ({
      melee: styleImmunityNote(monster, "melee"),
      ranged: styleImmunityNote(monster, "ranged"),
      magic: styleImmunityNote(monster, "magic"),
    }),
    [monster],
  );

  // Wilderness boss → unlocks the "Risk it" budget mode. Both "budget" and
  // "wildy-risk" build a from-scratch loadout under a GP cap (spend vs risk).
  const wilderness = isWildernessBoss(monster.slug);
  // "Risk it" mode only exists for wilderness bosses. If the player navigates to
  // a non-wilderness boss while in it, fall back to the equivalent Budget mode —
  // derived (not stored) so we never set state in an effect, mirroring activeTab.
  const mode: BudgetMode = modeRaw === "wildy-risk" && !wilderness ? "budget" : modeRaw;
  const fromScratchMode = mode === "budget" || mode === "wildy-risk";
  // Budget mode prices every item, so until the GE prices arrive it can't
  // build anything — show that as loading, not as "your bank can't make a
  // loadout" (the first thing a new visitor saw on a slow phone).
  const loadoutLoading = fromScratchMode && ((!prices && !pricesError) || ticksPending);

  // The optimizer run for one target: best buildable loadout, plus the
  // budget-mode upgrade path / sell list. Everything but the target comes from
  // the page's state, so the same call answers "what would this page show on
  // another phase" (the phase note under the pick sentence). The slayer-task
  // and melee-reach flags are read off the target, exactly as the page derives
  // them for the active one.
  const runOptimiser = useCallback(
    (target: MonsterCatalogEntry) => {
      const targetOnTask = onTask && target.isSlayerMonster;
      const targetMeleeReach2 = requiresMeleeReach2(target);
      // Budget mode ignores the bank entirely, so it works with no plugin
      // connected — build the best loadout for the slider amount from the
      // catalog using default (99) skills when the plugin hasn't synced. Owned
      // non-tradeables are free (0 gp); everything else the player hasn't checked
      // stays at its GE price (or unpriced = excluded), so the builder injects a
      // buyable alternative for any slot where the player owns no non-tradeable.
      if (fromScratchMode) {
        // Stored ticks, bank restore not settled: no build yet (see ticksPending).
        if (ticksPending) return null;
        return bestLoadoutForBudget({
          target,
          skills,
          gp: budgetGp,
          // Owned gear is free, and that is checked first: an owned Toxic
          // blowpipe or trident must not be charged its uncharged GE price.
          // Until the prices are in, nothing is owned either: otherwise the
          // ticked gear (price 0) would be the only gear there is, and a
          // half-empty setup made of it alone would show while prices load.
          priceLookup: priceWithOwned(prices ? ownedIds : NO_OWNED_IDS, (id) => {
            // Charged items (Tumeken's shadow, tridents, …) are worn untradeable
            // but bought uncharged — equip the charged item, price it uncharged.
            const unchargedId = UNCHARGED_PRICE_ID.get(id);
            if (unchargedId !== undefined) return priceForItem(prices, unchargedId);
            return priceForCatalogId(prices, geIdByName, id);
          }),
          boostResolver,
          onTask: targetOnTask,
          soulreaperMaxStacks,
          rubyProcEnabled,
          markOfDarkness,
          requiresMeleeReach2: targetMeleeReach2,
        });
      }
      if (!bank) return null;
      return findUpgrades({
        bank: ownedItemIds,
        target,
        skills,
        gp,
        mode,
        sellItemIds: [...sellSelections],
        excludedItemIds: excludedUpgrades.map((e) => e.itemId),
        priceLookup: (id) => priceForItem(prices, id),
        boostResolver,
        onTask: targetOnTask,
        soulreaperMaxStacks,
        rubyProcEnabled,
        markOfDarkness,
        requiresMeleeReach2: targetMeleeReach2,
      });
    },
    [bank, ownedItemIds, skills, gp, budgetGp, mode, fromScratchMode, sellSelections, excludedUpgrades, ownedIds, ticksPending, prices, geIdByName, boostResolver, onTask, soulreaperMaxStacks, rubyProcEnabled, markOfDarkness],
  );

  // The single optimizer run feeding the whole cockpit. (Previously the page
  // ran optimizeForBoss separately for the tweak drawer — one run now.)
  const budgetResult = useMemo(() => runOptimiser(monster), [runOptimiser, monster]);

  // Budget/risk mode: per-slot lists of non-tradeable options the player can mark
  // as owned. Ranked by the current build's combat style (stable per boss), with
  // PvP/cosmetic junk filtered out. The optimizer uses whichever owned options
  // are best; unchecked ones aren't available so a buyable item fills the slot.
  const refLoadout = fromScratchMode ? budgetResult?.upgradedBest?.loadout : undefined;
  const refStyle = refLoadout?.style ?? "ranged";
  const refAttackType = refLoadout?.attackType ?? "ranged";
  const refWeaponId = refLoadout?.slots.weapon?.itemId;
  const untradeableOptionsBySlot = useMemo<UntradeableSlotGroup[]>(() => {
    // No bank: "What you've got" (OwnedGearPanel) replaces this list.
    if (!fromScratchMode || !prices || noBank) return [];
    const SLOT_ORDER = [
      "weapon", "head", "cape", "neck", "body", "legs", "hands", "feet", "ring", "ammo", "shield",
    ];
    const PER_SLOT = 6;
    const score = (it: ItemCatalogEntry) => itemScore(it, refAttackType, refStyle);
    const better = (a: ItemCatalogEntry, b: ItemCatalogEntry) => {
      if (score(a) !== score(b)) return score(a) > score(b);
      const ap = a.name.includes("("), bp = b.name.includes("(");
      if (ap !== bp) return !ap; // tie → prefer the clean, un-suffixed name
      if (a.name.length !== b.name.length) return a.name.length < b.name.length;
      return a.id < b.id;
    };
    // Two dedupe keys collapse the catalog's variant sprawl to one row per real
    // choice: base name folds tiers/infusions/recolours that SHARE a name
    // (Avernic treads (pe)(et), Crystal bow (perfected)); stat fingerprint folds
    // same-stat items with DIFFERENT names (Dizana's quiver = its max cape =
    // blessed quiver; Ava's assembler = its max cape = Masori assembler).
    const baseName = (name: string) => name.split(" (")[0];
    const statSig = (it: ItemCatalogEntry) =>
      [
        it.attackStab, it.attackSlash, it.attackCrush, it.attackMagic, it.attackRanged,
        it.str, it.rangedStr, it.magicStr, it.prayer, it.speed, it.isTwoHanded ? 1 : 0,
        it.defStab, it.defSlash, it.defCrush, it.defMagic, it.defRanged,
      ].join(",");
    const dedupe = (items: ItemCatalogEntry[], key: (it: ItemCatalogEntry) => string) => {
      const m = new Map<string, ItemCatalogEntry>();
      for (const it of items) {
        const k = key(it);
        const cur = m.get(k);
        if (!cur || better(it, cur)) m.set(k, it);
      }
      return [...m.values()];
    };
    // Only offer ammo the current weapon can actually fire (no arrows for a crossbow).
    const refWeapon = refWeaponId !== undefined ? findCatalogItem(refWeaponId) : undefined;

    const bySlot: Array<{ slot: string; items: Array<{ itemId: number; name: string }> }> = [];
    for (const slot of SLOT_ORDER) {
      const candidates = ITEM_CATALOG.filter((it) => {
        if (loadoutSlotFor(it) !== slot) return false;
        if (priceForCatalogId(prices, geIdByName, it.id) !== null) return false; // tradeable (incl. variant ids)
        if (UNCHARGED_PRICE_ID.has(it.id)) return false; // charged — buyable uncharged
        if (NON_PVE_UNTRADEABLE_IDS.has(it.id)) return false;
        if (!meetsRequirements(it, skills)) return false;
        if (score(it) <= 0) return false; // irrelevant to this style
        if (
          slot === "ammo" &&
          refWeapon &&
          !checkAmmoCompatWithCategory(refWeapon.name, refWeapon.category, it.name).ok
        ) {
          return false;
        }
        return true;
      });
      const opts = dedupe(dedupe(candidates, (it) => baseName(it.name)), statSig)
        .sort((a, b) => score(b) - score(a))
        .map((it) => ({ itemId: it.id, name: it.name }));
      if (opts.length > 0) bySlot.push({ slot, items: opts });
    }
    // The list is what it always was: top few per slot.
    return bySlot.map((g) => ({ slot: g.slot, items: g.items.slice(0, PER_SLOT) }));
  }, [fromScratchMode, prices, geIdByName, refStyle, refAttackType, refWeaponId, skills, noBank]);

  // Sell-to-fund: the optimizer's recommended liquidations (default-checked
  // set) and the full universe of sellable spare items for the checklist.
  const recommendedSells = useMemo(() => {
    if (mode !== "sell-to-fund" || !bank) return { sellItemIds: [] as number[] };
    return recommendedSellToFund({
      bank: ownedItemIds,
      target: monster,
      skills,
      gp,
      priceLookup: (id) => priceForItem(prices, id),
      boostResolver,
      onTask: effectiveOnTask,
      soulreaperMaxStacks,
      rubyProcEnabled,
      markOfDarkness,
      requiresMeleeReach2: meleeReach2,
    });
  }, [mode, bank, ownedItemIds, monster, skills, gp, prices, boostResolver, effectiveOnTask, soulreaperMaxStacks, rubyProcEnabled, markOfDarkness, meleeReach2]);

  const sellableItems = useMemo<SellableItem[]>(() => {
    if (mode !== "sell-to-fund" || !budgetResult?.currentBest) return [];
    const usedIds = new Set(
      Object.values(budgetResult.currentBest.loadout.slots).map((s) => s.itemId),
    );
    const out: SellableItem[] = [];
    for (const id of ownedItemIds) {
      if (usedIds.has(id)) continue;
      const item = findCatalogItem(id);
      if (!item) continue;
      const price = priceForItem(prices, id);
      if (price === null) continue;
      out.push({ itemId: id, name: item.name, valueGp: price });
    }
    out.sort((a, b) => b.valueGp - a.valueGp);
    return out;
  }, [mode, budgetResult, ownedItemIds, prices]);

  // Reseed the sell selection to the recommendation when the boss, mode, or
  // bank changes — but not on every GP tweak, so manual checkbox edits survive.
  const sellSeedKeyRef = useRef("");
  useEffect(() => {
    if (mode !== "sell-to-fund" || !bank) return;
    const key = `${slug}|${[...ownedItemIds].sort((a, b) => a - b).join(",")}`;
    if (key === sellSeedKeyRef.current) return;
    sellSeedKeyRef.current = key;
    setSellSelections(new Set(recommendedSells.sellItemIds));
  }, [mode, bank, slug, ownedItemIds, recommendedSells]);

  function toggleSell(id: number) {
    setSellSelections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Budget mode: toggle whether the player owns a non-tradeable option.
  function toggleUntradeableOwned(id: number) {
    setOwnedUntradeables((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Per-style results derived from the same budgetResult that drives the Best
  // tab — so they react to GP, mode, and sell selections automatically.
  const styleResults = budgetResult?.byStyle ?? null;

  // Which comparison tab is active. A style tab can disappear if the bank
  // changes (e.g. last melee weapon removed) — fall back to "best" then.
  const [activeTabRaw, setActiveTab] = useState<LoadoutTabId>("best");
  const activeTab: LoadoutTabId =
    activeTabRaw !== "best" && !styleResults?.[activeTabRaw]?.upgradedBest ? "best" : activeTabRaw;

  // Comparison tabs. Once any loadout is buildable we ALWAYS list Best plus all
  // three styles — a style the current bank/budget can't build still shows, just
  // dimmed + non-selectable with a tooltip, so Melee/Ranged/Magic never vanish.
  const loadoutTabs = useMemo<LoadoutTab<LoadoutTabId>[]>(() => {
    if (!budgetResult?.upgradedBest) return [];
    const tabs: LoadoutTab<LoadoutTabId>[] = [
      { id: "best", label: "Best", dps: budgetResult.upgradedBest.dps.dps, available: true },
    ];
    for (const style of STYLE_TABS) {
      const built = styleResults?.[style]?.upgradedBest;
      tabs.push({
        id: style,
        label: style.charAt(0).toUpperCase() + style.slice(1),
        dps: built?.dps.dps,
        available: !!built,
        // Why it's empty + the quickest way to actually see it. Bank modes
        // (own/gp/sell) can only upgrade styles the bank can already perform,
        // so the route to a missing style is Budget mode or syncing one. A
        // tab that's empty because that style can't damage this boss (melee
        // vs Zuk, the Kraken, Zulrah without a halberd, a flying boss; ranged
        // or magic vs the CoX Guardians) says so — a setup that deals 0 is
        // never built.
        unavailableReason: built
          ? undefined
          : immunityNotes[style]
            ? immunityNotes[style]
            : fromScratchMode
              ? `No ${style} setup fits this budget. Raise it to see one.`
              : `Your bank has no ${style} weapon. Switch to Budget mode to preview a ${style} setup, or sync one.`,
      });
    }
    return tabs;
  }, [budgetResult, styleResults, fromScratchMode, immunityNotes]);

  // The editable base is the active tab's scenario: the optimizer's pick for
  // the current budget mode (== best-from-bank when there are no upgrades),
  // or the best own-bank build of one style. Manual edits layer on top.
  const activeScenario =
    activeTab === "best" ? budgetResult?.upgradedBest : styleResults?.[activeTab]?.upgradedBest;
  const baseSet = activeScenario?.loadout;

  // Effective loadout = base + any per-slot overrides the user has applied
  // via the gear picker. Used for the equipment grid, DPS recompute, and
  // mechanic active-bonuses calc. If no overrides, this is identical to base.
  // The picked attack style, while the weapon it was picked for is still worn.
  const wornWeaponId = baseSet
    ? "weapon" in overrides
      ? overrides.weapon?.id
      : baseSet.slots.weapon?.itemId
    : undefined;
  const appliedStyle =
    baseSet && styleOverride && styleOverride.weaponId === wornWeaponId ? styleOverride.option : null;

  const selectedSet = useMemo(() => {
    if (!baseSet) return undefined;
    if (!appliedStyle && !hasOverrides(baseSet, overrides, spellOverride, dartOverride)) return baseSet;
    // A picked style rides in on the base: applyOverrides keeps the base's
    // (attack type, choice) while the weapon can use it, and re-sums the gear
    // for that attack type.
    const base = appliedStyle
      ? { ...baseSet, attackType: appliedStyle.attackType, attackStyleChoice: appliedStyle.choice }
      : baseSet;
    return applyOverrides(base, overrides, spellOverride, skills.magic, dartOverride, monster);
  }, [baseSet, appliedStyle, overrides, spellOverride, dartOverride, skills.magic, monster]);

  const overridesActive = baseSet ? hasOverrides(baseSet, overrides, spellOverride, dartOverride) : false;
  // The dart isn't a slot, so the "N slots changed" banner counts it separately.
  const dartEdited = baseSet ? hasOverrides(baseSet, {}, null, dartOverride) : false;

  // Stateless share link: encode the displayed loadout + setup into a `?b=`
  // value (see lib/share-link.ts). `tab` carries the loadout's concrete style so
  // the recipient's base is the matching style and the layered gear computes
  // correct stats even with a different bank (or none).
  const shareCode = useMemo(() => {
    if (!selectedSet) return null;
    const slots: Partial<Record<LoadoutSlotKey, number>> = {};
    for (const [slot, piece] of Object.entries(selectedSet.slots) as Array<
      [LoadoutSlotKey, { itemId: number } | undefined]
    >) {
      if (piece) slots[slot] = piece.itemId;
    }
    return encodeLoadout({
      v: 1,
      slots,
      dart: selectedSet.internalAmmo?.itemId,
      spell: selectedSet.style === "magic" ? selectedSet.autoSpellName : undefined,
      mode: modeRaw,
      budgetGp,
      gp: gpManual,
      onTask,
      tab: selectedSet.style,
      soulreaper: soulreaperMaxStacks || undefined,
      rubyOff: !rubyProcEnabled || undefined,
      mod: markOfDarkness || undefined,
      dharokHp: dharokCurrentHp,
      prayers: encodeNonDefaultPrayers(prayerIds),
      phase:
        activePhase && activePhase.id !== phaseOptions[0]?.id ? activePhase.id : undefined,
      team: effectiveTeam !== 1 ? effectiveTeam : undefined,
    });
  }, [selectedSet, modeRaw, budgetGp, gpManual, onTask, soulreaperMaxStacks, rubyProcEnabled, markOfDarkness, dharokCurrentHp, prayerIds, activePhase, phaseOptions, effectiveTeam]);

  // Hydrate page state from a share link once on mount. Garbage/absent param →
  // decodeLoadout returns null and we leave defaults untouched.
  //
  // The setState calls below are a deliberate one-time hydration guarded by
  // hydratedRef, so the set-state-in-effect rule (which guards against
  // cascading re-renders) doesn't apply — disable it for this effect only.
  const hydratedRef = useRef(false);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    if (typeof window === "undefined") return;
    // A raid team stays the same size from boss to boss: restore the last pick
    // (a share link's team, below, wins over it).
    try {
      const savedTeam = Number(localStorage.getItem(TEAM_SIZE_STORAGE_KEY));
      if (savedTeam > 1) setTeamSize(clampTeamSize(savedTeam));
    } catch {
      // Storage blocked (private mode): stay solo.
    }
    const code = new URLSearchParams(window.location.search).get("b");
    if (!code) return;
    const state = decodeLoadout(code);
    if (!state) return;

    const ov: Partial<Record<LoadoutSlotKey, ItemCatalogEntry | null>> = {};
    for (const [slot, id] of Object.entries(state.slots) as Array<[LoadoutSlotKey, number]>) {
      const item = findCatalogItem(id);
      if (item) ov[slot] = item;
    }
    if (Object.keys(ov).length > 0) setOverrides(ov);
    if (state.spell) {
      const sp = SPELLS_BY_NAME.get(state.spell);
      if (sp) setSpellOverride(sp);
    }
    if (state.mode) setMode(state.mode as BudgetMode);
    if (typeof state.budgetGp === "number") setBudgetGp(state.budgetGp);
    if (typeof state.gp === "number") setGpManual(state.gp);
    if (typeof state.onTask === "boolean") setTaskPicked(state.onTask);
    if (state.tab) setActiveTab(state.tab as LoadoutTabId);
    if (typeof state.soulreaper === "boolean") setSoulreaperMaxStacks(state.soulreaper);
    if (state.rubyOff === true) setRubyProcEnabled(false);
    if (state.mod === true) setMarkOfDarkness(true);
    if (typeof state.dharokHp === "number") setDharokCurrentHp(state.dharokHp);
    // Unknown ids fall back to the default phase at render time, so a link
    // from an older/newer catalog can't break the page.
    if (typeof state.phase === "string") setPhaseSel({ slug, id: state.phase });
    if (typeof state.team === "number") setTeamSize(clampTeamSize(state.team));
    // (hydratedRef guards re-runs, so the `slug` dep never re-fires this.)
    if (state.prayers && typeof state.prayers === "object") {
      setPrayerPicks((prev) => {
        const next = { ...prev };
        for (const style of STYLE_TABS) {
          const id = state.prayers?.[style];
          // Only accept ids that exist in the catalog for that style.
          if (id && prayerById(style, id).id === id) next[style] = id;
        }
        return next;
      });
    }
  }, [slug]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Soulreaper: only meaningful when the axe is actually equipped — the base
  // axe (28338) or its (o) variant (33335); the 2026-07-22 Summer Sweep-Up post
  // covers both. The id list lives with the DPS engine (lib/recommend.ts).
  const soulreaperEquipped = SOULREAPER_AXE_IDS.has(selectedSet?.slots.weapon?.itemId ?? -1);
  // Ruby bolts (e) / Ruby dragon bolts (e) in the ammo slot.
  const rubyAmmoId = selectedSet?.slots.ammo?.itemId;
  const rubyBoltsEquipped =
    rubyAmmoId !== undefined && BOLT_EFFECT_BY_ITEM_ID.get(rubyAmmoId) === "ruby";
  // Mark of Darkness only matters while a demonbane spell is the cast spell.
  const demonbaneSpellActive =
    selectedSet?.style === "magic" && (selectedSet.autoSpellName ?? "").includes("Demonbane");
  // Dharok's: show the HP slider and apply the bonus only when the full set is worn.
  const DHAROK_GREATAXE_PAGE = new Set([4718, 4886, 4887, 4888]);
  const DHAROK_HELM_PAGE = new Set([4716, 4880, 4881, 4882]);
  const DHAROK_BODY_PAGE = new Set([4720, 4892, 4893, 4894]);
  const DHAROK_LEGS_PAGE = new Set([4722, 4898, 4899, 4900]);
  const dharokFullSetEquipped =
    selectedSet?.style === "melee" &&
    selectedSet?.slots.weapon?.itemId !== undefined && DHAROK_GREATAXE_PAGE.has(selectedSet.slots.weapon.itemId) &&
    selectedSet?.slots.head?.itemId !== undefined && DHAROK_HELM_PAGE.has(selectedSet.slots.head.itemId) &&
    selectedSet?.slots.body?.itemId !== undefined && DHAROK_BODY_PAGE.has(selectedSet.slots.body.itemId) &&
    selectedSet?.slots.legs?.itemId !== undefined && DHAROK_LEGS_PAGE.has(selectedSet.slots.legs.itemId);

  function resetOverrides() {
    setOverrides({});
    setSpellOverride(null);
    setDartOverride(undefined);
    setStyleOverride(null);
  }
  // Each tab is its own starting point — carrying slot edits across tabs
  // would silently mix setups, so switching discards them.
  function handleTabChange(id: LoadoutTabId) {
    setActiveTab(id);
    setOverrides({});
    setSpellOverride(null);
    setDartOverride(undefined);
    setStyleOverride(null);
  }
  // Apply one slot pick as a manual override — shared by the item picker and
  // the tooltip's next-best-option rows.
  const applySlotOverride = useCallback(
    (slot: LoadoutSlotKey, item: ItemCatalogEntry | null) => {
      setOverrides((prev) => {
        const next = { ...prev, [slot]: item };
        // A 2H weapon can't coexist with a shield — clear the shield slot so the
        // picked weapon doesn't leave a stranded off-hand (defender/shield) behind.
        if (slot === "weapon" && item?.isTwoHanded) next.shield = null;
        return next;
      });
      // A dart pick belongs to the blowpipe it was made for — swapping to any
      // other weapon forgets it, so a later pipe starts from a sane default.
      if (slot === "weapon" && !INTERNAL_AMMO_WEAPONS.has(item?.id ?? -1)) {
        setDartOverride(undefined);
      }
    },
    [],
  );
  // The Sets dropdown: every piece of the chosen set lands as one override
  // batch, preferring the variants the player owns (elite top, a degraded
  // Dharok's piece) and keeping a worn weapon that already qualifies.
  const equipSetPreset = useCallback(
    (preset: SetPreset) => {
      const pieces = setPresetOverrides(preset, { owned: ownedItemIds, current: selectedSet });
      setOverrides((prev) => {
        const next = { ...prev, ...pieces };
        if (pieces.weapon?.isTwoHanded) next.shield = null;
        return next;
      });
    },
    [ownedItemIds, selectedSet],
  );
  function onPickerSelect(item: ItemCatalogEntry | null) {
    if (!pickerSlot) return;
    applySlotOverride(pickerSlot, item);
    setPickerSlot(null);
  }
  function onSpellSelect(spell: SpellEntry | null) {
    setSpellOverride(spell);
    setSpellPickerOpen(false);
  }
  // Toggling the task box just flips the flag — the optimizer re-runs with
  // `effectiveOnTask` and rebuilds the WHOLE loadout (force-including the imbued
  // slayer helm and dropping any now-pointless armor-set pieces, e.g. Void).
  // We clear manual overrides so a stale head pick can't strand a broken set;
  // patching only the head slot here was the old bug.
  function onToggleTask(checked: boolean) {
    setTaskPicked(checked);
    resetOverrides();
  }
  // Same deal for the ruby-bolt toggle: the optimizer re-ranks ammo with the
  // proc excluded/included, so stale manual picks are cleared alongside.
  function onToggleRubyProc(checked: boolean) {
    setRubyProcEnabled(checked);
    resetOverrides();
  }

  // Diagnostic line in the results rail listing which conditional bonuses are
  // firing — DHCB vs dragon, Salve(ei) vs undead, Tbow scaling, etc.
  const selectedActiveBonuses = useMemo(() => {
    if (!selectedSet) return null;
    return activeBonusesForTarget(selectedSet, monster);
  }, [selectedSet, monster]);

  // When untouched, reuse the active scenario's own DPS so the hero number
  // always matches the tab/upgrade-path arithmetic; recompute only for edits
  // or when the Soulreaper / Dharok toggles diverge from the optimizer's state.
  const needsDpsRecompute =
    overridesActive ||
    appliedStyle !== null ||
    (soulreaperMaxStacks && soulreaperEquipped) ||
    // A non-default prayer pick diverges from the optimizer's baked-in best
    // prayer, so the hero number must be recomputed with the chosen one.
    (!!selectedSet && prayerIds[selectedSet.style] !== DEFAULT_PRAYER_ID[selectedSet.style]) ||
    (dharokFullSetEquipped && dharokCurrentHp !== undefined && dharokCurrentHp < (skills.hitpoints ?? 99));
  const selectedDps = useMemo(() => {
    if (!selectedSet) return undefined;
    const args: Parameters<typeof computeSetDps> = [
      selectedSet,
      monster,
      skills,
      boostResolver(selectedSet.style),
      effectiveOnTask,
      soulreaperMaxStacks,
      dharokCurrentHp,
      prayerById(selectedSet.style, prayerIds[selectedSet.style]).selection,
      rubyProcEnabled,
      markOfDarkness,
    ];
    const dps = needsDpsRecompute ? computeSetDps(...args) : activeScenario?.dps;
    if (!dps) return dps;
    // The results rail shows the max hit the way the wiki calc does.
    const wikiMaxHit = wikiMaxHitForSet(...args);
    return wikiMaxHit === undefined ? dps : { ...dps, wikiMaxHit };
  }, [selectedSet, needsDpsRecompute, activeScenario, monster, skills, boostResolver, effectiveOnTask, soulreaperMaxStacks, dharokCurrentHp, prayerIds, rubyProcEnabled, markOfDarkness]);

  // Combat XP panel: the worn weapon's attack styles within the loadout's
  // combat style (a staff's Bash is a different setup from its Spell), and
  // the one the displayed DPS is computed at.
  const combatXp = useMemo(() => {
    if (!selectedSet) return undefined;
    const options = (WEAPON_STYLES[selectedSet.weaponCategory ?? ""] ?? []).filter(
      (o) => combatStyleFor(o.attackType) === selectedSet.style,
    );
    const matches = (o: WeaponStyleOption) =>
      o.attackType === selectedSet.attackType && o.choice === selectedSet.attackStyleChoice;
    const active =
      (appliedStyle && options.find((o) => o.name === appliedStyle.name && matches(o))) ||
      options.find(matches);
    if (!active) return undefined;
    return { options, active, xpMultiplier: xpMultiplierFor(monster.slug, monster.version) };
  }, [selectedSet, appliedStyle, monster.slug, monster.version]);
  function pickAttackStyle(option: WeaponStyleOption) {
    // Back on the optimizer's own style with its own weapon = no override.
    const isBaseStyle =
      !!baseSet &&
      !("weapon" in overrides) &&
      option.attackType === baseSet.attackType &&
      option.choice === baseSet.attackStyleChoice;
    setStyleOverride(isBaseStyle ? null : { weaponId: wornWeaponId, option });
  }

  // The prayer option backing the displayed DPS — drives the results-rail prayer
  // row, the picker's current selection, and the supply-cost drain effect.
  // Falls back to the melee default when no loadout is active (row is hidden then).
  const selectedPrayerStyle: CombatStyle = selectedSet?.style ?? "melee";
  const selectedPrayerOption = prayerById(selectedPrayerStyle, prayerIds[selectedPrayerStyle]);

  // DPS a candidate item would yield if slotted into `slot` on top of the
  // current loadout (existing overrides preserved). Powers the item picker's
  // "rank by DPS gained/lost" ordering. Same engine + params as selectedDps so
  // the delta vs the active number is apples-to-apples.
  const dpsForSlotItem = useCallback(
    (slot: LoadoutSlotKey, item: ItemCatalogEntry | null): number | undefined => {
      if (!baseSet) return undefined;
      const trial = applyOverrides(
        baseSet,
        { ...overrides, [slot]: item },
        spellOverride,
        skills.magic,
        dartOverride,
        monster,
      );
      return computeSetDps(
        trial,
        monster,
        skills,
        boostResolver(trial.style),
        effectiveOnTask,
        soulreaperMaxStacks,
        dharokCurrentHp,
        prayerById(trial.style, prayerIds[trial.style]).selection,
        rubyProcEnabled,
        markOfDarkness,
      ).dps;
    },
    [baseSet, overrides, spellOverride, dartOverride, skills, monster, boostResolver, effectiveOnTask, soulreaperMaxStacks, dharokCurrentHp, prayerIds, rubyProcEnabled, markOfDarkness],
  );

  // Same, for the dart picker: DPS with `dart` loaded in the worn blowpipe
  // (null = empty pipe). The picker's slot argument is irrelevant here.
  const dpsForDart = useCallback(
    (_slot: LoadoutSlotKey, dart: ItemCatalogEntry | null): number | undefined => {
      if (!baseSet) return undefined;
      const trial = applyOverrides(baseSet, overrides, spellOverride, skills.magic, dart, monster);
      return computeSetDps(
        trial,
        monster,
        skills,
        boostResolver(trial.style),
        effectiveOnTask,
        soulreaperMaxStacks,
        dharokCurrentHp,
        prayerById(trial.style, prayerIds[trial.style]).selection,
        rubyProcEnabled,
        markOfDarkness,
      ).dps;
    },
    [baseSet, overrides, spellOverride, skills, monster, boostResolver, effectiveOnTask, soulreaperMaxStacks, dharokCurrentHp, prayerIds, rubyProcEnabled, markOfDarkness],
  );

  // Ranked "next best options" for one slot — the loadout doll's tooltip calls
  // this lazily for the hovered slot. Bank-driven modes rank what the player
  // owns (the honest "what else could I wear right now"); Budget mode has no
  // bank, so it ranks the whole catalog.
  const alternativesForSlot = useCallback(
    (slot: LoadoutSlotKey): SlotAlternative[] => {
      if (!selectedSet || !selectedDps) return [];
      const weaponId = selectedSet.slots.weapon?.itemId;
      return rankSlotAlternatives({
        slot,
        currentItemName: selectedSet.slots[slot]?.itemName,
        currentDps: selectedDps.dps,
        ownedItemIds: !fromScratchMode && bank ? ownedItemIds : undefined,
        skills,
        weapon: weaponId !== undefined ? findCatalogItem(weaponId) : undefined,
        dpsForItem: dpsForSlotItem,
      });
    },
    [selectedSet, selectedDps, fromScratchMode, bank, ownedItemIds, skills, dpsForSlotItem],
  );

  // Flag worn-slot mechanics the ACTIVE setup drops (e.g. no dragonfire
  // protection in the shield slot AND no Super antifire in the bank) — reacts
  // to manual edits too.
  const setupConflicts = useMemo(
    () => setupMechanicConflicts(selectedSet, mechanics, bank ? ownedItemIds : undefined),
    [selectedSet, mechanics, bank, ownedItemIds],
  );

  const ownedBoost = selectedSet
    ? boostFromBank(selectedSet.style, ownedItemIds)
    : undefined;

  // Enchanted-bolt proc on the active loadout (e.g. Ruby bolts' 20%-of-HP
  // hit), surfaced in the results rail's "active vs this target" line.
  const boltProcFlag = useMemo(() => {
    if (!selectedSet || selectedSet.style !== "ranged") return undefined;
    const spec = resolveBoltProc({
      ammoItemId: selectedSet.slots.ammo?.itemId,
      weaponItemId: selectedSet.slots.weapon?.itemId,
      weaponCategory: selectedSet.weaponCategory,
      visibleRangedLevel: applyCombatBoost(skills, boostResolver(selectedSet.style)).ranged,
      target: { hp: monster.hp, attributes: monster.attributes, slug: monster.slug },
      rubyProcEnabled,
    });
    return spec ? describeBoltProc(spec) : undefined;
  }, [selectedSet, skills, boostResolver, monster, rubyProcEnabled]);

  // Per-slot "why this item" details for the doll's hover tooltips: stat
  // contribution, marginal DPS with the slot emptied, conditional bonuses.
  const slotDetails = useMemo(() => {
    if (!selectedSet || !selectedDps) return undefined;
    const details = explainSlots(
      selectedSet,
      selectedDps,
      monster,
      skills,
      boostResolver(selectedSet.style),
      selectedActiveBonuses,
      rubyProcEnabled,
      markOfDarkness,
    );

    // In GP / sell-to-fund modes the doll shows the POST-upgrade build, so the
    // honest hover comparison is "vs the bank item this slot replaced", not "vs
    // empty". Overlay that delta onto each upgraded slot. Skipped when the user
    // has manually edited (the bank reference no longer matches the doll).
    const reference =
      activeTab === "best"
        ? budgetResult?.currentBest
        : styleResults?.[activeTab]?.currentBest;
    const showVsBank =
      (mode === "gp-only" || mode === "sell-to-fund") &&
      !overridesActive &&
      reference &&
      activeScenario;
    if (showVsBank) {
      const vsBank = compareSlotsVsReference({
        displayed: activeScenario.loadout,
        displayedDps: activeScenario.dps.dps,
        reference: reference.loadout,
        target: monster,
        skills,
        boostResolver,
        onTask: effectiveOnTask,
        soulreaperMaxStacks,
        rubyProcEnabled,
        markOfDarkness,
      });
      for (const [slot, cmp] of Object.entries(vsBank) as Array<[LoadoutSlotKey, SlotVsBank]>) {
        const d = details[slot];
        if (d) d.vsBank = cmp;
      }
    }
    return details;
  }, [selectedSet, selectedDps, monster, skills, boostResolver, selectedActiveBonuses, mode, overridesActive, activeScenario, budgetResult, styleResults, activeTab, effectiveOnTask, soulreaperMaxStacks, rubyProcEnabled, markOfDarkness]);

  // The plain sentence that leads the loadout column: which weapon to use and
  // why it beat the next style. Words only, from numbers already on the page.
  const pickSentence = useMemo(() => {
    const top = budgetResult?.upgradedBest;
    if (!top || !selectedSet) return null;
    const styleDps: Partial<Record<CombatStyle, number>> = {};
    for (const style of STYLE_TABS) {
      const built = styleResults?.[style]?.upgradedBest;
      if (built) styleDps[style] = built.dps.dps;
    }
    const weaponId = selectedSet.slots.weapon?.itemId;
    return explainPick({
      set: selectedSet,
      activeTab,
      topStyle: top.loadout.style,
      topDps: top.dps.dps,
      styleDps,
      activeBonuses: selectedActiveBonuses,
      monster,
      ownership:
        fromScratchMode || !bank
          ? "no-bank"
          : weaponId !== undefined && ownedItemIds.has(weaponId)
            ? "owned"
            : "unowned",
      // Anything that makes the results rail recompute (gear, spell or dart
      // edits, a different attack style or prayer, the Soulreaper and Dharok
      // toggles) means the number on screen is no longer the tab's number the
      // sentence compares, so it says nothing.
      edited: Boolean(needsDpsRecompute),
    });
  }, [budgetResult, styleResults, selectedSet, activeTab, selectedActiveBonuses, monster, fromScratchMode, bank, ownedItemIds, needsDpsRecompute]);

  // The phase note under the pick sentence. A fight with phases shows one
  // phase's setup, so once the page has painted, work out the best style on
  // each OTHER phase, one phase per idle slice, with the very optimizer call
  // that built the setup on screen. Only the style is kept. The answers are
  // cached per optimizer closure (any bank, budget, mode or toggle change makes
  // a new one), then per boss, then per phase id, so switching phase costs
  // nothing and a half-finished pass picks up where it stopped.
  const phaseStyleCache = useRef(
    new WeakMap<PhaseStyles["run"], Map<string, Map<string, CombatStyle | null>>>(),
  );
  const [phaseStyles, setPhaseStyles] = useState<PhaseStyles | null>(null);
  const activePhaseId = activePhase?.id;
  const activeBestStyle = budgetResult?.upgradedBest?.loadout.style;
  // An answer for this boss; current only if these very inputs produced it.
  const phaseStylesHere = phaseStyles?.slug === slug ? phaseStyles : null;
  const phaseStylesReady = phaseStylesHere?.run === runOptimiser;
  useEffect(() => {
    // Nothing on screen to add a note to, or the answers are already in.
    if (isDitto || phaseOptions.length < 2 || !activeBestStyle || phaseStylesReady) return;
    let bySlug = phaseStyleCache.current.get(runOptimiser);
    if (!bySlug) {
      bySlug = new Map();
      phaseStyleCache.current.set(runOptimiser, bySlug);
    }
    let cached = bySlug.get(slug);
    if (!cached) {
      cached = new Map();
      bySlug.set(slug, cached);
    }
    const done = cached;
    // The active phase's answer is already on screen.
    if (activePhaseId !== undefined) done.set(activePhaseId, activeBestStyle);
    let cancel: (() => void) | undefined;
    const step = () => {
      const next = phaseOptions.find((o) => !done.has(o.id));
      if (!next) {
        // Every phase is in: swap the note in once.
        setPhaseStyles({ slug, run: runOptimiser, styles: Object.fromEntries(done) });
        return;
      }
      const best = runOptimiser(applyPhase(baseMonster, next))?.upgradedBest;
      done.set(next.id, best ? best.loadout.style : null);
      cancel = whenIdle(step);
    };
    cancel = whenIdle(step);
    return () => cancel?.();
  }, [isDitto, slug, phaseOptions, baseMonster, runOptimiser, activePhaseId, activeBestStyle, phaseStylesReady]);

  // While a new answer is being worked out for the same boss, the previous
  // note stays where it is, dimmed and switched off, so nothing jumps.
  const phaseNoteBusy = phaseStylesHere !== null && !phaseStylesReady;
  const phaseNote = useMemo(() => {
    if (!phaseStylesHere || !activePhaseId) return null;
    return explainPhases(
      activePhaseId,
      phaseOptions,
      // Current answer: the active phase's style is the one on the Best tab
      // right now. A previous answer is shown as it was.
      phaseStylesReady
        ? { ...phaseStylesHere.styles, [activePhaseId]: activeBestStyle ?? null }
        : phaseStylesHere.styles,
      bank !== null && !fromScratchMode,
    );
  }, [phaseStylesHere, phaseStylesReady, activePhaseId, phaseOptions, activeBestStyle, bank, fromScratchMode]);

  // Below `lg` the budget box and "What you've got" sit under the setup, so
  // after changing either the setup is off screen above. One tap brings it back.
  const backToSetup = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(LOADOUT_ID)
      ?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  };

  // Open "What you've got" and bring its top under the site header. From a
  // bank-only mode the panel is not on the page yet, so switch to Budget first.
  // The scroll waits a beat for React to open (or mount) the section. Focus
  // moves to the section's header so a keyboard carries on from there (the
  // link that was pressed is about to be off screen). The header, not the
  // search box: focusing a text field would pop the phone keyboard.
  const openSection = (sectionId: string, setOpen: (open: boolean) => void) => {
    if (!fromScratchMode) setMode("budget");
    setOpen(true);
    window.setTimeout(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const section = document.getElementById(sectionId);
      section?.querySelector("summary")?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }, 0);
  };
  const openOwnedGear = () => openSection(OWNED_GEAR_ID, setOwnedGearOpen);
  // "Your levels" opens the same way, from the "99 stats" link and the rail.
  const openYourLevels = () => openSection(YOUR_LEVELS_ID, setYourLevelsOpen);

  // The optimiser result behind the tab on screen (Best, or one style). The
  // results rail's shopping list and the "What you've got" strip both read it.
  const shownBudgetResult =
    activeTab === "best" ? budgetResult : (styleResults?.[activeTab] ?? null);

  // Budget-mode "Untradeables you own" checklist, with a bank only. With no
  // bank its list is empty and OwnedGearPanel takes its place.
  const untradeablesPanel =
    fromScratchMode && untradeableOptionsBySlot.length > 0 ? (
      <OwnedUntradeablesPanel
        groups={untradeableOptionsBySlot}
        owned={ownedUntradeables}
        onToggle={toggleUntradeableOwned}
        onSelectAll={() =>
          setOwnedUntradeables(
            new Set(untradeableOptionsBySlot.flatMap((g) => g.items.map((i) => i.itemId))),
          )
        }
        onSelectNone={() => setOwnedUntradeables(new Set())}
        mapping={mapping}
      />
    ) : null;

  // The setup on screen gets the slayer task bonus: on task (a slayer monster,
  // box ticked), an imbued helm on the head or a plain one in melee, and no
  // Salve taking its place. Mirrors lib/recommend.ts. Only then does the line
  // below say "while on a slayer task", since only then would unticking the
  // box change the number.
  const taskBonusInSetup =
    effectiveOnTask &&
    !!selectedSet &&
    (selectedSet.itemBonusFlags.slayerHelmImbued ||
      (selectedSet.style === "melee" &&
        selectedSet.slots.head !== undefined &&
        SLAYER_HEAD_IDS.has(selectedSet.slots.head.itemId))) &&
    !selectedActiveBonuses?.conditionalBonuses.salveAmulet &&
    !selectedActiveBonuses?.conditionalBonuses.salveAmuletEi;

  // He owns a slayer helm (ticked), this is a slayer monster and the task is
  // off: the line offers to switch it on, since that helm is worth a lot then.
  const offerTask =
    noBank &&
    !onTask &&
    monster.isSlayerMonster &&
    Array.from(ownedIds).some((id) => IMBUED_SLAYER_HELM_IDS.has(id));
  // A fallback prayer he did not pick (a missing unlock, or a Prayer level
  // that is too low): the line says which prayer is missing, "no Augury".
  // Short enough to keep the line to three rows on a phone whatever else it
  // carries, and "Your levels" spells out what is used in its place.
  const basisPrayerPhrase =
    prayerPicks[selectedPrayerStyle] === undefined &&
    selectedPrayerOption.id !== DEFAULT_PRAYER_ID[selectedPrayerStyle] &&
    selectedPrayerOption.id !== "none"
      ? `no ${defaultPrayerFor(selectedPrayerStyle).name}`
      : undefined;

  // With no bank there is no "from your gear", so say in plain words what the
  // setup on screen assumes and point at the things that change it.
  const basisParts =
    noBank && live.skills == null && (mode === "budget" || mode === "wildy-risk")
      ? setupBasisParts(
          mode,
          fmtGp(budgetGp),
          selectedPrayerOption.id === "none" ? null : selectedPrayerOption.name,
          ownedIds.size > 0,
          taskBonusInSetup,
          { levelsSet: yourLevelsSet, prayerPhrase: basisPrayerPhrase, offerTask },
        )
      : null;
  // The padding and the matching negative margin give each link a 44px tall
  // hit area (16px line + 2 x 14px) without moving the line.
  const BASIS_LINK =
    "inline-block py-3.5 -my-3.5 underline decoration-dotted underline-offset-2 text-osrs-brown hover:text-osrs-gold";
  const setupBasis = basisParts ? (
    <>
      {basisParts.lead}
      <button type="button" className={BASIS_LINK} onClick={openYourLevels}>
        {basisParts.levelsLink}
      </button>
      {basisParts.afterLevels}
      <button
        type="button"
        className={BASIS_LINK}
        onClick={() => {
          // Below `lg` the budget box sits under the loadout, so bring it on
          // screen as well as putting the cursor in it.
          const input = document.getElementById(BUDGET_INPUT_ID);
          if (input instanceof HTMLInputElement) {
            input.focus({ preventScroll: true });
            input.select();
            const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            input.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
          }
        }}
      >
        {basisParts.budgetLink}
      </button>
      {basisParts.afterBudget}
      <button type="button" className={BASIS_LINK} onClick={() => setPrayerPickerOpen(true)}>
        {basisParts.prayerLink}
      </button>
      {basisParts.afterPrayer}
      <button type="button" className={BASIS_LINK} onClick={openOwnedGear}>
        {basisParts.ownLink}
      </button>
      {basisParts.taskLink && (
        <>
          {basisParts.beforeTask}
          <button type="button" className={BASIS_LINK} onClick={() => onToggleTask(false)}>
            {basisParts.taskLink}
          </button>
        </>
      )}
      .
      {basisParts.offerLink && (
        <>
          {basisParts.offerLead}
          <button type="button" className={BASIS_LINK} onClick={() => onToggleTask(true)}>
            {basisParts.offerLink}
          </button>
          .
        </>
      )}
    </>
  ) : undefined;

  // The stat table folds into the "Boss stats" bar below `sm`. With no bank
  // it folds below `lg` too, so the setup makes the first screen.
  const statsFoldBelow = noBank ? "lg:hidden" : "sm:hidden";
  const statsShowFrom = noBank ? "hidden lg:block" : "hidden sm:block";

  const sourceLabel =
    activeTab !== "best"
      ? // No bank and a from-scratch mode: nothing here came "from your bank".
        bank === null && fromScratchMode
        ? mode === "wildy-risk"
          ? `best ${activeTab} under your risk cap`
          : `best ${activeTab} for your budget`
        : `best ${activeTab} from your bank`
      : mode === "wildy-risk"
        ? "built within your risk cap for the Wilderness"
        : mode === "budget"
          ? "built for your budget, ignoring your bank"
          : mode !== "own-only" && (budgetResult?.upgradePath.length ?? 0) > 0
            ? "after upgrades (see results)"
            : "best from your bank";

  return (
    <div className="min-h-screen px-4 py-4 sm:p-6 max-w-7xl mx-auto">
      <nav className="mb-2 text-sm">
        <Link href="/bosses" className="text-osrs-gold hover:underline">
          ← All bosses
        </Link>
      </nav>

      <header className="mb-3">
        <div className="flex items-start gap-4">
          {/* Boss NPC image — sourced from the OSRS wiki CDN. The image field
              in the catalog is the exact wiki filename (e.g. "Vardorvis.png").
              We cap the display box so oversized renders don't blow the layout.
              Ditto is the synthetic sandbox boss with no wiki page, so it gets
              the Pokémon Ditto picture (public/ditto.svg) instead. */}
          {isDitto ? (
            <div className="shrink-0 osrs-panel rounded flex items-center justify-center w-16 h-16 sm:w-24 sm:h-24">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ditto.svg"
                alt="Ditto"
                className="max-w-full max-h-full object-contain p-1.5"
              />
            </div>
          ) : (
            monster.image && (
              <div className="shrink-0 osrs-panel rounded flex items-center justify-center w-16 h-16 sm:w-24 sm:h-24">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={wikiIconUrl(monster.image)}
                  alt={monster.name}
                  className="max-w-full max-h-full object-contain"
                  style={{ imageRendering: "pixelated" }}
                  onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
                />
              </div>
            )
          )}

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-osrs-gold">
                {monster.name}
                {monster.version && (
                  <span className="text-base font-normal text-parchment-dark ml-2">
                    ({monster.version})
                  </span>
                )}
              </h1>
              <a
                href={wikiPageUrl(monster.name)}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-osrs-gold hover:underline"
              >
                Wiki ↗
              </a>
            </div>
            {/* Meta strip — chips + colour-coded weakness/attribute pills on a
                parchment surface (the pills' tints are tuned for parchment, not
                the dark page background). Gives the boss identity real weight and
                makes the weakness scannable at a glance. */}
            <div className="osrs-panel rounded mt-2 px-3 py-2 flex flex-wrap items-center gap-2">
              <MetaChip label="CB">{monster.combatLevel}</MetaChip>
              <MetaChip label="HP">{monster.hp}</MetaChip>
              <MetaChip label="Size">{monster.size}</MetaChip>
              {monster.weakness && (
                <span className="inline-flex items-center gap-1">
                  <span className="label-eyebrow">weak to</span>
                  <WeaknessBadge
                    element={monster.weakness.element}
                    severity={monster.weakness.severity}
                  />
                </span>
              )}
              {monster.attributes.length > 0 && (
                <span className="flex flex-wrap items-center gap-1">
                  {monster.attributes.map((a) => (
                    <AttributePill key={a} attribute={a} />
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Defence stat table — lets the player immediately see why the
            optimizer recommended a particular combat style. For Ditto, swap in
            the live editor instead so the player drives those stats. */}
        <div className="mt-2">
          {isDitto ? (
            <DittoEditorPanel monster={monster} onChange={setDittoMonster} />
          ) : (
            <>
              {/* On a phone the full stat block is a screen's worth of
                  scrolling before the setup, so fold it away there. With no
                  bank it stays folded all the way up to `lg`: below that the
                  page is one column and the setup has to make the first
                  screen. */}
              <details className={`${statsFoldBelow} group space-y-1`}>
                <summary className="osrs-panel rounded list-none px-3 py-2 text-sm text-osrs-brown cursor-pointer select-none flex items-center justify-between [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="label-eyebrow">Boss stats</span>{" "}
                    <span className="text-osrs-muted">
                      {monster.maxHitText ? "defences & max hit" : "defences"}
                    </span>
                  </span>
                  <svg
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-osrs-muted transition-transform group-open:rotate-90"
                  >
                    <path
                      d="M6 4l4 4-4 4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </summary>
                <BossStatsPanel monster={monster} />
              </details>
              <div className={statsShowFrom}>
                <BossStatsPanel monster={monster} />
              </div>
            </>
          )}
        </div>

        {/* Phase selector — swaps the target's stat block / mechanic state for
            the whole cockpit. Hidden for single-state fights and for Ditto
            (whose stats are hand-edited above instead). */}
        {!isDitto && phaseOptions.length >= 2 && (
          <div className="mt-2">
            <BossPhasePanel
              options={phaseOptionsShown}
              activeId={activePhase?.id ?? ""}
              onChange={(id) => setPhaseSel({ slug, id })}
            />
          </div>
        )}

        {teamScaling && (
          <div className="mt-2">
            <TeamSizePanel
              kind={teamScaling}
              teamSize={teamSize}
              baseHp={phasedMonster.hp}
              scaledHp={monster.hp}
              onChange={chooseTeamSize}
            />
          </div>
        )}
      </header>

      {/* No bank yet: one row up top that opens the paste box (hidden from
          `lg`, where the rail's bank card is on screen). The bank card in the
          setup rail is the last thing on a phone, and the analytics showed
          most visitors never reached the bank step at all. */}
      {noBank && <NoBankBanner />}

      {/* The cockpit: setup rail (inputs) → loadout (the editable answer) →
          results (outcome + upgrade path). Inputs sit beside the outputs they
          drive, and everything recomputes on change — no apply button, no
          drawer. Connection status lives in the app header, said once. */}
      {/* Cockpit: on desktop — setup | loadout | results (3:5:4 columns).
          On mobile — loadout first (what to wear), results second (outcome),
          setup last (configuration). Order utilities rearrange without changing
          the DOM order, which keeps tab-focus logical. */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="order-3 lg:order-1 lg:col-span-3 lg:sticky lg:top-16">
          {/* On a phone the whole rail folds behind one "Your setup" bar: the
              loadout and results above it are the answer, this is the
              configuration. From lg up it renders as the plain column. */}
          <MobileCollapsible
            title="Bank & setup"
            summary={`${budgetModeLabel(mode)}${live.playerName ? ` · ${live.playerName}` : ""}`}
          >
          {/* Player card — identity in one place: who you are (character · GP)
              and the skills the DPS is computed at, tucked behind a disclosure
              since they rarely change (or come live from the plugin). */}
          <div className="space-y-2">
            <BankConnect />
            <CollapsibleSection title="Skills">
              <PlayerStatsPanel
                skills={skills}
                isLive={live.skills != null}
                fromCache={live.fromCache}
                typed={noBank && yourLevels.skills !== undefined}
                onSetLevels={noBank ? openYourLevels : undefined}
              />
            </CollapsibleSection>
          </div>
          <SetupPanel
            mode={mode}
            onModeChange={setMode}
            isWildernessBoss={wilderness}
          >
            <label
              className={`mt-3 flex items-center gap-2 text-sm select-none ${
                monster.isSlayerMonster
                  ? "text-osrs-brown cursor-pointer"
                  : "text-osrs-brown/40 cursor-not-allowed"
              }`}
              title={
                monster.isSlayerMonster
                  ? undefined
                  : `${monster.name} can't be assigned as a Slayer task`
              }
            >
              <input
                type="checkbox"
                checked={effectiveOnTask}
                disabled={!monster.isSlayerMonster}
                onChange={(e) => onToggleTask(e.target.checked)}
                className="h-4 w-4 accent-osrs-gold disabled:opacity-40"
              />
              <span>
                On slayer task{" "}
                <span className={monster.isSlayerMonster ? "text-osrs-brown/60" : ""}>
                  {monster.isSlayerMonster
                    ? "· black mask / slayer helm (i)"
                    : "· not a slayer assignment"}
                </span>
              </span>
            </label>

            {soulreaperEquipped && (
              <label className="mt-3 flex items-center gap-2 text-sm select-none text-osrs-brown cursor-pointer">
                <input
                  type="checkbox"
                  checked={soulreaperMaxStacks}
                  onChange={(e) => setSoulreaperMaxStacks(e.target.checked)}
                  className="h-4 w-4 accent-osrs-gold"
                />
                <span>
                  Soulreaper axe at max stacks{" "}
                  <span className="text-osrs-brown/60">+30% Str level</span>
                </span>
              </label>
            )}

            {(rubyBoltsEquipped || !rubyProcEnabled) && (
              <label className="mt-3 flex items-center gap-2 text-sm select-none text-osrs-brown cursor-pointer">
                <input
                  type="checkbox"
                  checked={rubyProcEnabled}
                  onChange={(e) => onToggleRubyProc(e.target.checked)}
                  className="h-4 w-4 accent-osrs-gold"
                />
                <span>
                  Ruby bolt special{" "}
                  <span className="text-osrs-brown/60">
                    {rubyProcEnabled
                      ? "· the 20%-of-HP proc counts in DPS & rankings"
                      : "· off, so bolts are ranked on raw stats only"}
                  </span>
                </span>
              </label>
            )}

            {(demonbaneSpellActive || markOfDarkness) && (
              <label className="mt-3 flex items-center gap-2 text-sm select-none text-osrs-brown cursor-pointer">
                <input
                  type="checkbox"
                  checked={markOfDarkness}
                  onChange={(e) => setMarkOfDarkness(e.target.checked)}
                  className="h-4 w-4 accent-osrs-gold"
                />
                <span>
                  Mark of Darkness{" "}
                  <span className="text-osrs-brown/60">
                    · demonbane spells +40% acc, +25% dmg (Purging staff doubles)
                  </span>
                </span>
              </label>
            )}

            {dharokFullSetEquipped && (
              <div className="mt-3 space-y-1">
                <label className="block text-sm text-osrs-brown select-none">
                  <span>
                    Dharok&apos;s current HP{" "}
                    <span className="text-osrs-brown/60">
                      {dharokCurrentHp !== undefined ? `${dharokCurrentHp} HP` : "full HP (no bonus)"}
                    </span>
                  </span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={skills.hitpoints ?? 99}
                  step={1}
                  value={dharokCurrentHp ?? (skills.hitpoints ?? 99)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDharokCurrentHp(val >= (skills.hitpoints ?? 99) ? undefined : val);
                  }}
                  className="w-full"
                  aria-label="Dharok's current HP"
                />
              </div>
            )}
          </SetupPanel>

          {mode === "sell-to-fund" && bank !== null && (
            <div>
              <SellSelectionPanel
                items={sellableItems}
                selected={sellSelections}
                recommended={new Set(recommendedSells.sellItemIds)}
                onToggle={toggleSell}
                onSelectAll={() => setSellSelections(new Set(sellableItems.map((i) => i.itemId)))}
                onSelectNone={() => setSellSelections(new Set())}
                onSelectRecommended={() => setSellSelections(new Set(recommendedSells.sellItemIds))}
                mapping={mapping}
              />
            </div>
          )}
          </MobileCollapsible>
        </aside>

        {/* No bank, below `lg`: the setup comes first, then the DPS strip, then
            the budget box (order classes, so nothing is moved in the DOM or
            remounted when a bank loads). From `lg` the budget box is back
            above the loadout, and with a bank nothing is reordered at all. */}
        <section
          className={`order-1 lg:order-2 lg:col-span-5 ${noBank ? "flex flex-col gap-3" : "space-y-3"}`}
        >
          <MobileResultSummary
            bossHp={monster.hp}
            teamSize={effectiveTeam}
            dps={selectedDps}
            loading={loadoutLoading}
            resultsId={RESULTS_ID}
            className={noBank ? "-order-2" : undefined}
          />
          {/* Budget / wallet-GP control sits directly above the gear doll it
              changes — drag the slider and watch the loadout rebuild in place. */}
          <BudgetControl
            mode={mode}
            gp={gp}
            gpIsLive={live.gp != null}
            onGpChange={setGpManual}
            budgetGp={budgetGp}
            onBudgetChange={setBudgetGp}
            className={noBank ? "-order-1 lg:-order-4" : undefined}
          />
          <LoadoutPanel
            id={LOADOUT_ID}
            className={noBank ? "-order-3 scroll-mt-16" : "scroll-mt-16"}
            hideSourceBelowLg={setupBasis !== undefined && activeTab === "best"}
            tabs={loadoutTabs}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            set={selectedSet}
            dps={selectedDps}
            connected={bank !== null || fromScratchMode}
            onTickOwned={noBank && !fromScratchMode ? openOwnedGear : undefined}
            emptyReason={
              !fromScratchMode
                ? "no-weapon"
                : loadoutLoading
                  ? "loading"
                  : !prices
                    ? "prices-failed"
                    : "budget"
            }
            sourceLabel={sourceLabel}
            ownedItemIds={ownedItemIds}
            mapping={mapping}
            onSlotClick={(slot) => setPickerSlot(slot)}
            onSpellClick={() => setSpellPickerOpen(true)}
            onDartClick={() => setDartPickerOpen(true)}
            pickSentence={pickSentence}
            basis={setupBasis}
            phaseNote={phaseNote}
            phaseNoteBusy={phaseNoteBusy}
            phaseNoteBelowGrid={noBank}
            onPhasePick={(id) => {
              // The button says what the Best tab shows on that phase.
              setPhaseSel({ slug, id });
              setActiveTab("best");
            }}
            slotDetails={slotDetails}
            slotAlternatives={alternativesForSlot}
            onAlternativePick={applySlotOverride}
            onEquipSet={equipSetPreset}
            editedSlots={overridesActive ? (Object.keys(overrides) as LoadoutSlotKey[]) : []}
            dartEdited={dartEdited}
            onResetEdits={resetOverrides}
            conflicts={setupConflicts}
            boostName={ownedBoost?.name}
            onWikiExport={
              selectedSet
                ? async () => { await openInWikiCalc(selectedSet, skills, monster, effectiveOnTask, boostResolver(selectedSet.style), prayerIds[selectedSet.style]); }
                : undefined
            }
            shareCode={shareCode}
          />
          {/* No bank, below `lg`: the budget box sits under the setup, so after
              changing it the setup is off screen above. One tap brings it back. */}
          {noBank && fromScratchMode && (
            <button
              type="button"
              className="-order-1 -my-2 min-h-11 self-end px-2 text-sm text-osrs-brown underline decoration-dotted underline-offset-2 hover:text-osrs-gold lg:hidden"
              onClick={backToSetup}
            >
              Back to the setup ↑
            </button>
          )}
          {/* No bank: "What you've got" sits right under the setup it changes.
              With a bank the old untradeables list stays under the results. */}
          {/* No bank: who he is (levels, prayers) sits just above what he owns. */}
          {noBank && fromScratchMode && (
            <YourLevelsPanel
              id={YOUR_LEVELS_ID}
              open={yourLevelsOpen}
              onOpenChange={setYourLevelsOpen}
              levels={yourLevels}
              monsterName={monster.name}
              raidName={raidName}
            />
          )}
          {noBank && fromScratchMode && (
            <OwnedGearPanel
              id={OWNED_GEAR_ID}
              open={ownedGearOpen}
              onOpenChange={setOwnedGearOpen}
              owned={ownedGear}
              mapping={mapping}
              onBackToSetup={backToSetup}
              setup={{
                dps: selectedSet ? selectedDps?.dps : undefined,
                toBuyGp: shownBudgetResult?.totalCostGp,
                loading: loadoutLoading,
                context: [
                  slug,
                  activePhase?.id ?? "",
                  mode,
                  budgetGp,
                  activeTab,
                  effectiveOnTask,
                  selectedPrayerOption.id,
                  overridesActive,
                  Object.values(skills).join("."),
                ].join("|"),
              }}
            />
          )}
        </section>

        <section
          id={RESULTS_ID}
          className="order-2 lg:order-3 lg:col-span-4 space-y-4 scroll-mt-16"
        >
          <ResultsPanel
            bossName={monster.name}
            bossHp={monster.hp}
            teamSize={effectiveTeam}
            oncePerRaid={teamScaling !== null}
            set={selectedSet}
            dps={selectedDps}
            activeBonuses={selectedActiveBonuses}
            demonbaneVulnerability={demonbaneVulnerabilityFor(monster)}
            result={shownBudgetResult}
            edited={overridesActive || appliedStyle !== null}
            mode={mode}
            combatXp={combatXp ? { ...combatXp, onPick: pickAttackStyle } : undefined}
            boltProcFlag={boltProcFlag}
            mapping={mapping}
            prayerLevel={skills.prayer ?? 99}
            prayerPotPriceGp={priceForItem(prices, PRAYER_POTION_4_ID)}
            selectedPrayer={{ name: selectedPrayerOption.name, effect: selectedPrayerOption.effect }}
            prayerDrainEffect={selectedPrayerOption.drainEffect}
            onOpenPrayerPicker={selectedSet ? () => setPrayerPickerOpen(true) : undefined}
            bossSlug={monster.slug}
            priceLookup={(id) => priceForItem(prices, id)}
            excludedUpgrades={excludedUpgrades}
            onToggleUpgradeItem={toggleExcludedUpgrade}
            trip={{ uptime: combatUptime, protectionPrayer: useProtectionPrayer, brewsPerHour }}
            onTripChange={(patch) => {
              if (patch.uptime !== undefined) setCombatUptime(patch.uptime);
              if (patch.protectionPrayer !== undefined) setUseProtectionPrayer(patch.protectionPrayer);
              if (patch.brewsPerHour !== undefined) setBrewsPerHour(patch.brewsPerHour);
            }}
            brewPriceGp={priceForItem(prices, SARADOMIN_BREW_4_ID)}
            loading={loadoutLoading}
          />
          {!noBank && untradeablesPanel}
        </section>
      </div>

      {/* Secondary sections — each is a collapsed disclosure (click to open) so
          the core cockpit owns the first screen. Hybrid armour (multi-style
          switching) and the fight-reference panels (mechanics, spec weapons)
          live here, out of the way until wanted. */}
      <div className="mt-4 space-y-3">
        <HybridPanel
          ownedItemIds={ownedItemIds}
          connected={bank !== null}
          target={monster}
          skills={skills}
          boostResolver={boostResolver}
          onTask={effectiveOnTask}
          soulreaperMaxStacks={soulreaperMaxStacks}
          rubyProcEnabled={rubyProcEnabled}
          markOfDarkness={markOfDarkness}
          requiresMeleeReach2={meleeReach2}
          mapping={mapping}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {mechanicEvaluations.length > 0 && (
            <MechanicsPanel evaluations={mechanicEvaluations} />
          )}
          <SpecWeaponsPanel
            slug={slug}
            mapping={mapping}
            ownedItemIds={ownedItemIds}
            weaponItemId={selectedSet?.slots.weapon?.itemId}
          />
        </div>
      </div>

      {pickerSlot && (
        <ItemPickerModal
          slot={pickerSlot}
          currentItemId={selectedSet?.slots[pickerSlot]?.itemId}
          currentDps={selectedDps?.dps}
          dpsForItem={dpsForSlotItem}
          onSelect={onPickerSelect}
          onClose={() => setPickerSlot(null)}
        />
      )}

      {dartPickerOpen && selectedSet && (
        <ItemPickerModal
          slot="weapon"
          label="Dart"
          clearLabel="Unload darts"
          items={dartsForBlowpipe(selectedSet.slots.weapon?.itemId)}
          currentItemId={selectedSet.internalAmmo?.itemId}
          currentDps={selectedDps?.dps}
          dpsForItem={dpsForDart}
          onSelect={(dart) => {
            setDartOverride(dart);
            setDartPickerOpen(false);
          }}
          onClose={() => setDartPickerOpen(false)}
        />
      )}

      {spellPickerOpen && (
        <SpellPickerModal
          currentSpellName={spellOverride?.name}
          magicLevel={skills.magic}
          targetAttributes={monster.attributes}
          weaponId={selectedSet?.slots.weapon?.itemId}
          wornItemIds={Object.values(selectedSet?.slots ?? {}).flatMap((s) => (s ? [s.itemId] : []))}
          elementalAmulet={selectedSet?.itemBonusFlags.elementalAmulet}
          targetWeakness={monster.weakness}
          onSelect={onSpellSelect}
          onClose={() => setSpellPickerOpen(false)}
        />
      )}

      {prayerPickerOpen && selectedSet && (
        <PrayerPickerModal
          style={selectedSet.style}
          currentPrayerId={prayerIds[selectedSet.style]}
          prayerLevel={skills.prayer ?? 99}
          onSelect={(id) => {
            const style = selectedSet.style;
            setPrayerPicks((prev) => ({ ...prev, [style]: id }));
            setPrayerPickerOpen(false);
          }}
          onClose={() => setPrayerPickerOpen(false)}
        />
      )}

      <footer className="mt-8 text-xs text-parchment-dark">
        DPS numbers are checked against{" "}
        <a
          className="underline hover:text-osrs-gold"
          href="https://tools.runescape.wiki/osrs-dps/"
          target="_blank"
          rel="noreferrer"
        >
          tools.runescape.wiki/osrs-dps
        </a>
        . Stats and item data come from the same source.
      </footer>
    </div>
  );
}
