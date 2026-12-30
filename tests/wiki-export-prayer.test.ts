// "Open in Wiki DPS Calc" sends the offensive prayer the page's number is
// computed with, as the wiki calc's Prayer enum values
// (weirdgloop/osrs-dps-calc src/enums/Prayer.ts). It used to send the style's
// best prayer whatever was in use.

import { describe, expect, it } from "vitest";
import { buildWikiPayload } from "@/lib/wiki-export";
import { MONSTER_BY_SLUG } from "@/data/monsters/catalog";
import { DEFAULT_PRAYER_ID, PRAYER_OPTIONS } from "@/data/prayers";
import { SKILLS_AT_99 } from "@/lib/recommend";
import type { ItemBonusFlags, LoadoutSet } from "@/types/loadout";
import type { CombatStyle } from "@/types/osrs";

const NO_FLAGS = {
  slayerHelmImbued: false,
} as unknown as ItemBonusFlags;

function setFor(style: CombatStyle): LoadoutSet {
  return {
    id: "wiki-export-prayer-test",
    name: "Exporter",
    style,
    tier: "end",
    attackType: style === "melee" ? "slash" : style,
    attackStyleChoice: style === "ranged" ? "rapid" : "aggressive",
    slots: { weapon: { itemId: 4151, itemName: "Plain weapon" } },
    totals: { attackBonus: 100, strengthBonus: 100, prayerBonus: 0 },
    attackSpeedTicks: 4,
    weaponCategory: "Slash Sword",
    itemBonusFlags: NO_FLAGS,
  } as LoadoutSet;
}

const TARGET = MONSTER_BY_SLUG["vardorvis"];

function payload(style: CombatStyle, prayerId?: string) {
  return buildWikiPayload(setFor(style), SKILLS_AT_99, TARGET, false, undefined, prayerId);
}
function prayers(style: CombatStyle, prayerId?: string): number[] {
  const p = payload(style, prayerId) as { loadouts: Array<{ prayers: number[] }> };
  return p.loadouts[0].prayers;
}

describe("wiki export: the prayer in use", () => {
  it("the default best prayer leaves the payload exactly as it was", () => {
    for (const style of ["melee", "ranged", "magic"] as const) {
      const before = JSON.stringify(payload(style)); // no prayer passed: the old call
      const now = JSON.stringify(payload(style, DEFAULT_PRAYER_ID[style]));
      expect(now).toBe(before);
    }
    expect(prayers("melee")).toEqual([13]);
    expect(prayers("ranged")).toEqual([14]);
    expect(prayers("magic")).toEqual([15]);
  });

  it("a weaker single prayer sends its own id", () => {
    expect(prayers("magic", "mystic-might")).toEqual([11]);
    expect(prayers("ranged", "eagle-eye")).toEqual([10]);
    expect(prayers("melee", "chivalry")).toEqual([12]);
    expect(prayers("magic", "mystic-lore")).toEqual([7]);
    expect(prayers("ranged", "hawk-eye")).toEqual([6]);
    expect(prayers("ranged", "deadeye")).toEqual([19]);
    expect(prayers("magic", "mystic-vigour")).toEqual([20]);
  });

  it("the two-prayer melee fallbacks send both", () => {
    expect(prayers("melee", "ultimate-incredible")).toEqual([8, 9]);
    expect(prayers("melee", "superhuman-improved")).toEqual([4, 5]);
    expect(prayers("melee", "burst-clarity")).toEqual([0, 1]);
  });

  it("no prayer sends an empty list", () => {
    for (const style of ["melee", "ranged", "magic"] as const) {
      expect(prayers(style, "none")).toEqual([]);
    }
  });

  it("an id it does not know falls back to the best prayer", () => {
    expect(prayers("melee", "not-a-prayer")).toEqual([13]);
  });

  it("every prayer in the catalog is mapped", () => {
    for (const style of ["melee", "ranged", "magic"] as const) {
      for (const p of PRAYER_OPTIONS[style]) {
        const sent = prayers(style, p.id);
        // "none" is the only one that sends nothing. Everything else must not
        // silently come out as the style's best prayer.
        if (p.id === "none") expect(sent).toEqual([]);
        else if (p.id !== DEFAULT_PRAYER_ID[style]) expect(sent, p.id).not.toEqual(prayers(style));
      }
    }
  });

  it("only the prayer changes in the payload", () => {
    const a = payload("magic") as { loadouts: Array<Record<string, unknown>> };
    const b = payload("magic", "mystic-might") as { loadouts: Array<Record<string, unknown>> };
    const strip = (p: typeof a) => JSON.stringify({ ...p, loadouts: p.loadouts.map((l) => ({ ...l, prayers: null })) });
    expect(strip(b)).toBe(strip(a));
  });
});
