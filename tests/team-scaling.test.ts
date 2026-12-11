import { describe, expect, it } from "vitest";
import { clampTeamSize, teamScaledHp, teamScalingFor } from "@/data/monsters/team-scaling";
import { MONSTER_BY_SLUG } from "@/data/monsters/catalog";
import { decodeLoadout, encodeLoadout } from "@/lib/share-link";

describe("Raids 4 team-size HP", () => {
  it("bosses fight the duo HP solo and gain 43.63% per player past two", () => {
    expect(teamScaledHp("bork", 1650, 1)).toBe(1650);
    expect(teamScaledHp("bork", 1650, 2)).toBe(1650);
    // 1650 x 1.4363 = 2369.895
    expect(teamScaledHp("bork", 1650, 3)).toBe(2369);
    // 1650 x (1 + 0.4363 x 6) = 5969.37
    expect(teamScaledHp("bork", 1650, 8)).toBe(5969);
    expect(teamScaledHp("ocellus", 5250, 5)).toBe(Math.trunc(5250 * 2.3089));
  });

  it("covers every Raids 4 boss and the Dagon'hai trio, read from the catalog", () => {
    for (const slug of [
      "archive-guardian", "ezekiel", "bork", "the-smorks", "moia",
      "dreadnoth-the-jellied", "xarth", "dagonhai-elder", "dagonhai-monk", "ocellus",
    ]) {
      expect(MONSTER_BY_SLUG[slug], slug).toBeDefined();
      expect(teamScalingFor(slug), slug).toBe("boss");
    }
  });

  it("the Inert Guardian gains 45% at 3 players, then 42% per extra player", () => {
    expect(teamScalingFor("inert-guardian")).toBe("inert-guardian");
    expect(teamScaledHp("inert-guardian", 150, 2)).toBe(150);
    expect(teamScaledHp("inert-guardian", 150, 3)).toBe(217); // 217.5
    expect(teamScaledHp("inert-guardian", 150, 4)).toBe(280); // 280.5
    expect(teamScaledHp("inert-guardian", 150, 8)).toBe(532); // 532.5
  });

  it("side NPCs without documented scaling, and other bosses, keep their HP", () => {
    for (const slug of ["jelly-dreadnoth", "corpse-xarth", "void-rift", "undead-binder", "imp-dagonhai-trio", "vorkath", "verzik-vitur"]) {
      expect(teamScalingFor(slug), slug).toBeNull();
      expect(teamScaledHp(slug, 1000, 5), slug).toBe(1000);
    }
  });

  it("clamps the team to 1-8 whole players", () => {
    expect(clampTeamSize(0)).toBe(1);
    expect(clampTeamSize(3.7)).toBe(3);
    expect(clampTeamSize(20)).toBe(8);
    expect(clampTeamSize(Number.NaN)).toBe(1);
    expect(teamScaledHp("bork", 1650, 99)).toBe(teamScaledHp("bork", 1650, 8));
  });

  it("a share link carries the team size", () => {
    const code = encodeLoadout({ v: 1, slots: {}, team: 4 });
    expect(decodeLoadout(code)?.team).toBe(4);
  });
});
