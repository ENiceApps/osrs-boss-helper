# Persona run: first-time experience (2026-11-22)

Persona: `docs/persona.md` (Tomas)   Branch: `persona/first-time-experience`   Round limit: 5

Entry points, each from a cold start (site storage cleared):
1. **Plugin.** Installs "Boss Helper Bank Sync", clicks "Copy my bank", then "Open the Bank page", lands on `/bank` with his bank on the clipboard.
2. **Website.** Lands on `/` with no plugin and no bank.

Goal: a gear setup for a boss he has not done within 1 minute of landing; understands why and trusts it within 2 minutes. Giving up inside the first minute is a blocker. Clicks and screens are counted per entry point, at desktop and phone width.

Limits (what could not be tested for real):
- RuneLite can't run here. The persona agent gets the panel's wording quoted from `plugin/src/main/java/com/osrsbosshelper/BankSyncPanel.java` and `BankSyncPlugin.java`, and a clipboard payload in the plugin's v2 format: `docs/persona-runs/fixtures/tomas-bank.json` (71 items, 41m GP, base 85+ stats, whip/fang/Bandos/DHCB/blowpipe/swamp trident, no best-in-slot). "Paste" is simulated by putting the file's text into the paste box.
- Phone is the browser pane's 375x812 emulation, not a real phone.
- Dev server: the "dev" config on port 3000, already running from another chat in this same folder; this run uses that server.

Coordinator state: update this file after every step. On a wake-up, continue from the last finished step.

## Round 1
Persona verdict: NOT HAPPY on both entry points. No blockers; a setup arrived inside the minute everywhere (plugin route on phone borderline, 55-65s), the "why" and trust did not arrive by 2:00.

Counts (landing to first setup):
- Plugin: desktop 5 clicks + 1 paste, 3 pages + 1 scroll, ~40-50s. Phone 5 taps + 1 paste, 3 pages + 3 scrolls, ~55-65s.
- Website: desktop 1 click + 1 scroll, 2 pages, ~15-20s. Phone 3 taps + 2 typings, 2 pages + 2 scrolls, ~45s.

Entry 1 (plugin) issues:
- [major] /bank after loading: "Got it! 71 items loaded. Pick a boss and go!" is plain text, not a link; the only "Pick a boss →" is at the page bottom. He guessed "Bosses" in the nav.
- [major] /bank on landing: opens with "No bank loaded yet. The steps below take about two minutes!" and four install steps he has already done; paste box at the bottom edge (desktop) or below the fold (phone). Paste did not load on its own; needed "Load bank →" (agent filled the box with a tool, so real Ctrl+V is unverified).
- [major] Boss page, phone: "Hover a slot to see why. Click to swap." No hover on a phone; tapping opens a 1512-item picker with nothing marking what he owns. No "why" on the phone.
- [major] Maiden: blowpipe "Best 6.41 dps" vs "Melee 6.31 dps" contradicts guides with no sentence why; no Boss mechanics section; "~9m 6s a kill" with no word on teams.
- [major] Bosses list: raids are loose rooms and body parts (7 Chambers entries, several "CB 0"; Olm split into head/claws; ToB opens on a Hard Mode Verzik nylo). No one setup per raid.
- [major] Results assume "Rigour" without asking if he has it.
- [minor] Olm "MAX HIT 100", "KILLS / HR 32"; tooltip "6-tick" vs results "5 ticks"; Olm mechanics name Tbow/Masori/Scythe only; "Nothing worth buying at this budget" when he set no budget; list starts with "Combat dummy" and "Ditto (custom boss)"; "slug" in the search placeholder; Feedback button covers content on phone; "Tormented bracelet −0.07" as next best for ranged.
- Worked: bank loaded first try, name shown, Olm setup was all owned gear, desktop weapon tooltip ("+30% accuracy / +25% damage vs this dragon", "NEXT BEST OPTIONS") is the why he wants.

Entry 2 (website) issues:
- [major] Boss page: "This is the best setup you could buy for 10.0M, from scratch." He is not starting from scratch; no quick way to say what he already owns without the plugin.
- [major] Budget 40m at Cerberus: shopping list 9.71M → 34.2M for DPS 6.79 → 6.95, and the page does not say so.
- [major] Cerberus: crossbow over melee with no sentence why; "Slayer task bonus (optional)" though Cerberus is task-only; Rigour assumed.
- [major] Boss page, phone: first full screen is the "NO BANK LOADED" card; the setup is 1.5 screens down.
- [major] Home search, phone: "chambers" returns only Guardian and Lizardman shaman ("cb 0"); no Olm, no raid.
- [minor] Popular chips start with "Combat dummy", "Ditto (custom boss)"; no Chambers or ToB on home; Feedback button overlaps on phone; blank icons for a few seconds after a budget change; "Dragon hunter crossbow +1.63" next best with no out-of-budget note.
- Worked: one click from home to a priced setup; the shopping list; "No RuneLite? No problem!".

Problem picked (lead): **the "why" exists only inside desktop hover cards, and the style choice is never explained in words.**
- What Tomas sees. Phone with a bank: "Hover a slot to see why. Click to swap." He cannot hover; a tap opens the full item picker. Any width: tabs like "Best 6.41 dps / Melee 6.31 dps", then a paper doll; blowpipe at Maiden and crossbow at Cerberus against what guides say, and nothing says why that style won or that 6.41 vs 6.31 is nearly a tie. Desktop: the weapon hover card is good but only found by hovering the right slot; the generic weapon reason is jargon ("6-tick ranged weapon — every other slot is picked around it").
- What he expected. A sentence he could repeat to a friend, readable without hovering and before the numbers: what to use here and why it beats the obvious alternative. On his phone, a tap reaches the per-item reason. Mirror questions 2, 4, 5.
- Where it comes from. `components/LoadoutPanel.tsx:276-280` (hover-only hint at every width), `:199-245` (tabs carry only label and DPS; tab data built at `app/boss/[slug]/BossCockpit.tsx:511-530`). `components/EquipmentGrid.tsx:157-164` (why-card opens on mouse enter or focus only), `:168` (click goes to `onSlotClick` → `ItemPickerModal`, `BossCockpit.tsx:1430`), card content `:198-307`. `lib/loadout-explain.ts:132-201` `buildReasons`, `:210` `explainSlots` (per-slot reasons only, no style-level reason; jargon line `:141-143`). `BossCockpit.tsx:929-976` (`slotDetails` passed only to the doll). `components/ResultsPanel.tsx:326` onward opens on numbers.
- Fixed when (fresh Tomas, bank loaded, at Maiden, Olm, Cerberus): on a 375px phone, without hovering and within one screen of the loadout, he reads a plain sentence saying which style or weapon was picked and why, and it says so when styles are close. The weapon's per-item reason is at most 1 tap away and that tap does not open the 1512-item picker; swapping stays reachable. No hover wording on touch widths. Desktop shows the same sentence with 0 hovers; the hover card and next-best list still work. No "tick" or "roll" jargon, no em-dash, sounds like a player. Clicks and scrolls to first setup do not go up on any route; the doll is not pushed more than a few lines down on phone; no DPS number changes.

Backlog (lead's ranking): 2. /bank funnel for plugin arrivals (real Ctrl+V does not auto-load: `BankConnect.tsx:273-309`; plain-text success `:324-328`; "two minutes" message `app/bank/BankStatus.tsx:16`; steps above the paste box `app/bank/page.tsx:27-79`; plugin URL change would need a Hub release, so web-side only). 3. No-bank boss page on phone (`NoBankBanner.tsx:64-102`, "from scratch" `:81`). 4. Rigour assumed (saying so is in-loop; changing the default is ENice's call). 5. Picker does not mark owned items. 6. Budget overspend for a tiny gain (flagging in copy is in-loop; optimiser change is ENice's call). 7. Search alias "chambers → Olm" and quick-pick order. 8. Raids as loose rooms, team kill times: out of scope, raid rework in `docs/ROADMAP.md`. 9. Say what he owns without the plugin: ENice's call (new import path already planned). 10. Per-boss content gaps. 11. Minors.

Idea A (smallest change): a computed sentence where the hint is ("Toxic blowpipe is your best here, but it's close. Melee is only 0.10 dps behind..."), reusing the tooltip's reason string; on touch the first tap opens the why-card pinned to the bottom of the screen and a second tap opens the picker. About 90 lines.
Idea B (rethink): the column leads with a "pick" sentence ("Use your Toxic blowpipe here. Melee is about as good (6.31 vs 6.41 dps), so go with whichever you like more."), the hint is deleted, and a tap opens the why-card in the page under the doll with a "Swap this item" button. About 200 lines.

Winner and why: merged on B's base; Solver B builds, Solver A tests. B says what to do in plain words before any number (mirror Q2), gives a sentence he could repeat (Q4), and the in-page card with an explicit swap button works one-handed (Q5). Kept from A: the comparison as the fallback reason, and a one-line pointer to the slots. A lost because it leads with "X is your best" and pastes the mathy tooltip string, hides the picker behind a second tap on the same slot, pins a card where the Feedback button already overlaps, and deletes the weapon's generic reason outright.

Build spec (lead):
1. Pick sentence. Pure `explainPick(...)` in `lib/loadout-explain.ts` returning `string | null`; one `useMemo` in `BossCockpit.tsx`, passed to `LoadoutPanel` as `pickSentence`; replaces the hint at `LoadoutPanel.tsx:276-280`; body text (`text-sm text-osrs-brown`), same at every width, at most 3 lines at 375px. Runner-up = best available tab of a different style from the active set (never the pick's own style). Close = runner-up within 3% of the pick's DPS.
   - Close call: "Use your Toxic blowpipe here. Melee is about as good (6.31 vs 6.41 dps), so go with whichever you like more."
   - Clear win, known bonus: "Use your Dragon hunter crossbow here. It hits a lot harder on dragons, and Olm is one." No gap clause.
   - Clear win, no bonus (Cerberus): "Use your X here. Your best melee setup does about N% less damage." N is a whole number.
   - No runner-up: "Use your X here. It's the best damage you've got for this boss."
   - Weapon not owned, bank loaded: "The top pick here is a X, which you'd need to buy." plus the same second sentence.
   - No bank (budget mode): "Use a X here." plus the same second sentence.
   - Boss name (`monster.name`) only where it reads naturally, else "this boss".
   - Bonus phrases: a small map from the existing `conditionalBonuses` flags to dragons, demons, undead, leafy monsters. Fang: "It gets two chances to hit, so it misses a lot less." Twisted bow: "It hits harder the higher a boss's Magic level, and this one's is high." only when the existing Tbow logic shows a real bonus. Any reason without a plain phrase falls back to the comparison. Never paste the tooltip's "+30% accuracy / +25% damage" string.
   - Style tab that is not the top pick: "This is your best melee setup. Ranged is the top pick here." If close: "... Ranged is the top pick here, but only just." If the tab is the top pick's style, use the Best-tab sentence.
   - Edited loadout: null, render nothing. Magic: name the weapon, not the spell.
2. Pointer line. One muted caption under the sentence, all widths, no device detection: "Tap or hover an item to see why it was picked." Only when `slotDetails` exists.
3. Slots (`EquipmentGrid.tsx`). Mouse unchanged. Touch (`pointerType` from `onPointerDown`, per event): tap on a filled slot pins it and does not call `onSlotClick`; the same card body renders in-flow, full width, under the doll; same slot again closes, another slot switches; closes when set or tab changes; empty slots open the picker directly. Extract `:198-307` into `SlotWhyCard` in the same file for both versions. Touch card footer: a real button "Swap this item" that opens the picker (the italic "click slot for all options" stays for mouse). Next-best rows stay tappable; the lazy `alternatives` memo keys on the pinned slot too. Guards: focus and emulated mouseenter on touch must not open a second side card; everything inert when `slotDetails` or `onSlotClick` is missing (`HybridPanel` exactly as today).
4. Tooltip wording (`lib/loadout-explain.ts`): `:142` → "the rest of the setup is built around this weapon"; `:165` and `:194` → "gets two chances to hit, so it misses a lot less" (`:194` keeps "after a miss, your next cast ..."); remove the em-dash at `:191`.
5. Wording rules: no "tick", "roll", "accuracy roll"; no em-dashes, semicolons or exclamation stacks; second person, short, like a clanmate; "dps" only inside the close-call bracket.
6. Out of bounds: no DPS, optimiser or tab-data changes; no owned marks in the picker; no `/bank` or banner changes; no Feedback button changes.
7. Tests. Unit: close call; clear win with bonus; clear win without bonus (percent); no runner-up; non-best tab both variants; edited → null; unowned with a bank; no bank; regex check for no "tick", "roll" or em-dash in any output or reason string. Browser at 375x812 and desktop on Maiden, Great Olm, Cerberus with the fixture bank, plus one no-bank page and the hybrid panel: sentence visible with 0 hovers or taps within the first screen of the loadout; on touch 1 tap on the weapon shows the why and no picker, picker in 2 taps; desktop hover and click unchanged; doll moves down by no more than the sentence's net lines; every DPS number identical; landing-to-setup click counts unchanged.

Built: see the round 1 commit on the branch. Tests: 75 files / 1206 tests pass, `tsc --noEmit` clean, eslint clean on the six changed files. No DPS number changed (Maiden 6.41 / 6.31 / 6.41 / 3.62, Olm 7.02 / 2.73 / 7.02 / 0.50, Cerberus with bank 7.34 / 7.34 / 6.76 / 4.11).
- Tester pass 1: FAIL. `tests/leafy.test.ts` pinned a reworded string; the sentence stayed up after switching attack style (Longrange 4.27 dps); a closed pinned card came back after "Refresh loadout"; pinned slot had no visible ring; "a Burning claws"; "this boss" for ordinary monsters; 22px touch rows.
- Tester pass 2: PASS after fixes (sentence hides whenever the shown result differs from the tab: gear edit, non-default attack style or prayer; pin cleared for real; gold ring; "the X" instead of "a X"; "and this is one" for non-bosses; 44px rows and button in the touch card).
- Tester pass 3: PASS after the lead's changes.

Lead review: CHANGES, then approved on the tester's confirmation. Accepted "the" over "a", close call beating the bonus phrase, and "this is one" for non-bosses. Asked for: Salve phrase "Keep the Salve amulet on too, since it makes you hit a lot harder on undead."; generic weapon reason "the rest of the setup is built around this weapon, so use the tabs up top to compare styles"; weapon card list heading "if you swap only the weapon" (other slots keep "next best options"), because "Osmumten's fang −1.55" under "melee is about as good" read as a contradiction.

Sentences seen live: Maiden "Use your Toxic blowpipe here. Melee is about as good (6.31 vs 6.41 dps), so go with whichever you like more."; Olm "Use your Dragon hunter crossbow here. It hits a lot harder on dragons, and Olm is one."; Cerberus with bank "Use your Osmumten's fang here. It gets two chances to hit, so it misses a lot less."; Cerberus no bank "Use the Dragon crossbow here. The best melee setup for this budget does about 11% less damage."

Not verified: touch pinning was exercised with synthetic touch pointer events only (the pane's phone emulation sends mouse clicks), so a real phone is the first true test. The "which you'd need to buy" sentence and the Salve phrase never appeared live with this fixture; unit-tested only.

Backlog additions: picking a prayer other than Rigour hides the sentence while the tabs keep Rigour numbers (Best 6.41 vs Results 6.00), filed under "Rigour assumed". Minors: "proc" in the bolt reason; "Amethyst dart −1.58" as a weapon alternative on the blowpipe card; 2px sideways overflow at 375px from the header's theme swatches (`components/AccentPicker.tsx`, `components/AppHeader.tsx:74`), present before this round.

Test caveats from the agent: dev-server lag of 1-3s on nav and filters not counted; desktop pane was about 800x600.
