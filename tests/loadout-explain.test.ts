// Slot-explanation tests: the hover-tooltip data must tell the truth.
// Marginal DPS comes from a real engine recompute with the slot emptied, so
// conditional multipliers (Salve, DHCB) must be priced into their slots.

import { describe, expect, it } from "vitest";
import { MONSTER_BY_SLUG } from "@/data/monsters/catalog";
import { SKILLS_AT_99 } from "@/lib/recommend";
import { optimizeForBoss } from "@/lib/optimize/bank";
import {
  explainPhases,
  explainPick,
  explainSlots,
  shortPhaseLabels,
  type PickInput,
} from "@/lib/loadout-explain";
import type { TargetActiveBonuses } from "@/lib/loadout";
import type { LoadoutSet } from "@/types/loadout";
import type { CombatStyle } from "@/types/osrs";

const VORKATH = MONSTER_BY_SLUG["vorkath"];

// DHCB + Salve(ei) ranged kit — same fixture as optimize-bank.test.ts.
const DHCB_SALVE_EI_IDS = [
  27235, // Masori mask (f)
  22109, // Ava's assembler
  12018, // Salve amulet(ei)
  27238, // Masori body (f)
  27241, // Masori chaps (f)
  26235, // Zaryte vambraces
  13237, // Pegasian boots
  28310, // Venator ring
  21012, // Dragon hunter crossbow
  9243, // Diamond bolts (e)
  22002, // Dragonfire ward
];

function bestScenario() {
  const { rankings } = optimizeForBoss({
    bank: DHCB_SALVE_EI_IDS,
    target: VORKATH,
    skills: SKILLS_AT_99,
  });
  expect(rankings.length).toBeGreaterThan(0);
  return rankings[0];
}

describe("loadout-explain — slot tooltips", () => {
  const top = bestScenario();
  const details = explainSlots(
    top.loadout,
    top.dps,
    VORKATH,
    SKILLS_AT_99,
    undefined,
    top.activeBonuses,
  );

  it("explains every filled slot and no empty ones", () => {
    for (const [slot, piece] of Object.entries(top.loadout.slots)) {
      if (piece) {
        expect(details[slot as keyof typeof details]).toBeDefined();
      }
    }
    expect(Object.keys(details).length).toBe(
      Object.values(top.loadout.slots).filter(Boolean).length,
    );
  });

  it("weapon: no marginal DPS, anchors the build, carries the DHCB reason", () => {
    const weapon = details.weapon!;
    expect(weapon.marginalDps).toBeUndefined();
    expect(weapon.reasons).toContain(
      "the rest of the setup is built around this weapon, so use the tabs up top to compare styles",
    );
    expect(weapon.reasons.some((r) => r.includes("dragon"))).toBe(true);
  });

  it("neck: Salve(ei) marginal DPS prices in the ×6/5 undead multiplier", () => {
    const neck = details.neck!;
    expect(neck.reasons.some((r) => r.includes("undead"))).toBe(true);
    // Salve(ei) multiplies BOTH accuracy and damage by 6/5 — emptying the
    // neck slot must cost far more than a plain stat amulet would suggest.
    expect(neck.marginalDps).toBeGreaterThan(0.5);
  });

  it("armor pieces report non-negative marginal DPS and a stat line", () => {
    for (const slot of ["head", "body", "legs", "hands", "feet", "ring"] as const) {
      const d = details[slot];
      if (!d) continue;
      expect(d.marginalDps).toBeGreaterThanOrEqual(0);
      expect(d.bonusLine).toBeTruthy();
    }
  });

  it("bonus line speaks the build's language (ranged acc / ranged str)", () => {
    // Masori body (f): +43 ranged acc, +4 ranged str.
    expect(details.body!.bonusLine).toContain("ranged acc");
    expect(details.body!.bonusLine).toContain("ranged str");
  });

  it("reasons carry no jargon and no em-dash", () => {
    for (const d of Object.values(details)) {
      for (const reason of d.reasons) expect(reason).not.toMatch(JARGON);
    }
  });
});

// Words a player would have to look up, and punctuation that reads as
// machine-written. No pick sentence or tooltip reason may contain them.
const JARGON = /\btick|\broll|—|;/i;

const MAIDEN = MONSTER_BY_SLUG["the-maiden-of-sugadinti"];
const OLM = MONSTER_BY_SLUG["great-olm"];
const CERBERUS = MONSTER_BY_SLUG["cerberus"];
const KURASK = MONSTER_BY_SLUG["kurask"];
const NECHRYAEL = MONSTER_BY_SLUG["nechryael"];

/** The pick sentence only reads the style and the weapon's name off the set. */
function setOf(style: CombatStyle, weaponName?: string): LoadoutSet {
  return {
    style,
    slots: weaponName ? { weapon: { itemId: 1, itemName: weaponName } } : {},
  } as unknown as LoadoutSet;
}

function bonuses(over: Partial<TargetActiveBonuses> = {}): TargetActiveBonuses {
  return {
    conditionalBonuses: {},
    twistedBowEquipped: false,
    fangEquipped: false,
    targetMonsterMagicLevel: 1,
    targetMagicAttackBonus: 0,
    targetIsXerician: false,
    ...over,
  } as TargetActiveBonuses;
}

function pick(over: Partial<PickInput>): string | null {
  return explainPick({
    set: setOf("ranged", "Toxic blowpipe"),
    activeTab: "best",
    topStyle: "ranged",
    topDps: 6.41,
    styleDps: { ranged: 6.41, melee: 6.31 },
    activeBonuses: bonuses(),
    monster: MAIDEN,
    ownership: "owned",
    edited: false,
    ...over,
  });
}

describe("loadout-explain — the pick sentence", () => {
  const seen: string[] = [];
  const say = (over: Partial<PickInput>): string | null => {
    const s = pick(over);
    if (s) seen.push(s);
    return s;
  };

  it("close call: names the other style and both numbers", () => {
    expect(say({})).toBe(
      "Use your Toxic blowpipe here. Melee is about as good (6.31 vs 6.41 dps), so go with whichever you like more.",
    );
  });

  it("the runner-up is never the pick's own style", () => {
    // Ranged's own tab DPS equals the pick; the comparison must be to melee.
    expect(say({ styleDps: { ranged: 6.41, melee: 3, magic: 2 } })).toBe(
      "Use your Toxic blowpipe here. Your best melee setup does about 53% less damage.",
    );
  });

  it("clear win with a known bonus: says why in words, no gap clause", () => {
    expect(
      say({
        set: setOf("ranged", "Dragon hunter crossbow"),
        topDps: 9.2,
        styleDps: { ranged: 9.2, melee: 6.1 },
        activeBonuses: bonuses({ conditionalBonuses: { dragonHunterCrossbow: true } }),
        monster: OLM,
      }),
    ).toBe("Use your Dragon hunter crossbow here. It hits a lot harder on dragons, and Olm is one.");
  });

  it("a long boss name falls back to 'this'", () => {
    expect(
      say({
        set: setOf("melee", "Emberlight"),
        topStyle: "melee",
        topDps: 9,
        styleDps: { melee: 9, ranged: 5 },
        activeBonuses: bonuses({ conditionalBonuses: { demonbane: true } }),
        monster: MAIDEN,
      }),
    ).toBe("Use your Emberlight here. It hits a lot harder on demons, and this is one.");
  });

  it("clear win without a bonus: the gap as a whole percent", () => {
    expect(
      say({
        set: setOf("ranged", "Dragon crossbow"),
        topDps: 6.95,
        styleDps: { ranged: 6.95, melee: 5.9 },
        monster: CERBERUS,
      }),
    ).toBe("Use your Dragon crossbow here. Your best melee setup does about 15% less damage.");
  });

  it("the fang and the Twisted bow get their own plain reason", () => {
    expect(
      say({
        set: setOf("melee", "Osmumten's fang"),
        topStyle: "melee",
        topDps: 8,
        styleDps: { melee: 8, ranged: 6 },
        activeBonuses: bonuses({ fangEquipped: true }),
      }),
    ).toBe("Use your Osmumten's fang here. It gets two chances to hit, so it misses a lot less.");
    expect(
      say({
        set: setOf("ranged", "Twisted bow"),
        topDps: 12,
        styleDps: { ranged: 12, melee: 6 },
        activeBonuses: bonuses({ twistedBowEquipped: true, targetMonsterMagicLevel: 250 }),
      }),
    ).toBe(
      "Use your Twisted bow here. It hits harder the higher a boss's Magic level, and this one's is high.",
    );
  });

  it("a Twisted bow on a low-Magic boss falls back to the comparison", () => {
    expect(
      say({
        set: setOf("ranged", "Twisted bow"),
        topDps: 8,
        styleDps: { ranged: 8, melee: 6 },
        activeBonuses: bonuses({ twistedBowEquipped: true, targetMonsterMagicLevel: 60 }),
      }),
    ).toBe("Use your Twisted bow here. Your best melee setup does about 25% less damage.");
  });

  it("no runner-up: only one style can be built", () => {
    expect(say({ styleDps: { ranged: 6.41 } })).toBe(
      "Use your Toxic blowpipe here. It's the best damage you've got for this boss.",
    );
  });

  it("a style tab that is not the top pick points at the one that is", () => {
    expect(
      say({
        set: setOf("melee", "Abyssal whip"),
        activeTab: "melee",
        styleDps: { ranged: 6.41, melee: 5 },
      }),
    ).toBe("This is your best melee setup. Ranged is the top pick here.");
    expect(say({ set: setOf("melee", "Abyssal whip"), activeTab: "melee" })).toBe(
      "This is your best melee setup. Ranged is the top pick here, but only just.",
    );
  });

  it("the top pick's own style tab reads like the Best tab", () => {
    expect(say({ activeTab: "ranged" })).toBe(pick({}));
  });

  it("an edited loadout says nothing", () => {
    expect(pick({ edited: true })).toBeNull();
  });

  it("no weapon, or a setup that deals nothing, says nothing", () => {
    expect(pick({ set: setOf("melee") })).toBeNull();
    expect(pick({ topDps: 0 })).toBeNull();
  });

  it("a weapon the bank doesn't hold is something to buy, not 'your'", () => {
    expect(say({ ownership: "unowned", styleDps: { ranged: 6.41, melee: 4 } })).toBe(
      "The top pick here is the Toxic blowpipe, which you'd need to buy. Your best melee setup does about 38% less damage.",
    );
    expect(
      say({
        ownership: "unowned",
        set: setOf("melee", "Abyssal whip"),
        topStyle: "melee",
        styleDps: { melee: 6.41 },
      }),
    ).toBe(
      "The top pick here is the Abyssal whip, which you'd need to buy. It's the best damage you can get for this boss.",
    );
  });

  it("no bank: 'the', never 'your'", () => {
    expect(say({ ownership: "no-bank" })).toBe(
      "Use the Toxic blowpipe here. Melee is about as good (6.31 vs 6.41 dps), so go with whichever you like more.",
    );
    expect(say({ ownership: "no-bank", styleDps: { ranged: 6.41, melee: 4 } })).toBe(
      "Use the Toxic blowpipe here. The best melee setup for this budget does about 38% less damage.",
    );
    expect(
      say({
        ownership: "no-bank",
        set: setOf("melee", "Abyssal whip"),
        activeTab: "melee",
        styleDps: { ranged: 6.41, melee: 5 },
      }),
    ).toBe("This is the best melee setup for this budget. Ranged is the top pick here.");
  });

  it("plural and possessive weapon names read right when not owned", () => {
    const claws = { set: setOf("melee", "Burning claws"), topStyle: "melee", styleDps: { melee: 6.41 } } as const;
    expect(say({ ...claws, ownership: "unowned" })).toBe(
      "The top pick here is the Burning claws, which you'd need to buy. It's the best damage you can get for this boss.",
    );
    expect(say({ ...claws, ownership: "no-bank" })).toBe(
      "Use the Burning claws here. It's the best damage you can get for this boss.",
    );
    expect(
      say({ ...claws, set: setOf("melee", "Osmumten's fang"), ownership: "no-bank" }),
    ).toBe("Use Osmumten's fang here. It's the best damage you can get for this boss.");
  });

  it("Salve amulet: about wearing it, not the amulet hitting", () => {
    expect(
      say({
        topDps: 8,
        styleDps: { ranged: 8, melee: 5 },
        activeBonuses: bonuses({ conditionalBonuses: { salveAmuletEi: true } }),
        monster: VORKATH,
      }),
    ).toBe(
      "Use your Toxic blowpipe here. Keep the Salve amulet on too, since it makes you hit a lot harder on undead.",
    );
  });

  it("a monster that is not a boss is never called one, or named as one of a kind", () => {
    // Kurask: leafy, two words. Nechryael: one capitalised word, still not a name.
    expect(
      say({
        set: setOf("melee", "Leaf-bladed battleaxe"),
        topStyle: "melee",
        topDps: 8,
        styleDps: { melee: 8, ranged: 5 },
        activeBonuses: bonuses({ conditionalBonuses: { leafBladedBattleaxe: true } }),
        monster: KURASK,
      }),
    ).toBe("Use your Leaf-bladed battleaxe here. It hits harder on leafy monsters, and this is one.");
    expect(
      say({
        set: setOf("melee", "Emberlight"),
        topStyle: "melee",
        topDps: 9,
        styleDps: { melee: 9, ranged: 5 },
        activeBonuses: bonuses({ conditionalBonuses: { demonbane: true } }),
        monster: NECHRYAEL,
      }),
    ).toBe("Use your Emberlight here. It hits a lot harder on demons, and this is one.");
    expect(say({ styleDps: { ranged: 6.41 }, monster: KURASK })).toBe(
      "Use your Toxic blowpipe here. It's the best damage you've got for this one.",
    );
  });

  it("a real boss with a short name is still named", () => {
    expect(
      say({
        set: setOf("ranged", "Dragon hunter crossbow"),
        topDps: 9,
        styleDps: { ranged: 9, melee: 5 },
        activeBonuses: bonuses({ conditionalBonuses: { dragonHunterCrossbow: true } }),
        monster: VORKATH,
      }),
    ).toBe("Use your Dragon hunter crossbow here. It hits a lot harder on dragons, and Vorkath is one.");
  });

  it("no sentence carries jargon, an em-dash or a semicolon", () => {
    expect(seen.length).toBeGreaterThan(12);
    for (const s of seen) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(/accuracy|!|\+\d/);
    }
  });
});

// ─── The phase note ──────────────────────────────────────────────────────────

const OLM_PHASES = [
  { id: "s:Head (Normal)", label: "Head (Normal)" },
  { id: "s:Left claw (Normal)", label: "Left claw (Normal)" },
  { id: "s:Right claw (Normal)", label: "Right claw (Normal)" },
];

function phases(...names: string[]) {
  return names.map((n) => ({ id: n, label: n }));
}

describe("loadout-explain — the phase note", () => {
  const seenNotes: string[] = [];
  function note(...args: Parameters<typeof explainPhases>) {
    const n = explainPhases(...args);
    if (n) seenNotes.push(n.activeLabel, n.lead, ...n.buttons.map((b) => b.label));
    return n;
  }

  it("one phase per other style: a button each, in phase order", () => {
    const styles = {
      "s:Head (Normal)": "ranged",
      "s:Left claw (Normal)": "melee",
      "s:Right claw (Normal)": "magic",
    } as const;
    expect(note("s:Head (Normal)", OLM_PHASES, styles, true)).toEqual({
      activeLabel: "Head",
      lead: "Your best on the other phases:",
      buttons: [
        { phaseId: "s:Left claw (Normal)", label: "Melee: Left claw" },
        { phaseId: "s:Right claw (Normal)", label: "Magic: Right claw" },
      ],
    });
    // After switching, the note points back at the head.
    expect(note("s:Left claw (Normal)", OLM_PHASES, styles, true)).toEqual({
      activeLabel: "Left claw",
      lead: "Your best on the other phases:",
      buttons: [
        { phaseId: "s:Head (Normal)", label: "Ranged: Head" },
        { phaseId: "s:Right claw (Normal)", label: "Magic: Right claw" },
      ],
    });
  });

  it("no bank: the lead does not say 'your'", () => {
    const n = note(
      "s:Head (Normal)",
      OLM_PHASES,
      { "s:Head (Normal)": "ranged", "s:Left claw (Normal)": "melee", "s:Right claw (Normal)": "melee" },
      false,
    );
    expect(n?.lead).toBe("The best on the other phases:");
    expect(n?.lead).not.toMatch(/your/i);
  });

  it("two phases sharing a style share one button, which names and goes to the first", () => {
    const n = note(
      "Tanzanite",
      phases("Serpentine", "Magma", "Tanzanite"),
      { Serpentine: "magic", Magma: "magic", Tanzanite: "ranged" },
      true,
    );
    expect(n?.buttons).toEqual([{ phaseId: "Serpentine", label: "Magic: Serpentine (+1 more)" }]);
  });

  it("three or more phases sharing a style: the first and a count", () => {
    const n = note(
      "A",
      phases("A", "B", "C", "D", "E"),
      { A: "ranged", B: "melee", C: "melee", D: "melee", E: "melee" },
      true,
    );
    expect(n?.buttons).toEqual([{ phaseId: "B", label: "Melee: B (+3 more)" }]);
  });

  it("phases whose best style is the active one are not named", () => {
    const n = note(
      "Serpentine",
      phases("Serpentine", "Magma", "Tanzanite"),
      { Serpentine: "magic", Magma: "magic", Tanzanite: "ranged" },
      true,
    );
    expect(n?.activeLabel).toBe("Serpentine");
    expect(n?.buttons).toEqual([{ phaseId: "Tanzanite", label: "Ranged: Tanzanite" }]);
  });

  it("never more than two buttons, however many phases", () => {
    const names = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
    const cycle = ["melee", "ranged", "magic"] as const;
    const styles = Object.fromEntries(names.map((n, i) => [n, cycle[i % 3]]));
    for (const active of names) {
      const n = note(active, phases(...names), styles, true);
      expect(n).not.toBeNull();
      expect(n!.buttons.length).toBeLessThanOrEqual(2);
      // Every phase with another style is covered by exactly one button's style.
      const said = n!.buttons.map((b) => b.label.split(": ")[0].toLowerCase()).sort();
      expect(said).toEqual(cycle.filter((s) => s !== styles[active]).sort());
    }
  });

  it("no phase differs: no note", () => {
    expect(
      note("A", phases("A", "B", "C"), { A: "melee", B: "melee", C: "melee" }, true),
    ).toBeNull();
  });

  it("a phase with nothing buildable is left unnamed", () => {
    expect(
      note("A", phases("A", "B", "C"), { A: "melee", B: null, C: "ranged" }, true)?.buttons,
    ).toEqual([{ phaseId: "C", label: "Ranged: C" }]);
    // Nothing else to name: no note at all.
    expect(note("A", phases("A", "B", "C"), { A: "melee", B: null }, true)).toBeNull();
  });

  it("no note when the active phase has no setup, or is not one of the phases", () => {
    expect(note("A", phases("A", "B"), { A: null, B: "ranged" }, true)).toBeNull();
    expect(note("Z", phases("A", "B"), { A: "melee", B: "ranged" }, true)).toBeNull();
  });

  it("shortens names only by a bracketed ending every phase shares", () => {
    expect(shortPhaseLabels(["Head (Normal)", "Left claw (Normal)", "Right claw (Normal)"])).toEqual([
      "Head",
      "Left claw",
      "Right claw",
    ]);
    // Not shared by all: left alone.
    expect(shortPhaseLabels(["Head (Normal)", "Left claw (Enraged)"])).toEqual([
      "Head (Normal)",
      "Left claw (Enraged)",
    ]);
    expect(shortPhaseLabels(["Hard mode, Phase 2", "Entry mode, Phase 2"])).toEqual([
      "Hard mode, Phase 2",
      "Entry mode, Phase 2",
    ]);
    // A name that is nothing but the ending keeps it.
    expect(shortPhaseLabels(["(Normal)", "Head (Normal)"])).toEqual(["(Normal)", "Head (Normal)"]);
    expect(shortPhaseLabels(["Only (Normal)"])).toEqual(["Only (Normal)"]);
  });

  it("no part of a note carries jargon, an em-dash, an arrow, 'wants' or 'needs'", () => {
    expect(seenNotes.length).toBeGreaterThan(12);
    for (const s of seenNotes) {
      expect(s).not.toMatch(JARGON);
      expect(s).not.toMatch(/\bwants?\b|\bneeds?\b|→/i);
    }
  });

  it("a button names one phase only, style first", () => {
    const names = ["Hard mode, Phase 2", "Entry mode, Phase 1", "Entry mode, Phase 2", "Entry mode, Phase 3"];
    const n = note(
      names[0],
      phases(...names),
      { [names[0]]: "ranged", [names[1]]: "melee", [names[2]]: "melee", [names[3]]: "melee" },
      true,
    );
    expect(n?.buttons).toEqual([
      { phaseId: "Entry mode, Phase 1", label: "Melee: Entry mode, Phase 1 (+2 more)" },
    ]);
    for (const label of seenNotes.filter((s) => /^(Melee|Ranged|Magic): /.test(s))) {
      expect(label).not.toMatch(/ and /);
    }
  });
});
