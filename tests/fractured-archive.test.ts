// The Fractured Archive (Raids 4, 2026-10-20): the hand-authored bosses and
// rewards (data/monsters/supplemental.ts, data/items/supplemental.ts) reach
// the generated catalogs and the data tables that gate them — categories,
// ammo rules, bolt procs, the powered-staff formula, the Zeal prayer, and the
// Nex crush-defence nerf shipped in the same update.

import { describe, expect, it } from "vitest";
import { MONSTER_BY_SLUG } from "@/data/monsters/catalog";
import { categoryForMonster, HEADLINE_BOSS_SLUGS } from "@/data/monsters/categories";
import { ITEM_CATALOG } from "@/data/items/catalog";
import { checkAmmoCompat, checkAmmoCompatWithCategory } from "@/data/ammo-compatibility";
import { BOLT_EFFECT_BY_ITEM_ID } from "@/data/items/bolt-procs";
import { UNCHARGED_PRICE_ID } from "@/data/items/charged-items";
import { POWERED_STAFF_FORMULA } from "@/data/items/powered-staff-spells";
import { PRAYER_OPTIONS, prayerById } from "@/data/prayers";
import { demonbaneVulnerabilityFor, scaleDemonbanePct } from "@/data/monsters/demonbane-vulnerability";
import { SPEC_WEAPONS } from "@/data/spec-weapons";
import { npcHitRules, type AttackContext } from "@/data/monsters/hit-rules";

const TFA_SLUGS = [
  "archive-guardian",
  "ezekiel",
  "bork",
  "the-smorks",
  "moia",
  "dreadnoth-the-jellied",
  "xarth",
  "dagonhai-elder",
  "dagonhai-monk",
  "ocellus",
];

const itemsNamed = (name: string) => ITEM_CATALOG.filter((it) => it.name === name);

describe("The Fractured Archive bosses", () => {
  it("every boss is in the catalog under the TFA category", () => {
    for (const slug of TFA_SLUGS) {
      expect(MONSTER_BY_SLUG[slug], slug).toBeDefined();
      expect(categoryForMonster(slug)).toBe("tfa");
    }
  });

  it("Ocellus opens on Phase 1 and offers Phases 2, 3 and 4 as stat phases", () => {
    const ocellus = MONSTER_BY_SLUG["ocellus"];
    expect(ocellus.version).toBe("Phase 1");
    expect(ocellus.hp).toBe(2500);
    expect(ocellus.attributes).toContain("demon");
    expect(ocellus.phases?.map((p) => p.version)).toEqual([
      "Phase 1", "Phase 2", "Phase 3", "Phase 3 Untethered", "Phase 4",
    ]);
    // Wiki (Defence Reduction section) / wiki calc #1020: his magic and ranged
    // defence bonuses drop to +100 while airborne and in his enrage, and his
    // Defence resets to 166 in the final quadrant.
    const [, , phase3, untethered, phase4] = ocellus.phases ?? [];
    expect(phase3.defenceBonuses.rangedLight).toBe(250);
    expect(phase3.defenceBonuses.magic).toBe(200);
    for (const p of [untethered, phase4]) {
      expect(p.defenceBonuses.rangedLight).toBe(100);
      expect(p.defenceBonuses.rangedStandard).toBe(100);
      expect(p.defenceBonuses.rangedHeavy).toBe(100);
      expect(p.defenceBonuses.magic).toBe(100);
      expect(p.defenceBonuses.stab).toBe(150);
      expect(p.attributes).toContain("demon");
    }
    expect(untethered.defenceLevel).toBe(250);
    expect(phase4.defenceLevel).toBe(166);
    // Phase 2 (the Blade) got its stat block on the wiki on 2026-10-26: 1000
    // HP, 250 Defence, no Demon tag, its own defence bonuses.
    const phase2 = ocellus.phases?.[1];
    expect(phase2?.hp).toBe(1000);
    expect(phase2?.defenceLevel).toBe(250);
    expect(phase2?.attributes).not.toContain("demon");
    expect(phase2?.defenceBonuses.slash).toBe(120);
    expect(phase2?.defenceBonuses.rangedStandard).toBe(110);
    expect(ocellus.phases?.[2].hp).toBe(5250);
    // Wiki correction 2026-10-21: Phase 3 combat level 1197 → 1601.
    expect(ocellus.phases?.[2].combatLevel).toBe(1601);
    expect(HEADLINE_BOSS_SLUGS.has("ocellus")).toBe(true);
  });

  it("Bork starts with 8 flat armour and loses it when stunned", () => {
    const bork = MONSTER_BY_SLUG["bork"];
    expect(bork.version).toBe("Base");
    // Wiki 2026-10-26: "8-14 (Base)" — 8 with the Smorks at full health.
    expect(bork.defenceBonuses.flatArmour).toBe(8);
    // Crush defence: 10 at launch, 20 on 2026-10-21, back to 10 on 2026-10-26.
    expect(bork.defenceBonuses.crush).toBe(10);
    const stunned = bork.phases?.find((p) => p.version === "Stunned");
    expect(stunned?.defenceBonuses.flatArmour).toBeUndefined();
    // Live wiki (2026-11-13): HP 1650; Smorks health bands scale armour and magic resistance.
    expect(bork.hp).toBe(1650);
    expect(bork.phases?.map((p) => p.version)).toEqual([
      "Base", "Smorks 75% - 50%", "Smorks 50% - 25%", "Smorks 25% - 0%", "Stunned",
    ]);
    expect(bork.phases?.map((p) => p.defenceBonuses.flatArmour ?? 0)).toEqual([8, 10, 12, 14, 0]);
    expect(bork.phases?.map((p) => p.defenceBonuses.magicResistance ?? 0)).toEqual([0, 2, 4, 6, 0]);
    // Wiki calc #1018 (18 Nov 2026): -50 on the melee defences while stunned
    // (was -100), and melee always hits (hit-rules.ts).
    expect([stunned?.defenceBonuses.stab, stunned?.defenceBonuses.slash, stunned?.defenceBonuses.crush])
      .toEqual([90, 80, -40]);
  });

  it("melee always hits a stunned Bork, and only then", () => {
    const ctx = (style: "melee" | "ranged"): AttackContext => ({
      style,
      attackType: style === "melee" ? "crush" : "ranged",
      weaponName: style === "melee" ? "Obligator" : "Twisted bow",
      weaponCategory: style === "melee" ? "Spear" : "Bow",
      ammoName: "",
      worn: new Set(),
      ammoInvalid: false,
      usingDemonbane: false,
      attackSpeed: 4,
    });
    const bork = (version: string) => ({ wikiId: 16640, name: "Bork", version, hp: 1650, attributes: [] });
    expect(npcHitRules(bork("Stunned"), ctx("melee")).accuracyOverride).toBe(1);
    expect(npcHitRules(bork("Stunned"), ctx("ranged")).accuracyOverride).toBeUndefined();
    expect(npcHitRules(bork("Base"), ctx("melee")).accuracyOverride).toBeUndefined();
  });

  it("the Smorks have the 650 HP of the 11 Nov balance update", () => {
    expect(MONSTER_BY_SLUG["the-smorks"].hp).toBe(650);
  });

  it("the Archive Guardian opens Flying and offers a Grounded phase melee can reach", () => {
    const guardian = MONSTER_BY_SLUG["archive-guardian"];
    expect(guardian.version).toBe("Flying");
    expect(guardian.phases?.map((p) => p.version)).toEqual(["Flying", "Grounded"]);
    const grounded = guardian.phases?.[1];
    // Wiki 2026-10-30: Flying 550 (shield bar), Grounded 1100 (health bar).
    expect(guardian.hp).toBe(550);
    expect(grounded?.hp).toBe(1100);
    expect(grounded?.attributes).not.toContain("flying");
    expect(grounded?.weakness).toEqual({ element: "fire", severity: 80 });
    expect(guardian.weakness).toEqual({ element: "fire", severity: 80 });
    expect(grounded?.defenceBonuses.magic).toBe(50);
    expect(guardian.defenceBonuses.rangedLight).toBe(55);
    expect(grounded?.defenceBonuses.slash).toBe(90);
    expect(grounded?.defenceBonuses.rangedStandard).toBe(115);
    expect(grounded?.defenceBonuses.rangedLight).toBe(50);
  });

  it("the Dagon'hai Elder and Monks carry the stats the wiki added on 21 Oct", () => {
    for (const slug of ["dagonhai-elder", "dagonhai-monk"]) {
      const monster = MONSTER_BY_SLUG[slug];
      expect(monster, slug).toBeDefined();
      expect(monster.hp).toBe(640);
      expect(monster.defenceLevel).toBe(100);
      expect(monster.magicLevel).toBe(290);
      expect(monster.defenceBonuses.crush).toBe(50);
      expect(monster.defenceBonuses.magic).toBe(100);
      expect(monster.defenceBonuses.rangedHeavy).toBe(80);
      expect(monster.weakness).toBeNull();
      // Cache fix 2026-10-30: the +180 was ranged ACCURACY, and magic accuracy is 250.
      expect(monster.magicAttackBonus).toBe(250);
    }
    // Staff and Book monks share one stat block, so no phase picker.
    expect(MONSTER_BY_SLUG["dagonhai-monk"].phases).toBeUndefined();
  });

  it("carries the wiki attributes and elemental weaknesses", () => {
    expect(MONSTER_BY_SLUG["archive-guardian"].attributes).toContain("flying");
    expect(MONSTER_BY_SLUG["archive-guardian"].weakness).toEqual({ element: "fire", severity: 80 });
    expect(MONSTER_BY_SLUG["xarth"].attributes).toContain("demon");
    expect(MONSTER_BY_SLUG["xarth"].weakness).toEqual({ element: "water", severity: 85 });
    // Post-launch wiki corrections (2026-10-20 evening): Dreadnoth is a demon,
    // Moia is weak to Air, the Smorks have 2 flat armour.
    expect(MONSTER_BY_SLUG["dreadnoth-the-jellied"].attributes).toContain("demon");
    // Wiki 2026-10-26: Dreadnoth has 75% demonbane resistance (25% vulnerability).
    expect(demonbaneVulnerabilityFor(MONSTER_BY_SLUG["dreadnoth-the-jellied"])).toBe(25);
    expect(scaleDemonbanePct(70, 25)).toBe(17);
    // Strategies page / weirdgloop (2026-10-24): Xarth and Ocellus have 20%
    // demonbane resistance; Ocellus Phase 2 is not a demon at all.
    expect(demonbaneVulnerabilityFor(MONSTER_BY_SLUG["xarth"])).toBe(80);
    expect(demonbaneVulnerabilityFor(MONSTER_BY_SLUG["ocellus"])).toBe(80);
    expect(scaleDemonbanePct(70, 80)).toBe(56);
    expect(demonbaneVulnerabilityFor(MONSTER_BY_SLUG["jelly-dreadnoth"])).toBe(25);
    expect(MONSTER_BY_SLUG["moia"].weakness).toEqual({ element: "air", severity: 80 });
    expect(MONSTER_BY_SLUG["the-smorks"].defenceBonuses.flatArmour).toBe(2);
  });

  it("carries the 30 Oct cache corrections", () => {
    expect(MONSTER_BY_SLUG["moia"].hp).toBe(1900);
    expect(MONSTER_BY_SLUG["ezekiel"].defenceLevel).toBe(200);
    expect(MONSTER_BY_SLUG["xarth"].magicAttackBonus).toBe(250);
  });

  it("lists the side NPCs under TFA despite the 200 HP floor", () => {
    const expected: Record<string, number> = {
      "inert-guardian": 150,
      "undead-binder": 95,
      "jelly-dreadnoth": 61,
      "corpse-xarth": 62,
      "void-siphon": 44,
      "void-rift": 44,
      "void-augmenter": 44,
      "imp-dagonhai-trio": 44,
    };
    for (const [slug, hp] of Object.entries(expected)) {
      const npc = MONSTER_BY_SLUG[slug];
      expect(npc, slug).toBeDefined();
      expect(npc.hp).toBe(hp);
      expect(categoryForMonster(slug)).toBe("tfa");
    }
    expect(MONSTER_BY_SLUG["undead-binder"].defenceLevel).toBe(225);
    expect(MONSTER_BY_SLUG["undead-binder"].attributes).toContain("undead");
    expect(MONSTER_BY_SLUG["undead-binder"].defenceBonuses.rangedHeavy).toBe(20);
    expect(MONSTER_BY_SLUG["xarth"].defenceBonuses.stab).toBe(60);
    expect(MONSTER_BY_SLUG["xarth"].hp).toBe(2450);
    expect(MONSTER_BY_SLUG["undead-binder"].weakness).toEqual({ element: "fire", severity: 80 });
    expect(MONSTER_BY_SLUG["jelly-dreadnoth"].attributes).toContain("demon");
    expect(MONSTER_BY_SLUG["jelly-dreadnoth"].defenceBonuses.rangedHeavy).toBe(-50);
    // Corpse: Normal first, Doused as a stat phase with negative melee defence.
    const corpse = MONSTER_BY_SLUG["corpse-xarth"];
    expect(corpse.version).toBe("Normal");
    expect(corpse.attributes).toEqual([]); // live wiki: Corpse (Xarth) is not undead
    expect(corpse.phases?.map((p) => p.version)).toEqual(["Normal", "Doused"]);
    expect(corpse.phases?.[1].defenceBonuses.crush).toBe(-20);
    expect(corpse.phases?.[1].weakness).toEqual({ element: "fire", severity: 100 });
    // Voids: 300 Magic, 175 Defence; the Rift has no defence bonuses at all.
    expect(MONSTER_BY_SLUG["void-augmenter"].magicLevel).toBe(300);
    expect(MONSTER_BY_SLUG["void-rift"].defenceBonuses.slash).toBe(0);
    expect(MONSTER_BY_SLUG["void-siphon"].defenceBonuses.slash).toBe(50);
    // Imp: the wiki filled in its stats on 2026-11-27.
    const imp = MONSTER_BY_SLUG["imp-dagonhai-trio"];
    expect(imp.defenceLevel).toBe(50);
    expect(imp.magicLevel).toBe(125);
    expect(imp.attributes).toContain("demon");
    expect(imp.weakness).toEqual({ element: "water", severity: 50 });
    // Inert Guardian (wiki infobox 2026-12-08): -4 flat armour, 100% weak to Earth.
    const inert = MONSTER_BY_SLUG["inert-guardian"];
    expect(inert.defenceLevel).toBe(50);
    expect(inert.size).toBe(2);
    expect(inert.defenceBonuses.flatArmour).toBe(-4);
    expect(inert.defenceBonuses.crush).toBe(-20);
    expect(inert.defenceBonuses.rangedHeavy).toBe(-20);
    expect(inert.weakness).toEqual({ element: "earth", severity: 100 });
  });

  it("Nex's crush defence is the post-launch +35, not the vendored +60", () => {
    expect(MONSTER_BY_SLUG["nex"].defenceBonuses.crush).toBe(35);
  });
});

describe("The Fractured Archive rewards", () => {
  it("Obligator and Zorya's tome are catalogued charged and uncharged, priced uncharged", () => {
    for (const [name, unchargedId] of [
      ["Obligator", 34717],
      ["Zorya's tome", 34727],
    ] as const) {
      const versions = itemsNamed(name);
      expect(versions.map((v) => v.version).sort()).toEqual(["Charged", "Uncharged"]);
      for (const v of versions) {
        expect(v.isTwoHanded).toBe(true);
        expect(UNCHARGED_PRICE_ID.get(v.id)).toBe(unchargedId);
      }
    }
    const obligator = itemsNamed("Obligator")[0];
    expect(obligator.attackCrush).toBe(120);
    expect(obligator.str).toBe(40);
    expect(obligator.requirements).toEqual({ attack: 85 });
  });

  it("Zorya's tome is a 3-tick powered staff with +15% magic damage", () => {
    for (const tome of itemsNamed("Zorya's tome")) {
      expect(tome.category).toBe("Powered Staff");
      expect(tome.speed).toBe(3);
      expect(tome.magicStr).toBe(150);
      expect(tome.requirements).toEqual({ magic: 85 });
      // weirdgloop (2026-10-24): max(1, trunc(magic / 3) - 10) → 23 at 99.
      expect(POWERED_STAFF_FORMULA.get(tome.id)?.(99)).toBe(23);
      expect(POWERED_STAFF_FORMULA.get(tome.id)?.(84)).toBe(18);
      expect(POWERED_STAFF_FORMULA.get(tome.id)?.(1)).toBe(1);
    }
    // Spec name and cost landed on the wiki on 2026-10-26.
    const spec = SPEC_WEAPONS.find((w) => w.name === "Zorya's tome");
    expect(spec?.specName).toBe("Zorya's flow");
    expect(spec?.energyCost).toBe(50);
  });

  it("Ascension crossbows fire only Ascension bolts", () => {
    const [xbow] = itemsNamed("Ascension crossbows");
    expect(xbow.category).toBe("Crossbow");
    expect(xbow.speed).toBe(3);
    expect(xbow.isTwoHanded).toBe(true);
    expect(xbow.requirements).toEqual({ ranged: 80 });

    expect(checkAmmoCompat("Ascension crossbows", "Ascension bolts")).toEqual({ ok: true });
    expect(checkAmmoCompat("Ascension crossbows", "Onyx ascension bolts (e)")).toEqual({ ok: true });
    expect(checkAmmoCompat("Ascension crossbows", "Ruby dragon bolts (e)").ok).toBe(false);
    expect(checkAmmoCompat("Ascension crossbows", "Dragon arrow").ok).toBe(false);
    // And no other crossbow can fire them.
    expect(checkAmmoCompat("Zaryte crossbow", "Ascension bolts").ok).toBe(false);
    expect(checkAmmoCompatWithCategory("Dragon crossbow", "Crossbow", "Diamond ascension bolts").ok).toBe(false);
  });

  it("enchanted Ascension bolts keep their gem procs", () => {
    expect(BOLT_EFFECT_BY_ITEM_ID.get(34696)).toBe("diamond");
    expect(BOLT_EFFECT_BY_ITEM_ID.get(34708)).toBe("onyx");
    expect(BOLT_EFFECT_BY_ITEM_ID.get(34690)).toBeUndefined(); // unenchanted
    for (const name of ["Ascension bolts", "Diamond ascension bolts (e)", "Onyx ascension bolts (e)"]) {
      const [bolt] = itemsNamed(name);
      expect(bolt.slot).toBe("ammo");
      expect(bolt.rangedStr).toBe(name === "Ascension bolts" ? 53 : 58);
    }
  });

  it("Rondache is a shield with strength and an 80 Defence requirement", () => {
    const [shield] = itemsNamed("Rondache");
    expect(shield.slot).toBe("shield");
    expect(shield.str).toBe(8);
    expect(shield.defRanged).toBe(55);
    expect(shield.requirements).toEqual({ defence: 80 });
  });

  it("lists all five Living record capes", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const [cape] = itemsNamed(`Living record (tier ${tier})`);
      expect(cape?.slot).toBe("cape");
    }
  });
});

describe("Zeal", () => {
  it("is a selectable melee prayer above Piety, but Piety stays the default", () => {
    const melee = PRAYER_OPTIONS.melee;
    expect(melee[0].id).toBe("zeal");
    expect(melee[1].id).toBe("piety");
    const zeal = prayerById("melee", "zeal");
    expect(zeal.level).toBe(84);
    expect(zeal.selection.attackMultiplier).toBe(1.25);
    expect(zeal.selection.strengthMultiplier).toBe(1.28);
    expect(zeal.selection.defenceMultiplier).toBe(1.25);
    expect(prayerById("melee", undefined).id).toBe("piety");
  });
});
