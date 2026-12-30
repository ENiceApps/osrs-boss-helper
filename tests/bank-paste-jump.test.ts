// isPasteJump (lib/localBank.ts): the paste box's fallback for phone keyboards
// that paste without firing a paste event. It decides, from the box's value
// before and after one change, whether a whole plugin paste just landed and
// should load without the button. parsePastedBank is checked here too, since
// the box hands it whatever isPasteJump lets through.

import { describe, expect, it } from "vitest";
import { isPasteJump, parsePastedBank } from "@/lib/localBank";

const PLUGIN_PASTE = JSON.stringify({
  version: 1,
  rsn: "Tester",
  gp: 1_000_000,
  skills: {
    attack: 99,
    strength: 99,
    defence: 99,
    ranged: 99,
    magic: 99,
    hitpoints: 99,
    prayer: 77,
  },
  items: [
    { id: 4151, qty: 1 },
    { id: 6570, qty: 1 },
  ],
  updatedAt: 1_700_000_000_000,
});

describe("isPasteJump", () => {
  it("is true when a plugin paste lands in an empty box in one change", () => {
    expect(isPasteJump("", PLUGIN_PASTE)).toBe(true);
  });

  it("ignores whitespace around the paste and in the box before it", () => {
    expect(isPasteJump("", `\n  ${PLUGIN_PASTE}\n`)).toBe(true);
    expect(isPasteJump(" ", ` ${PLUGIN_PASTE}`)).toBe(true);
  });

  it("is false for hand typing, one character at a time", () => {
    expect(isPasteJump("", "{")).toBe(false);
    expect(isPasteJump("{", '{"')).toBe(false);
    // Even a long typed value only ever grows by one character per change.
    expect(isPasteJump(PLUGIN_PASTE.slice(0, -1), PLUGIN_PASTE)).toBe(false);
  });

  it("is false when the box already had text in it", () => {
    expect(isPasteJump("abc", `abc${PLUGIN_PASTE}`)).toBe(false);
  });

  it("is false for a short jump", () => {
    expect(isPasteJump("", '{"version":1}')).toBe(false);
    expect(isPasteJump("", "{".padEnd(19, "x"))).toBe(false);
    expect(isPasteJump("", "{".padEnd(20, "x"))).toBe(true);
  });

  it("is false for text that does not start with a brace (Bank Memory rows)", () => {
    const bankMemory = "Item id\tItem name\tItem quantity\n4151\tAbyssal whip\t1\n995\tCoins\t1000000";
    expect(isPasteJump("", bankMemory)).toBe(false);
  });

  it("is false when text is deleted", () => {
    expect(isPasteJump(PLUGIN_PASTE, "")).toBe(false);
  });
});

describe("parsePastedBank with what the paste box hands it", () => {
  it("loads a whole plugin paste", () => {
    const bank = parsePastedBank(PLUGIN_PASTE, null);
    expect(bank.source).toBe("pluginPaste");
    expect(bank.rsn).toBe("Tester");
    expect(bank.items).toHaveLength(2);
  });

  it("throws on a cut-off plugin paste, so nothing loads", () => {
    const cutOff = PLUGIN_PASTE.slice(0, Math.floor(PLUGIN_PASTE.length / 2));
    // The fallback would try it (it looks like a paste) ...
    expect(isPasteJump("", cutOff)).toBe(true);
    // ... and the parser turns it down with the message the box shows.
    expect(() => parsePastedBank(cutOff, null)).toThrow(/cut off/);
  });

  it("throws on pasted text that is not a bank", () => {
    expect(() => parsePastedBank("hello there, this is not a bank at all", null)).toThrow();
  });
});
