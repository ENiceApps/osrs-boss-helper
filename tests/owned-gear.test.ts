// "What you've got" on the no-bank boss page (lib/owned-gear.ts): the pick
// list, owning by name, one-tap sets, the search, the browser store, and the
// rule that owned gear is priced at 0 before anything else is asked.

import { afterEach, describe, expect, it, vi } from "vitest";
import { ITEM_CATALOG } from "@/data/items/catalog";
import { UNCHARGED_PRICE_ID } from "@/data/items/charged-items";
import { COMMON_UNTRADEABLES } from "@/lib/untradeables-common";
import {
  alsoYours,
  BARROWS_SETS,
  clearOwnedGear,
  GEAR_GROUPS,
  getOwnedGear,
  GOD_BOOKS_GROUP,
  iconIdForName,
  idsForNames,
  OWNED_GEAR_KEY,
  parseOwnedGear,
  priceWithOwned,
  reloadOwnedGear,
  searchOwnable,
  serializeOwnedGear,
  setChipLabel,
  setOwnedCount,
  tapCount,
  tickEffectText,
  toggleOwnedName,
  toggleOwnedSet,
  withNameToggled,
  withSetToggled,
} from "@/lib/owned-gear";

const CATALOG_NAMES = new Set(ITEM_CATALOG.map((it) => it.name));
const KARILS = BARROWS_SETS.find((s) => s.id === "karils")!;

describe("owned-gear: the pick list", () => {
  it("every chip name is a real catalog item", () => {
    const names = [...GEAR_GROUPS.flatMap((g) => g.names), ...GOD_BOOKS_GROUP.names];
    expect(names.filter((n) => !CATALOG_NAMES.has(n))).toEqual([]);
    for (const n of names) expect(idsForNames([n]).size).toBeGreaterThan(0);
  });

  it("every set has four real pieces, one per slot", () => {
    for (const set of BARROWS_SETS) {
      expect(set.pieces).toHaveLength(4);
      expect(set.pieces.filter((p) => !CATALOG_NAMES.has(p))).toEqual([]);
      const slots = set.pieces.map((p) => ITEM_CATALOG.find((it) => it.name === p)!.slot);
      expect(new Set(slots).size).toBe(4);
    }
  });

  it("no name is listed twice", () => {
    const names = [
      ...GEAR_GROUPS.flatMap((g) => g.names),
      ...GOD_BOOKS_GROUP.names,
      ...BARROWS_SETS.flatMap((s) => s.pieces),
    ];
    expect(new Set(names).size).toBe(names.length);
  });

  it("groups come in a fixed order: Melee, Range, Mage", () => {
    expect(GEAR_GROUPS.map((g) => g.label)).toEqual(["Melee", "Range", "Mage"]);
  });

  it("carries the fixture account's gear and what the old list led with", () => {
    const listed = new Set([
      ...GEAR_GROUPS.flatMap((g) => g.names),
      ...GOD_BOOKS_GROUP.names,
    ]);
    for (const n of [
      "Abyssal whip", "Osmumten's fang", "Bandos chestplate", "Bandos tassets",
      "Dragon hunter crossbow", "Toxic blowpipe", "Trident of the Swamp", "Amulet of fury",
      "Ava's assembler", "Slayer helmet (i)", "Fire cape", "Barrows gloves", "Dragon defender",
    ]) {
      expect(listed.has(n), n).toBe(true);
    }
    // Rune defender was dropped from the chips on purpose (reachable by search).
    for (const c of COMMON_UNTRADEABLES.filter((c) => c.name !== "Rune defender")) {
      expect(listed.has(c.name), c.name).toBe(true);
    }
    expect(GOD_BOOKS_GROUP.names).toHaveLength(6);
  });
});

describe("owned-gear: owning by name", () => {
  it("frees the plain, working version of a name and not its other copies", () => {
    // Normal, not Broken (20445) or Locked (24223).
    expect(idsForNames(["Fire cape"])).toEqual(new Set([6570]));
    expect(idsForNames(["Dragon defender"])).toEqual(new Set([12954]));
    expect(idsForNames(["Ava's assembler"])).toEqual(new Set([22109]));
    expect(idsForNames(["Fighter torso"])).toEqual(new Set([10551]));
    // The unversioned one, not the Soul Wars or Emir's Arena copy.
    expect(idsForNames(["Slayer helmet (i)"])).toEqual(new Set([11865]));
    expect(idsForNames(["Berserker ring (i)"])).toEqual(new Set([11773]));
    // Charged, not Empty / Uncharged: the charged one is what gets worn.
    expect(idsForNames(["Toxic blowpipe"])).toEqual(new Set([12926]));
    expect(idsForNames(["Trident of the Swamp"])).toEqual(new Set([12899]));
    // Barrows: Undamaged, not a degrade state.
    expect(idsForNames(["Dharok's helm"])).toEqual(new Set([4716]));
    expect(idsForNames(["Abyssal whip"])).toEqual(new Set([4151]));
  });

  it("every chip and set piece frees exactly one id, a plain one", () => {
    const PLAIN = new Set(["", "Normal", "Undamaged", "Charged"]);
    const all = [
      ...GEAR_GROUPS.flatMap((g) => g.names),
      ...GOD_BOOKS_GROUP.names,
      ...BARROWS_SETS.flatMap((s) => s.pieces),
    ];
    for (const name of all) {
      const ids = [...idsForNames([name])];
      expect(ids.length, name).toBe(1);
      expect(PLAIN.has(ITEM_CATALOG.find((it) => it.id === ids[0])!.version), name).toBe(true);
    }
  });

  it("a name with no plain version frees every id it has", () => {
    const PLAIN = new Set(["", "Normal", "Undamaged", "Charged"]);
    const byName = new Map<string, typeof ITEM_CATALOG>();
    for (const it of ITEM_CATALOG) byName.set(it.name, [...(byName.get(it.name) ?? []), it]);
    const noPlain = [...byName.entries()].filter(([, v]) => !v.some((it) => PLAIN.has(it.version)));
    expect(noPlain.length).toBeGreaterThan(0);
    for (const [name, items] of noPlain) {
      expect(idsForNames([name]), name).toEqual(new Set(items.map((it) => it.id)));
    }
  });

  it("skips names the catalog does not know", () => {
    expect(idsForNames(["Not an item", "Abyssal whip"])).toEqual(new Set([4151]));
    expect(idsForNames([]).size).toBe(0);
  });

  it("draws the icon from the plain version", () => {
    expect(iconIdForName("Fire cape")).toBe(6570);
    expect(iconIdForName("Dragon defender")).toBe(12954);
    expect(iconIdForName("Toxic blowpipe")).toBe(12926);
    expect(iconIdForName("Dharok's helm")).toBe(4716);
    expect(iconIdForName("Not an item")).toBeUndefined();
  });
});

describe("owned-gear: sets", () => {
  it("one tap ticks all four pieces, a second unticks them", () => {
    const one = withSetToggled(new Set(), KARILS);
    expect(setOwnedCount(one, KARILS)).toBe(4);
    expect(setChipLabel(one, KARILS)).toBe("Karil's set");
    expect(withSetToggled(one, KARILS).size).toBe(0);
  });

  it("a part-owned set says how many, and a tap completes it", () => {
    const part = new Set(["Karil's coif", "Karil's crossbow", "Abyssal whip"]);
    expect(setChipLabel(part, KARILS)).toBe("Karil's set (2 of 4)");
    const full = withSetToggled(part, KARILS);
    expect(setOwnedCount(full, KARILS)).toBe(4);
    expect(full.has("Abyssal whip")).toBe(true);
    // Unticking the set leaves everything else alone.
    expect([...withSetToggled(full, KARILS)]).toEqual(["Abyssal whip"]);
  });

  it("'Also yours' is search-added items and loose set pieces only", () => {
    const owned = new Set([
      "Abyssal whip", // a chip
      "Book of War", // a chip
      "Dragon claws", // added by search
      "Verac's plateskirt", // loose piece
      ...KARILS.pieces, // a full set: its chip is lit instead
    ]);
    expect(alsoYours(owned)).toEqual(["Dragon claws", "Verac's plateskirt"]);
    expect(alsoYours(new Set())).toEqual([]);
  });

  it("toggling a name adds then removes it", () => {
    const a = withNameToggled(new Set(), "Abyssal whip");
    expect([...a]).toEqual(["Abyssal whip"]);
    expect(withNameToggled(a, "Abyssal whip").size).toBe(0);
  });
});

describe("owned-gear: the count he sees", () => {
  it("counts taps: a full Barrows set is one", () => {
    expect(tapCount(new Set())).toBe(0);
    expect(tapCount(new Set(["Abyssal whip", "Fire cape"]))).toBe(2);
    expect(tapCount(new Set(KARILS.pieces))).toBe(1);
    expect(tapCount(new Set(["Abyssal whip", ...KARILS.pieces]))).toBe(2);
    const two = new Set([...KARILS.pieces, ...BARROWS_SETS[0].pieces, "Dragon claws"]);
    expect(tapCount(two)).toBe(3);
  });

  it("loose pieces of a part-owned set count one each", () => {
    expect(tapCount(new Set(["Verac's plateskirt", "Torag's platelegs"]))).toBe(2);
    expect(tapCount(new Set(KARILS.pieces.slice(0, 3)))).toBe(3);
  });
});

describe("owned-gear: what the last tap did", () => {
  const gp = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${(n / 1_000).toFixed(1)}K`);
  const base = { label: "Dragon defender", off: false, dpsBefore: 3.31, dpsNow: 3.46, costBefore: 5e6, costNow: 4.7e6 };

  it("says the DPS gained or lost, to two places", () => {
    expect(tickEffectText(base, gp)).toBe("Dragon defender: +0.15 dps");
    expect(tickEffectText({ ...base, label: "Fire cape", off: true, dpsBefore: 3.31, dpsNow: 3.3 }, gp)).toBe(
      "Fire cape off: -0.01 dps",
    );
    expect(tickEffectText({ ...base, label: "Karil's set", dpsBefore: 6.77, dpsNow: 8.39 }, gp)).toBe(
      "Karil's set: +1.62 dps",
    );
  });

  it("compares the numbers as shown, so float noise is not a change", () => {
    const t = { ...base, dpsBefore: 3.6118961, dpsNow: 3.6140001, costBefore: 100, costNow: 100 };
    expect(tickEffectText(t, gp)).toBe("Dragon defender: no change on this boss");
  });

  it("same DPS but less to buy says how much", () => {
    const t = { ...base, label: "Fire cape", dpsBefore: 3.61, dpsNow: 3.61, costBefore: 3_967_500, costNow: 3_950_000 };
    expect(tickEffectText(t, gp)).toBe("Fire cape: same dps, 17.5K less to buy");
    expect(tickEffectText({ ...t, off: true, costBefore: 3_950_000, costNow: 3_967_500 }, gp)).toBe(
      "Fire cape off: same dps, the shopping list changed",
    );
  });

  it("nothing moved: no change on this boss", () => {
    const t = { ...base, label: "Abyssal whip", dpsBefore: 3.22, dpsNow: 3.22, costBefore: 9e6, costNow: 9e6 };
    expect(tickEffectText(t, gp)).toBe("Abyssal whip: no change on this boss");
  });
});

describe("owned-gear: search", () => {
  const names = (q: string) => searchOwnable(q).map((r) => r.name);

  it("needs two characters and never returns more than eight rows", () => {
    expect(searchOwnable("")).toEqual([]);
    expect(searchOwnable("w")).toEqual([]);
    expect(searchOwnable("  a  ")).toEqual([]);
    expect(searchOwnable("dr").length).toBe(8);
  });

  it("gives one row per item name", () => {
    for (const q of ["dharok", "fire cape", "defender", "trident", "slayer helm"]) {
      const got = names(q);
      expect(new Set(got).size, q).toBe(got.length);
    }
    // Six catalog ids, one row.
    expect(names("dharok's helm")).toEqual(["Dharok's helm"]);
  });

  it("each row carries an id that has that name", () => {
    for (const r of searchOwnable("bandos")) {
      expect(ITEM_CATALOG.find((it) => it.id === r.itemId)?.name).toBe(r.name);
    }
  });

  it("drops Deadman and unobtainable copies", () => {
    for (const q of ["torva", "deadman", "unobtain", "statius", "vesta"]) {
      for (const n of searchOwnable(q, 500).map((r) => r.name)) {
        expect(/\(deadman\)|unobtainable/i.test(n), n).toBe(false);
      }
    }
  });

  it("puts a word-start match ahead of a match inside a word", () => {
    // "fang" starts a word in "Osmumten's fang" and in "Necklace of fangs".
    const got = names("fang");
    expect(got[0]).toBe("Osmumten's fang");
    // "claw" starts "claws"; anything that only contains it mid-word comes later.
    const claws = names("claw");
    expect(claws).toContain("Dragon claws");
    const firstInside = claws.findIndex((n) => !/(^|[^a-z0-9'])claw/i.test(n));
    const lastPrefix = claws.map((n) => /(^|[^a-z0-9'])claw/i.test(n)).lastIndexOf(true);
    if (firstInside >= 0) expect(firstInside).toBeGreaterThan(lastPrefix);
  });

  it("ranks the stronger item first among equal matches", () => {
    expect(names("whip")[0]).toMatch(/abyssal whip|abyssal tentacle/i);
    expect(names("whip")).toContain("Abyssal whip");
  });

  it("is not fussy about case or spacing", () => {
    expect(names("  ABYSSAL   whip ")).toContain("Abyssal whip");
  });

  // The tester's probes: what a mid-game player types (mostly four letters)
  // and the item he means. It has to be in the eight rows shown. A few generic
  // stems ("drag", "rune") are known misses: he types more of the name.
  const PROBES: Array<[string, string]> = [
    ["whip", "Abyssal whip"],
    ["tass", "Bandos tassets"],
    ["fang", "Osmumten's fang"],
    ["hunt", "Dragon hunter crossbow"],
    ["blow", "Toxic blowpipe"],
    ["swam", "Trident of the Swamp"],
    ["fury", "Amulet of fury"],
    ["vera", "Verac's plateskirt"],
    ["tora", "Torag's platelegs"],
    ["angu", "Necklace of anguish"],
    ["arma", "Armadyl chestplate"],
    ["prim", "Primordial boots"],
    ["tort", "Amulet of torture"],
    ["faer", "Bow of Faerdhinen"],
    ["rapi", "Ghrazi rapier"],
    ["bulw", "Dinh's bulwark"],
    ["occu", "Occult necklace"],
    ["sang", "Sanguinesti staff"],
    ["band", "Bandos godsword"],
    ["gods", "Bandos godsword"],
    ["bers", "Berserker ring"],
    ["arch", "Archers ring"],
    ["blac", "Black d'hide body"],
    ["d'hi", "Black d'hide body"],
    ["neit", "Helm of Neitiznot"],
    ["glor", "Amulet of glory"],
    ["scim", "Dragon scimitar"],
    ["rune", "Rune crossbow"],
    ["msb", "Magic shortbow"],
    ["magi", "Magic shortbow (i)"],
    ["blis", "Blisterwood flail"],
    ["iban", "Iban's staff"],
    ["ahri", "Ahrim's robetop"],
    ["myst", "Mystic robe top"],
    ["karil", "Karil's leathertop"],
    ["drag", "Dragon boots"],
    ["boot", "Dragon boots"],
    ["zamo", "Zamorakian hasta"],
    ["ancient", "Ancient staff"],
  ];

  it("finds what a player types for (at least 32 of the 39 probes)", () => {
    // Guard the probes themselves: each expected name must exist.
    expect(PROBES.filter(([, want]) => !CATALOG_NAMES.has(want)).map(([, w]) => w)).toEqual([]);
    const missed = PROBES.filter(([q, want]) => !names(q).includes(want)).map(([q]) => q);
    expect(PROBES.length).toBe(39);
    expect(PROBES.length - missed.length, `missed: ${missed.join(", ")}`).toBeGreaterThanOrEqual(32);
  });

  it("any item is reachable by typing its whole name", () => {
    for (const want of ["Torva full helm", "Dragon scimitar", "Rune defender", "Abyssal whip"]) {
      expect(names(want)).toContain(want);
    }
  });
});

describe("owned-gear: stored value", () => {
  it("round-trips", () => {
    const raw = serializeOwnedGear(["Abyssal whip", "Fire cape"]);
    expect(JSON.parse(raw)).toEqual({ v: 1, names: ["Abyssal whip", "Fire cape"] });
    expect(parseOwnedGear(raw)).toEqual(["Abyssal whip", "Fire cape"]);
  });

  it("anything unreadable is an empty list", () => {
    for (const raw of [
      null,
      undefined,
      "",
      "not json",
      "{",
      "null",
      "[]",
      '{"v":2,"names":["Abyssal whip"]}',
      '{"v":1}',
      '{"v":1,"names":"Abyssal whip"}',
    ]) {
      expect(parseOwnedGear(raw)).toEqual([]);
    }
  });

  it("keeps only strings and drops repeats", () => {
    expect(parseOwnedGear('{"v":1,"names":["Fire cape",7,null,"","Fire cape","Abyssal whip"]}')).toEqual([
      "Fire cape",
      "Abyssal whip",
    ]);
  });
});

describe("owned-gear: the browser store", () => {
  function fakeStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    reloadOwnedGear();
  });

  it("writes ticks under its own key and reads them back", () => {
    const store = fakeStorage();
    vi.stubGlobal("localStorage", store);
    reloadOwnedGear();
    expect(getOwnedGear().size).toBe(0);

    toggleOwnedName("Abyssal whip");
    toggleOwnedSet(KARILS);
    expect([...store.data.keys()]).toEqual([OWNED_GEAR_KEY]);
    expect(parseOwnedGear(store.data.get(OWNED_GEAR_KEY))).toEqual(["Abyssal whip", ...KARILS.pieces]);

    // A fresh page load (another boss) sees the same ticks.
    reloadOwnedGear();
    expect([...getOwnedGear()]).toEqual(["Abyssal whip", ...KARILS.pieces]);

    clearOwnedGear();
    expect(getOwnedGear().size).toBe(0);
    expect(store.data.has(OWNED_GEAR_KEY)).toBe(false);
  });

  it("corrupt storage falls back to empty", () => {
    vi.stubGlobal("localStorage", fakeStorage({ [OWNED_GEAR_KEY]: "{{nope" }));
    reloadOwnedGear();
    expect(getOwnedGear().size).toBe(0);
  });

  it("storage that throws does not break ticking", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    reloadOwnedGear();
    expect(getOwnedGear().size).toBe(0);
    toggleOwnedName("Fire cape");
    expect([...getOwnedGear()]).toEqual(["Fire cape"]);
    clearOwnedGear();
  });

  it("keeps the same set object between changes (a stable snapshot)", () => {
    vi.stubGlobal("localStorage", fakeStorage());
    reloadOwnedGear();
    toggleOwnedName("Fire cape");
    expect(getOwnedGear()).toBe(getOwnedGear());
  });
});

describe("owned-gear: owned is free before the market is asked", () => {
  // The cockpit's market lookup: charged items are priced at their uncharged
  // GE value. 6.3M is roughly what an uncharged blowpipe goes for.
  const market = (id: number) => {
    const uncharged = UNCHARGED_PRICE_ID.get(id);
    if (uncharged !== undefined) return 6_300_000;
    return id === 4151 ? 1_500_000 : null;
  };

  it("until prices are in nothing is free, so no half setup of ticked gear alone", () => {
    // What the cockpit does while prices load: an empty owned set over a
    // market that knows nothing. Every id is unavailable, as before any ticks.
    const lookup = priceWithOwned(new Set(), () => null);
    for (const id of idsForNames(["Abyssal whip", "Fire cape", "Toxic blowpipe"])) {
      expect(lookup(id)).toBeNull();
    }
  });

  it("an owned charged item costs 0", () => {
    expect(UNCHARGED_PRICE_ID.has(12926)).toBe(true); // Toxic blowpipe (charged)
    expect(UNCHARGED_PRICE_ID.has(12899)).toBe(true); // Trident of the Swamp (charged)
    const lookup = priceWithOwned(idsForNames(["Toxic blowpipe", "Trident of the Swamp"]), market);
    expect(lookup(12926)).toBe(0);
    expect(lookup(12899)).toBe(0);
  });

  it("with nothing owned the market price is untouched", () => {
    const lookup = priceWithOwned(new Set(), market);
    expect(lookup(12926)).toBe(6_300_000);
    expect(lookup(4151)).toBe(1_500_000);
    expect(lookup(6570)).toBeNull(); // Fire cape: can't be bought
  });

  it("an owned untradeable becomes usable, an unowned one stays out", () => {
    const lookup = priceWithOwned(idsForNames(["Fire cape"]), market);
    expect(lookup(6570)).toBe(0);
    expect(lookup(20445)).toBeNull(); // the Broken copy is not what he owns
    expect(lookup(7462)).toBeNull(); // Barrows gloves, not ticked
  });
});
