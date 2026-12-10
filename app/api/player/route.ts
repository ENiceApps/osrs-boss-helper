// Player lookup by RuneScape name: the official hiscores and WikiSync, fetched
// side by side and boiled down (lib/player-lookup.ts). Read-only GET.
//
// Only the two fixed hosts below are ever fetched, and the name is checked
// against the OSRS name rules before it goes into either URL.

import { buildUserAgent } from "@/lib/wikiApi";
import {
  cleanPlayerName,
  parseHiscores,
  parseWikiSync,
  type PlayerLookup,
} from "@/lib/player-lookup";

export const dynamic = "force-dynamic";

const HISCORES = "https://secure.runescape.com/m=hiscore_oldschool/index_lite.json?player=";
const WIKISYNC = "https://sync.runescape.wiki/runelite/player/";
const TIMEOUT_MS = 8000;

/** JSON from a URL, or null on a miss (404, NO_USER_DATA) or any failure. */
async function getJson(url: string): Promise<{ ok: boolean; data: unknown }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": buildUserAgent(), Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 404 (hiscores) and 400 NO_USER_DATA (WikiSync) both mean "not found":
    // an answer, not an outage.
    if (res.status === 404 || res.status === 400) return { ok: true, data: null };
    if (!res.ok) return { ok: false, data: null };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, data: null };
  }
}

export async function GET(request: Request) {
  const name = cleanPlayerName(new URL(request.url).searchParams.get("name"));
  if (!name) {
    return Response.json({ error: "bad-name" }, { status: 400 });
  }
  const enc = encodeURIComponent(name);
  const [hs, ws] = await Promise.all([
    getJson(HISCORES + enc),
    getJson(`${WIKISYNC}${enc}/STANDARD`),
  ]);

  const body: PlayerLookup = {
    name,
    hiscores: parseHiscores(hs.data),
    wikisync: parseWikiSync(ws.data),
  };

  if (!body.hiscores && !body.wikisync) {
    // Both answered "no such player": that's a 404. Either one down: 502.
    const status = hs.ok && ws.ok ? 404 : 502;
    return Response.json({ error: status === 404 ? "not-found" : "unreachable" }, { status });
  }
  return Response.json(body, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
  });
}
