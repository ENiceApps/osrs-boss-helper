// Weekly game-update check, step 1: collect what changed in OSRS since the last
// check and flag what touches this app. It only reports; deciding and applying
// is docs/weekly-update-check.md's job.
//
//   npm run check-updates                      report since the last finished check
//   npm run check-updates -- --done            mark that report as handled
//   npm run check-updates -- --watch "A|B"     also follow these wiki pages
//   npm run check-updates -- --unwatch "A|B"   stop following them
//
// Sources: the official news feed, the wiki's Update: pages (full changelogs),
// the wiki pages in tfa-watch.json, and weirdgloop/osrs-dps-calc commits.
// State and reports live in .update-check/ of the MAIN checkout, which is a
// worktree of the `update-check` branch: shared between machines, and a quiet
// week needs no commit on main and no deploy.
// A run that dies before --done is simply reported again next time.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ITEM_CATALOG } from "../data/items/catalog";
import { MONSTER_CATALOG } from "../data/monsters/catalog";
import { PRAYER_OPTIONS } from "../data/prayers";
import { ALL_SPELLS } from "../data/spells/catalog";
import { SITE_URL } from "../lib/site";
import { createNameMatcher, flagLines, infoboxChanges, parseNewsFeed, plainLines } from "./game-update-parser";

interface State {
  /** Everything before this is handled. */
  checkedAt: string;
  /** Update: page ids already reported. */
  seenUpdates: number[];
  /** Wiki page -> last revision id looked at. */
  revids: Record<string, number>;
  /** Pages followed on top of tfa-watch.json, e.g. blank stats to come. */
  watch: string[];
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const UA = `osrs-boss-helper update check (${SITE_URL})`;
const WIKI = "https://oldschool.runescape.wiki";
const NEWS_FEED = "https://secure.runescape.com/m=news/latest_news.rss?oldschool=true";
const UPSTREAM = "https://github.com/weirdgloop/osrs-dps-calc";

const gitCommonDir = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
  cwd: ROOT,
  encoding: "utf8",
}).trim();
const DIR = join(dirname(gitCommonDir), ".update-check");
const STATE = join(DIR, "state.json");
const PENDING = join(DIR, "pending.json");

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const writeJson = (path: string, value: unknown) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");

const tfaWatch = readJson<{ checked_at: string; pages: Record<string, number> }>(
  join(ROOT, "data/vendor/wiki/tfa-watch.json"),
);

function loadState(): State {
  if (existsSync(STATE)) return readJson<State>(STATE);
  // Says so out loud: a missing branch checkout would replay old updates.
  console.error(`No ${STATE}: starting from tfa-watch.json's checked_at`);
  return { checkedAt: tfaWatch.checked_at, seenUpdates: [], revids: { ...tfaWatch.pages }, watch: [] };
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res;
}

async function wiki<T>(params: Record<string, string>): Promise<T> {
  const query = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
  const body = (await (await get(`${WIKI}/api.php?${query}`)).json()) as { error?: { info: string }; query?: T };
  if (body.error || !body.query) throw new Error(`wiki: ${body.error?.info ?? "no query result"}`);
  return body.query;
}

interface WikiPage {
  pageid: number;
  title: string;
  missing?: boolean;
  revisions?: { revid: number; timestamp: string; slots?: { main: { content: string } } }[];
}

/** Over git, not the GitHub API: the cloud blocks the API for other people's repos. */
function upstreamCommits(since: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), "osrs-dps-calc-"));
  try {
    execFileSync("git", ["clone", "-q", "--bare", "--depth=100", "--filter=blob:none", UPSTREAM, dir], {
      timeout: 60_000,
    });
    const log = execFileSync("git", ["log", `--since=${since}`, "--format=%h %s"], { cwd: dir, encoding: "utf8" });
    return log.split("\n").filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function check(): Promise<void> {
  const state = loadState();
  // Taken before fetching, so a post made during the run is seen next time.
  const now = new Date().toISOString();
  const out: string[] = [`# OSRS update check, ${now}`, `Since ${state.checkedAt}`, ""];

  // Two days of overlap: the news feed only carries dates, and the wiki
  // sometimes mirrors a post late. seenUpdates removes the repeats.
  const since = new Date(Date.parse(state.checkedAt) - 2 * 86_400_000).toISOString();

  const news = parseNewsFeed(await (await get(NEWS_FEED)).text());
  if (news.length === 0) throw new Error("the news feed parsed to zero posts; its format may have changed");
  out.push("## Official news posts");
  for (const p of news.filter((n) => n.publishedAt >= since)) {
    out.push(`- ${p.publishedAt.slice(0, 10)} [${p.category}] ${p.title} ${p.link}`);
  }

  const { categorymembers } = await wiki<{ categorymembers: { pageid: number; title: string }[] }>({
    list: "categorymembers",
    cmtitle: "Category:Game updates",
    cmsort: "timestamp",
    cmdir: "desc",
    cmend: since,
    cmlimit: "50",
  });
  const fresh = categorymembers.filter((m) => !state.seenUpdates.includes(m.pageid));
  const matchNames = createNameMatcher([
    ...MONSTER_CATALOG.map((m) => m.name),
    ...ITEM_CATALOG.map((i) => i.name),
    ...ALL_SPELLS.map((s) => s.name),
    ...Object.values(PRAYER_OPTIONS).flat().filter((p) => p.id !== "none").map((p) => p.name),
  ]);
  mkdirSync(DIR, { recursive: true });
  out.push("", `## Game updates not checked yet: ${fresh.length}`);
  for (const m of fresh) {
    const { pages } = await wiki<{ pages: WikiPage[] }>({
      pageids: String(m.pageid),
      prop: "revisions",
      rvprop: "ids|timestamp|content",
      rvslots: "main",
    });
    const lines = plainLines(pages[0]?.revisions?.[0]?.slots?.main.content ?? "");
    if (lines.length === 0) throw new Error(`no text on ${m.title}`);
    const file = join(DIR, `update-${m.pageid}.txt`);
    writeFileSync(file, lines.join("\n") + "\n");
    const flagged = flagLines(lines, matchNames);
    out.push("", `### ${m.title}`, `Full text: ${file}`, `${flagged.length} of ${lines.length} lines flagged:`);
    for (const f of flagged) out.push(`- [${[...f.names, ...f.words].join(", ")}] ${f.text}`);
  }

  const titles = [...new Set([...Object.keys(tfaWatch.pages), ...state.watch])];
  const revids: Record<string, number> = {};
  out.push("", "## Watched wiki pages that moved");
  for (let i = 0; i < titles.length; i += 50) {
    const { pages } = await wiki<{ pages: WikiPage[] }>({
      titles: titles.slice(i, i + 50).join("|"),
      prop: "revisions",
      rvprop: "ids|timestamp",
    });
    for (const p of pages) {
      const rev = p.revisions?.[0];
      if (!rev) {
        out.push(`- ${p.title}: PAGE MISSING (renamed or deleted?)`);
        continue;
      }
      revids[p.title] = rev.revid;
      const old = state.revids[p.title];
      if (old === rev.revid) continue;
      out.push(`- ${p.title}: ${old ?? "none"} -> ${rev.revid} (${rev.timestamp})`);
      if (!old) continue;
      const both = await wiki<{ pages: WikiPage[] }>({
        revids: `${old}|${rev.revid}`,
        prop: "revisions",
        rvprop: "ids|content",
        rvslots: "main",
      });
      const text = (id: number) =>
        both.pages[0]?.revisions?.find((r) => r.revid === id)?.slots?.main.content;
      const [before, after] = [text(old), text(rev.revid)];
      if (before === undefined || after === undefined) throw new Error(`could not read both revisions of ${p.title}`);
      const changes = infoboxChanges(before, after);
      for (const c of changes) out.push(`  - ${c}`);
      out.push(`  - ${changes.length ? "" : "no infobox change; "}full diff: ${WIKI}/?diff=${rev.revid}&oldid=${old}`);
    }
  }

  out.push("", "## weirdgloop/osrs-dps-calc commits");
  const commits = upstreamCommits(state.checkedAt);
  out.push(...(commits.length ? commits.map((c) => `- ${c}`) : ["none"]));

  const report = out.join("\n") + "\n";
  writeFileSync(join(DIR, `report-${now.slice(0, 10)}.md`), report);
  writeJson(PENDING, {
    checkedAt: now,
    seenUpdates: [...state.seenUpdates, ...fresh.map((m) => m.pageid)].slice(-200),
    revids: { ...state.revids, ...revids },
    watch: state.watch,
  } satisfies State);
  console.log(report);
}

function editWatch(titles: string, add: boolean): void {
  const list = titles.split("|").map((t) => t.trim()).filter(Boolean);
  mkdirSync(DIR, { recursive: true });
  // Both files, so an edit made between a check and its --done survives.
  for (const path of [STATE, PENDING]) {
    if (path === PENDING && !existsSync(PENDING)) continue;
    const s = path === STATE ? loadState() : readJson<State>(PENDING);
    s.watch = add ? [...new Set([...s.watch, ...list])] : s.watch.filter((t) => !list.includes(t));
    writeJson(path, s);
  }
  console.log(`Watching on top of tfa-watch.json: ${loadState().watch.join(", ") || "nothing"}`);
}

async function main(): Promise<void> {
  const [flag, value] = process.argv.slice(2);
  if (!flag) return check();
  if ((flag === "--watch" || flag === "--unwatch") && value) return editWatch(value, flag === "--watch");
  if (flag === "--done") {
    if (!existsSync(PENDING)) throw new Error("nothing to mark as done: run a check first");
    const pending = readJson<State>(PENDING);
    writeJson(STATE, pending);
    rmSync(PENDING);
    console.log(`Handled everything up to ${pending.checkedAt}`);
    return;
  }
  throw new Error(`unknown arguments: ${process.argv.slice(2).join(" ")}`);
}

main().catch((err) => {
  console.error(`Update check failed: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
});
