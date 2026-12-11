// Hand-authored monsters that aren't in the vendored weirdgloop dump yet.
//
// The vendored data/vendor/wgloop/monsters.json trails live game releases by
// however long it takes weirdgloop/osrs-dps-calc to pick up a new update. When
// a brand-new boss/slayer creature ships, add it here (in the exact VendorMonster
// shape) so the boss browser + optimizer can target it immediately.
//
// build-monster-catalog.ts merges these in, but SKIPS any whose `id` already
// exists upstream — so once a `npm run refresh-vendor` pulls the real entry,
// this hand-authored copy drops out automatically and there's no duplicate.
// When that happens, delete the corresponding entry below to keep this file lean.
//
// Every field below is transcribed verbatim from the OSRS Wiki {{Infobox Monster}}
// template (raw wikitext) — cite the source page on each entry so a maintainer
// can re-verify. Infobox → VendorMonster field mapping:
//   att/str/def/mage/range -> skills.{atk,str,def,magic,ranged}
//   attbns->offensive.atk  strbns->offensive.str  amagic->offensive.magic
//   mbns->offensive.magic_str  arange->offensive.ranged  rngbns->offensive.ranged_str
//   dstab/dslash/dcrush/dmagic->defensive.{stab,slash,crush,magic}
//   dlight/dstandard/dheavy->defensive.{light,standard,heavy}  darmour->defensive.flat_armour
//   elementalweaknesstype/percent -> weakness  |  attribute -> attributes[]
// Note: the catalog only surfaces hp, defence/magic levels, defensive bonuses,
// attributes, weakness, size, combat level, maxHitText and isSlayerMonster — the
// offensive block and non-defensive skills are stored for fidelity but unused by
// the player→monster DPS engine.

import type { VendorMonster } from "../../types/vendor.js";

// ---------------------------------------------------------------------------
// The Fractured Archive (Raids 4), released 20 October 2026. Eight bosses, five
// fought per raid: the Archive Guardian first, then one of each pair (Ezekiel /
// Bork + the Smorks, Moia / Dreadnoth the Jellied, Xarth / the Dagon'hai), and
// Ocellus last. Listed here as standalone bosses, like the CoX / ToB / ToA
// encounters — a raid-aware "build a raid setup" view is on the roadmap
// (docs/ROADMAP.md).
//
// Boss HP scales with team size (minimum two-player scaling even when solo);
// the infobox values below are the wiki's listed base stats (the duo HP). The
// boss page scales them with its team-size picker: data/monsters/team-scaling.ts.
//
// The Dagon'hai Elder and Monks (the fourth-boss alternative to Xarth) had
// empty infoboxes at launch; the wiki filled them in on 2026-10-21 20:32 UTC
// and they are listed at the end of this file.
// Transcribed 2026-10-20 (release day), re-checked against the wiki on
// 2026-10-21, 2026-10-26, 2026-11-01 and 2026-12-10 (docs/tfa-wiki-watch.md):
// the early infoboxes get corrected in the first weeks, keep re-verifying. The
// 30 Oct pass ("Fix stats based on cache", wiki user Orion) rewrote Moia's HP
// and the Xarth / Dagon'hai offensive bonuses from the game cache. The
// 11 Nov 2026 balance update ("Quest Month: Week Two & TFA Changes") moved
// Bork +150 HP, the Smorks +50 HP, Xarth -150 HP and stab 115 → 60, and the
// Archive Guardian's light / grounded magic defences; the 10 Dec pass filled
// in max hits and the Imp's stats.
//
// The raid's side NPCs (Undead binder, Jelly, Corpse, the three Voids, the
// Imp) are listed after the bosses. They sit below the catalog's 200 HP floor,
// so scripts/build-monster-catalog.ts admits them by id (TFA_SIDE_NPC_IDS).
//
// weirdgloop shipped every TFA boss and item on 2026-10-24/27 (its
// cdn/json is a 24 Oct snapshot, behind the wiki on Moia, Xarth, Ezekiel and
// the Dagon'hai). The next `npm run refresh-vendor` drops the overlapping
// entries here automatically; move the newer wiki numbers into the build
// script's STAT_OVERRIDES when that happens.
// ---------------------------------------------------------------------------
const TFA_IMMUNITIES = { burn: null };

export const SUPPLEMENTAL_MONSTERS: VendorMonster[] = [
  // Archive Guardian — the fixed first boss. Two wiki versions since
  // 2026-10-21 19:24 UTC: Flying (melee can't reach it without a halberd,
  // 80% weak to Fire) and Grounded (after its shield bar is emptied it crashes
  // down: slash 90, light 50, standard 115). The 11 Nov balance update cut
  // Flying's light defence 75 → 55 and Grounded's magic defence to 50, and
  // raised Grounded's Fire weakness 40% → 80%. Since
  // 2026-10-26 the infobox versions the attribute too (`attributes1 =
  // flying`, `attributes2 = No`), so the Grounded block has no flying tag.
  // Since 2026-10-30 the infobox versions HP too: Flying 550 (the shield bar),
  // Grounded 1100 (the health bar). Flying stays the default via
  // PREFERRED_VERSION in the build script.
  // Source: https://oldschool.runescape.wiki/w/Archive_Guardian
  {
    id: 16659,
    name: "Archive Guardian",
    version: "Flying",
    image: "Archive Guardian.png",
    level: 984,
    speed: 5,
    style: ["Crush"],
    size: 5,
    max_hit: "25, 99+ (Laser beam)",
    skills: { atk: 250, def: 260, hp: 550, magic: 250, ranged: 280, str: 240 },
    offensive: { atk: 0, magic: 350, magic_str: 55, ranged: 350, ranged_str: 55, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 20,
      magic: 130,
      heavy: 50,
      standard: 120,
      light: 55,
      slash: 110,
      stab: 120,
    },
    attributes: ["flying"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 80 },
  },
  {
    id: 16659,
    name: "Archive Guardian",
    version: "Grounded",
    image: "Archive Guardian.png",
    level: 984,
    speed: 5,
    style: ["Crush"],
    size: 5,
    max_hit: "25, 99+ (Laser beam)",
    skills: { atk: 250, def: 260, hp: 1100, magic: 250, ranged: 280, str: 240 },
    offensive: { atk: 0, magic: 350, magic_str: 55, ranged: 350, ranged_str: 55, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 20,
      magic: 50,
      heavy: 50,
      standard: 115,
      light: 50,
      slash: 90,
      stab: 120,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 80 },
  },

  // Ezekiel — second-boss choice (vs Bork and the Smorks). A Saradominist
  // justiciar: huge ranged defence, 25% weak to Earth. Attack style "Magic,
  // Melee" on the wiki since 2026-10-26 (was "melee"). Defence 130 → 200 and
  // max hit 77 were added 2026-10-28/30 by anonymous editors (no cache
  // citation, unlike the Moia / Xarth fixes) — transcribed as the infobox
  // reads; weirdgloop's 24 Oct snapshot still carries 130. Melee attack 280,
  // strength 80 and magic strength 30 bonuses filled in on 2026-12-01 (no DPS
  // change).
  // Source: https://oldschool.runescape.wiki/w/Ezekiel
  {
    id: 16652,
    name: "Ezekiel",
    version: "",
    image: "Ezekiel.png",
    level: 984,
    speed: 5,
    style: ["Magic", "Melee"],
    size: 3,
    max_hit: "77",
    skills: { atk: 250, def: 200, hp: 3000, magic: 200, ranged: 80, str: 150 },
    offensive: { atk: 280, magic: 250, magic_str: 30, ranged: 0, ranged_str: 0, str: 80 },
    defensive: {
      flat_armour: 0,
      crush: 35,
      magic: 200,
      heavy: 320,
      standard: 370,
      light: 445,
      slash: 90,
      stab: 150,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 25 },
  },

  // Bork — second-boss choice, fought alongside the Smorks. Since 2026-10-26
  // the wiki lists flat armour "8-14 (Base), 0 (Stunned)" and magic
  // resistance "0-6": both start at 8 / 0 with the Smorks at full health and
  // gain 2 for every 25% of the Smorks' health lost. The Base phase carries
  // the starting 8 (the engine has no magic-resistance slot); Stunned is 0.
  // Was 12 at launch, 10 from 2026-10-20 23:47 UTC. Crush defence went
  // 10 → 20 on 2026-10-21 and back to 10 on 2026-10-26 18:48 UTC.
  // Source: https://oldschool.runescape.wiki/w/Bork
  // Flat armour and magic resistance grow as the Smorks lose health: 8 / 0
  // at full health, +2 each per 25% lost (the wiki: "flatarmour = 8-14
  // (Base), 0 (Stunned)", "magicresistance = 0-6"). One version per quarter,
  // as the wiki calc's phases have it. Stunned: no flat armour or magic
  // resistance, and -50 on the stab / slash / crush defence bonuses (wiki
  // calc #1018, 18 Nov 2026, checked against the monster examine; it was -100
  // from #1002). Melee always hits a stunned Bork (data/monsters/hit-rules.ts).
  // HP 1500 → 1650 in the 11 Nov 2026 balance update.
  {
    id: 16640,
    name: "Bork",
    version: "Base",
    image: "Bork.png",
    level: 871,
    speed: 7,
    style: ["Crush"],
    size: 4,
    max_hit: "31 (Drum beat), 52 (Stomp)",
    skills: { atk: 200, def: 300, hp: 1650, magic: 90, ranged: 200, str: 200 },
    offensive: { atk: 100, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 40 },
    defensive: {
      flat_armour: 8,
      magic_resistance: 0,
      crush: 10,
      magic: 300,
      heavy: 5,
      standard: 50,
      light: 80,
      slash: 130,
      stab: 140,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 40 },
  },
  {
    id: 16640,
    name: "Bork",
    version: "Smorks 75% - 50%",
    image: "Bork.png",
    level: 871,
    speed: 7,
    style: ["Crush"],
    size: 4,
    max_hit: "31 (Drum beat), 52 (Stomp)",
    skills: { atk: 200, def: 300, hp: 1650, magic: 90, ranged: 200, str: 200 },
    offensive: { atk: 100, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 40 },
    defensive: {
      flat_armour: 10,
      magic_resistance: 2,
      crush: 10,
      magic: 300,
      heavy: 5,
      standard: 50,
      light: 80,
      slash: 130,
      stab: 140,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 40 },
  },
  {
    id: 16640,
    name: "Bork",
    version: "Smorks 50% - 25%",
    image: "Bork.png",
    level: 871,
    speed: 7,
    style: ["Crush"],
    size: 4,
    max_hit: "31 (Drum beat), 52 (Stomp)",
    skills: { atk: 200, def: 300, hp: 1650, magic: 90, ranged: 200, str: 200 },
    offensive: { atk: 100, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 40 },
    defensive: {
      flat_armour: 12,
      magic_resistance: 4,
      crush: 10,
      magic: 300,
      heavy: 5,
      standard: 50,
      light: 80,
      slash: 130,
      stab: 140,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 40 },
  },
  {
    id: 16640,
    name: "Bork",
    version: "Smorks 25% - 0%",
    image: "Bork.png",
    level: 871,
    speed: 7,
    style: ["Crush"],
    size: 4,
    max_hit: "31 (Drum beat), 52 (Stomp)",
    skills: { atk: 200, def: 300, hp: 1650, magic: 90, ranged: 200, str: 200 },
    offensive: { atk: 100, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 40 },
    defensive: {
      flat_armour: 14,
      magic_resistance: 6,
      crush: 10,
      magic: 300,
      heavy: 5,
      standard: 50,
      light: 80,
      slash: 130,
      stab: 140,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 40 },
  },
  {
    id: 16640,
    name: "Bork",
    version: "Stunned",
    image: "Bork.png",
    level: 871,
    speed: 7,
    style: ["Crush"],
    size: 4,
    max_hit: "31 (Drum beat), 52 (Stomp)",
    skills: { atk: 200, def: 300, hp: 1650, magic: 90, ranged: 200, str: 200 },
    offensive: { atk: 100, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 40 },
    defensive: {
      flat_armour: 0,
      magic_resistance: 0,
      crush: -40,
      magic: 300,
      heavy: 5,
      standard: 50,
      light: 80,
      slash: 80,
      stab: 90,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 40 },
  },

  // The Smorks — Bork's groupies, fought in the same room. 85% weak to Earth,
  // 2 flat armour (added to the wiki 2026-10-20 23:48 UTC). HP 600 → 650 in
  // the 11 Nov 2026 balance update.
  // Source: https://oldschool.runescape.wiki/w/Smork
  {
    id: 16641,
    name: "The Smorks",
    version: "",
    image: "The Smorks.png",
    level: 640,
    speed: 7,
    style: ["Ranged", "Magic"],
    size: 3,
    max_hit: "",
    skills: { atk: 1, def: 220, hp: 650, magic: 185, ranged: 185, str: 1 },
    offensive: { atk: 0, magic: 185, magic_str: 35, ranged: 250, ranged_str: 30, str: 0 },
    defensive: {
      flat_armour: 2,
      crush: 160,
      magic: 400,
      heavy: 80,
      standard: 150,
      light: 80,
      slash: 170,
      stab: 220,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 85 },
  },

  // Moia — third-boss choice (vs Dreadnoth). A necromancer with low melee and
  // magic defence bonuses, 80% weak to Air (added to the wiki 2026-10-20
  // 23:58 UTC; the launch infobox had no weakness). Attack style "Ranged,
  // Magic" filled in 2026-10-26. HP 785 → 1900 and magic strength bonus 15
  // from the 2026-10-30 cache fix (weirdgloop's snapshot still has 785).
  // Source: https://oldschool.runescape.wiki/w/Moia
  {
    id: 16667,
    name: "Moia",
    version: "",
    image: "Moia.png",
    level: 1064,
    speed: 5,
    style: ["Ranged", "Magic"],
    size: 3,
    max_hit: "32 (Ranged), 44 (Magic)",
    skills: { atk: 1, def: 195, hp: 1900, magic: 350, ranged: 200, str: 1 },
    offensive: { atk: 0, magic: 300, magic_str: 15, ranged: 350, ranged_str: 35, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 15,
      magic: 30,
      heavy: 140,
      standard: 120,
      light: 60,
      slash: 110,
      stab: 20,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "air", severity: 80 },
  },

  // Dreadnoth the Jellied — third-boss choice (vs Moia). A partially summoned
  // demon sealed in jelly, tagged Demon on the wiki since 2026-10-20 23:48 UTC
  // (the launch infobox had no attribute). Since 2026-10-26 the page states
  // "75% demonbane resistance" (Emberlight's +70% becomes +17.5%), carried
  // as a 25% vulnerability in demonbane-vulnerability.ts. 85% weak to Fire.
  // Max hit 45 and attack style "Melee, Ranged" filled in the same day.
  // Source: https://oldschool.runescape.wiki/w/Dreadnoth_the_Jellied
  {
    id: 16665,
    name: "Dreadnoth the Jellied",
    version: "",
    image: "Dreadnoth the Jellied.png",
    level: 888,
    speed: 4,
    style: ["Melee", "Ranged"],
    size: 5,
    max_hit: "45",
    skills: { atk: 280, def: 125, hp: 2100, magic: 220, ranged: 250, str: 285 },
    offensive: { atk: 185, magic: 0, magic_str: 0, ranged: 180, ranged_str: 20, str: 35 },
    defensive: {
      flat_armour: 0,
      crush: 5,
      magic: 20,
      heavy: 80,
      standard: 80,
      light: 100,
      slash: 20,
      stab: 15,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 85 },
  },

  // Xarth — fourth-boss choice (vs the Dagon'hai). A tormented demon
  // with 20% demonbane resistance (Strategies page; weirdgloop codes 80%, see
  // demonbane-vulnerability.ts), 85% weak to Water. Attack styles and the
  // offensive bonuses were added 2026-10-21 22:59 UTC; attack speed 4 and the
  // Melee style followed on 2026-10-26. The 2026-10-30 cache fix rewrote the
  // bonuses: strbns 225 → 30, mbns 350 → 0, rngbns blank → 30.
  // Source: https://oldschool.runescape.wiki/w/Xarth
  {
    id: 16684,
    name: "Xarth",
    version: "",
    image: "Xarth.png",
    level: 912,
    speed: 4,
    style: ["Magic", "Ranged", "Melee"],
    size: 3,
    max_hit: "36 (Magic), 34 (Ranged), 34 (Melee), 67+ (Explosion)",
    skills: { atk: 250, def: 170, hp: 2450, magic: 350, ranged: 220, str: 225 },
    offensive: { atk: 150, magic: 250, magic_str: 0, ranged: 250, ranged_str: 30, str: 30 },
    defensive: {
      flat_armour: 0,
      crush: 20,
      magic: 205,
      heavy: 155,
      standard: 230,
      light: 125,
      slash: 105,
      stab: 60,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "water", severity: 85 },
  },

  // Ocellus — the final boss, a fallen Guardian of Guthix (demon). Three
  // phases on the wiki. Phase 2 ("Gone crazed with power") had no stats
  // until 2026-10-26 18:50 UTC, when the infobox gave it 1000 HP, 250
  // Defence, combat level 0, attack speed 0, no Demon tag and its own
  // defensive bonuses; the strategy page says players "attack Ocellus via
  // disrupting the Blade" there with Ranged. Transcribed as given. Max hits
  // are versioned since 2026-12-02 (36 / 25 Portal / 30 Melee, 36 Magic), and
  // Phase 3's attack speed went 6 → 3. Phase 1 is the catalog default
  // (PREFERRED_VERSION in the build script).
  // Phase 3 Untethered and Phase 4 are not infobox versions: the page's
  // Defence Reduction section says his magic and ranged defence bonuses drop
  // to +100 "while he is airborne and during his enrage phase", and his
  // Defence resets to 166 on entering the final quadrant. The wiki calc models
  // the same two states as phases of Phase 3 (#1020, 23 Nov 2026: "Phase 3
  // Untethered", "Phase 4 Standard").
  // Source: https://oldschool.runescape.wiki/w/Ocellus
  {
    id: 16673,
    name: "Ocellus",
    version: "Phase 1",
    image: "Ocellus.png",
    level: 1121,
    speed: 5,
    style: ["Magic", "Ranged"],
    size: 3,
    max_hit: "36",
    skills: { atk: 1, def: 215, hp: 2500, magic: 350, ranged: 250, str: 1 },
    offensive: { atk: 1, magic: 150, magic_str: 0, ranged: 150, ranged_str: 0, str: 1 },
    defensive: {
      flat_armour: 0,
      crush: 60,
      magic: 100,
      heavy: 50,
      standard: 135,
      light: 50,
      slash: 95,
      stab: 150,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },
  {
    id: 16675,
    name: "Ocellus",
    version: "Phase 2",
    image: "Ocellus (phase 2).png",
    level: 0,
    speed: 0,
    style: ["Magic"],
    size: 3,
    max_hit: "25 (Portal)",
    skills: { atk: 1, def: 250, hp: 1000, magic: 220, ranged: 1, str: 1 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 10,
      magic: 100,
      heavy: 80,
      standard: 110,
      light: 100,
      slash: 120,
      stab: 150,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },
  {
    id: 16677,
    name: "Ocellus",
    version: "Phase 3",
    image: "Ocellus (phase 3).png",
    level: 1601,
    speed: 3,
    style: ["Magic", "Melee", "Ranged"],
    size: 3,
    max_hit: "30 (Melee), 36 (Magic)",
    skills: { atk: 325, def: 250, hp: 5250, magic: 300, ranged: 300, str: 250 },
    offensive: { atk: 150, magic: 350, magic_str: 10, ranged: 0, ranged_str: 0, str: 10 },
    defensive: {
      flat_armour: 0,
      crush: 30,
      magic: 200,
      heavy: 250,
      standard: 250,
      light: 250,
      slash: 100,
      stab: 150,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },
  {
    id: 16677,
    name: "Ocellus",
    version: "Phase 3 Untethered",
    image: "Ocellus (phase 3).png",
    level: 1601,
    speed: 3,
    style: ["Magic", "Melee", "Ranged"],
    size: 3,
    max_hit: "30 (Melee), 36 (Magic)",
    skills: { atk: 325, def: 250, hp: 5250, magic: 300, ranged: 300, str: 250 },
    offensive: { atk: 150, magic: 350, magic_str: 10, ranged: 0, ranged_str: 0, str: 10 },
    defensive: {
      flat_armour: 0,
      crush: 30,
      magic: 100,
      heavy: 100,
      standard: 100,
      light: 100,
      slash: 100,
      stab: 150,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },
  {
    id: 16677,
    name: "Ocellus",
    version: "Phase 4",
    image: "Ocellus (phase 3).png",
    level: 1601,
    speed: 3,
    style: ["Magic", "Melee", "Ranged"],
    size: 3,
    max_hit: "30 (Melee), 36 (Magic)",
    skills: { atk: 325, def: 166, hp: 5250, magic: 300, ranged: 300, str: 250 },
    offensive: { atk: 150, magic: 350, magic_str: 10, ranged: 0, ranged_str: 0, str: 10 },
    defensive: {
      flat_armour: 0,
      crush: 30,
      magic: 100,
      heavy: 100,
      standard: 100,
      light: 100,
      slash: 100,
      stab: 150,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },

  // Dagon'hai Elder — fourth-boss choice (vs Xarth), fought with two Monks;
  // the three share one health pool. Stats added to the wiki 2026-10-21
  // 20:32 UTC; attack speed 6 and attack style "Magic, Ranged" sorted out
  // on 2026-10-26 (the speed had been misfiled in the style field). The
  // 2026-10-30 cache fix moved the misfiled bonuses too: magic accuracy
  // 1 → 250, ranged accuracy blank → 180, ranged strength 180 → 0 (the Monks
  // share the block). Immune to poison, venom and the cannon; no elemental
  // weakness listed.
  // Source: https://oldschool.runescape.wiki/w/Dagon'hai_Elder
  {
    id: 16643,
    name: "Dagon'hai Elder",
    version: "",
    image: "Dagon'hai Elder.png",
    level: 427,
    speed: 6,
    style: ["Magic", "Ranged"],
    size: 2,
    max_hit: "30 (Magic), 27 (Ranged)",
    skills: { atk: 1, def: 100, hp: 640, magic: 290, ranged: 260, str: 1 },
    offensive: { atk: 0, magic: 250, magic_str: 0, ranged: 180, ranged_str: 0, str: 1 },
    defensive: {
      flat_armour: 0,
      crush: 50,
      magic: 100,
      heavy: 80,
      standard: 80,
      light: 80,
      slash: 50,
      stab: 50,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },

  // Dagon'hai Monk — the Elder's two companions. The wiki's Staff (ids
  // 16645-16646) and Book (16647-16648) versions carry identical stats, so
  // the catalog collapses them to one entry. Stats added 2026-10-21 20:32 UTC;
  // attack style Magic and max hits filled in on 2026-11-30.
  // Source: https://oldschool.runescape.wiki/w/Dagon'hai_Monk
  {
    id: 16645,
    name: "Dagon'hai Monk",
    version: "Staff",
    image: "Dagon'hai Monk (staff).png",
    level: 427,
    speed: 6,
    style: ["Magic"],
    size: 2,
    max_hit: "27 (Zamorak), 55 (Bandos)",
    skills: { atk: 1, def: 100, hp: 640, magic: 290, ranged: 260, str: 1 },
    offensive: { atk: 0, magic: 250, magic_str: 0, ranged: 180, ranged_str: 0, str: 1 },
    defensive: {
      flat_armour: 0,
      crush: 50,
      magic: 100,
      heavy: 80,
      standard: 80,
      light: 80,
      slash: 50,
      stab: 50,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },
  {
    id: 16647,
    name: "Dagon'hai Monk",
    version: "Book",
    image: "Dagon'hai Monk (book).png",
    level: 427,
    speed: 6,
    style: ["Magic"],
    size: 2,
    max_hit: "27 (Zamorak), 55 (Bandos)",
    skills: { atk: 1, def: 100, hp: 640, magic: 290, ranged: 260, str: 1 },
    offensive: { atk: 0, magic: 250, magic_str: 0, ranged: 180, ranged_str: 0, str: 1 },
    defensive: {
      flat_armour: 0,
      crush: 50,
      magic: 100,
      heavy: 80,
      standard: 80,
      light: 80,
      slash: 50,
      stab: 50,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },

  // -------------------------------------------------------------------------
  // Side NPCs (added 2026-11-01). Everything players actually hit during a
  // room besides the boss. All sit under the catalog's 200 HP floor and are
  // admitted by id in scripts/build-monster-catalog.ts (TFA_SIDE_NPC_IDS).
  // Infobox fields the wiki leaves blank are filled from weirdgloop's
  // monsters.json entry for the same id (its 24 Oct snapshot has all eight);
  // nothing here is estimated. Spawn counts are not modelled; HP grows with
  // team size only where the wiki says how (the Inert Guardian, see
  // data/monsters/team-scaling.ts).
  // -------------------------------------------------------------------------

  // Inert Guardian — the four batteries around the Archive Guardian's room.
  // Destroying one deals 40% of the boss's shield (and up to 15% of its
  // health in the enrage). Two can be hit with melee, one only with Ranged or
  // Magic; the fourth is left to the boss's laser. Infobox added to the wiki
  // on 2026-12-08 (not in weirdgloop yet): 150 HP after the 11 Nov "-30 base
  // HP" change, -4 flat armour (every landed melee / ranged hit deals 4 more,
  // see lib/dps/flat-armour.ts), 100% weak to Earth. Combat level and attack
  // speed are "N/A" / "No" on the wiki, 0 here. HP grows with team size (+45%
  // at 3 players, +42% per extra player, Mod Ash): data/monsters/team-scaling.ts.
  // Source: https://oldschool.runescape.wiki/w/Inert_Guardian
  {
    id: 16662,
    name: "Inert Guardian",
    version: "",
    image: "Inert Guardian.png",
    level: 0,
    speed: 0,
    style: [],
    size: 2,
    max_hit: "0",
    skills: { atk: 1, def: 50, hp: 150, magic: 50, ranged: 1, str: 1 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: -4,
      crush: -20,
      magic: -20,
      heavy: -20,
      standard: 20,
      light: 0,
      slash: 20,
      stab: 0,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 100 },
  },

  // Undead binder — Moia's summons; the enrage-phase targets. 80% weak to
  // Fire. The wiki's infobox was one mangled line until 2026-11-22; it now
  // lists every field (heavy defence 20, Crush, max hit 22) and matches.
  // Undead per weirdgloop (the infobox carries no attribute).
  // Source: https://oldschool.runescape.wiki/w/Undead_binder
  {
    id: 16670,
    name: "Undead binder",
    version: "",
    image: "Undead binder.png",
    level: 135,
    speed: 5,
    style: ["Crush"],
    size: 1,
    max_hit: "22",
    skills: { atk: 1, def: 225, hp: 95, magic: 50, ranged: 1, str: 170 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 15 },
    defensive: {
      flat_armour: 0,
      crush: 10,
      magic: -20,
      heavy: 20,
      standard: 90,
      light: 30,
      slash: 15,
      stab: 12,
    },
    attributes: ["undead"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 80 },
  },

  // Jelly — Dreadnoth's mini-jellies (prayer-draining, like Tz-Kihs). Demon,
  // 60% weak to Fire, negative heavy / light ranged defence.
  // Source: https://oldschool.runescape.wiki/w/Jelly_(Dreadnoth)
  {
    id: 16666,
    name: "Jelly (Dreadnoth)",
    version: "",
    image: "Jelly (Dreadnoth).png",
    level: 101,
    speed: 5,
    style: ["Crush"],
    size: 1,
    max_hit: "17",
    skills: { atk: 200, def: 100, hp: 61, magic: 100, ranged: 1, str: 160 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 0,
      magic: 15,
      heavy: -50,
      standard: 18,
      light: -45,
      slash: 5,
      stab: 4,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 60 },
  },

  // Corpse — Xarth's reanimated healers. Two wiki versions: Normal (+100
  // melee defence, 40% weak to Water) and Doused after a water spell (-20
  // melee defence, 100% weak to Fire). Undead per weirdgloop (the wiki
  // infobox carries no attribute; the page says Undead Grasp freezes them).
  // Normal is listed first so the equal-HP tie-break keeps it the default.
  // Source: https://oldschool.runescape.wiki/w/Corpse_(Xarth)
  {
    id: 16687,
    name: "Corpse (Xarth)",
    version: "Normal",
    image: "Corpse (Xarth).png",
    level: 89,
    speed: 0,
    style: [],
    size: 1,
    max_hit: "0",
    skills: { atk: 50, def: 100, hp: 62, magic: 100, ranged: 1, str: 40 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 100,
      magic: 0,
      heavy: 80,
      standard: 80,
      light: -20,
      slash: 100,
      stab: 100,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "water", severity: 40 },
  },
  {
    id: 16688,
    name: "Corpse (Xarth)",
    version: "Doused",
    image: "Corpse (Xarth).png",
    level: 89,
    speed: 0,
    style: [],
    size: 1,
    max_hit: "0",
    skills: { atk: 50, def: 100, hp: 62, magic: 100, ranged: 1, str: 40 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: -20,
      magic: 0,
      heavy: 80,
      standard: 80,
      light: -20,
      slash: -20,
      stab: -20,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "fire", severity: 100 },
  },

  // Void Siphon — Ocellus Phase 3; heals him unless killed, heals the killer
  // 22. Ranged max-hits it. +50 melee defence, nothing else listed.
  // Source: https://oldschool.runescape.wiki/w/Void_Siphon
  {
    id: 16679,
    name: "Void Siphon",
    version: "",
    image: "Void Siphon.png",
    level: 138,
    speed: 0,
    style: [],
    size: 1,
    max_hit: "",
    skills: { atk: 1, def: 175, hp: 44, magic: 300, ranged: 1, str: 1 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 50,
      magic: 0,
      heavy: 0,
      standard: 0,
      light: 0,
      slash: 50,
      stab: 50,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: null,
  },

  // Void Rift — Ocellus Phase 3; killing it resets the attack cooldown.
  // Melee always max-hits it: every defence bonus is 0. 75% weak to Earth.
  // Size is blank on the wiki (0 upstream); 1 like its siblings.
  // Source: https://oldschool.runescape.wiki/w/Void_Rift
  {
    id: 16678,
    name: "Void Rift",
    version: "",
    image: "Void Rift.png",
    level: 138,
    speed: 0,
    style: [],
    size: 1,
    max_hit: "",
    skills: { atk: 1, def: 175, hp: 44, magic: 300, ranged: 1, str: 1 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 0,
      magic: 0,
      heavy: 0,
      standard: 0,
      light: 0,
      slash: 0,
      stab: 0,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 75 },
  },

  // Void Augmenter — Ocellus Phase 3; killing it boosts the killer's combat
  // stats. Magic max-hits it only with enough accuracy: 300 Magic level,
  // +50 melee / heavy / standard defence, 0 magic and light. 75% weak to Earth.
  // Does not attack (the wiki listed a 1 max hit Crush attack until 2026-11-30).
  // Source: https://oldschool.runescape.wiki/w/Void_Augmenter
  {
    id: 16680,
    name: "Void Augmenter",
    version: "",
    image: "Void Augmenter.png",
    level: 138,
    speed: 0,
    style: [],
    size: 1,
    max_hit: "",
    skills: { atk: 1, def: 175, hp: 44, magic: 300, ranged: 1, str: 1 },
    offensive: { atk: 0, magic: 0, magic_str: 0, ranged: 0, ranged_str: 0, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 50,
      magic: 0,
      heavy: 50,
      standard: 50,
      light: 0,
      slash: 50,
      stab: 50,
    },
    attributes: [],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "earth", severity: 75 },
  },

  // Imp — the Dagon'hai Elder's rift summons. The wiki filled in the infobox
  // on 2026-11-27 (page now "Imp (The Dagon'hai)"): Defence 50, Magic 125,
  // every defence bonus 0, Demon, 50% weak to Water; weirdgloop still has 0
  // for every level and bonus. The page also says players always deal their
  // max hit on imps; neither this site nor the wiki calc models that yet.
  // The catalog keeps the old name so its link does not change.
  // Source: https://oldschool.runescape.wiki/w/Imp_(The_Dagon'hai)
  {
    id: 16650,
    name: "Imp (Dagon'hai Trio)",
    version: "",
    image: "Imp (Dagon'hai Trio).png",
    level: 168,
    speed: 4,
    style: ["Melee"],
    size: 1,
    max_hit: "20",
    skills: { atk: 250, def: 50, hp: 44, magic: 125, ranged: 66, str: 195 },
    offensive: { atk: 150, magic: 0, magic_str: 1, ranged: 1, ranged_str: 6, str: 0 },
    defensive: {
      flat_armour: 0,
      crush: 0,
      magic: 0,
      heavy: 0,
      standard: 0,
      light: 0,
      slash: 0,
      stab: 0,
    },
    attributes: ["demon"],
    immunities: TFA_IMMUNITIES,
    is_slayer_monster: false,
    weakness: { element: "water", severity: 50 },
  },
];

/** Side-NPC ids the catalog admits despite the HP floor (see the build script). */
export const TFA_SIDE_NPC_IDS: readonly number[] = [
  16662, // Inert Guardian
  16670, // Undead binder
  16666, // Jelly (Dreadnoth)
  16687, 16688, // Corpse (Xarth): Normal, Doused
  16679, // Void Siphon
  16678, // Void Rift
  16680, // Void Augmenter
  16650, // Imp (Dagon'hai Trio)
];
