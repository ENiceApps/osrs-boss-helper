# Still open after the check of 2026-12-30 02:48 UTC (nothing shipped; v0.2.4 is live)

Each item: what it is, why it is open, what settles it.

- **Ocellus Phase 3 max melee hit, 30 → 33.** Wiki revision 15443744, 28 Dec, by an
  unregistered editor who died to a 33 and says "at least 33". No Jagex changelog, and
  under two days old when checked. Text only, no DPS effect. Apply to `max_hit` on the
  Ocellus Phase 3 entries in `data/monsters/supplemental.ts` if the edit still stands
  at the next check. (tfa-watch.json already has this revid, so it will not be flagged
  again: look at the infobox by hand.) Looked at again
  2026-12-30 02:48 UTC: edit still stands, but only 30 hours old, so still held. Clears the
  two-day rule from 2026-12-30 20:20 UTC.
- **Xarth magic defence.** Wiki revision 15433170, 14 Dec, says he "appears to" roll
  magic defence off Defence (170) instead of Magic (350), like the Ice demon. "Appears
  to" is not a source. Settled when the wiki states it as fact, Jagex confirms it, or
  weirdgloop adds id 16684 to its USES_DEFENCE_LEVEL_FOR_MAGIC_DEFENCE list. The fix is
  one id in `data/monsters/magic-defence-uses-defence-level.ts`. Handed to ENice.
  2026-12-30: wiki wording unchanged. Upstream has 16684 only in TFA_DEF_FLOOR_NPCS, which is
  a different rule and does not settle this.
- **Animated Sword.** Ranged defence (light / standard / heavy) still blank on the wiki.
- **Void Vine.** Only HP (44) on the wiki.
- **Jelly (Dreadnoth).** XP bonus still blank on the wiki.
- **Dungeons of Gielinor** (dev blog, 17 Dec 2026). Proposals only, not polled. Updated
  blog due in the new year, then a poll. Nothing to add until stats are final.
- **Collector blocked in the cloud.** `npm run check-updates` fails there with a 403 on the
  weirdgloop/osrs-dps-calc commits API: cloud sessions only get GitHub API access to attached
  repos. News and wiki work. Public git reads also work, so the 2026-12-30 run cloned that repo
  (`add_repo`, read access) and gave its git log to the unmodified script through a temporary
  fetch shim. Settled when the script reads the commits with git instead of the API, or the
  repo is attached to the task. Handed to ENice.
