"use client";

// Left-rail control for connecting the local bank file the RuneLite plugin
// writes. On Chromium it uses the File System Access API for live auto-updates;
// everywhere else it falls back to a one-shot "Import bank.json". Or skip the
// file: paste the plugin's "Copy my bank" text (a Bank Memory export still
// parses, but isn't advertised). It owns no
// player data of its own — everything flows through lib/localBank.ts, which keeps
// the data in the browser.

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import {
  useLocalBank,
  localBankSupported,
  connectLocalBank,
  reconnectLocalBank,
  importLocalBankFile,
  importBankText,
  isPasteJump,
  disconnectLocalBank,
} from "@/lib/localBank";
import { formatAgo, secondsSince } from "@/lib/liveBank";

// Where the plugin writes the file (shown so users can find it in the picker).
export const FILE_PATH = "…/.runelite/osrs-boss-helper/bank.json";

export function BankConnect() {
  const s = useLocalBank();
  const fileInput = useRef<HTMLInputElement>(null);
  const supported = useFsaSupported();

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) void importLocalBankFile(f);
    e.target.value = ""; // allow re-importing the same filename
  }

  // Loaded: show who's loaded + freshness. Two flavours of "loaded" — a file
  // we're watching right now, and the bank remembered from a previous visit,
  // which is real data but isn't updating until the file is reconnected.
  if (s.connected && s.bank) {
    const ago = secondsSince(s.updatedAt);
    const live = !s.fromCache;
    // A paste is a snapshot: nothing to reconnect, just paste a newer one.
    const pasted = s.bank.source !== undefined;
    // The plugin refreshes the file's bank section only when a bank is actually
    // opened in-game, so a live file can still carry a days-old bank. Say so
    // rather than letting "updated 3s ago" imply the bank was just read.
    const bankAgo = s.bank.bankCached ? formatAgo(s.bank.bankUpdatedAt) : null;
    return (
      <div className="osrs-panel p-3 rounded text-caption text-osrs-brown leading-snug space-y-1">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className={`w-2 h-2 rounded-full ${live ? "bg-status-owned" : "bg-status-affordable"}`}
            style={{
              boxShadow: `0 0 5px var(--color-status-${live ? "owned" : "affordable"})`,
            }}
          />
          <span className="font-semibold text-foreground">{s.bank.rsn}</span>
          <span className="text-parchment-dark">
            {s.bank.items.length} items
            {pasted
              ? ` · pasted${s.bank.source === "bankMemory" ? " from Bank Memory" : ""} ${formatAgo(s.updatedAt) ?? ""}`
              : live
                ? ago != null ? ` · updated ${ago}s ago` : ""
                : " · from your last visit"}
          </span>
        </div>
        {bankAgo && (
          <p className="text-osrs-muted">
            Bank last read {bankAgo}. Open your bank in-game to refresh it.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {pasted && <BankPaste label="Paste a newer one" />}
          {!live && !pasted &&
            (supported ? (
              <button
                type="button"
                onClick={() => void connectLocalBank()}
                className="text-osrs-gold hover:underline font-semibold"
              >
                Reconnect for live updates →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="text-osrs-gold hover:underline font-semibold"
              >
                Re-upload bank.json →
              </button>
            ))}
          <button
            type="button"
            onClick={disconnectLocalBank}
            className={live ? "text-osrs-gold hover:underline font-semibold" : "text-osrs-brown hover:text-osrs-gold hover:underline"}
          >
            Disconnect
          </button>
        </div>
        {/* Lives here too because the cached branch can offer a re-upload, and
            the input is only rendered in the idle branch below otherwise. */}
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={onPickFile}
        />
        {s.error && <p className="text-status-missing">{s.error}</p>}
      </div>
    );
  }

  // A saved handle exists but lost permission across the reload — one click back.
  if (s.needsPermission) {
    return (
      <div className="osrs-panel p-3 rounded text-caption text-osrs-brown leading-snug space-y-2">
        <p>Reconnect your bank file to resume live updates{s.fileName ? ` (${s.fileName})` : ""}.</p>
        <button
          type="button"
          onClick={() => void reconnectLocalBank()}
          className="text-osrs-gold font-semibold hover:underline"
        >
          Reconnect bank file →
        </button>
        {s.error && <p className="text-status-missing">{s.error}</p>}
      </div>
    );
  }

  // Idle: prompt to load a bank. Paste leads (it works on every browser and on
  // phones); the file connection is the "stays up to date" upgrade.
  return (
    <div className="osrs-panel p-3 rounded text-caption text-osrs-brown leading-snug space-y-2">
      <p>
        Load your bank to build setups from gear you own, or plan without it in{" "}
        <strong>Budget</strong> mode below.
      </p>
      <BankPaste label="Paste your bank →" primary />
      <div className="space-y-1">
        <BankFileButtons secondary />
        <p className="text-osrs-muted">
          File: <code>{FILE_PATH}</code>
        </p>
      </div>
      <Link href="/bank" className="block text-osrs-brown hover:text-osrs-gold hover:underline">
        How does this work?
      </Link>
      {s.error && <p className="text-status-missing">{s.error}</p>}
    </div>
  );
}

/** Connect (live, Chromium) or upload (one-shot) buttons for the plugin's
 *  bank.json. Shared by the boss-page rail, the no-bank banner and the /bank
 *  page. `secondary` tones the buttons down to brown links for places where
 *  pasting is the primary action. */
export function BankFileButtons({ secondary = false }: { secondary?: boolean }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const supported = useFsaSupported();
  const primaryClass = secondary
    ? "text-osrs-brown hover:text-osrs-gold hover:underline"
    : "text-osrs-gold font-semibold hover:underline";

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) void importLocalBankFile(f);
    e.target.value = ""; // allow re-importing the same filename
  }

  return (
    <>
      {supported ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={() => void connectLocalBank()}
            className={primaryClass}
          >
            Connect bank file →
          </button>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="text-osrs-brown hover:text-osrs-gold hover:underline"
          >
            or upload bank.json
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className={primaryClass}
          >
            Upload bank.json →
          </button>
          {!secondary && (
            <p className="text-osrs-muted">
              Upload it again after you bank in-game.
            </p>
          )}
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={onPickFile}
      />
    </>
  );
}

// File System Access support is a window check, so it can't be read during
// the server prerender (no window → fallback branch) without the Chromium
// client hydrating a DIFFERENT branch — a hydration mismatch that made React
// throw the whole server-rendered tree away. useSyncExternalStore hydrates
// with the server snapshot (false) and re-renders with the real value after
// mount; the value never changes, so subscribe is a no-op.
function useFsaSupported(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => localBankSupported(),
    () => false,
  );
}

/** "1 item" / "71 items", for the "Got it!" lines. */
export function itemCount(n: number): string {
  return `${n} ${n === 1 ? "item" : "items"}`;
}

// Focus an element when it mounts (or when this ref is first attached). A
// module-level function keeps its identity, so React calls it once rather than
// on every render. No scroll: the caller decides where the page sits.
export function focusOnMount(el: HTMLElement | null) {
  el?.focus({ preventScroll: true });
}

// Paste box for a copied bank: our plugin's "Copy my bank" button (a Bank
// Memory export is still accepted; lib/localBank tells them apart). On the boss
// page rail it's collapsed to a link until asked for; the /bank page shows it
// open (`inline`). The no-bank row on the boss page has its own button, so it
// mounts this already open (`startOpen`) and hears back through `onClose`.
//
// A paste loads on its own, no button needed: the paste event is tried first,
// and a value that lands in one go without a paste event (phone keyboards) is
// caught in onChange. Typing by hand never auto-loads; the button covers that.
export function BankPaste({
  label,
  inline = false,
  primary = false,
  rows,
  autoFocus = false,
  startOpen = false,
  onClose,
  onLoaded,
}: {
  label?: string;
  inline?: boolean;
  /** Gold, bold link while collapsed: for places where pasting is the lead action. */
  primary?: boolean;
  /** Textarea height; defaults to 4 rows (6 on wider screens when inline). */
  rows?: number;
  /** Put the cursor in the box as soon as this turns true. */
  autoFocus?: boolean;
  /** Collapsible (not `inline`), but open from the first render. */
  startOpen?: boolean;
  /** Called when the collapsible box closes: Cancel, or a bank loaded. */
  onClose?: () => void;
  /** Called right after a paste or the button loads a bank. */
  onLoaded?: () => void;
}) {
  const [open, setOpen] = useState(inline || startOpen);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const bank = useLocalBank().bank;
  // A paste event that failed lets its text land, which fires onChange next.
  // This stops the onChange fallback from trying the same text a second time.
  const pasteTried = useRef(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          primary
            ? "text-osrs-gold font-semibold hover:underline text-left"
            : "text-osrs-brown hover:text-osrs-gold hover:underline text-left"
        }
      >
        {label}
      </button>
    );
  }

  /** Try to load `value`. True when a bank was loaded. */
  function load(value: string): boolean {
    const err = importBankText(value);
    setError(err);
    if (err) return false;
    setText("");
    if (inline) setLoaded(true);
    else {
      setOpen(false);
      onClose?.();
    }
    onLoaded?.();
    return true;
  }

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = e.clipboardData.getData("text");
    if (!pasted.trim()) return;
    if (load(pasted)) {
      e.preventDefault();
      return;
    }
    // Not a bank: let the text land so they can see what they pasted.
    pasteTried.current = true;
    setLoaded(false);
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value;
    const alreadyTried = pasteTried.current;
    pasteTried.current = false;
    if (alreadyTried) {
      // The text of a paste that just failed is landing: keep its error.
    } else if (isPasteJump(text, next)) {
      if (load(next)) return;
      // Not a bank: load() set the error, and it stays for this change.
    } else {
      // An ordinary edit: whatever the error was about has changed.
      setError(null);
    }
    setText(next);
    setLoaded(false);
  }

  return (
    <div className="w-full space-y-1">
      {!inline && (
        <p className="text-osrs-muted">
          In RuneLite, open the Boss Helper panel and hit <strong>Copy my bank</strong>,
          then paste it here!
        </p>
      )}
      <textarea
        ref={autoFocus ? focusOnMount : undefined}
        value={text}
        onPaste={onPaste}
        onChange={onChange}
        rows={rows ?? 4}
        placeholder="Paste your bank here"
        aria-label="Copied bank"
        className={`w-full p-1.5 bg-osrs-field border border-osrs-brown/40 rounded text-osrs-brown text-sm font-mono ${
          inline && rows === undefined ? "sm:min-h-[8.5rem]" : ""
        }`}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => load(text)}
          disabled={!text.trim()}
          className={
            inline
              ? "w-full sm:w-auto min-h-11 rounded bg-osrs-gold px-6 py-2 text-sm font-bold text-background hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100"
              : "text-osrs-gold font-semibold hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
          }
        >
          {inline ? "Load bank" : "Load bank →"}
        </button>
        {!inline && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setError(null);
              onClose?.();
            }}
            className="text-osrs-brown hover:text-osrs-gold hover:underline"
          >
            Cancel
          </button>
        )}
      </div>
      {loaded && bank && (
        <p className="text-status-owned">
          Got it! {itemCount(bank.items.length)} loaded. Pick a boss and go!
        </p>
      )}
      {error && <p className="text-status-missing">{error}</p>}
    </div>
  );
}
