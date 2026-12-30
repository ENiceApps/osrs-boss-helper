// Bank-free "Budget" mode — build the best loadout purchasable for a fixed GP
// amount, ignoring whatever the player already owns.
//
// This is a DIFFERENT objective from lib/optimize/budget.ts:findUpgrades, which
// starts from the bank and ranks single-item swaps by DPS-per-GP. Here there is
// no bank and no "before" — we want the highest-DPS full loadout whose total
// cost stays within the budget. So 10M, 100M and 1B each produce a genuinely
// different, progressively stronger setup.
//
// Structure mirrors optimizeForBoss (enumerate weapon×style anchors, greedy
// slot fill, conditional force-includes, spell auto-pick, score via
// scoreScenario) but adds budget accounting: every pick must fit the remaining
// GP, and we keep the best-scoring loadout whose total cost ≤ budget.

import { ITEM_CATALOG, type ItemCatalogEntry } from "@/data/items/catalog";
import { rangedDamageUsesMeleeStrength, strengthScalesWithDefence } from "@/data/items/special-strength";
import {
  BONUS_TRIGGER_VARIANTS,
  ELEMENTAL_AMULET_KEYS,
  ownedElementalAmuletIds,
  ownedTriggerIds,
  type ElementalAmuletKind,
} from "@/data/bonus-trigger-items";
import {
  AMMO_FOR_EVERY_STYLE_CATEGORIES,
  checkAmmoCompatWithCategory,
  SELF_AMMO_WEAPON_CATEGORIES,
  AMMO_TYPES,
} from "@/data/ammo-compatibility";
import { INTERNAL_AMMO_WEAPONS } from "@/data/items/internal-ammo-weapons";
import { IMBUED_SLAYER_HELM_IDS } from "@/data/items/slayer-helm";
import { isHalberdWeapon } from "@/data/items/halberd-weapons";
import { GUARDIAN_IDS } from "@/data/monsters/melee-reach";
import { isWildernessBoss } from "@/data/monsters/wilderness";
import { UNCHARGED_PRICE_ID } from "@/data/items/charged-items";
import { BOLT_EFFECT_BY_ITEM_ID, type BoltEffect } from "@/data/items/bolt-procs";
import { boltEffectApplies } from "@/lib/dps/bolts";
import { WEAPON_STYLES } from "@/data/weapon-styles";
import { BROAD_AMMO_IDS, LEAF_BLADED_MELEE_WEAPON_IDS, LEAFY_SPELL_NAME } from "@/data/items/leaf-bladed";
import { weaponCanCastStaffSpell } from "@/data/items/magic-weapon-autocast";
import { SPELLS_BY_NAME } from "@/data/spells/catalog";
import type { MonsterCatalogEntry } from "@/data/monsters/catalog";
import type { LoadoutSlotKey } from "@/types/loadout";
import type { CombatStyle, Skills, SpellElement, WeaponAttackType } from "@/types/osrs";
import {
  amuletCanMatter,
  autoPickSpell,
  bestFiredBroadAmmo,
  combatStyleFor,
  enumerateWeaponStyles,
  itemScore,
  loadoutSlotFor,
  meetsRequirements,
  NON_WEAPON_SLOTS,
  optimizeForBoss,
  type WeaponStyleCandidate,
} from "@/lib/optimize/bank";
import { scoreScenario, type ScoredScenario } from "@/lib/optimize/scenario";
import type { BudgetResult, ItemValue, PriceLookup } from "@/lib/optimize/budget";
import type { BoostResolver } from "@/lib/dps/boost";

const ITEM_BY_ID = new Map<number, ItemCatalogEntry>(
  ITEM_CATALOG.map((it) => [it.id, it]),
);

/** Distinct affordable weapons kept per combat style, to bound scoreScenario calls. */
const WEAPONS_PER_STYLE = 24;

export interface BudgetBuildInput {
  target: MonsterCatalogEntry;
  skills: Skills;
  /** Total GP to spend. The whole loadout must cost ≤ this. */
  gp: number;
  priceLookup: PriceLookup;
  baseSpellMaxHit?: number;
  spellElement?: SpellElement;
  boostResolver?: BoostResolver;
  onTask?: boolean;
  /** Soulreaper axe: assume max 5 stacks (+30% Strength level). */
  soulreaperMaxStacks?: boolean;
  /** Ruby bolt special assumed to fire (default ON). OFF = ruby bolts valued on raw stats only. */
  rubyProcEnabled?: boolean;
  /** Mark of Darkness active (default OFF) — boosts demonbane spells vs demons. */
  markOfDarkness?: boolean;
  /** Target can only be meleed with a 2-tile reach weapon (halberd / Scythe). */
  requiresMeleeReach2?: boolean;
}

const STYLES: CombatStyle[] = ["melee", "ranged", "magic"];

/** Representative attack type for ranking gear within a combat style. */
function attackTypeForStyle(style: CombatStyle): WeaponAttackType {
  return style === "ranged" ? "ranged" : style === "magic" ? "magic" : "slash";
}

/** Best per-style DPS proxy for a weapon across its legal non-defensive styles. */
function bestWeaponScore(w: ItemCatalogEntry, style: CombatStyle): number {
  const opts = WEAPON_STYLES[w.category];
  if (!opts) return 0;
  let best = 0;
  for (const o of opts) {
    if (o.defensive) continue;
    if (combatStyleFor(o.attackType) !== style) continue;
    best = Math.max(best, itemScore(w, o.attackType, style));
  }
  return best;
}

/**
 * Conditional weapons whose multipliers `itemScore` can't see (DHCB/DHL/DH-wand
 * vs dragons, Arclight/Emberlight vs demons, Tbow always). Force them past the
 * top-K cap so a dragon budget always considers the DHCB even though its raw
 * bonuses don't dominate. Returns ids present in the affordable set.
 */
function forcedWeaponIds(affordable: Set<number>, target: MonsterCatalogEntry): number[] {
  const attrs = target.attributes;
  const out: number[] = [];
  if (attrs.includes("dragon")) {
    out.push(...ownedTriggerIds(affordable, "DRAGON_HUNTER_CROSSBOW"));
    out.push(...ownedTriggerIds(affordable, "DRAGON_HUNTER_LANCE"));
    out.push(...ownedTriggerIds(affordable, "DRAGON_HUNTER_WAND"));
  }
  if (attrs.includes("demon")) {
    out.push(...ownedTriggerIds(affordable, "ARCLIGHT"));
    out.push(...ownedTriggerIds(affordable, "EMBERLIGHT"));
    out.push(...ownedTriggerIds(affordable, "SILVERLIGHT"));
    out.push(...ownedTriggerIds(affordable, "BURNING_CLAWS"));
    out.push(...ownedTriggerIds(affordable, "SCORCHING_BOW"));
    out.push(...ownedTriggerIds(affordable, "PURGING_STAFF"));
  }
  if (attrs.includes("golem")) {
    out.push(...ownedTriggerIds(affordable, "BARRONITE_MACE"));
    out.push(...ownedTriggerIds(affordable, "GRANITE_HAMMER"));
  }
  if (attrs.includes("leafy")) {
    // Turoth/Kurask: every other weapon deals 0, so the top-K cap must not drop
    // the leaf-bladed weapons or the Slayer's staves that cast Magic Dart.
    const staff = SPELLS_BY_NAME.get(LEAFY_SPELL_NAME)?.name;
    for (const id of affordable) {
      if (LEAF_BLADED_MELEE_WEAPON_IDS.has(id)) out.push(id);
      else if (staff && weaponCanCastStaffSpell(id, staff)) out.push(id);
    }
  }
  out.push(...ownedTriggerIds(affordable, "TWISTED_BOW")); // scales with target magic
  // Wilderness weapons: big ×3/2 vs NPCs in the Wilderness the proxy can't see.
  if (isWildernessBoss(target.slug)) out.push(...ownedTriggerIds(affordable, "WILDERNESS_WEAPON"));
  return out;
}

/**
 * Non-weapon conditional items whose bonus the per-slot scorer can't see:
 * Salve variants (undead) in the neck slot, elemental tomes (magic) in the
 * shield slot, elemental amulets (magic, +2 max hit on their element) in the
 * neck slot. Returns ids present in the affordable set.
 */
function forcedNonWeaponIds(affordable: Set<number>, target: MonsterCatalogEntry): number[] {
  const attrs = target.attributes;
  const out: number[] = [];
  if (attrs.includes("undead")) {
    out.push(...ownedTriggerIds(affordable, "SALVE_AMULET_EI"));
    out.push(...ownedTriggerIds(affordable, "SALVE_AMULET_E"));
    out.push(...ownedTriggerIds(affordable, "SALVE_AMULET_I"));
    out.push(...ownedTriggerIds(affordable, "SALVE_AMULET"));
  }
  out.push(...ownedTriggerIds(affordable, "TOME_OF_FIRE_CHARGED"));
  out.push(...ownedTriggerIds(affordable, "TOME_OF_WATER_CHARGED"));
  out.push(...ownedTriggerIds(affordable, "TOME_OF_EARTH_CHARGED"));
  out.push(...ownedElementalAmuletIds(affordable));
  return out;
}

/** Elemental-amulet item id -> which elements it boosts. */
const AMULET_KIND_BY_ID = new Map<number, ElementalAmuletKind>(
  ELEMENTAL_AMULET_KEYS.flatMap(([key, kind]) =>
    BONUS_TRIGGER_VARIANTS[key].map((id): [number, ElementalAmuletKind] => [id, kind]),
  ),
);

const TOME_IDS = new Set<number>([
  ...BONUS_TRIGGER_VARIANTS.TOME_OF_FIRE_CHARGED,
  ...BONUS_TRIGGER_VARIANTS.TOME_OF_WATER_CHARGED,
  ...BONUS_TRIGGER_VARIANTS.TOME_OF_EARTH_CHARGED,
]);

/** Sum the GE price of a list of item ids (+ any internal ammo). */
function totalCost(ids: number[], internalAmmoId: number | undefined, priceLookup: PriceLookup): number {
  let t = 0;
  for (const id of ids) {
    const p = priceLookup(id);
    if (p !== null) t += p;
  }
  if (internalAmmoId !== undefined) {
    const p = priceLookup(internalAmmoId);
    if (p !== null) t += p;
  }
  return t;
}

/**
 * Budget-constrained greedy slot fill for one (weapon, style) anchor.
 *
 * Picks at most one item per non-weapon slot to maximise total DPS proxy within
 * the remaining budget. Uses a refundable efficiency greedy: each round applies
 * the (slot, item) with the best score-gain per extra GP that fits the budget,
 * treating the slot's current pick as refundable so swaps never waste GP. This
 * converges toward the best affordable single-choice-per-slot combination.
 */
function budgetGreedyFill(
  ws: WeaponStyleCandidate,
  bySlot: Map<LoadoutSlotKey, ItemCatalogEntry[]>,
  budget: number,
  priceLookup: PriceLookup,
): { ids: number[]; internalAmmoId?: number } {
  const priceOf = (it: ItemCatalogEntry) => priceLookup(it.id) ?? Infinity;
  const meleeStrForRanged = rangedDamageUsesMeleeStrength(ws.weapon.id);
  const strFromDefence = strengthScalesWithDefence(ws.weapon.id);
  const score = (it: ItemCatalogEntry) =>
    itemScore(it, ws.attackType, ws.combatStyle, meleeStrForRanged, strFromDefence);
  const ids: number[] = [ws.weapon.id];
  let remaining = budget;

  // Blowpipe internal dart — best affordable dart by ranged strength, capped
  // at the blowpipe's dart tier (Hunter's Guild pipes can't load every dart).
  let internalAmmoId: number | undefined;
  const internalSpec = INTERNAL_AMMO_WEAPONS.get(ws.weapon.id);
  if (internalSpec) {
    const darts = (bySlot.get("weapon") ?? [])
      .filter((i) => {
        const ammo = AMMO_TYPES[i.name];
        return ammo?.class === "dart" && ammo.tier <= internalSpec.maxDartTier && priceOf(i) <= remaining;
      })
      .sort((a, b) => b.rangedStr - a.rangedStr);
    if (darts[0]) {
      internalAmmoId = darts[0].id;
      remaining -= priceOf(darts[0]);
    }
  }

  const chosen: Partial<Record<LoadoutSlotKey, ItemCatalogEntry>> = {};
  const slotCands = new Map<LoadoutSlotKey, ItemCatalogEntry[]>();

  for (const slot of NON_WEAPON_SLOTS) {
    if (slot === "shield" && ws.weapon.isTwoHanded) continue;
    // A salamander burns its own tar on every style (0 damage without it), so
    // buy that tar first whatever the style — mirrors bank.ts.
    if (slot === "ammo" && AMMO_FOR_EVERY_STYLE_CATEGORIES.has(ws.weapon.category)) {
      const tar = (bySlot.get("ammo") ?? []).find(
        (a) =>
          checkAmmoCompatWithCategory(ws.weapon.name, ws.weapon.category, a.name).ok &&
          priceOf(a) <= remaining,
      );
      if (tar) {
        chosen.ammo = tar;
        remaining -= priceOf(tar);
      }
      continue;
    }
    // Free prayer-ammo slot: melee/magic weapons and self-ammo ranged weapons
    // don't fire a separate projectile, so fill the ammo slot with the best
    // affordable prayer item (blessing) at zero DPS cost — mirrors bank.ts.
    if (slot === "ammo" && (SELF_AMMO_WEAPON_CATEGORIES.has(ws.weapon.category) || ws.combatStyle !== "ranged")) {
      const prayerPool = (bySlot.get("ammo") ?? []).filter((a) => a.prayer > 0 && priceOf(a) <= remaining);
      if (prayerPool.length > 0) {
        const bestPrayer = prayerPool.reduce((b, a) => (a.prayer > b.prayer ? a : b));
        chosen.ammo = bestPrayer;
        remaining -= priceOf(bestPrayer);
      }
      continue;
    }
    let pool = bySlot.get(slot) ?? [];
    if (slot === "ammo") {
      pool = pool.filter((a) => checkAmmoCompatWithCategory(ws.weapon.name, ws.weapon.category, a.name).ok);
    }
    // Only DPS-relevant items are worth spending GP on (positive str/offence).
    pool = pool.filter((it) => score(it) > 0);
    if (pool.length > 0) slotCands.set(slot, pool);
  }

  // Refundable efficiency greedy. Strictly increases total score each round, so
  // it terminates; an Infinity efficiency (cheaper-or-equal upgrade) is taken first.
  for (;;) {
    let bestSlot: LoadoutSlotKey | null = null;
    let bestItem: ItemCatalogEntry | null = null;
    let bestEff = 0;
    let bestGain = 0;
    for (const [slot, pool] of slotCands) {
      const cur = chosen[slot];
      const curPrice = cur ? priceOf(cur) : 0;
      const curScore = cur ? score(cur) : 0;
      const budgetForSlot = remaining + curPrice; // current pick is refundable
      for (const cand of pool) {
        const p = priceOf(cand);
        if (p > budgetForSlot) continue;
        const gain = score(cand) - curScore;
        if (gain <= 0) continue;
        const incCost = p - curPrice;
        const eff = incCost > 0 ? gain / incCost : Infinity;
        if (eff > bestEff || (eff === bestEff && gain > bestGain)) {
          bestEff = eff;
          bestGain = gain;
          bestSlot = slot;
          bestItem = cand;
        }
      }
    }
    if (!bestSlot || !bestItem) break;
    const prevPrice = chosen[bestSlot] ? priceOf(chosen[bestSlot]!) : 0;
    remaining = remaining + prevPrice - priceOf(bestItem);
    chosen[bestSlot] = bestItem;
  }

  for (const it of Object.values(chosen)) {
    if (it) ids.push(it.id);
  }
  return { ids, internalAmmoId };
}

const EMPTY_RESULT = (gp: number): BudgetResult => ({
  currentBest: null,
  upgradedBest: null,
  upgradePath: [],
  totalCostGp: 0,
  totalDpsDelta: 0,
  sellList: [],
  remainingGp: gp,
  shoppingList: [],
  fromScratch: true,
});

/**
 * Build the best loadout purchasable for `gp`, ignoring the bank entirely.
 * Returns a BudgetResult-shaped object: `upgradedBest` is the built loadout,
 * `shoppingList` is every item to buy, and `currentBest` is null (no "before").
 */
export function bestLoadoutForBudget(input: BudgetBuildInput): BudgetResult {
  if (input.gp <= 0) return EMPTY_RESULT(input.gp);
  const priceOf = (it: ItemCatalogEntry) => input.priceLookup(it.id) ?? Infinity;

  // Affordable, equippable, tradeable catalog — the purchasable universe.
  const affordable = ITEM_CATALOG.filter(
    (it) => meetsRequirements(it, input.skills) && priceOf(it) <= input.gp,
  );
  if (affordable.length === 0) return EMPTY_RESULT(input.gp);

  const bySlot = new Map<LoadoutSlotKey, ItemCatalogEntry[]>();
  for (const it of affordable) {
    const slot = loadoutSlotFor(it);
    const list = bySlot.get(slot) ?? [];
    list.push(it);
    bySlot.set(slot, list);
  }
  const weapons = bySlot.get("weapon") ?? [];
  if (weapons.length === 0) return EMPTY_RESULT(input.gp);

  // Bound the anchor count: keep the top-K affordable weapons per combat style,
  // then always add applicable conditional weapons past the cap.
  const affordableIds = new Set(affordable.map((i) => i.id));
  const keptWeaponIds = new Set<number>();
  for (const style of STYLES) {
    const styleWeapons = weapons
      .filter((w) => bestWeaponScore(w, style) > 0)
      .sort((a, b) => bestWeaponScore(b, style) - bestWeaponScore(a, style));
    for (const w of styleWeapons.slice(0, WEAPONS_PER_STYLE)) keptWeaponIds.add(w.id);
  }
  for (const id of forcedWeaponIds(affordableIds, input.target)) keptWeaponIds.add(id);
  // Always consider affordable charged weapons (powered staves, tridents, the
  // blowpipe, BoFA, wilderness weapons). Their powered-staff / fast-hit damage
  // is invisible to the itemScore proxy, so the top-K cap would otherwise drop
  // them — yet they're frequent budget BIS once priced at the uncharged value.
  for (const w of weapons) {
    if (UNCHARGED_PRICE_ID.has(w.id)) keptWeaponIds.add(w.id);
  }
  // CoX Guardians: only a pickaxe in melee damages them, and a pickaxe's raw
  // bonuses never make the top-K cap, so keep every affordable one.
  if (GUARDIAN_IDS.has(input.target.wikiId)) {
    for (const w of weapons) if (w.category === "Pickaxe") keptWeaponIds.add(w.id);
  }

  let anchors = enumerateWeaponStyles(weapons.filter((w) => keptWeaponIds.has(w.id)));
  // Reach gate: drop melee anchors that aren't a 2-tile weapon (halberd / Scythe)
  // so a halberd-only boss never gets a normal-melee budget build.
  if (input.requiresMeleeReach2) {
    anchors = anchors.filter(
      (a) => a.combatStyle !== "melee" || isHalberdWeapon(a.weapon.id),
    );
  }

  type Cand = { ids: number[]; internalAmmoId?: number; ws: WeaponStyleCandidate };
  const cands: Cand[] = [];
  for (const anchor of anchors) {
    const wp = priceOf(anchor.weapon);
    if (wp > input.gp) continue;
    const build = budgetGreedyFill(anchor, bySlot, input.gp - wp, input.priceLookup);
    cands.push({ ids: build.ids, internalAmmoId: build.internalAmmoId, ws: anchor });
  }

  // Non-weapon force variants (Salve neck on undead, elemental tome shield on
  // magic, elemental amulet neck on magic). Swap the forced item into its slot
  // when it still fits the budget; scoreScenario then prices the conditional
  // multiplier honestly.
  const addForcedVariants = (
    fids: number[],
    snapshot: Cand[],
    skip: (fid: number, c: Cand) => boolean,
  ): void => {
    for (const fid of fids) {
      const fitem = ITEM_BY_ID.get(fid);
      if (!fitem) continue;
      const fslot = loadoutSlotFor(fitem);
      const fprice = priceOf(fitem);
      for (const c of snapshot) {
        if (skip(fid, c)) continue;
        if (fslot === "shield" && c.ws.weapon.isTwoHanded) continue;
        const curCost = totalCost(c.ids, c.internalAmmoId, input.priceLookup);
        const displacedId = c.ids.find((id) => {
          const it = ITEM_BY_ID.get(id);
          return it !== undefined && loadoutSlotFor(it) === fslot;
        });
        const displacedPrice = displacedId !== undefined ? (input.priceLookup(displacedId) ?? 0) : 0;
        if (curCost - displacedPrice + fprice > input.gp) continue;
        const ids = c.ids.filter((id) => {
          const it = ITEM_BY_ID.get(id);
          return !it || loadoutSlotFor(it) !== fslot;
        });
        ids.push(fid);
        cands.push({ ids, internalAmmoId: c.internalAmmoId, ws: c.ws });
      }
    }
  };
  const forcedNW = forcedNonWeaponIds(affordableIds, input.target);
  const forcedAmulets = forcedNW.filter((id) => AMULET_KIND_BY_ID.has(id));
  const forcedOther = forcedNW.filter((id) => !AMULET_KIND_BY_ID.has(id));
  if (forcedOther.length > 0) {
    addForcedVariants(forcedOther, [...cands], (fid, c) =>
      TOME_IDS.has(fid) && c.ws.combatStyle !== "magic",
    );
  }
  // Amulets branch over a snapshot taken AFTER the tome / Salve variants so a
  // tome + amulet pairing is reachable; gated to magic builds that can cast the
  // amulet's element (never a powered staff — see amuletCanMatter).
  if (forcedAmulets.length > 0) {
    addForcedVariants(forcedAmulets, [...cands], (fid, c) =>
      !amuletCanMatter(c.ws, AMULET_KIND_BY_ID.get(fid)!, input.skills.magic),
    );
  }

  // On task, also try every affordable imbued slayer helm in the head slot. The
  // greedy fill ranks heads by raw stats and can't see the task bonus, so on
  // its own it never wears one; without this a bigger budget could come out
  // weaker once the full-quality builds below stop fitting it.
  if (input.onTask) {
    const helmIds = (bySlot.get("head") ?? [])
      .filter((h) => IMBUED_SLAYER_HELM_IDS.has(h.id))
      .map((h) => h.id);
    if (helmIds.length > 0) addForcedVariants(helmIds, [...cands], () => false);
  }

  // Enchanted-bolt branches for crossbow candidates. The greedy ammo pick ranks
  // by raw ranged strength and so misses proc bolts (Diamond/Ruby/etc.), whose
  // value scoreScenario prices. Branch once per applicable proc effect that fits
  // the budget — this is what lets a constrained Vorkath build pick DHCB +
  // Diamond bolts (e) rather than a plain high-strength bolt.
  const boltBranches: Cand[] = [];
  for (const c of cands) {
    if (c.ws.weapon.category !== "Crossbow" || c.ws.combatStyle !== "ranged") continue;
    const procBolts = (bySlot.get("ammo") ?? []).filter((a) => {
      const effect = BOLT_EFFECT_BY_ITEM_ID.get(a.id);
      if (!effect) return false;
      if (!boltEffectApplies(effect, input.target.attributes)) return false;
      return checkAmmoCompatWithCategory(c.ws.weapon.name, c.ws.weapon.category, a.name).ok;
    });
    if (procBolts.length === 0) continue;
    const bestPerEffect = new Map<BoltEffect, ItemCatalogEntry>();
    for (const bolt of procBolts) {
      const effect = BOLT_EFFECT_BY_ITEM_ID.get(bolt.id)!;
      const cur = bestPerEffect.get(effect);
      if (!cur || bolt.rangedStr > cur.rangedStr) bestPerEffect.set(effect, bolt);
    }
    const baseCost = totalCost(c.ids, c.internalAmmoId, input.priceLookup);
    const curAmmoId = c.ids.find((id) => {
      const it = ITEM_BY_ID.get(id);
      return it !== undefined && loadoutSlotFor(it) === "ammo";
    });
    const curAmmoPrice = curAmmoId !== undefined ? (input.priceLookup(curAmmoId) ?? 0) : 0;
    for (const bolt of bestPerEffect.values()) {
      if (baseCost - curAmmoPrice + (input.priceLookup(bolt.id) ?? 0) > input.gp) continue;
      const withoutAmmo = c.ids.filter((id) => {
        const it = ITEM_BY_ID.get(id);
        return !it || loadoutSlotFor(it) !== "ammo";
      });
      boltBranches.push({ ids: [...withoutAmmo, bolt.id], internalAmmoId: c.internalAmmoId, ws: c.ws });
    }
  }
  cands.push(...boltBranches);

  // Broad-ammo branches vs a LEAFY target (Turoth/Kurask): broad arrows/bolts
  // are the only ranged damage it takes, but the greedy ammo pick ranks raw
  // ranged strength. Mirrors optimizeForBoss's Step 2d-ii, within the budget.
  if (input.target.attributes.includes("leafy")) {
    const ammoPool = bySlot.get("ammo") ?? [];
    const broadBranches: Cand[] = [];
    for (const c of cands) {
      if (c.ws.combatStyle !== "ranged") continue;
      const broad = bestFiredBroadAmmo(c.ws.weapon, ammoPool);
      if (!broad) continue;
      const withoutAmmo = c.ids.filter((id) => {
        const it = ITEM_BY_ID.get(id);
        return !it || loadoutSlotFor(it) !== "ammo";
      });
      const ids = [...withoutAmmo, broad.id];
      if (totalCost(ids, c.internalAmmoId, input.priceLookup) > input.gp) continue;
      broadBranches.push({ ids, internalAmmoId: c.internalAmmoId, ws: c.ws });
    }
    cands.push(...broadBranches);
  }

  const scoredCands: { scored: Extract<ScoredScenario, { valid: true }>; cost: number }[] = [];

  // Source B: the budget-greedy candidates (constraint-aware; the only source
  // when no full-quality build fits the budget).
  for (const c of cands) {
    const spell = autoPickSpell(
      c.ws.weapon,
      c.ids,
      c.ws.combatStyle,
      input.skills.magic,
      input.target,
      input.baseSpellMaxHit,
      input.spellElement,
      input.onTask ?? false,
    );
    const scored = scoreScenario({
      itemIds: c.ids,
      internalAmmoId: c.internalAmmoId,
      target: input.target,
      skills: input.skills,
      attackStyle: { attackType: c.ws.attackType, choice: c.ws.choice },
      baseSpellMaxHit: spell.baseSpellMaxHit,
      spellElement: spell.spellElement,
      autoSpellName: spell.autoSpellName,
      boostResolver: input.boostResolver,
      onTask: input.onTask,
      soulreaperMaxStacks: input.soulreaperMaxStacks,
      rubyProcEnabled: input.rubyProcEnabled,
      markOfDarkness: input.markOfDarkness,
    });
    if (!scored.valid || scored.dps.dps <= 0) continue;
    const cost = totalCost(c.ids, c.internalAmmoId, input.priceLookup);
    if (cost > input.gp) continue; // safety — greedy already respects the budget
    scoredCands.push({ scored, cost });
  }

  // Source A: full-quality builds from optimizeForBoss over a trimmed affordable
  // pseudo-bank. optimizeForBoss has the bolt-proc / force-include / spell-pick
  // branches the per-slot proxy lacks, so whenever one of its builds fits the
  // budget it dominates — recovering the true BIS at generous budgets (e.g. the
  // DHCB + Diamond bolts (e) Vorkath setup). It ignores the sum-budget, so we
  // keep only the rankings that actually fit.
  const pseudoBank = new Set<number>(keptWeaponIds);
  const PER_SLOT = 12;
  for (const slot of NON_WEAPON_SLOTS) {
    const pool = bySlot.get(slot) ?? [];
    for (const style of STYLES) {
      const at = attackTypeForStyle(style);
      const ranked = [...pool].sort((a, b) => itemScore(b, at, style) - itemScore(a, at, style));
      for (const it of ranked.slice(0, PER_SLOT)) pseudoBank.add(it.id);
    }
    // A kept Dinh's bulwark wants tank gear (defence → strength), which the
    // plain melee ranking above never reaches.
    if ([...keptWeaponIds].some(strengthScalesWithDefence)) {
      const ranked = [...pool].sort(
        (a, b) => itemScore(b, "crush", "melee", false, true) - itemScore(a, "crush", "melee", false, true),
      );
      for (const it of ranked.slice(0, PER_SLOT)) pseudoBank.add(it.id);
    }
  }
  for (const id of forcedNonWeaponIds(affordableIds, input.target)) pseudoBank.add(id);
  const keptTarWeapons = weapons.filter(
    (w) => keptWeaponIds.has(w.id) && AMMO_FOR_EVERY_STYLE_CATEGORIES.has(w.category),
  );
  for (const a of bySlot.get("ammo") ?? []) {
    if (BOLT_EFFECT_BY_ITEM_ID.has(a.id)) pseudoBank.add(a.id);
    // Broad ammo rarely survives the per-slot top-K, but vs a leafy target it's
    // the only ranged option that deals damage (optimizeForBoss branches on it).
    if (BROAD_AMMO_IDS.has(a.id) && input.target.attributes.includes("leafy")) pseudoBank.add(a.id);
    // A kept salamander's tar: weak raw ranged strength drops it from the
    // top-K, but the salamander deals nothing on any style without it.
    if (keptTarWeapons.some((w) => checkAmmoCompatWithCategory(w.name, w.category, a.name).ok)) {
      pseudoBank.add(a.id);
    }
  }
  // On task, make sure any affordable imbued slayer helm reaches optimizeForBoss
  // so its on-task force-include branch can weigh the helm against head-slot
  // armor-set pieces — the helm's raw stats rarely survive the per-slot top-K.
  if (input.onTask) {
    for (const h of bySlot.get("head") ?? []) {
      if (IMBUED_SLAYER_HELM_IDS.has(h.id)) pseudoBank.add(h.id);
    }
  }

  const aRankings = optimizeForBoss({
    bank: pseudoBank,
    target: input.target,
    skills: input.skills,
    topN: 50,
    boostResolver: input.boostResolver,
    onTask: input.onTask,
    soulreaperMaxStacks: input.soulreaperMaxStacks,
    rubyProcEnabled: input.rubyProcEnabled,
    markOfDarkness: input.markOfDarkness,
    requiresMeleeReach2: input.requiresMeleeReach2,
    baseSpellMaxHit: input.baseSpellMaxHit,
    spellElement: input.spellElement,
  }).rankings;
  for (const r of aRankings) {
    if (r.dps.dps <= 0) continue;
    const ids = Object.values(r.loadout.slots).map((s) => s.itemId);
    const cost = totalCost(ids, r.loadout.internalAmmo?.itemId, input.priceLookup);
    if (cost > input.gp) continue;
    scoredCands.push({ scored: r, cost });
  }

  let best: { scored: Extract<ScoredScenario, { valid: true }>; cost: number } | null = null;
  for (const sc of scoredCands) {
    if (!best || sc.scored.dps.dps > best.scored.dps.dps) best = sc;
  }
  if (!best) return EMPTY_RESULT(input.gp);

  // Shopping list = every purchased slot item (+ internal ammo), priciest first.
  const shoppingList: ItemValue[] = [];
  for (const s of Object.values(best.scored.loadout.slots)) {
    const p = input.priceLookup(s.itemId);
    if (p === null) continue;
    shoppingList.push({ itemId: s.itemId, name: s.itemName, valueGp: p });
  }
  const ia = best.scored.loadout.internalAmmo;
  if (ia) {
    const p = input.priceLookup(ia.itemId);
    if (p !== null) shoppingList.push({ itemId: ia.itemId, name: ia.itemName, valueGp: p });
  }
  shoppingList.sort((a, b) => b.valueGp - a.valueGp);

  // Per-style best from the same scored candidate pool — no extra optimizer runs.
  const bestPerStyle = new Map<CombatStyle, { scored: Extract<ScoredScenario, { valid: true }>; cost: number }>();
  for (const sc of scoredCands) {
    const style = sc.scored.loadout.style as CombatStyle;
    const cur = bestPerStyle.get(style);
    if (!cur || sc.scored.dps.dps > cur.scored.dps.dps) bestPerStyle.set(style, sc);
  }
  const byStyle: Partial<Record<CombatStyle, import("@/lib/optimize/budget").BudgetResult>> = {};
  for (const [style, sc] of bestPerStyle) {
    const styleShoppingList: ItemValue[] = [];
    for (const s of Object.values(sc.scored.loadout.slots)) {
      const p = input.priceLookup(s.itemId);
      if (p === null) continue;
      styleShoppingList.push({ itemId: s.itemId, name: s.itemName, valueGp: p });
    }
    const sia = sc.scored.loadout.internalAmmo;
    if (sia) {
      const p = input.priceLookup(sia.itemId);
      if (p !== null) styleShoppingList.push({ itemId: sia.itemId, name: sia.itemName, valueGp: p });
    }
    styleShoppingList.sort((a, b) => b.valueGp - a.valueGp);
    byStyle[style] = {
      currentBest: null,
      upgradedBest: sc.scored,
      upgradePath: [],
      totalCostGp: sc.cost,
      totalDpsDelta: 0,
      sellList: [],
      remainingGp: input.gp - sc.cost,
      shoppingList: styleShoppingList,
      fromScratch: true,
    };
  }

  return {
    currentBest: null,
    upgradedBest: best.scored,
    upgradePath: [],
    totalCostGp: best.cost,
    totalDpsDelta: 0,
    sellList: [],
    remainingGp: input.gp - best.cost,
    shoppingList,
    fromScratch: true,
    byStyle,
  };
}
