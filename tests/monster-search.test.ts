import { describe, expect, it } from "vitest";
import { MONSTER_CATALOG, type MonsterCatalogEntry } from "@/data/monsters/catalog";
import { HEADLINE_BOSS_SLUGS, RAIDS, raidForMonster } from "@/data/monsters/categories";
import {
  couldBecomeRaidWord,
  isRaidHit,
  matchRaids,
  monsterMatches,
  raidFirst,
  searchMonsters,
} from "@/lib/monster-search";

// The search as it was before raid words (components/BossSearch.tsx at
// c0f2b68), kept here so name searches can be compared row for row.
function legacySearch(query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (m: MonsterCatalogEntry) => {
    const name = m.name.toLowerCase();
    const boss = HEADLINE_BOSS_SLUGS.has(m.slug) ? 0 : 1;
    if (name.startsWith(q)) return 0 + boss;
    if (name.includes(q) || m.slug.includes(q)) return 2 + boss;
    return 4 + boss;
  };
  return MONSTER_CATALOG.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      m.slug.includes(q) ||
      m.attributes.some((a) => a.toLowerCase().includes(q)),
  )
    .map((m) => ({ m, r: rank(m) }))
    .sort((a, b) => a.r - b.r || a.m.name.localeCompare(b.m.name))
    .slice(0, 8)
    .map((x) => x.m.slug);
}

const names = (q: string) => searchMonsters(q).rows.map((m) => m.name);
const slugs = (q: string) => searchMonsters(q).rows.map((m) => m.slug);

const COX = [
  "Great Olm",
  "Tekton",
  "Vasa Nistirio",
  "Vespula",
  "Muttadile",
  "Guardian (Chambers of Xeric)",
  "Abyssal portal",
];
const TOB = [
  "Verzik Vitur",
  "The Maiden of Sugadinti",
  "Pestilent Bloat",
  "Nylocas Vasilias",
  "Sotetseg",
  "Xarpus",
  "Nylocas Prinkipas",
  "Nylocas Matomenos",
];
const TOA = ["Tumeken's Warden", "Elidinis' Warden", "Akkha", "Ba-Ba", "Zebak", "Obelisk (Tombs of Amascut)"];
const TFA = [
  "Ocellus",
  "Archive Guardian",
  "Ezekiel",
  "Bork",
  "The Smorks",
  "Moia",
  "Dreadnoth the Jellied",
  "Dagon'hai Elder",
];

describe("raid data", () => {
  it("every slug in a raid's order is in the catalog and belongs to that raid", () => {
    const known = new Set(MONSTER_CATALOG.map((m) => m.slug));
    for (const raid of RAIDS) {
      for (const slug of raid.order) {
        expect(known.has(slug), slug).toBe(true);
        expect(raidForMonster(slug), slug).toBe(raid.key);
      }
    }
  });

  it("copy has no em-dashes, semicolons or 'slug'", () => {
    for (const raid of RAIDS) {
      expect(raid.header).not.toMatch(/[—;]|slug/i);
    }
  });
});

describe("matchRaids", () => {
  it("knows every alias and short code", () => {
    for (const raid of RAIDS) {
      expect(matchRaids(raid.key)?.key, raid.key).toBe(raid.key);
      for (const alias of raid.aliases) {
        expect(matchRaids(alias)?.key, alias).toBe(raid.key);
      }
    }
  });

  it("has the aliases the spec lists", () => {
    const want: Record<string, string> = {
      cox: "cox",
      chambers: "cox",
      "chambers of xeric": "cox",
      xeric: "cox",
      "raids 1": "cox",
      tob: "tob",
      theatre: "tob",
      theater: "tob",
      "theatre of blood": "tob",
      "theater of blood": "tob",
      "raids 2": "tob",
      toa: "toa",
      tombs: "toa",
      "tombs of amascut": "toa",
      amascut: "toa",
      "raids 3": "toa",
      tfa: "tfa",
      fractured: "tfa",
      "fractured archive": "tfa",
      archive: "tfa",
      "raids 4": "tfa",
    };
    for (const [q, key] of Object.entries(want)) {
      expect(matchRaids(q)?.key, q).toBe(key);
    }
  });

  it("ignores case, spaces and a leading 'the'", () => {
    expect(matchRaids("  CoX ")?.key).toBe("cox");
    expect(matchRaids("Theatre Of Blood")?.key).toBe("tob");
    expect(matchRaids("the theatre")?.key).toBe("tob");
    expect(matchRaids("the fractured archive")?.key).toBe("tfa");
    expect(matchRaids("raids  4")?.key).toBe("tfa");
  });

  it("short codes only count as the whole query", () => {
    for (const q of ["co", "to", "tf", "toad", "tobi", "coxs", "october", "cox olm", "the"]) {
      expect(matchRaids(q), q).toBeNull();
    }
  });

  it("long words start counting at 5 characters", () => {
    for (const q of ["cham", "thea", "tomb", "xeri", "arch", "amas", "frac"]) {
      expect(matchRaids(q), q).toBeNull();
    }
    expect(matchRaids("chamb")?.key).toBe("cox");
    expect(matchRaids("theat")?.key).toBe("tob");
    expect(matchRaids("tombs")?.key).toBe("toa");
    expect(matchRaids("xeric")?.key).toBe("cox");
    expect(matchRaids("archi")?.key).toBe("tfa");
    expect(matchRaids("raids 1")?.key).toBe("cox");
  });

  it("'raid' and 'raids' mean the last boss of each raid", () => {
    for (const q of ["raid", "raids", "Raids "]) {
      const m = matchRaids(q);
      expect(m?.key, q).toBe("all");
      expect(m?.slugs).toEqual(["great-olm", "verzik-vitur", "tumekens-warden", "ocellus"]);
      expect(m?.header).toBe("The last boss of each raid.");
    }
  });

  it("no monster name hides a short code", () => {
    // Raid words are never looked for inside names, but if a monster ever did
    // contain one, the name hit and the raid group would mix. Flag it here.
    for (const code of ["cox", "tob", "toa", "tfa"]) {
      expect(legacySearch(code), code).toEqual([]);
    }
  });
});

describe("searchMonsters with a raid word", () => {
  it("Chambers: Olm first, rooms in order, the lizardman last", () => {
    expect(names("cox")).toEqual(COX);
    expect(names("chambers of xeric")).toEqual([...COX, "Lizardman shaman (Chambers of Xeric)"]);
    expect(names("chambers")).toEqual([...COX, "Lizardman shaman (Chambers of Xeric)"]);
    expect(names("chamb")).toEqual([...COX, "Lizardman shaman (Chambers of Xeric)"]);
    expect(names("raids 1")).toEqual(COX);
  });

  it("Theatre: Verzik first, then the rooms in order", () => {
    for (const q of ["tob", "theatre", "theater", "theatre of blood", "the theatre", "raids 2"]) {
      expect(names(q), q).toEqual(TOB);
    }
  });

  it("Tombs: the Wardens first", () => {
    for (const q of ["toa", "tombs", "tombs of amascut", "amascut", "raids 3"]) {
      expect(names(q), q).toEqual(TOA);
    }
  });

  it("Fractured Archive: Ocellus first, then fight order, 8 rows", () => {
    for (const q of ["tfa", "raids 4", "fractured", "fractured archive", "the fractured archive"]) {
      expect(names(q), q).toEqual(TFA);
    }
  });

  it("'archive' keeps the name hit on top, then the raid", () => {
    const res = searchMonsters("archive");
    expect(res.rows.map((m) => m.name)).toEqual([
      "Archive Guardian",
      "Ocellus",
      "Ezekiel",
      "Bork",
      "The Smorks",
      "Moia",
      "Dreadnoth the Jellied",
      "Dagon'hai Elder",
    ]);
    // The header goes above Ocellus, under the name hit.
    expect(res.groupStart).toBe(1);
    expect(res.raid?.key).toBe("tfa");
  });

  it("'raids' lists the four last bosses and nothing else", () => {
    const res = searchMonsters("raids");
    expect(res.rows.map((m) => m.name)).toEqual([
      "Great Olm",
      "Verzik Vitur",
      "Tumeken's Warden",
      "Ocellus",
    ]);
    expect(res.groupStart).toBe(0);
    expect(names("raid")).toEqual(names("raids"));
  });

  it("says where the group starts and which header to show", () => {
    const cox = searchMonsters("cox");
    expect(cox.groupStart).toBe(0);
    expect(cox.raid?.header).toBe("Chambers of Xeric: Olm is the last boss, the rest are rooms.");
    expect(searchMonsters("tob").raid?.header).toBe(
      "Theatre of Blood: Verzik is the last boss, the rest are rooms.",
    );
    expect(searchMonsters("toa").raid?.header).toBe(
      "Tombs of Amascut: the Wardens are the last boss, the rest are rooms.",
    );
    expect(searchMonsters("tfa").raid?.header).toBe(
      "The Fractured Archive: Ocellus is the last boss, the rest are rooms.",
    );
  });

  it("never lists a monster twice and never more than 8", () => {
    for (const raid of RAIDS) {
      for (const q of [raid.key, ...raid.aliases]) {
        const s = slugs(q);
        expect(s.length, q).toBeLessThanOrEqual(8);
        expect(new Set(s).size, q).toBe(s.length);
      }
    }
  });
});

describe("searchMonsters without a raid word", () => {
  it("olm, vork and zul give the same rows as before", () => {
    for (const q of ["olm", "vork", "zul"]) {
      expect(slugs(q), q).toEqual(legacySearch(q));
      expect(searchMonsters(q).raid, q).toBeNull();
      expect(searchMonsters(q).groupStart, q).toBe(-1);
    }
    expect(slugs("olm")[0]).toBe("great-olm");
    expect(slugs("vork")[0]).toBe("vorkath");
    expect(slugs("zul")[0]).toBe("zulrah");
  });

  it("below the threshold nothing changes ('cham', 'arch', 'thea', 'tomb')", () => {
    for (const q of ["cham", "arch", "thea", "tomb", "the", "dragon", "demon", "nech", "ar", "v"]) {
      expect(slugs(q), q).toEqual(legacySearch(q));
      expect(searchMonsters(q).raid, q).toBeNull();
    }
    expect(names("arch")).toContain("Crazy archaeologist");
  });

  it("every monster's first 3 and 4 letters still give the old list", () => {
    const seen = new Set<string>();
    for (const m of MONSTER_CATALOG) {
      for (const n of [3, 4]) {
        const q = m.name.slice(0, n).toLowerCase();
        if (seen.has(q)) continue;
        seen.add(q);
        if (matchRaids(q)) continue;
        expect(slugs(q), q).toEqual(legacySearch(q));
      }
    }
  });

  it("the top hit never moves when a name starts with the query", { timeout: 60000 }, () => {
    // Enter opens the top hit, so this is what keeps Enter the same.
    const seen = new Set<string>();
    for (const m of MONSTER_CATALOG) {
      for (let n = 1; n <= m.name.length; n++) {
        const q = m.name.slice(0, n).toLowerCase();
        if (seen.has(q) || !q.trim()) continue;
        seen.add(q);
        expect(slugs(q)[0], q).toBe(legacySearch(q)[0]);
      }
    }
  });

  it("nonsense and an empty box give no rows", () => {
    expect(searchMonsters("asdf")).toEqual({ rows: [], raid: null, groupStart: -1 });
    expect(searchMonsters("   ").rows).toEqual([]);
    expect(searchMonsters("").rows).toEqual([]);
  });
});

describe("couldBecomeRaidWord (no empty line while a raid word is half typed)", () => {
  it("is true for the start of a raid word, with no rows yet", () => {
    for (const q of ["tf", "rai", "fra", "frac", "the frac", "raids ", "co", "to"]) {
      expect(couldBecomeRaidWord(q), q).toBe(true);
    }
    // "frac" is the one with no name hit at all. The others already list a monster.
    for (const q of ["frac"]) {
      expect(searchMonsters(q).rows, q).toEqual([]);
    }
  });

  it("is false for nonsense, one letter and words that ran past a short code", () => {
    for (const q of ["asdf", "t", "the t", "toad", "coxs", "raids 5", ""]) {
      expect(couldBecomeRaidWord(q), q).toBe(false);
    }
    expect(searchMonsters("asdf").rows).toEqual([]);
  });

  it("'raid 4' and 'raids4' give the Fractured Archive", () => {
    expect(names("raid 4")).toEqual(TFA);
    expect(names("raids4")).toEqual(TFA);
    expect(names("raid 1")).toEqual(COX);
    expect(names("raids2")).toEqual(TOB);
    expect(names("raid 3")).toEqual(TOA);
  });
});

describe("raidFirst (the /bosses order under the Name sort)", () => {
  const byName = (q: string) =>
    MONSTER_CATALOG.filter((m) => monsterMatches(m, q)).sort((a, b) =>
      a.name.localeCompare(b.name),
    );

  it("puts the raid in raid order, then the other hits by name", () => {
    const got = raidFirst(byName("chambers"), matchRaids("chambers")).map((m) => m.name);
    expect(got).toEqual([...COX, "Lizardman shaman (Chambers of Xeric)"]);
    expect(raidFirst(byName("tob"), matchRaids("tob")).map((m) => m.name)).toEqual(TOB);
    expect(raidFirst(byName("toa"), matchRaids("toa")).map((m) => m.name)).toEqual(TOA);
  });

  it("Fractured Archive: the ten bosses in order, then the side monsters by name", () => {
    const got = raidFirst(byName("tfa"), matchRaids("tfa")).map((m) => m.slug);
    const order = RAIDS.find((r) => r.key === "tfa")!.order;
    expect(got.slice(0, order.length)).toEqual(order);
    const side = got.slice(order.length);
    expect(side.length).toBeGreaterThan(0);
    expect(got.length).toBe(MONSTER_CATALOG.filter((m) => raidForMonster(m.slug) === "tfa").length);
  });

  it("'raids' is the four last bosses in raid order", () => {
    expect(raidFirst(byName("raids"), matchRaids("raids")).map((m) => m.name)).toEqual([
      "Great Olm",
      "Verzik Vitur",
      "Tumeken's Warden",
      "Ocellus",
    ]);
  });

  it("leaves the list alone without a raid word", () => {
    const list = byName("dragon");
    expect(raidFirst(list, matchRaids("dragon"))).toEqual(list);
  });
});

describe("monsterMatches (the /bosses filter)", () => {
  const filter = (q: string) =>
    MONSTER_CATALOG.filter((m) => monsterMatches(m, q)).map((m) => m.slug);

  it("a raid word matches every monster of that raid", () => {
    for (const raid of RAIDS) {
      const hits = new Set(filter(raid.key));
      const members = MONSTER_CATALOG.filter((m) => raidForMonster(m.slug) === raid.key);
      expect(members.length).toBeGreaterThan(0);
      for (const m of members) expect(hits.has(m.slug), m.slug).toBe(true);
      // A short code hits nothing outside its raid.
      expect(hits.size, raid.key).toBe(members.length);
    }
  });

  it("'chambers' keeps the name hits too", () => {
    const hits = filter("chambers");
    expect(hits).toContain("great-olm");
    expect(hits).toContain("lizardman-shaman-chambers-of-xeric");
  });

  it("'raids' is the four last bosses", () => {
    expect(filter("raids").sort()).toEqual(
      ["great-olm", "ocellus", "tumekens-warden", "verzik-vitur"].sort(),
    );
  });

  it("a name search is the old three-field test", () => {
    for (const q of ["olm", "dragon", "vork", "asdf"]) {
      const old = MONSTER_CATALOG.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.slug.includes(q) ||
          m.attributes.some((a) => a.toLowerCase().includes(q)),
      ).map((m) => m.slug);
      expect(filter(q), q).toEqual(old);
    }
  });

  it("isRaidHit is false without a raid word", () => {
    const olm = MONSTER_CATALOG.find((m) => m.slug === "great-olm")!;
    expect(isRaidHit(olm, null)).toBe(false);
    expect(isRaidHit(olm, matchRaids("cox"))).toBe(true);
    expect(isRaidHit(olm, matchRaids("tob"))).toBe(false);
  });
});
