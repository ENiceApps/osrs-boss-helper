// Pure parsing for scripts/check-game-updates.ts (no network, unit-tested).

export interface NewsPost {
  title: string;
  category: string;
  link: string;
  /** ISO timestamp. The feed only carries the day, so this is midnight UTC. */
  publishedAt: string;
}

export interface FlaggedLine {
  text: string;
  /** Catalog names (bosses, monsters, gear, spells, prayers) in the line. */
  names: string[];
  /** Combat words in the line ("max hit", "accuracy", ...). */
  words: string[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const hex = code[1].toLowerCase() === "x";
    return String.fromCodePoint(parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10));
  });
}

export function parseNewsFeed(xml: string): NewsPost[] {
  const field = (item: string, tag: string) =>
    decodeEntities(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(item)?.[1] ?? "").trim();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => ({
    title: field(item, "title"),
    category: field(item, "category"),
    link: field(item, "link"),
    publishedAt: new Date(field(item, "pubDate")).toISOString(),
  }));
}

/** Wikitext to plain lines: links and bold unwrapped, templates, files and
 *  table markup dropped, bullets kept so nesting still reads. */
export function plainLines(wikitext: string): string[] {
  return decodeEntities(
    wikitext
      .replace(/\{\{[^{}]*\}\}/g, "")
      .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "")
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
      .replace(/\[https?:\S+ ([^\]]*)\]/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/'{2,}/g, ""),
  )
    .replace(/[\u2018\u2019]/g, "'")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /[a-z]/i.test(l) && !/^(\{\||\|\}|\|-|!|\||__)/.test(l));
}

/** "key = value" lines inside a page's Infobox templates. */
function infoboxFields(wikitext: string): Map<string, string> {
  const fields = new Map<string, string>();
  let box = "";
  for (const line of wikitext.split("\n")) {
    const open = /^\{\{(Infobox [A-Za-z ]+)/.exec(line);
    // Marked, because one page can hold two boxes of the same kind.
    if (open) box = `${open[1].trim()}${[...fields.keys()].some((k) => k.startsWith(`${open[1].trim()}/`)) ? "+" : ""}`;
    const kv = /^\|\s*([\w ]+?)\s*=\s*(.*)$/.exec(line);
    if (box && kv) fields.set(`${box}/${kv[1]}`, kv[2].trim());
    if (/^\}\}/.test(line)) box = "";
  }
  return fields;
}

/** What changed in a page's infoboxes, as "field: old -> new". Prose and gear
 *  tables are left out: they move weekly and rarely carry a stat. */
export function infoboxChanges(before: string, after: string): string[] {
  const a = infoboxFields(before);
  const b = infoboxFields(after);
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter((k) => (a.get(k) ?? "") !== (b.get(k) ?? ""))
    .map((k) => `${k}: ${a.get(k) || "(blank)"} -> ${b.get(k) || "(blank)"}`);
}

const COMBAT_WORDS =
  /\b(max(?:imum)? hits?|accuracy|dps|damage|defences?|hitpoints|hp|strength bonus|attack (?:speed|bonus|range)|special attacks?|flat armour|weakness|weak to|immune|immunity|prayer bonus|magic damage|ranged strength|attack requirement|slayer task|set effect|passive|buff(?:ed|s)?|nerf(?:ed|s)?|rebalanc\w+|new (?:boss|raid|weapon|armour|item|spell|prayer)\w*)\b/gi;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches any known name in a line; the longest name wins ("Dragon hunter
 *  crossbow", not "Crossbow"). Returns names as the catalog spells them. */
export function createNameMatcher(names: Iterable<string>): (line: string) => string[] {
  const byLower = new Map<string, string>();
  for (const n of names) if (n.length >= 4) byLower.set(n.toLowerCase(), n);
  const alternatives = [...byLower.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  if (alternatives.length === 0) return () => [];
  const re = new RegExp(`(?<![\\w'])(${alternatives.join("|")})(?:e?s)?(?!\\w)`, "gi");
  return (line) => [...new Set([...line.matchAll(re)].map((m) => byLower.get(m[1].toLowerCase())!))];
}

/** Lines that name something in the app or talk about combat. A hint for the
 *  reader, not the verdict: brand-new content has no catalog name yet. */
export function flagLines(lines: string[], matchNames: (line: string) => string[]): FlaggedLine[] {
  return [...new Set(lines)]
    .map((text) => ({
      text,
      names: matchNames(text),
      words: [...new Set([...text.matchAll(COMBAT_WORDS)].map((m) => m[0].toLowerCase()))],
    }))
    .filter((l) => l.names.length > 0 || l.words.length > 0);
}
