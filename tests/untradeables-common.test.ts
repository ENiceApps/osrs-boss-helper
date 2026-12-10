// The no-bank boss page: the "Most people have these" group at the top of the
// untradeables checklist, and the words of the line that says what the setup
// assumes (lib/untradeables-common.ts).

import { describe, expect, it } from "vitest";
import { ITEM_CATALOG } from "@/data/items/catalog";
import {
  COMMON_GROUP_LABEL,
  COMMON_GROUP_SLOT,
  COMMON_UNTRADEABLES,
  leadWithCommon,
  setupBasisParts,
  setupBasisText,
} from "@/lib/untradeables-common";

const opt = (itemId: number, name: string) => ({ itemId, name });

// A melee-shaped list, best first, the way the cockpit hands it over.
const MELEE = [
  {
    slot: "cape",
    items: [opt(21295, "Infernal cape"), opt(6570, "Fire cape"), opt(22114, "Mythical cape")],
  },
  {
    slot: "hands",
    items: [opt(22981, "Ferocious gloves"), opt(7462, "Barrows gloves"), opt(7461, "Dragon gloves")],
  },
  {
    slot: "shield",
    items: [opt(22322, "Avernic defender"), opt(12954, "Dragon defender"), opt(8850, "Rune defender")],
  },
];

describe("leadWithCommon", () => {
  it("puts the common items in one leading group, in the list's own order", () => {
    const groups = leadWithCommon(MELEE, 6);
    expect(groups[0].slot).toBe(COMMON_GROUP_SLOT);
    expect(groups[0].label).toBe(COMMON_GROUP_LABEL);
    expect(groups[0].items.map((i) => i.name)).toEqual([
      "Fire cape",
      "Barrows gloves",
      "Dragon defender",
      "Rune defender",
    ]);
  });

  it("never lists an item twice", () => {
    const groups = leadWithCommon(MELEE, 6);
    const ids = groups.flatMap((g) => g.items.map((i) => i.itemId));
    expect(new Set(ids).size).toBe(ids.length);
    expect(groups.find((g) => g.slot === "cape")!.items.map((i) => i.name)).toEqual([
      "Infernal cape",
      "Mythical cape",
    ]);
  });

  it("takes the common items before the per-slot cut", () => {
    // Seven capes rank above the Fire cape: a plain top-6 cut would lose it.
    const capes = Array.from({ length: 7 }, (_, i) => opt(90_000 + i, `Better cape ${i}`));
    const groups = leadWithCommon([{ slot: "cape", items: [...capes, opt(6570, "Fire cape")] }], 6);
    expect(groups[0].items).toEqual([opt(6570, "Fire cape")]);
    expect(groups[1].items).toHaveLength(6);
    expect(groups[1].items[0].name).toBe("Better cape 0");
  });

  it("adds nothing the caller's filters dropped", () => {
    // A ranged list with no melee capes or defenders in it stays that way.
    const ranged = [{ slot: "hands", items: [opt(7462, "Barrows gloves"), opt(7461, "Dragon gloves")] }];
    const groups = leadWithCommon(ranged, 6);
    expect(groups.flatMap((g) => g.items.map((i) => i.name)).sort()).toEqual([
      "Barrows gloves",
      "Dragon gloves",
    ]);
  });

  it("keeps the id the caller picked, so ticks made earlier still match", () => {
    // The checklist dedupe can land on a variant id (broken / locked).
    const groups = leadWithCommon([{ slot: "cape", items: [opt(21914, "Ava's assembler")] }], 6);
    expect(groups[0].items).toEqual([opt(21914, "Ava's assembler")]);
  });

  it("has no leading group when nothing common is on the list", () => {
    const groups = leadWithCommon([{ slot: "weapon", items: [opt(1, "Some sword")] }], 6);
    expect(groups).toEqual([{ slot: "weapon", items: [opt(1, "Some sword")] }]);
  });

  it("drops a slot whose only options moved to the leading group", () => {
    const groups = leadWithCommon([{ slot: "cape", items: [opt(6570, "Fire cape")] }], 6);
    expect(groups.map((g) => g.slot)).toEqual([COMMON_GROUP_SLOT]);
  });
});

describe("COMMON_UNTRADEABLES", () => {
  it("names real catalog items, by the ids given", () => {
    const nameById = new Map(ITEM_CATALOG.map((i) => [i.id, i.name]));
    for (const c of COMMON_UNTRADEABLES) {
      expect(nameById.get(c.id), `${c.id} ${c.name}`).toBe(c.name);
    }
  });

  it("starts with the Fire cape and Barrows gloves", () => {
    expect(COMMON_UNTRADEABLES.slice(0, 2).map((c) => c.name)).toEqual([
      "Fire cape",
      "Barrows gloves",
    ]);
  });
});

describe("setupBasisParts", () => {
  const sentence = setupBasisText;

  it("budget mode, nothing ticked: invites ticking", () => {
    expect(sentence(setupBasisParts("budget", "10.0M", "Piety"))).toBe(
      "All bought new for 10.0M, with 99 stats and Piety on. Change the budget or the prayer, or tick what you own.",
    );
  });

  it("wilderness risk mode", () => {
    expect(sentence(setupBasisParts("wildy-risk", "10.0M", "Rigour"))).toBe(
      "All bought new under a 10.0M risk cap, with 99 stats and Rigour on. Change the cap or the prayer, or tick what you own.",
    );
  });

  it("budget mode with something ticked", () => {
    expect(sentence(setupBasisParts("budget", "10.0M", "Piety", true))).toBe(
      "Bought new for 10.0M on top of what you ticked, with 99 stats and Piety on. Change the budget, the prayer or what you ticked.",
    );
  });

  it("wilderness risk mode with something ticked", () => {
    expect(sentence(setupBasisParts("wildy-risk", "10.0M", "Piety", true))).toBe(
      "Bought new under a 10.0M risk cap on top of what you ticked, with 99 stats and Piety on. Change the cap, the prayer or what you ticked.",
    );
  });

  it("no prayer selected", () => {
    expect(sentence(setupBasisParts("budget", "40.0M", null))).toBe(
      "All bought new for 40.0M, with 99 stats and no prayer. Change the budget or the prayer, or tick what you own.",
    );
  });

  it("says so when the setup leans on the slayer task, with a way to switch it off", () => {
    const p = setupBasisParts("budget", "10.0M", "Piety", true, true);
    expect(sentence(p)).toBe(
      "Bought new for 10.0M on top of what you ticked, with 99 stats and Piety on, while on a slayer task. Change the budget, the prayer, what you ticked or the task.",
    );
    expect(p.taskLink).toBe("the task");
  });

  it("task wording with nothing ticked (a bought slayer helm cannot happen, but the words hold)", () => {
    expect(sentence(setupBasisParts("budget", "10.0M", "Rigour", false, true))).toBe(
      "All bought new for 10.0M, with 99 stats and Rigour on, while on a slayer task. Change the budget, the prayer, tick what you own or the task.",
    );
  });

  it("no task link unless the bonus is in the setup", () => {
    expect(setupBasisParts("budget", "10.0M", "Piety", true).taskLink).toBeUndefined();
  });

  it("99 stats is a link until he sets his levels, then it says your levels", () => {
    const unset = setupBasisParts("budget", "10.0M", "Piety");
    expect(unset.levelsLink).toBe("99 stats");
    expect(unset.lead).toBe("All bought new for 10.0M, with ");
    const set = setupBasisParts("budget", "10.0M", "Piety", true, false, { levelsSet: true });
    expect(set.levelsLink).toBe("your levels");
    expect(sentence(set)).toBe(
      "Bought new for 10.0M on top of what you ticked, with your levels and Piety on. Change the budget, the prayer or what you ticked.",
    );
  });

  it("names the prayer really in use", () => {
    expect(sentence(setupBasisParts("budget", "10.0M", "Mystic Might", false, false, { levelsSet: true }))).toBe(
      "All bought new for 10.0M, with your levels and Mystic Might on. Change the budget or the prayer, or tick what you own.",
    );
    expect(sentence(setupBasisParts("budget", "10.0M", "Chivalry", false, false, { levelsSet: true }))).toContain(
      "with your levels and Chivalry on.",
    );
  });

  it("a long fallback name is said as the prayer that is missing", () => {
    const p = setupBasisParts("budget", "10.0M", "Ultimate Str + Incredible Reflexes", false, false, {
      levelsSet: true,
      prayerPhrase: "no Piety",
    });
    expect(sentence(p)).toBe(
      "All bought new for 10.0M, with your levels and no Piety. Change the budget or the prayer, or tick what you own.",
    );
  });

  it("off task with a slayer helm ticked: offers to switch the task on", () => {
    const p = setupBasisParts("budget", "10.0M", "Piety", true, false, { offerTask: true });
    expect(sentence(p)).toBe(
      "Bought new for 10.0M on top of what you ticked, with 99 stats and Piety on. Change the budget, the prayer or what you ticked. On a slayer task? Switch it on.",
    );
    expect(p.offerLink).toBe("Switch it on");
    expect(p.taskLink).toBeUndefined();
  });

  it("no offer without the helm, and never together with the on-task wording", () => {
    expect(setupBasisParts("budget", "10.0M", "Piety", true).offerLink).toBeUndefined();
    const onTask = setupBasisParts("budget", "10.0M", "Piety", true, true, { offerTask: true });
    expect(onTask.offerLink).toBeUndefined();
    expect(onTask.taskLink).toBe("the task");
  });

  it("the link to the panel reads as an invitation, then as what he did", () => {
    expect(setupBasisParts("budget", "10.0M", "Piety").ownLink).toBe("tick what you own");
    expect(setupBasisParts("budget", "10.0M", "Piety", true).ownLink).toBe("what you ticked");
  });
});
