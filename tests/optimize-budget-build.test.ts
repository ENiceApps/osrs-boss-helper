// Acceptance tests for the bank-free Budget builder (lib/optimize/budget-build.ts).
//
// The priceLookup below only prices a handful of items, so the "affordable
// catalog" the builder sees is exactly those items — deterministic. A bigger
// budget unlocks pricier, stronger gear, so DPS must climb with the budget and
// the built loadout must never cost more than the budget allows.

import { describe, expect, it } from "vitest";
import { MONSTER_BY_SLUG } from "@/data/monsters/catalog";
import { SKILLS_AT_99 } from "@/lib/recommend";
import { bestLoadoutForBudget } from "@/lib/optimize/budget-build";

const VORKATH = MONSTER_BY_SLUG["vorkath"];

// Approximate GE prices — same fixture style as optimize-budget.test.ts.
const PRICES: Record<number, number> = {
  // Endgame ranged kit (DHCB + Salve set)
  27235: 60_000_000, // Masori mask (f)
  27238: 130_000_000, // Masori body (f)
  27241: 90_000_000, // Masori chaps (f)
  22109: 30_000_000, // Ava's assembler
  12018: 14_000_000, // Salve amulet(ei)
  19547: 19_000_000, // Necklace of anguish
  26235: 70_000_000, // Zaryte vambraces
  13237: 4_000_000, // Pegasian boots
  28310: 95_000_000, // Venator ring
  21012: 130_000_000, // Dragon hunter crossbow
  9243: 500, // Diamond bolts (e), each
  22002: 12_000_000, // Dragonfire ward
  // Mid-tier ranged
  11826: 2_000_000, // Armadyl helmet
  11828: 30_000_000, // Armadyl chestplate
  11830: 25_000_000, // Armadyl chainskirt
  6585: 2_000_000, // Amulet of fury
  6737: 60_000, // Berserker ring
  837: 100, // Crossbow (basic)
  877: 30, // Bronze bolts each
  3105: 70_000, // Climbing boots
};

const priceLookup = (id: number) => PRICES[id] ?? null;

function build(gp: number) {
  return bestLoadoutForBudget({
    target: VORKATH,
    skills: SKILLS_AT_99,
    gp,
    priceLookup,
  });
}

describe("optimize/budget-build — bestLoadoutForBudget", () => {
  it("builds a valid from-scratch loadout that fits the budget", () => {
    const result = build(10_000_000);
    expect(result.fromScratch).toBe(true);
    expect(result.currentBest).toBeNull(); // no "before" — built from nothing
    expect(result.upgradedBest).not.toBeNull();
    expect(result.upgradePath).toEqual([]);
    expect(result.shoppingList!.length).toBeGreaterThan(0);
    expect(result.totalCostGp).toBeLessThanOrEqual(10_000_000);
    expect(result.remainingGp).toBe(10_000_000 - result.totalCostGp);
  });

  it("a bigger budget yields a stronger loadout", () => {
    const lo = build(10_000_000);
    const mid = build(100_000_000);
    const hi = build(500_000_000);
    // More budget can only help — DPS is monotonic non-decreasing.
    expect(mid.upgradedBest!.dps.dps).toBeGreaterThanOrEqual(lo.upgradedBest!.dps.dps);
    expect(hi.upgradedBest!.dps.dps).toBeGreaterThanOrEqual(mid.upgradedBest!.dps.dps);
    // And the top budget unlocks the DHCB (130M), a real jump over 10M.
    expect(hi.upgradedBest!.dps.dps).toBeGreaterThan(lo.upgradedBest!.dps.dps);
  });

  it("the loadout never costs more than the budget, at any tier", () => {
    for (const gp of [10_000_000, 100_000_000, 500_000_000, 2_000_000_000]) {
      const result = build(gp);
      expect(result.totalCostGp).toBeLessThanOrEqual(gp);
      const listTotal = result.shoppingList!.reduce((s, i) => s + i.valueGp, 0);
      expect(listTotal).toBeLessThanOrEqual(gp);
    }
  });

  it("ignores the bank entirely — there is no bank parameter", () => {
    // Sanity: the same budget always produces the same build regardless of
    // anything the player owns (the function simply takes no bank).
    const a = build(100_000_000);
    const b = build(100_000_000);
    expect(a.upgradedBest!.dps.dps).toBe(b.upgradedBest!.dps.dps);
    expect(a.totalCostGp).toBe(b.totalCostGp);
  });

  it("zero / empty budget returns an empty-but-valid result", () => {
    const result = build(0);
    expect(result.upgradedBest).toBeNull();
    expect(result.currentBest).toBeNull();
    expect(result.shoppingList).toEqual([]);
    expect(result.fromScratch).toBe(true);
    expect(result.totalCostGp).toBe(0);
  });
});

// A bigger budget must never come out weaker. It used to, on a slayer task
// with an owned Slayer helmet (i): the full-quality builds (the only ones that
// knew the task bonus) stopped fitting once dearer gear entered their pool,
// and the greedy fill left on its own wore a Serpentine helm. The greedy fill
// now also tries every affordable imbued slayer helm in the head slot.
describe("optimize/budget-build: on task, more budget is never worse", () => {
  // Gear the player owns: free (price 0), as the no-bank "What you've got"
  // ticks make it. The fixture account's melee kit.
  const OWNED_MELEE = [
    4151, // Abyssal whip
    11832, // Bandos chestplate
    11834, // Bandos tassets
    6570, // Fire cape
    12954, // Dragon defender
    7462, // Barrows gloves
    6585, // Amulet of fury
  ];
  const SLAYER_HELM_I = 11865;

  // Approximate GE prices for what can be bought on top.
  const MARKET: Record<number, number> = {
    28810: 1_000_000, // Zombie axe
    29796: 29_000_000, // Noxious halberd
    22324: 17_000_000, // Ghrazi rapier
    13263: 8_600_000, // Abyssal bludgeon
    27690: 29_800_000, // Voidwaker
    12931: 2_600_000, // Serpentine helm
    26382: 149_000_000, // Torva full helm
    26384: 140_000_000, // Torva platebody
    26386: 91_000_000, // Torva platelegs
    30750: 68_000_000, // Oathplate helm
    30753: 68_000_000, // Oathplate chest
    30756: 68_000_000, // Oathplate legs
    19553: 15_000_000, // Amulet of torture
    29801: 44_000_000, // Amulet of rancour
    13239: 15_800_000, // Primordial boots
    11840: 137_000, // Dragon boots
    22975: 1_200_000, // Brimstone ring
    6737: 3_300_000, // Berserker ring
    28316: 17_000_000, // Bellator ring
    28307: 96_000_000, // Ultor ring
    20235: 1_000, // Ancient blessing
    11133: 1_900_000, // Regen bracelet
    // A ranged kit, so the style is a real choice.
    21902: 420_000, // Dragon crossbow
    21000: 7_900_000, // Twisted buckler
    21944: 2_800, // Ruby dragon bolts (e)
    2503: 7_200, // Black d'hide body
    2497: 3_200, // Black d'hide chaps
    19547: 14_800_000, // Necklace of anguish
    11826: 8_300_000, // Armadyl helmet
    11828: 32_700_000, // Armadyl chestplate
    11830: 24_500_000, // Armadyl chainskirt
    13237: 32_800_000, // Pegasian boots
  };

  const BUDGETS = [10_000_000, 20_000_000, 41_000_000, 100_000_000];

  function run(slug: string, gp: number, opts: { onTask: boolean; helm: boolean }) {
    const owned = new Set(opts.helm ? [...OWNED_MELEE, SLAYER_HELM_I] : OWNED_MELEE);
    const result = bestLoadoutForBudget({
      target: MONSTER_BY_SLUG[slug],
      skills: SKILLS_AT_99,
      gp,
      priceLookup: (id) => (owned.has(id) ? 0 : (MARKET[id] ?? null)),
      onTask: opts.onTask,
    });
    return { dps: result.upgradedBest!.dps.dps, cost: result.totalCostGp };
  }

  for (const slug of ["vardorvis", "cerberus"]) {
    it(`${slug}: with an owned Slayer helmet (i), DPS never drops as the budget grows`, () => {
      expect(MONSTER_BY_SLUG[slug].isSlayerMonster).toBe(true);
      const row = BUDGETS.map((gp) => run(slug, gp, { onTask: true, helm: true }));
      for (let i = 1; i < row.length; i++) {
        expect(row[i].dps, `${slug} at ${BUDGETS[i]}`).toBeGreaterThanOrEqual(row[i - 1].dps);
      }
      for (let i = 0; i < row.length; i++) expect(row[i].cost).toBeLessThanOrEqual(BUDGETS[i]);
    });
  }

  // Off task, or with no helm owned, the helm branch has nothing to add. These
  // are the numbers the builder gave BEFORE that branch existed, for the same
  // inputs (recorded with the branch removed).
  const BEFORE: Record<string, { dps: number; cost: number }> = {
    "vardorvis/10M/off-task": { dps: 3.611896127569436, cost: 3938000 },
    "vardorvis/10M/no-helm": { dps: 3.611896127569436, cost: 3938000 },
    "vardorvis/20M/off-task": { dps: 3.966748067357824, cost: 19738000 },
    "vardorvis/20M/no-helm": { dps: 3.966748067357824, cost: 19738000 },
    "vardorvis/41M/off-task": { dps: 4.13560430813952, cost: 32938000 },
    "vardorvis/41M/no-helm": { dps: 4.13560430813952, cost: 32938000 },
    "vardorvis/100M/off-task": { dps: 4.848816446504308, cost: 92738000 },
    "vardorvis/100M/no-helm": { dps: 4.848816446504308, cost: 92738000 },
    "cerberus/10M/off-task": { dps: 6.686148503092358, cost: 9533200 },
    "cerberus/10M/no-helm": { dps: 6.6651718291044055, cost: 9533200 },
    "cerberus/20M/off-task": { dps: 6.7332116111686435, cost: 17833200 },
    "cerberus/20M/no-helm": { dps: 6.7332116111686435, cost: 17833200 },
    "cerberus/41M/off-task": { dps: 6.9666564784194165, cost: 35938000 },
    "cerberus/41M/no-helm": { dps: 6.9666564784194165, cost: 35938000 },
    "cerberus/100M/off-task": { dps: 7.233788806006865, cost: 80601000 },
    "cerberus/100M/no-helm": { dps: 7.233788806006865, cost: 80601000 },
  };

  it("off task, or with no helm owned, the result is what it was before", () => {
    for (const slug of ["vardorvis", "cerberus"]) {
      for (const gp of BUDGETS) {
        for (const [label, opts] of [
          ["off-task", { onTask: false, helm: true }],
          ["no-helm", { onTask: true, helm: false }],
        ] as const) {
          const key = `${slug}/${gp / 1_000_000}M/${label}`;
          const got = run(slug, gp, opts);
          expect(got.dps, key).toBeCloseTo(BEFORE[key].dps, 9);
          expect(got.cost, key).toBe(BEFORE[key].cost);
        }
      }
    }
  });
});
