// Builds a tools.runescape.wiki/osrs-dps shortlink from the current loadout.
// The wiki calc accepts a full JSON state blob POSTed to its shortlink API,
// returning an ID that prefills equipment, skills, and target monster.

import type { PhasedMonster } from "@/lib/phases";
import type { CombatBoost } from "@/lib/dps/boost";
import type { LoadoutSet } from "@/types/loadout";
import type { AttackStyleChoice, CombatStyle, Skills } from "@/types/osrs";

const SHORTLINK_API = "https://tools.runescape.wiki/osrs-dps/shortlink";
const WIKI_CALC_BASE = "https://tools.runescape.wiki/osrs-dps/";
// Keep in sync with IMPORT_VERSION in weirdgloop/osrs-dps-calc/src/types/State.ts
const IMPORT_VERSION = 10;

// Wiki calc Prayer enum values (Prayer.ts in weirdgloop/osrs-dps-calc)
const WIKI_PRAYER_FOR_STYLE: Record<CombatStyle, number> = {
  melee: 13,  // Prayer.PIETY
  ranged: 14, // Prayer.RIGOUR
  magic: 15,  // Prayer.AUGURY
};

// Our prayer ids (data/prayers.ts) as the wiki calc's Prayer enum values, from
// src/enums/Prayer.ts in weirdgloop/osrs-dps-calc (the pinned clone under
// .oracle/wgloop for 0-20, the HEAD clone under .oracle/wgloop-head for ZEAL).
// Our melee entries below Chivalry are two prayers switched on together, so
// they send both. "none" sends an empty list.
const WIKI_PRAYERS_FOR_ID: Record<string, number[]> = {
  none: [],
  // melee
  zeal: [21],                   // Prayer.ZEAL
  piety: [13],                  // Prayer.PIETY
  chivalry: [12],               // Prayer.CHIVALRY
  "ultimate-incredible": [8, 9], // ULTIMATE_STRENGTH + INCREDIBLE_REFLEXES
  "superhuman-improved": [4, 5], // SUPERHUMAN_STRENGTH + IMPROVED_REFLEXES
  "burst-clarity": [0, 1],       // BURST_OF_STRENGTH + CLARITY_OF_THOUGHT
  // ranged
  rigour: [14],                 // Prayer.RIGOUR
  deadeye: [19],                // Prayer.DEADEYE
  "eagle-eye": [10],            // Prayer.EAGLE_EYE
  "hawk-eye": [6],              // Prayer.HAWK_EYE
  "sharp-eye": [2],             // Prayer.SHARP_EYE
  // magic
  augury: [15],                 // Prayer.AUGURY
  "mystic-vigour": [20],        // Prayer.MYSTIC_VIGOUR
  "mystic-might": [11],         // Prayer.MYSTIC_MIGHT
  "mystic-lore": [7],           // Prayer.MYSTIC_LORE
  "mystic-will": [3],           // Prayer.MYSTIC_WILL
};

// Wiki calc Potion enum values (Potion.ts in weirdgloop/osrs-dps-calc).
// Divine variants map to their non-divine counterpart (same boost formula;
// wiki calc has no divine potion entries). null = no equivalent, omit.
const WIKI_POTION_FOR_BOOST: Record<string, number | null> = {
  "divine-super-combat": 14, // Potion.SUPER_COMBAT
  "super-combat":        14, // Potion.SUPER_COMBAT
  "super-strength":      12, // Potion.SUPER_STRENGTH
  "super-attack":        11, // Potion.SUPER_ATTACK
  "combat-potion":       null,
  "divine-ranging":       7, // Potion.RANGING (+4 +10%)
  "ranging-potion":       7, // Potion.RANGING
  "bastion-potion":       7, // Potion.RANGING (closest)
  "saturated-heart":      8, // Potion.SATURATED_HEART
  "imbued-heart":         3, // Potion.IMBUED_HEART
  "divine-magic":         4, // Potion.MAGIC (+4 flat)
  "magic-potion":         4, // Potion.MAGIC
  "battlemage-potion":    4, // Potion.MAGIC (closest)
};

type WikiStance =
  | "Accurate"
  | "Aggressive"
  | "Controlled"
  | "Defensive"
  | "Rapid"
  | "Longrange"
  | "Autocast"
  | "Defensive Autocast";

function toWikiStance(choice: AttackStyleChoice, style: string, weaponCategory?: string): WikiStance {
  // A salamander's Blaze is a plain "Defensive" stance upstream, not autocast.
  if (style === "magic" && weaponCategory !== "Salamander") {
    if (choice === "defensive") return "Defensive Autocast";
    return "Autocast";
  }
  switch (choice) {
    case "accurate":   return "Accurate";
    case "aggressive": return "Aggressive";
    case "controlled": return "Controlled";
    case "defensive":  return "Defensive";
    case "rapid":      return "Rapid";
    case "longrange":  return "Longrange";
    default:           return "Accurate";
  }
}

/** Build the ImportableData payload the wiki calc shortlink API accepts.
 *  Exported for tests only — callers use openInWikiCalc. */
export function buildWikiPayload(
  set: LoadoutSet,
  skills: Skills,
  monster: PhasedMonster,
  onTask: boolean,
  boost: CombatBoost | undefined,
  /**
   * Id of the offensive prayer the page's number is computed with
   * (data/prayers.ts). Left out, or an id this file does not know, sends the
   * style's best prayer as it always did.
   */
  prayerId?: string,
): object {
  const stance = toWikiStance(set.attackStyleChoice, set.style, set.weaponCategory);
  const prayers =
    (prayerId !== undefined ? WIKI_PRAYERS_FOR_ID[prayerId] : undefined) ??
    [WIKI_PRAYER_FOR_STYLE[set.style]];
  const potionVal = boost ? (WIKI_POTION_FOR_BOOST[boost.id] ?? null) : null;
  const potions = potionVal !== null ? [potionVal] : [];

  // A blowpipe's dart lives INSIDE the weapon (set.internalAmmo), not the ammo
  // slot. The wiki calc reads it from the weapon entry's itemVars on import
  // (state.tsx:parseLoadoutsFromImportedData) — without it the calc shows
  // "Unknown dart" and computes no ranged-strength contribution from the dart.
  type WikiEquipmentPiece = {
    id: number;
    itemVars?: { blowpipeDartId: number; blowpipeDartName: string };
  };
  let weaponPiece: WikiEquipmentPiece | null = null;
  if (set.slots.weapon) {
    weaponPiece = { id: set.slots.weapon.itemId };
    if (set.internalAmmo) {
      weaponPiece.itemVars = {
        blowpipeDartId: set.internalAmmo.itemId,
        blowpipeDartName: set.internalAmmo.itemName,
      };
    }
  }

  const equipment: Record<string, WikiEquipmentPiece | null> = {
    head:   set.slots.head   ? { id: set.slots.head.itemId }   : null,
    cape:   set.slots.cape   ? { id: set.slots.cape.itemId }   : null,
    neck:   set.slots.neck   ? { id: set.slots.neck.itemId }   : null,
    ammo:   set.slots.ammo   ? { id: set.slots.ammo.itemId }   : null,
    weapon: weaponPiece,
    body:   set.slots.body   ? { id: set.slots.body.itemId }   : null,
    shield: set.slots.shield ? { id: set.slots.shield.itemId } : null,
    legs:   set.slots.legs   ? { id: set.slots.legs.itemId }   : null,
    hands:  set.slots.hands  ? { id: set.slots.hands.itemId }  : null,
    feet:   set.slots.feet   ? { id: set.slots.feet.itemId }   : null,
    ring:   set.slots.ring   ? { id: set.slots.ring.itemId }   : null,
  };

  const wikiMonster = {
    id: monster.wikiId,
    name: monster.name,
    version: monster.version,
    image: monster.image,
    size: monster.size,
    // speed and style are cosmetic/NPC-only — defaults are fine for a DPS check
    speed: 4,
    style: "crush",
    skills: {
      atk: 0,
      def: monster.defenceLevel,
      hp: monster.hp,
      magic: monster.magicLevel,
      ranged: 0,
      str: 0,
    },
    // The magic attack bonus is a Twisted bow scaling input (max with the
    // Magic level), so it must be the real value, not 0.
    offensive: { atk: 0, magic: monster.magicAttackBonus ?? 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: monster.defenceBonuses.flatArmour ?? 0,
      stab:     monster.defenceBonuses.stab,
      slash:    monster.defenceBonuses.slash,
      crush:    monster.defenceBonuses.crush,
      magic:    monster.defenceBonuses.magic,
      light:    monster.defenceBonuses.rangedLight,
      standard: monster.defenceBonuses.rangedStandard,
      heavy:    monster.defenceBonuses.rangedHeavy,
    },
    attributes: monster.attributes,
    weakness: monster.weakness,
    immunities: { burn: null },
    is_slayer_monster: false,
    inputs: {
      // Mechanic phase (e.g. Tormented Demon "Shielded"/"Unshielded") — the
      // wiki calc reads it as monster.inputs.phase. undefined is dropped by
      // JSON.stringify, leaving the calc on its own default.
      phase: monster.wikiPhase,
      isFromCoxCm: false,
      toaInvocationLevel: 0,
      toaPathLevel: 0,
      partyMaxCombatLevel: 126,
      partySumMiningLevel: 99,
      partyMaxHpLevel: 99,
      partySize: 1,
      monsterCurrentHp: monster.hp,
      defenceReductions: {
        vulnerability: false,
        accursed: false,
        elderMaul: 0,
        dwh: 0,
        arclight: 0,
        emberlight: 0,
        bgs: 0,
        tonalztic: 0,
        seercull: 0,
        ayak: 0,
      },
      prayers: { melee: false, ranged: false, magic: false },
    },
  };

  return {
    serializationVersion: IMPORT_VERSION,
    selectedLoadout: 0,
    loadouts: [
      {
        name: "Boss Helper export",
        style: {
          name: stance,
          type: set.attackType,
          stance,
        },
        skills: {
          atk:      skills.attack,
          str:      skills.strength,
          def:      skills.defence,
          ranged:   skills.ranged,
          magic:    skills.magic,
          hp:       skills.hitpoints,
          prayer:   skills.prayer,
          mining:   1,
          herblore: 99,
        },
        equipment,
        buffs: {
          onSlayerTask: onTask,
          inWilderness: false,
          kandarinDiary: true,
          chargeSpell: false,
          markOfDarknessSpell: false,
          forinthrySurge: false,
          soulreaperStacks: 0,
          potions,
          baAttackerLevel: 0,
          chinchompaDistance: 4,
          usingSunfireRunes: false,
        },
        prayers,
        spell: null,
      },
    ],
    monster: wikiMonster,
  };
}

/**
 * Creates a wiki DPS calculator shortlink for the current loadout and opens it
 * in a new tab. Returns the URL on success; throws on network error.
 */
export async function openInWikiCalc(
  set: LoadoutSet,
  skills: Skills,
  monster: PhasedMonster,
  onTask: boolean,
  boost: CombatBoost | undefined,
  /** The offensive prayer in use for this set (see buildWikiPayload). */
  prayerId?: string,
): Promise<string> {
  // The Combat dummy (wikiId 0) has no wiki page, but "A Corpse" (id 15165)
  // serves the same purpose in the wiki calc: all-zero defence bonuses, used
  // for pure max-hit / DPS sanity checks. Swap it in so the calc opens with a
  // meaningful target instead of nothing.
  const wikiMonster: PhasedMonster =
    monster.wikiId === 0
      ? {
          ...monster,
          wikiId: 15165,
          name: "A corpse",
          version: "",
          image: "A corpse.png",
          size: 1,
          hp: 90,
          defenceLevel: 90,
          magicLevel: 1,
          defenceBonuses: { stab: 0, slash: 0, crush: 0, magic: 0, rangedHeavy: 0, rangedStandard: 0, rangedLight: 0 },
          attributes: [],
          weakness: { element: "fire", severity: 50 },
        }
      : monster;

  const payload = JSON.stringify(buildWikiPayload(set, skills, wikiMonster, onTask, boost, prayerId));
  const res = await fetch(SHORTLINK_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  });

  if (!res.ok) {
    throw new Error(`Shortlink API responded ${res.status}`);
  }

  const json = await res.json() as { data: string };
  const url = `${WIKI_CALC_BASE}?id=${json.data}`;
  window.open(url, "_blank", "noreferrer");
  return url;
}
