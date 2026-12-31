# Still open after the check of 2026-12-31 00:04 UTC (v0.3.1 shipped)

Each item: what it is, why it is open, what settles it.

- **Xarth magic defence.** Wiki revision 15433170, 14 Dec, says he "appears to" roll
  magic defence off Defence (170) instead of Magic (350), like the Ice demon. "Appears
  to" is not a source. Settled when the wiki states it as fact, Jagex confirms it, or
  weirdgloop adds id 16684 to its USES_DEFENCE_LEVEL_FOR_MAGIC_DEFENCE list. The fix is
  one id in `data/monsters/magic-defence-uses-defence-level.ts`. Handed to ENice.
  2026-12-31: wiki wording unchanged. Upstream has 16684 only in TFA_DEF_FLOOR_NPCS, which is
  a different rule and does not settle this.
- **Zorya's tome, two specs back to back.** Wiki revision 15444502, 30 Dec, reworded: the
  second spec cast gets +300% accuracy and +120% damage, then five stored casts keep
  +150% / +60%. The stacking and the cap of 5 were on the page before. The app describes
  and models one spec at a time (`data/spec-weapons.ts`), which still matches. Showing the
  double spec is engine/UI work, so it was handed to ENice on 2026-12-31. Settled when
  ENice says yes or no.
- **Animated Sword.** Ranged defence (light / standard / heavy) still blank on the wiki.
- **Void Vine.** Only HP (44) on the wiki.
- **Jelly (Dreadnoth).** XP bonus still blank on the wiki.
- **Dungeons of Gielinor** (dev blog, 17 Dec 2026). Proposals only, not polled. Updated
  blog due in the new year, then a poll. Nothing to add until stats are final.
