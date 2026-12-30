// Per-slot "why was this picked" explanations powering the loadout doll's
// hover tooltips. Pure derivation from pieces that already exist: catalog
// stats for the bonus line, a recompute-with-the-slot-emptied for the
// marginal DPS, and the target-conditional flags for the highlighted reasons.

import { applyOverrides, findCatalogItem } from "@/lib/loadout-edit";
import { computeSetDps } from "@/lib/recommend";
import { applyCombatBoost } from "@/lib/dps/boost";
import { describeBoltProc, resolveBoltProc } from "@/lib/dps/bolts";
import { twistedBowBonusPct, twistedBowMagic } from "@/lib/dps/twisted-bow";
import {
  bulwarkDefence,
  bulwarkStrengthBonus,
  rangedDamageUsesMeleeStrength,
  strengthScalesWithDefence,
} from "@/data/items/special-strength";
import type { TargetActiveBonuses } from "@/lib/loadout";
import { BROAD_AMMO_IDS } from "@/data/items/leaf-bladed";
import type { MonsterCatalogEntry } from "@/data/monsters/catalog";
import { categoryForMonster } from "@/data/monsters/categories";
import {
  demonbaneVulnerabilityFor,
  scaleDemonbanePct,
} from "@/data/monsters/demonbane-vulnerability";
import type { ItemCatalogEntry } from "@/data/items/catalog";
import type { AttackType, LoadoutSet, LoadoutSlotKey } from "@/types/loadout";
import type { CombatStyle, DpsResult, Skills } from "@/types/osrs";

export interface SlotExplanation {
  /** Style-relevant stat contribution, e.g. "+12 ranged acc · +6 ranged str". */
  bonusLine?: string;
  /** DPS lost if this slot were emptied. Undefined for the weapon slot —
      emptying the weapon isn't a meaningful comparison. */
  marginalDps?: number;
  /**
   * GP / sell-to-fund modes only: DPS gained over the bank item this upgrade
   * replaced. When present, the tooltip shows this instead of the empty-slot
   * marginal — the player is comparing the new item to what they already had.
   */
  vsBank?: { dpsDelta: number; vsItemName: string | null };
  /** Target-specific reasons this item earns its slot (conditional bonuses). */
  reasons: string[];
}

const SLOT_KEYS: LoadoutSlotKey[] = [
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

function fmtSigned(n: number): string {
  return n >= 0 ? `+${n}` : String(n);
}

/**
 * The Twisted bow's weapon reason: which target stat it scaled off (the higher
 * of the Magic level and the magic attack bonus), the cap when it bit, and the
 * resulting accuracy / damage change.
 */
export function twistedBowReason(activeBonuses: TargetActiveBonuses): string {
  const level = activeBonuses.targetMonsterMagicLevel;
  const bonus = activeBonuses.targetMagicAttackBonus;
  const t = twistedBowMagic(level, bonus, activeBonuses.targetIsXerician);
  const stat =
    t.source === "magicAttackBonus"
      ? `magic attack bonus (${bonus}, above its Magic level of ${level})`
      : `Magic level (${level})`;
  const cap = t.capped
    ? `, capped at ${t.cap}`
    : activeBonuses.targetIsXerician
      ? `, under the Chambers of Xeric cap of ${t.cap}`
      : "";
  const acc = twistedBowBonusPct(t.magic, "accuracy") - 100;
  const dmg = twistedBowBonusPct(t.magic, "damage") - 100;
  return `scales with the target's ${stat}${cap}: ${fmtSigned(acc)}% accuracy, ${fmtSigned(dmg)}% damage`;
}

function offensiveFor(item: ItemCatalogEntry, attackType: AttackType): number {
  switch (attackType) {
    case "stab": return item.attackStab;
    case "slash": return item.attackSlash;
    case "crush": return item.attackCrush;
    case "magic": return item.attackMagic;
    case "ranged": return item.attackRanged;
  }
}

/** "+85 slash acc · +82 str · +1 prayer" — only the stats this build scores. */
function buildBonusLine(item: ItemCatalogEntry, set: LoadoutSet): string {
  const parts: string[] = [];
  const acc = offensiveFor(item, set.attackType);
  if (acc !== 0) parts.push(`${fmtSigned(acc)} ${set.attackType} acc`);
  switch (set.style) {
    case "melee":
      if (item.str !== 0) parts.push(`${fmtSigned(item.str)} str`);
      // Dinh's bulwark turns defence into strength (every 12 past 800 → +1 str).
      if (strengthScalesWithDefence(set.slots.weapon?.itemId) && bulwarkDefence(item) !== 0) {
        parts.push(`${fmtSigned(bulwarkDefence(item))} defence (bulwark str)`);
      }
      break;
    case "ranged":
      // Eclipse atlatl scales ranged damage off MELEE strength.
      if (rangedDamageUsesMeleeStrength(set.slots.weapon?.itemId)) {
        if (item.str !== 0) parts.push(`${fmtSigned(item.str)} melee str (atlatl)`);
      } else if (item.rangedStr !== 0) {
        parts.push(`${fmtSigned(item.rangedStr)} ranged str`);
      }
      break;
    case "magic":
      // magic_str is tenths of a percent.
      if (item.magicStr !== 0) parts.push(`+${(item.magicStr / 10).toFixed(1)}% magic dmg`);
      break;
  }
  if (item.prayer !== 0) parts.push(`${fmtSigned(item.prayer)} prayer`);
  return parts.length > 0 ? parts.join(" · ") : "no offensive stats for this build";
}

/** Target-conditional reasons, attributed to the slot that grants them. */
function buildReasons(
  slot: LoadoutSlotKey,
  set: LoadoutSet,
  activeBonuses: TargetActiveBonuses | null,
  monster: MonsterCatalogEntry,
): string[] {
  const reasons: string[] = [];
  const cb = activeBonuses?.conditionalBonuses;
  // Demonbane scales per monster (Duke Sucellus 70% of the bonus, Yama 120%, void
  // flares 200%, Ice demon 115%): show the percent the engine actually applies —
  // trunc(base% x vulnerability / 100) — not the weapon's headline number.
  const demonbaneVuln = demonbaneVulnerabilityFor(monster);
  const demonbaneLine = (basePct: number): string =>
    `+${scaleDemonbanePct(basePct, demonbaneVuln)}% accuracy & damage vs this demon`;
  if (slot === "weapon") {
    reasons.push(
      "the rest of the setup is built around this weapon, so use the tabs up top to compare styles",
    );
    const weaponId = set.slots.weapon?.itemId;
    if (set.style === "melee" && strengthScalesWithDefence(weaponId)) {
      let defenceSum = 0;
      for (const ref of Object.values(set.slots)) {
        const it = ref ? findCatalogItem(ref.itemId) : undefined;
        if (it) defenceSum += bulwarkDefence(it);
      }
      reasons.push(
        `+${bulwarkStrengthBonus(weaponId, defenceSum)} str from your ${defenceSum} total defence (stab + slash + crush + ranged)`,
      );
    }
    if (cb?.dragonHunterCrossbow) reasons.push("+30% accuracy / +25% damage vs this dragon");
    if (cb?.dragonHunterLance) reasons.push("+20% accuracy & damage vs this dragon");
    if (cb?.dragonHunterWand) reasons.push("+75% accuracy / +40% damage vs this dragon");
    if (cb?.demonbane) reasons.push(demonbaneLine(70));
    if (cb?.demonbaneSilverlight) reasons.push(demonbaneLine(60));
    if (cb?.demonbaneClaws) reasons.push(demonbaneLine(5));
    if (cb?.demonbaneScorchingBow) reasons.push(demonbaneLine(30));
    if (cb?.leafBladedBattleaxe) reasons.push("+17.5% damage vs this leafy target");
    if (activeBonuses?.twistedBowEquipped) reasons.push(twistedBowReason(activeBonuses));
    if (activeBonuses?.fangEquipped)
      reasons.push("gets two chances to hit, so it misses a lot less");
    if (set.slots.weapon?.itemId === 30634)
      reasons.push("Twinflame: +10% acc/dmg on standard spells, +40% second cast on Bolt/Blast/Wave");
    if (set.slots.weapon?.itemId === 11998 || set.slots.weapon?.itemId === 12000)
      reasons.push("+10% accuracy & damage on standard spells");
  }
  if (slot === "neck") {
    // Magic takes the imbued Salve as a flat +20% / +15% (melee/ranged ×6/5, ×7/6).
    if (cb?.salveAmuletEi) reasons.push("+20% accuracy & damage vs this undead target");
    else if (cb?.salveAmulet)
      reasons.push(`+${set.style === "magic" ? "15" : "16.7"}% accuracy & damage vs this undead target`);
    // Elemental amulet: only when it matches the cast spell's element (the
    // resolver returns 0 for an Amulet of fire under Water Surge, a powered
    // staff, or any non-elemental spell).
    if (activeBonuses?.elementalAmuletMaxHitBonus && set.spellElement && set.spellElement !== "none") {
      reasons.push(
        `+${activeBonuses.elementalAmuletMaxHitBonus} max hit on ${set.spellElement} spells`,
      );
    }
  }
  if (
    slot === "ammo" &&
    monster.attributes.includes("leafy") &&
    BROAD_AMMO_IDS.has(set.slots.ammo?.itemId ?? -1) &&
    !activeBonuses?.leafyImmune
  ) {
    reasons.push("broad ammo, the only ranged ammo that can hurt this leafy target");
  }
  if (slot === "hands" && activeBonuses?.conflictionGauntlets) {
    reasons.push("after a miss, your next cast gets two chances to hit, so it misses a lot less");
  }
  if (slot === "shield") {
    if (activeBonuses?.tomeOfFireEquipped)  reasons.push("+10% fire spell damage");
    if (activeBonuses?.tomeOfWaterEquipped) reasons.push("+20% water spell accuracy, +10% damage");
    if (activeBonuses?.tomeOfEarthEquipped) reasons.push("+10% earth spell damage");
  }
  return reasons;
}

/**
 * Explain every filled slot of a loadout: what the item contributes, what the
 * build loses without it, and any target-specific bonus it carries. The
 * marginal DPS is the honest number — it re-runs the engine with the slot
 * emptied, so conditional multipliers (Salve, set bonuses) are priced in.
 */
export function explainSlots(
  set: LoadoutSet,
  dps: DpsResult,
  monster: MonsterCatalogEntry,
  skills: Skills,
  boost: Parameters<typeof computeSetDps>[3],
  activeBonuses: TargetActiveBonuses | null,
  /** Ruby bolt special assumed to fire (default ON) — mirrors the engine's toggle. */
  rubyProcEnabled = true,
  /** Mark of Darkness active (default OFF) — mirrors the engine's toggle. */
  markOfDarkness = false,
): Partial<Record<LoadoutSlotKey, SlotExplanation>> {
  const out: Partial<Record<LoadoutSlotKey, SlotExplanation>> = {};
  // Enchanted-bolt proc on the ammo slot — same resolution the engine uses.
  const boltProc = set.style === "ranged"
    ? resolveBoltProc({
        ammoItemId: set.slots.ammo?.itemId,
        weaponItemId: set.slots.weapon?.itemId,
        weaponCategory: set.weaponCategory,
        visibleRangedLevel: applyCombatBoost(skills, boost).ranged,
        target: { hp: monster.hp, attributes: monster.attributes, slug: monster.slug },
        rubyProcEnabled,
      })
    : undefined;
  for (const slot of SLOT_KEYS) {
    const piece = set.slots[slot];
    if (!piece) continue;
    const item = findCatalogItem(piece.itemId);
    const explanation: SlotExplanation = {
      bonusLine: item ? buildBonusLine(item, set) : undefined,
      reasons: buildReasons(slot, set, activeBonuses, monster),
    };
    if (slot === "ammo" && boltProc) {
      explanation.reasons.push(describeBoltProc(boltProc));
    }
    if (slot !== "weapon" && dps.dps > 0) {
      const without = applyOverrides(set, { [slot]: null });
      const dpsWithout = computeSetDps(
        without, monster, skills, boost,
        false, false, undefined, undefined, rubyProcEnabled, markOfDarkness,
      );
      explanation.marginalDps = Math.max(0, dps.dps - dpsWithout.dps);
    }
    out[slot] = explanation;
  }
  return out;
}

// ─── The pick sentence ───────────────────────────────────────────────────────
// One plain sentence above the doll: which weapon to use here and why it beat
// the obvious alternative. Words only, built from numbers the page already has.

/** A runner-up style within this share of the pick's DPS counts as a tie. */
export const PICK_CLOSE_RATIO = 0.97;

export interface PickInput {
  /** The loadout on screen (the active tab's, before any manual edits). */
  set: LoadoutSet;
  /** The active loadout tab: the optimizer's overall pick, or one style's best. */
  activeTab: "best" | CombatStyle;
  /** Style and DPS of the overall pick (the Best tab). */
  topStyle: CombatStyle;
  topDps: number;
  /** DPS of each style's best setup. A style that can't be built is absent. */
  styleDps: Partial<Record<CombatStyle, number>>;
  /** Target bonuses firing for `set`. */
  activeBonuses: TargetActiveBonuses | null;
  monster: MonsterCatalogEntry;
  /**
   * "owned": bank loaded and the weapon is in it. "unowned": bank loaded, the
   * weapon is an upgrade to buy. "no-bank": built from a budget, no bank used.
   */
  ownership: "owned" | "unowned" | "no-bank";
  /**
   * The player changed something (gear, attack style, prayer, a toggle) so the
   * result on screen is no longer the tab's number: the sentence no longer
   * describes it.
   */
  edited: boolean;
}

/** Names players shorten in speech. Everything else goes through `spokenBossName`. */
const SPOKEN_BOSS_NAMES: Record<string, string> = {
  "great-olm": "Olm",
};

/**
 * The boss's name when it reads naturally mid-sentence ("Olm", "Vorkath",
 * "K'ril Tsutsaroth"), else null. Only for real bosses: a Slayer monster's
 * name is a kind of creature ("and Nechryael is one" is wrong), and long
 * titles or versioned names don't read. The caller then says "this", which
 * is true of any monster.
 */
function spokenBossName(monster: MonsterCatalogEntry): string | null {
  const short = SPOKEN_BOSS_NAMES[monster.slug];
  if (short) return short;
  if (categoryForMonster(monster.slug) === "npc") return null;
  const name = monster.name.trim();
  if (/[(),\d]/.test(name)) return null;
  const words = name.split(/\s+/);
  if (words.length > 2) return null;
  // Every word capitalised = a proper name. "Abyssal demon" is a kind of monster.
  if (!words.every((w) => /^[A-Z]/.test(w))) return null;
  return name;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * "the Toxic blowpipe", "the Burning claws", "Osmumten's fang". "The" rather
 * than "a"/"an" because it is right for plural names too; a name that opens
 * with its owner takes no article at all.
 */
function withThe(name: string): string {
  return /^\S+(?:'s|s')\s/.test(name) ? name : `the ${name}`;
}

/**
 * Why the weapon wins here, in words a player would use, or null when nothing
 * with a plain phrase is firing (the caller then compares against the next
 * style). Never the tooltip's percent strings.
 */
function pickBonusPhrase(
  activeBonuses: TargetActiveBonuses | null,
  monster: MonsterCatalogEntry,
): string | null {
  if (!activeBonuses) return null;
  const cb = activeBonuses.conditionalBonuses;
  const isOne = `and ${spokenBossName(monster) ?? "this"} is one`;
  if (cb.dragonHunterCrossbow || cb.dragonHunterLance || cb.dragonHunterWand) {
    return `It hits a lot harder on dragons, ${isOne}.`;
  }
  // Burning claws' demon bonus is too small to call "a lot harder".
  if (cb.demonbane || cb.demonbaneSilverlight || cb.demonbaneScorchingBow) {
    return `It hits a lot harder on demons, ${isOne}.`;
  }
  if (cb.leafBladedBattleaxe) {
    return `It hits harder on leafy monsters, ${isOne}.`;
  }
  if (activeBonuses.twistedBowEquipped) {
    const t = twistedBowMagic(
      activeBonuses.targetMonsterMagicLevel,
      activeBonuses.targetMagicAttackBonus,
      activeBonuses.targetIsXerician,
    );
    // Only when the bow is really ahead on both counts: on a low-Magic boss it
    // is behind, and saying "this one's is high" would be wrong.
    if (
      twistedBowBonusPct(t.magic, "accuracy") > 100 &&
      twistedBowBonusPct(t.magic, "damage") > 100
    ) {
      return "It hits harder the higher a boss's Magic level, and this one's is high.";
    }
  }
  if (activeBonuses.fangEquipped) {
    return "It gets two chances to hit, so it misses a lot less.";
  }
  if (cb.salveAmuletEi || cb.salveAmulet) {
    return "Keep the Salve amulet on too, since it makes you hit a lot harder on undead.";
  }
  return null;
}

/**
 * The sentence that leads the loadout column. Null when there is nothing
 * honest to say: an edited loadout, no weapon, or a setup that deals nothing.
 *
 * Runner-up is the best setup of a DIFFERENT style from the one on screen;
 * "close" means it is within 3% of the pick.
 */
export function explainPick(input: PickInput): string | null {
  const { set, activeTab, topStyle, topDps, styleDps, activeBonuses, monster, ownership } = input;
  if (input.edited) return null;
  const weaponName = set.slots.weapon?.itemName;
  if (!weaponName || !(topDps > 0)) return null;

  // A style tab that isn't the overall pick: say so, and point at what is.
  if (activeTab !== "best" && activeTab !== topStyle) {
    const mine = styleDps[activeTab];
    const close = mine !== undefined && mine >= topDps * PICK_CLOSE_RATIO;
    const first =
      ownership === "no-bank"
        ? `This is the best ${activeTab} setup for this budget.`
        : `This is your best ${activeTab} setup.`;
    return `${first} ${capitalise(topStyle)} is the top pick here${close ? ", but only just" : ""}.`;
  }

  const first =
    ownership === "owned"
      ? `Use your ${weaponName} here.`
      : ownership === "unowned"
        ? `The top pick here is ${withThe(weaponName)}, which you'd need to buy.`
        : `Use ${withThe(weaponName)} here.`;

  let runnerUp: { style: CombatStyle; dps: number } | null = null;
  for (const style of ["melee", "ranged", "magic"] as const) {
    const d = styleDps[style];
    if (style === set.style || d === undefined || !(d > 0)) continue;
    if (!runnerUp || d > runnerUp.dps) runnerUp = { style, dps: d };
  }

  if (runnerUp && runnerUp.dps >= topDps * PICK_CLOSE_RATIO) {
    return `${first} ${capitalise(runnerUp.style)} is about as good (${runnerUp.dps.toFixed(2)} vs ${topDps.toFixed(2)} dps), so go with whichever you like more.`;
  }

  const bonus = pickBonusPhrase(activeBonuses, monster);
  if (bonus) return `${first} ${bonus}`;

  if (runnerUp) {
    const pct = Math.round(((topDps - runnerUp.dps) / topDps) * 100);
    const whose = ownership === "no-bank" ? "The" : "Your";
    const where = ownership === "no-bank" ? " for this budget" : "";
    return `${first} ${whose} best ${runnerUp.style} setup${where} does about ${pct}% less damage.`;
  }

  // "this boss" only where it is one. A Kurask is not.
  const target = categoryForMonster(monster.slug) === "npc" ? "this one" : "this boss";
  return ownership === "owned"
    ? `${first} It's the best damage you've got for ${target}.`
    : `${first} It's the best damage you can get for ${target}.`;
}

// ─── The phase note ──────────────────────────────────────────────────────────
// A fight with several phases shows one phase's setup. When another phase's
// best style is a different one, a short note under the pick sentence says
// which phase this setup is for and offers one button per other style.

export interface PhaseNoteButton {
  /** The phase the button switches to (the first one it names). */
  phaseId: string;
  /** "Melee: Left claw", or "Melee: Entry mode, Phase 1 (+3 more)" when
   *  several phases share the style. Only ever one phase name. */
  label: string;
}

export interface PhaseNote {
  /** The active phase's short name, shown in bold: "This setup is for Head." */
  activeLabel: string;
  /** What leads into the buttons. */
  lead: string;
  /** One per other style, in phase-button order. Never more than two. */
  buttons: PhaseNoteButton[];
}

/**
 * The phase button names minus a bracketed ending every one of them shares
 * ("Head (Normal)", "Left claw (Normal)" -> "Head", "Left claw"). Names that
 * share nothing come back as they are.
 */
export function shortPhaseLabels(labels: string[]): string[] {
  if (labels.length < 2) return labels;
  const ending = /^(.*\S) (\([^()]*\))$/.exec(labels[0])?.[2];
  if (!ending) return labels;
  const tail = ` ${ending}`;
  if (!labels.every((l) => l.length > tail.length && l.endsWith(tail))) return labels;
  return labels.map((l) => l.slice(0, -tail.length));
}

/**
 * The note for a multi-phase fight, or null when there is nothing to say: the
 * active phase has no best style, or no other phase's best style differs.
 *
 * `styleByPhase` is the Best tab's style for each phase id, worked out from
 * the same bank, budget, mode and toggles as the setup on screen. A phase with
 * nothing buildable (null or absent) is not named.
 */
export function explainPhases(
  activeId: string,
  options: ReadonlyArray<{ id: string; label: string }>,
  styleByPhase: Readonly<Record<string, CombatStyle | null | undefined>>,
  hasBank: boolean,
): PhaseNote | null {
  const activeIndex = options.findIndex((o) => o.id === activeId);
  if (activeIndex < 0) return null;
  const activeStyle = styleByPhase[activeId];
  if (!activeStyle) return null;

  const labels = shortPhaseLabels(options.map((o) => o.label));
  // Other styles in phase-button order, each with the phases that share it.
  const groups = new Map<CombatStyle, number[]>();
  options.forEach((o, i) => {
    const style = styleByPhase[o.id];
    if (i === activeIndex || !style || style === activeStyle) return;
    const group = groups.get(style);
    if (group) group.push(i);
    else groups.set(style, [i]);
  });
  if (groups.size === 0) return null;

  const buttons: PhaseNoteButton[] = [];
  for (const [style, members] of groups) {
    const more = members.length > 1 ? ` (+${members.length - 1} more)` : "";
    buttons.push({
      phaseId: options[members[0]].id,
      label: `${capitalise(style)}: ${labels[members[0]]}${more}`,
    });
  }

  return {
    activeLabel: labels[activeIndex],
    lead: hasBank ? "Your best on the other phases:" : "The best on the other phases:",
    // Three styles exist, so there are never more than two others.
    buttons: buttons.slice(0, 2),
  };
}
