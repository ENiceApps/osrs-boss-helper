// "Your levels" on the no-bank boss page (lib/your-levels.ts): typed combat
// levels, presets, which of Piety / Rigour / Augury are unlocked, the browser
// store, and the prayer a style falls back to (data/prayers.ts).

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bestUsablePrayer,
  DEFAULT_PRAYER_ID,
  NEEDS_UNLOCK,
  PRAYER_OPTIONS,
  type SwitchableUnlock,
} from "@/data/prayers";
import { SKILLS_AT_99 } from "@/lib/recommend";
import {
  applyLevelPreset,
  clampLevel,
  clearYourLevels,
  getYourLevels,
  LEVEL_FIELDS,
  LEVEL_PRESETS,
  levelDraft,
  levelsAreSet,
  levelsBadge,
  LEVELS_KEY,
  NINETY_NINES,
  NO_LEVELS,
  parseYourLevels,
  prayerFallbackLines,
  reloadYourLevels,
  serializeYourLevels,
  setLevel,
  toggleUnlock,
  withLevel,
  withPreset,
  withUnlockToggled,
  type YourLevels,
} from "@/lib/your-levels";
import type { Skills } from "@/types/osrs";

const TOMAS: Skills = {
  attack: 88,
  strength: 90,
  defence: 85,
  ranged: 90,
  magic: 87,
  hitpoints: 91,
  prayer: 77,
};
const preset = (id: string) => LEVEL_PRESETS.find((p) => p.id === id)!;
const locked = (...ids: SwitchableUnlock[]) => new Set<SwitchableUnlock>(ids);

describe("your-levels: a typed level", () => {
  it("is a whole number from 1 to 99", () => {
    expect(clampLevel("1")).toBe(1);
    expect(clampLevel("88")).toBe(88);
    expect(clampLevel(" 99 ")).toBe(99);
    expect(clampLevel(77)).toBe(77);
  });

  it("anything else is ignored", () => {
    for (const junk of ["", " ", "0", "00", "100", "120", "-5", "8.5", "abc", "9a", null, undefined, {}, NaN]) {
      expect(clampLevel(junk), String(junk)).toBeNull();
    }
  });

  it("a field only lets digits in, three at most", () => {
    expect(levelDraft("88")).toBe("88");
    expect(levelDraft("8a8")).toBe("88");
    expect(levelDraft("1234")).toBe("123");
    expect(levelDraft("abc")).toBe("");
  });

  it("typing 100 or 120 is never taken as 10 or 12", () => {
    expect(clampLevel(levelDraft("100"))).toBeNull();
    expect(clampLevel(levelDraft("120"))).toBeNull();
    expect(clampLevel(levelDraft("99"))).toBe(99);
  });
});

describe("your-levels: presets", () => {
  it("there are four, 99s first", () => {
    expect(LEVEL_PRESETS.map((p) => p.label)).toEqual(["99s", "Base 90s", "Base 80s", "Base 70s"]);
    expect(preset("99").skills).toEqual(SKILLS_AT_99);
    expect(NINETY_NINES).toEqual(SKILLS_AT_99);
  });

  it("each sets all seven, with Prayer at the level that opens the next prayer", () => {
    expect(preset("90").skills).toEqual({ attack: 90, strength: 90, defence: 90, ranged: 90, magic: 90, hitpoints: 90, prayer: 77 });
    expect(preset("80").skills.prayer).toBe(74);
    expect(preset("70").skills.prayer).toBe(70);
    for (const p of LEVEL_PRESETS) expect(Object.keys(p.skills).sort()).toEqual(LEVEL_FIELDS.map((f) => f.key).sort());
  });

  it("Tomas is Base 90s plus four edits", () => {
    let l = withPreset(NO_LEVELS, preset("90"));
    const edits = LEVEL_FIELDS.filter(({ key }) => l.skills![key] !== TOMAS[key]);
    expect(edits.map((e) => e.key)).toEqual(["attack", "defence", "magic", "hitpoints"]);
    for (const { key } of edits) l = withLevel(l, key, TOMAS[key]);
    expect(l.skills).toEqual(TOMAS);
  });

  it("the 99s preset is the same as never having typed", () => {
    const typed = withLevel(NO_LEVELS, "attack", 88);
    expect(levelsAreSet(typed)).toBe(true);
    const back = withPreset(typed, preset("99"));
    expect(back).toBe(NO_LEVELS);
    expect(levelsAreSet(back)).toBe(false);
  });
});

describe("your-levels: editing", () => {
  it("typing one level starts from 99s", () => {
    expect(withLevel(NO_LEVELS, "prayer", 60).skills).toEqual({ ...SKILLS_AT_99, prayer: 60 });
  });

  it("typing the last level back to 99 clears them", () => {
    expect(withLevel(withLevel(NO_LEVELS, "attack", 88), "attack", 99)).toBe(NO_LEVELS);
  });

  it("an unlock toggles, in a fixed order, and counts as set on its own", () => {
    const a = withUnlockToggled(withUnlockToggled(NO_LEVELS, "augury"), "piety");
    expect(a.locked).toEqual(["piety", "augury"]);
    expect(a.skills).toBeUndefined();
    expect(levelsAreSet(a)).toBe(true);
    expect(withUnlockToggled(withUnlockToggled(a, "piety"), "augury")).toBe(NO_LEVELS);
  });

  it("the badge is Attack and Strength, and nothing until something is set", () => {
    expect(levelsBadge(NO_LEVELS)).toBeNull();
    expect(levelsBadge({ skills: TOMAS, locked: [] })).toBe("88 Att · 90 Str");
    expect(levelsBadge({ locked: ["augury"] })).toBe("99 Att · 99 Str");
  });
});

describe("your-levels: stored value", () => {
  it("round-trips", () => {
    const l: YourLevels = { skills: TOMAS, locked: ["augury"] };
    expect(JSON.parse(serializeYourLevels(l))).toEqual({ v: 1, skills: TOMAS, locked: ["augury"] });
    expect(parseYourLevels(serializeYourLevels(l))).toEqual(l);
    expect(parseYourLevels(serializeYourLevels({ locked: ["rigour"] }))).toEqual({ locked: ["rigour"] });
  });

  it("anything unreadable is nothing typed", () => {
    for (const raw of [null, undefined, "", "nope", "{", "null", "[]", '{"v":2,"skills":{}}', '{"v":1}', '{"v":1,"skills":7}']) {
      expect(parseYourLevels(raw), String(raw)).toBe(NO_LEVELS);
    }
  });

  it("a level out of range drops the whole set, never half of it", () => {
    const bad = { v: 1, skills: { ...TOMAS, attack: 120 }, locked: [] };
    expect(parseYourLevels(JSON.stringify(bad))).toBe(NO_LEVELS);
    const missing = { v: 1, skills: { attack: 88 }, locked: ["piety"] };
    expect(parseYourLevels(JSON.stringify(missing))).toEqual({ locked: ["piety"] });
  });

  it("keeps only the three known unlocks", () => {
    const raw = JSON.stringify({ v: 1, locked: ["augury", "zeal", 7, "augury", "piety"] });
    expect(parseYourLevels(raw).locked).toEqual(["piety", "augury"]);
  });
});

describe("your-levels: the browser store", () => {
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
    reloadYourLevels();
  });

  it("writes under its own key and reads it back on the next page", () => {
    const store = fakeStorage();
    vi.stubGlobal("localStorage", store);
    reloadYourLevels();
    expect(getYourLevels()).toBe(NO_LEVELS);

    applyLevelPreset(preset("90"));
    setLevel("attack", 88);
    toggleUnlock("augury");
    expect([...store.data.keys()]).toEqual([LEVELS_KEY]);

    reloadYourLevels();
    expect(getYourLevels().skills?.attack).toBe(88);
    expect(getYourLevels().skills?.prayer).toBe(77);
    expect(getYourLevels().locked).toEqual(["augury"]);

    clearYourLevels();
    expect(getYourLevels()).toBe(NO_LEVELS);
    expect(store.data.has(LEVELS_KEY)).toBe(false);
  });

  it("corrupt storage falls back to 99s", () => {
    vi.stubGlobal("localStorage", fakeStorage({ [LEVELS_KEY]: "{{nope" }));
    reloadYourLevels();
    expect(getYourLevels()).toBe(NO_LEVELS);
  });

  it("storage that throws does not break typing", () => {
    const boom = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: boom, setItem: boom, removeItem: boom });
    reloadYourLevels();
    setLevel("strength", 90);
    expect(getYourLevels().skills?.strength).toBe(90);
    clearYourLevels();
  });

  it("keeps the same object between changes (a stable snapshot)", () => {
    vi.stubGlobal("localStorage", fakeStorage());
    reloadYourLevels();
    setLevel("attack", 88);
    expect(getYourLevels()).toBe(getYourLevels());
  });

  it("setting a value it already has changes nothing and writes nothing", () => {
    const store = fakeStorage();
    const writes: string[] = [];
    vi.stubGlobal("localStorage", { ...store, setItem: (k: string, v: string) => { writes.push(k); store.setItem(k, v); } });
    reloadYourLevels();
    applyLevelPreset(preset("90"));
    const before = getYourLevels();
    const n = writes.length;
    setLevel("attack", 90); // a blur on an untouched field
    setLevel("prayer", 77);
    applyLevelPreset(preset("90"));
    expect(getYourLevels()).toBe(before);
    expect(getYourLevels().skills).toBe(before.skills);
    expect(writes.length).toBe(n);
    // And with nothing typed, "99" in a field is still nothing typed.
    clearYourLevels();
    setLevel("attack", 99);
    expect(getYourLevels()).toBe(NO_LEVELS);
  });
});

describe("prayers: the best one he can switch on", () => {
  const id = (style: "melee" | "ranged" | "magic", level: number, l = locked()) =>
    bestUsablePrayer(style, level, l).id;

  it("at 99 with everything unlocked it is the default", () => {
    for (const style of ["melee", "ranged", "magic"] as const) {
      expect(id(style, 99)).toBe(DEFAULT_PRAYER_ID[style]);
    }
  });

  it("never picks the raid and scroll prayers by itself", () => {
    expect(NEEDS_UNLOCK.zeal).toBe("never");
    expect(NEEDS_UNLOCK.deadeye).toBe("never");
    expect(NEEDS_UNLOCK["mystic-vigour"]).toBe("never");
    // 73 Prayer: under Rigour and Augury, over Deadeye and Mystic Vigour.
    expect(id("ranged", 73)).toBe("eagle-eye");
    expect(id("magic", 76)).toBe("mystic-might");
    expect(id("melee", 99)).toBe("piety");
  });

  it("each lock drops its style one honest step", () => {
    expect(id("melee", 99, locked("piety"))).toBe("ultimate-incredible");
    expect(id("ranged", 99, locked("rigour"))).toBe("eagle-eye");
    expect(id("magic", 99, locked("augury"))).toBe("mystic-might");
    // A lock only touches its own style.
    expect(id("melee", 99, locked("rigour", "augury"))).toBe("piety");
    expect(id("ranged", 99, locked("piety"))).toBe("rigour");
  });

  it("Chivalry comes with Piety's unlock", () => {
    expect(NEEDS_UNLOCK.chivalry).toBe("piety");
    expect(id("melee", 60)).toBe("chivalry");
    expect(id("melee", 69)).toBe("chivalry");
    expect(id("melee", 60, locked("piety"))).toBe("ultimate-incredible");
  });

  it("follows the Prayer level down: 60, 44, 1", () => {
    expect([id("melee", 60), id("ranged", 60), id("magic", 60)]).toEqual(["chivalry", "eagle-eye", "mystic-might"]);
    expect([id("melee", 44), id("ranged", 44), id("magic", 44)]).toEqual(["ultimate-incredible", "eagle-eye", "mystic-lore"]);
    expect([id("melee", 1), id("ranged", 1), id("magic", 1)]).toEqual(["none", "none", "none"]);
  });

  it("every unlock id names a real prayer", () => {
    const all = new Set(Object.values(PRAYER_OPTIONS).flat().map((p) => p.id));
    for (const k of Object.keys(NEEDS_UNLOCK)) expect(all.has(k), k).toBe(true);
  });
});

describe("your-levels: the line that says which prayer a style falls back to", () => {
  it("says nothing when every style is on its best prayer", () => {
    expect(prayerFallbackLines(NO_LEVELS)).toEqual([]);
    expect(prayerFallbackLines({ skills: TOMAS, locked: [] })).toEqual([]);
  });

  it("a prayer he has not unlocked", () => {
    expect(prayerFallbackLines({ locked: ["rigour"] })).toEqual(["No Rigour, so ranged uses Eagle Eye."]);
    expect(prayerFallbackLines({ skills: TOMAS, locked: ["augury"] })).toEqual([
      "No Augury, so magic uses Mystic Might.",
    ]);
    expect(prayerFallbackLines({ locked: ["piety"] })).toEqual([
      "No Piety, so melee uses Ultimate Str + Incredible Reflexes.",
    ]);
  });

  it("a Prayer level that is too low", () => {
    expect(prayerFallbackLines({ skills: { ...TOMAS, prayer: 60 }, locked: [] })).toEqual([
      "Piety needs 70 Prayer, so melee uses Chivalry.",
      "Rigour needs 74 Prayer, so ranged uses Eagle Eye.",
      "Augury needs 77 Prayer, so magic uses Mystic Might.",
    ]);
  });

  it("level 1 Prayer uses none", () => {
    expect(prayerFallbackLines({ skills: { ...TOMAS, prayer: 1 }, locked: [] })[0]).toBe(
      "Piety needs 70 Prayer, so melee uses no prayer.",
    );
  });
});
