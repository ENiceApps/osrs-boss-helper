import { describe, expect, it } from "vitest";
import {
  agoText,
  cleanPlayerName,
  combatLevel,
  hiscoreActivityName,
  lookupSkills,
  parseHiscores,
  parseWikiSync,
  type PlayerLookup,
} from "@/lib/player-lookup";
import { HISCORE_BOSS_NAMES, resultLines } from "@/components/PlayerLookupBox";
import { NINETY_NINES } from "@/lib/your-levels";

const hs = (skills: Array<[string, number, number?]>, activities: Array<[string, number]> = []) => ({
  name: "Tomas",
  skills: skills.map(([name, level, rank = 1000], id) => ({
    id,
    name,
    level,
    rank,
    xp: rank < 0 ? -1 : 1_000_000,
  })),
  activities: activities.map(([name, score], id) => ({ id, name, score, rank: score < 0 ? -1 : 5 })),
});

describe("cleanPlayerName", () => {
  it("keeps valid names and tidies spaces", () => {
    expect(cleanPlayerName("  Lynx   Titan ")).toBe("Lynx Titan");
    expect(cleanPlayerName("a_b-c 1")).toBe("a_b-c 1");
    expect(cleanPlayerName("Zezima x")).toBe("Zezima x");
  });
  it("rejects junk", () => {
    expect(cleanPlayerName("")).toBeNull();
    expect(cleanPlayerName("thirteenchars")).toBeNull();
    expect(cleanPlayerName("a/../b")).toBeNull();
    expect(cleanPlayerName("x?y=1")).toBeNull();
    expect(cleanPlayerName(42)).toBeNull();
  });
});

describe("parseHiscores", () => {
  it("takes ranked combat levels, total and ranked activities", () => {
    const p = parseHiscores(
      hs(
        [
          ["Overall", 1900],
          ["Attack", 88],
          ["Defence", 85],
          ["Prayer", 1, -1],
          ["Cooking", 99],
        ],
        [
          ["Vardorvis", 37],
          ["Zulrah", -1],
        ],
      ),
    );
    expect(p).toEqual({
      skills: { attack: 88, defence: 85 },
      totalLevel: 1900,
      activities: { Vardorvis: 37 },
    });
  });
  it("is null for junk", () => {
    expect(parseHiscores(null)).toBeNull();
    expect(parseHiscores({ error: "x" })).toBeNull();
  });
});

describe("parseWikiSync", () => {
  const ws = {
    username: "Tomas",
    timestamp: "2026-12-06T12:00:00.000Z",
    levels: { Attack: 88, Strength: 90, Prayer: 77, Cooking: 99 },
    quests: { ".": 0, "King's Ransom": 1, "Dragon Slayer I": 2 },
    achievement_diaries: {
      Ardougne: { Easy: { complete: true, tasks: [] }, Hard: { complete: false, tasks: [] } },
    },
    combat_achievements: [1, 2, 3],
  };
  it("boils down the payload", () => {
    expect(parseWikiSync(ws)).toEqual({
      syncedAt: "2026-12-06T12:00:00.000Z",
      skills: { attack: 88, strength: 90, prayer: 77 },
      questsDone: 1,
      questsTotal: 2,
      diaryTiersDone: 1,
      diaryTiersTotal: 2,
      combatTasksDone: 3,
      kingsRansomDone: false,
    });
  });
  it("is null without levels", () => {
    expect(parseWikiSync({ code: "NO_USER_DATA" })).toBeNull();
  });
});

describe("lookupSkills", () => {
  it("prefers hiscores, fills gaps from WikiSync, keeps the fallback otherwise", () => {
    const p: PlayerLookup = {
      name: "Tomas",
      hiscores: { skills: { attack: 88 }, totalLevel: null, activities: {} },
      wikisync: {
        syncedAt: null,
        skills: { attack: 80, prayer: 77 },
        questsDone: 0,
        questsTotal: 0,
        diaryTiersDone: 0,
        diaryTiersTotal: 0,
        combatTasksDone: 0,
        kingsRansomDone: null,
      },
    };
    expect(lookupSkills(p, NINETY_NINES)).toEqual({ ...NINETY_NINES, attack: 88, prayer: 77 });
  });
  it("is null when nothing has a combat level", () => {
    expect(lookupSkills({ name: "x", hiscores: null, wikisync: null }, NINETY_NINES)).toBeNull();
  });
});

describe("combatLevel", () => {
  it("matches known accounts", () => {
    expect(combatLevel(NINETY_NINES)).toBe(126);
    expect(
      combatLevel({ attack: 1, strength: 1, defence: 1, ranged: 1, magic: 1, hitpoints: 10, prayer: 1 }),
    ).toBe(3);
  });
});

describe("hiscoreActivityName", () => {
  it("matches bosses, raids and a leading 'The'", () => {
    expect(hiscoreActivityName(HISCORE_BOSS_NAMES, "Vardorvis")).toBe("Vardorvis");
    expect(hiscoreActivityName(HISCORE_BOSS_NAMES, "Kree'arra")).toBe("Kree'Arra");
    expect(hiscoreActivityName(HISCORE_BOSS_NAMES, "The Nightmare")).toBe("Nightmare");
    expect(hiscoreActivityName(HISCORE_BOSS_NAMES, "Great Olm", "Chambers of Xeric")).toBe(
      "Chambers of Xeric",
    );
    expect(hiscoreActivityName(HISCORE_BOSS_NAMES, "Goblin")).toBeNull();
  });
});

describe("agoText", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  it("reads naturally", () => {
    expect(agoText("2026-12-09T11:59:30Z", now)).toBe("just now");
    expect(agoText("2026-12-09T11:30:00Z", now)).toBe("30 minutes ago");
    expect(agoText("2026-12-09T10:00:00Z", now)).toBe("2 hours ago");
    expect(agoText("2026-12-08T10:00:00Z", now)).toBe("yesterday");
    expect(agoText("2026-12-06T10:00:00Z", now)).toBe("3 days ago");
  });
});

describe("resultLines", () => {
  const now = Date.parse("2026-12-09T12:00:00Z");
  const p: PlayerLookup = {
    name: "Tomas",
    hiscores: {
      skills: { ...NINETY_NINES, attack: 88 },
      totalLevel: 1900,
      activities: { Vardorvis: 37, "Chambers of Xeric": 1 },
    },
    wikisync: {
      syncedAt: "2026-12-06T10:00:00Z",
      skills: {},
      questsDone: 180,
      questsTotal: 222,
      diaryTiersDone: 30,
      diaryTiersTotal: 48,
      combatTasksDone: 1200,
      kingsRansomDone: false,
    },
  };
  it("says what was filled, the kill count and the WikiSync summary", () => {
    expect(resultLines(p, true, "Vardorvis", null, now)).toEqual([
      "Filled in Tomas's levels. Combat 122, total 1,900.",
      "Vardorvis: 37 kills.",
      "WikiSync, synced 3 days ago: 180/222 quests, 30/48 diaries, 1,200 combat tasks.",
      "King's Ransom isn't done, so Piety is off.",
    ]);
  });
  it("uses the raid's entry and singular nouns", () => {
    expect(resultLines(p, true, "Great Olm", "Chambers of Xeric", now)[1]).toBe(
      "Chambers of Xeric: 1 completion.",
    );
  });
  it("tells an unranked boss apart from an untracked one", () => {
    expect(resultLines(p, true, "Zulrah", null, now)[1]).toBe(
      "Not on the Zulrah hiscores yet (they start at a few kills).",
    );
    expect(resultLines(p, true, "Goblin", null, now)[1]).toMatch(/^WikiSync/);
  });
  it("says when WikiSync has nothing", () => {
    const lines = resultLines({ ...p, wikisync: null }, true, undefined, null, now);
    expect(lines.at(-1)).toBe("Not on WikiSync. Its RuneLite plugin adds your quests and diaries here.");
  });
});
