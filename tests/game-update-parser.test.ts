import { describe, expect, it } from "vitest";
import { createNameMatcher, flagLines, infoboxChanges, parseNewsFeed, plainLines } from "../scripts/game-update-parser";

describe("parseNewsFeed", () => {
  it("reads title, category, link and date from each item", () => {
    const xml = `<rss><channel><title>News</title><item><title>Mobile &amp; Fixes&#8217;</title>
      <category>Game Updates</category><link>https://example.com/a?oldschool=1</link>
      <pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>`;
    expect(parseNewsFeed(xml)).toEqual([
      {
        title: "Mobile & Fixes\u2019",
        category: "Game Updates",
        link: "https://example.com/a?oldschool=1",
        publishedAt: "2026-12-01T00:00:00.000Z",
      },
    ]);
  });
});

describe("plainLines", () => {
  it("unwraps links and drops files, templates and table markup", () => {
    const text = "{{Update|date=1}}\n[[File:a.png|right]]\n* '''[[Bork|The boss]]''' changed\n{| class=\"x\"\n|-\n| cell\n|}";
    expect(plainLines(text)).toEqual(["* The boss changed"]);
  });
});

describe("flagLines", () => {
  const match = createNameMatcher(["Crossbow", "Dragon hunter crossbow", "Osmumten's fang", "Goblin", "Ocellus"]);

  it("prefers the longest name, and accepts plurals and possessives", () => {
    expect(match("The dragon hunter crossbow is fixed")).toEqual(["Dragon hunter crossbow"]);
    expect(match("Two goblins")).toEqual(["Goblin"]);
    expect(match("Ocellus's floor")).toEqual(["Ocellus"]);
    expect(match("Osmumten's fang")).toEqual(["Osmumten's fang"]);
    expect(match("hobgoblin")).toEqual([]);
  });

  it("keeps lines about combat even when nothing in them is in the catalog", () => {
    const flagged = flagLines(["The Newblade has a max hit of 50", "Clan names fit now"], match);
    expect(flagged).toEqual([{ text: "The Newblade has a max hit of 50", names: [], words: ["max hit"] }]);
  });
});

describe("infoboxChanges", () => {
  const page = (hp: string, extra: string, prose: string) =>
    `{{Infobox Monster\n|name = Bork\n|hitpoints1 = ${hp}\n${extra}}}\n${prose}\n{{Other\n|hitpoints1 = 9\n}}`;

  it("reports changed, added and removed fields, and ignores the rest", () => {
    expect(infoboxChanges(page("1500", "", "Old"), page("1650", "|dstab = 40\n", "New"))).toEqual([
      "Infobox Monster/hitpoints1: 1500 -> 1650",
      "Infobox Monster/dstab: (blank) -> 40",
    ]);
    expect(infoboxChanges(page("1500", "", "Old"), page("1500", "", "New"))).toEqual([]);
  });
});
