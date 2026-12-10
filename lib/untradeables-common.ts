// The "Untradeables you own" checklist used to open on the best item per slot,
// which for most styles is endgame gear (Soulreaper axe, Infernal cape). A
// mid-game player owns none of that and plenty of the things below, so those
// lead the list in their own group. Order here is the order they show in.
//
// Matching is by NAME, not id: the catalog carries several ids per item
// (normal / broken / locked), and the checklist keeps whichever one its dedupe
// lands on. The ids are the normal versions, kept for reference and tests.

export interface CommonUntradeable {
  id: number;
  name: string;
}

export const COMMON_UNTRADEABLES: CommonUntradeable[] = [
  { id: 6570, name: "Fire cape" },
  { id: 7462, name: "Barrows gloves" },
  { id: 12954, name: "Dragon defender" },
  { id: 8850, name: "Rune defender" },
  { id: 10551, name: "Fighter torso" },
  { id: 22109, name: "Ava's assembler" },
  { id: 10499, name: "Ava's accumulator" },
  { id: 21791, name: "Imbued Saradomin cape" },
  { id: 21793, name: "Imbued Guthix cape" },
  { id: 21795, name: "Imbued Zamorak cape" },
  { id: 12608, name: "Book of War" },
  { id: 12610, name: "Book of Law" },
  { id: 12612, name: "Book of Darkness" },
  { id: 3840, name: "Holy book" },
  { id: 3842, name: "Unholy book" },
  { id: 3844, name: "Book of Balance" },
];

export const COMMON_GROUP_SLOT = "common";
export const COMMON_GROUP_LABEL = "Most people have these";

export interface UntradeableOptionLike {
  itemId: number;
  name: string;
}

export interface UntradeableGroupLike<T extends UntradeableOptionLike> {
  slot: string;
  /** Heading to show in place of the slot name. */
  label?: string;
  items: T[];
}

/**
 * Pull the common untradeables out of the per-slot lists into one leading
 * group, then cut each slot to `perSlot`.
 *
 * `slots` holds every option that already passed the caller's filters (style,
 * requirements, untradeable), best first. Nothing is added here, so an item
 * the filters dropped never shows up, and nothing is listed twice. The common
 * group is taken BEFORE the per-slot cut, so a Fire cape that six better capes
 * would have pushed off the list still makes it.
 */
export function leadWithCommon<T extends UntradeableOptionLike>(
  slots: Array<{ slot: string; items: T[] }>,
  perSlot: number,
  common: CommonUntradeable[] = COMMON_UNTRADEABLES,
): Array<UntradeableGroupLike<T>> {
  const rank = new Map(common.map((c, i) => [c.name, i]));
  const lead: T[] = [];
  const rest: Array<UntradeableGroupLike<T>> = [];
  for (const { slot, items } of slots) {
    const others: T[] = [];
    for (const item of items) {
      if (rank.has(item.name)) lead.push(item);
      else others.push(item);
    }
    const cut = others.slice(0, perSlot);
    if (cut.length > 0) rest.push({ slot, items: cut });
  }
  if (lead.length === 0) return rest;
  lead.sort((a, b) => rank.get(a.name)! - rank.get(b.name)!);
  return [{ slot: COMMON_GROUP_SLOT, label: COMMON_GROUP_LABEL, items: lead }, ...rest];
}

/**
 * The words for the line under the pick sentence that says what a no-bank
 * setup assumes. Split into parts so the page can turn each thing that changes
 * the setup into a link. Rendered in order:
 * `lead + levelsLink + afterLevels + budgetLink + afterBudget + prayerLink +
 * afterPrayer + ownLink`, then `beforeTask + taskLink` when there is a task
 * link, then `"."`, then `offerLead + offerLink + "."` when there is an offer.
 *
 *   "All bought new for 10.0M, with 99 stats and Piety on. Change the budget
 *    or the prayer, or tick what you own."
 *   "Bought new for 10.0M on top of what you ticked, with your levels and
 *    Piety on, while on a slayer task. Change the budget, the prayer, what
 *    you ticked or the task."
 *   "... Change the budget, the prayer or what you ticked. On a slayer task?
 *    Switch it on."
 */
export interface SetupBasisParts {
  lead: string;
  /** Opens "Your levels": "99 stats" until he sets them, then "your levels". */
  levelsLink: string;
  afterLevels: string;
  budgetLink: string;
  afterBudget: string;
  prayerLink: string;
  afterPrayer: string;
  /** Opens "What you've got". */
  ownLink: string;
  /** Only when the setup leans on the slayer task bonus. */
  beforeTask?: string;
  /** Switches "On slayer task" off. */
  taskLink?: string;
  /** Only when he owns a slayer helm and the task is off. */
  offerLead?: string;
  /** Switches "On slayer task" on. */
  offerLink?: string;
}

export interface SetupBasisExtras {
  /** He has typed his levels (or said which prayers he lacks). */
  levelsSet?: boolean;
  /**
   * Said in place of "<prayer> on" when the prayer in use is a long-named
   * fallback: "no Piety" reads better than "Ultimate Str + Incredible
   * Reflexes on" and keeps the line short on a phone.
   */
  prayerPhrase?: string;
  /** Off task, a slayer monster, and a slayer helm among his ticked gear. */
  offerTask?: boolean;
}

export function setupBasisParts(
  mode: "budget" | "wildy-risk",
  budgetText: string,
  /** Offensive prayer name, or null when none is on. */
  prayerName: string | null,
  /** At least one item is ticked as owned, so not all of it is bought. */
  hasTicked = false,
  /** The setup on screen gets the slayer task bonus (helm worn, on task). */
  taskBonus = false,
  extras: SetupBasisExtras = {},
): SetupBasisParts {
  const prayer = extras.prayerPhrase ?? (prayerName ? `${prayerName} on` : "no prayer");
  const start = hasTicked ? "Bought new" : "All bought new";
  const ticked = hasTicked ? " on top of what you ticked" : "";
  const spend = mode === "wildy-risk" ? `under a ${budgetText} risk cap` : `for ${budgetText}`;
  const task = taskBonus ? ", while on a slayer task" : "";
  const ownLink = hasTicked ? "what you ticked" : "tick what you own";
  // A list of three or four reads "a, b, c or d". With nothing ticked and no
  // task it stays the old two plus an invitation: "a or b, or tick what you own".
  const list = hasTicked || taskBonus;
  // The offer only makes sense while the task is off.
  const offer = extras.offerTask === true && !taskBonus;
  return {
    lead: `${start} ${spend}${ticked}, with `,
    levelsLink: extras.levelsSet ? "your levels" : "99 stats",
    afterLevels: ` and ${prayer}${task}. Change `,
    budgetLink: mode === "wildy-risk" ? "the cap" : "the budget",
    afterBudget: list ? ", " : " or ",
    prayerLink: "the prayer",
    afterPrayer: taskBonus ? ", " : list ? " or " : ", or ",
    ownLink,
    ...(taskBonus ? { beforeTask: " or ", taskLink: "the task" } : {}),
    ...(offer ? { offerLead: " On a slayer task? ", offerLink: "Switch it on" } : {}),
  };
}

/** The whole basis line as plain text (what the parts spell out). */
export function setupBasisText(p: SetupBasisParts): string {
  const offer = p.offerLink ? `${p.offerLead ?? ""}${p.offerLink}.` : "";
  return `${p.lead}${p.levelsLink}${p.afterLevels}${p.budgetLink}${p.afterBudget}${p.prayerLink}${p.afterPrayer}${p.ownLink}${p.beforeTask ?? ""}${p.taskLink ?? ""}.${offer}`;
}
