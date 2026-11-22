"use client";

// Top of /bank. Most people land here from the plugin with their bank already
// copied, so with no bank loaded the first thing on the page is the paste box.
// Once a bank is loaded (or a saved file needs re-granting) the same spot shows
// the BankConnect card the boss page uses (status, refresh, Disconnect) and
// then the next step: a boss search and a way to the full list.

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { BankConnect, BankPaste, focusOnMount, itemCount } from "@/components/BankConnect";
import { BossSearch } from "@/components/BossSearch";
import { useLocalBank } from "@/lib/localBank";

// A mouse or trackpad, as opposed to a finger. Only then do we put the cursor
// in a box for the visitor: on a phone that would pop the keyboard over the
// page. A window check, so the server and the first client render say false
// and the real value arrives right after mount.
function useFinePointer(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: fine)").matches,
    () => false,
  );
}

export function BankStatus() {
  const s = useLocalBank();
  const fine = useFinePointer();
  // True once a paste or the Load button loaded a bank during this visit, so
  // the heading can say so. A bank remembered from last time leaves it false.
  const [justLoaded, setJustLoaded] = useState(false);

  const hasBank = Boolean(s.connected && s.bank);

  if (hasBank || s.needsPermission) {
    return (
      <div className="space-y-3">
        <BankConnect />
        {hasBank && s.bank && (
          <>
            <h2
              // When the paste box turns into this, the focused box is gone.
              // With a mouse the search below takes focus; on touch it comes
              // here so it never falls back to the page body.
              ref={justLoaded && !fine ? focusOnMount : undefined}
              tabIndex={-1}
              className="font-display text-lg font-semibold text-osrs-gold outline-none"
            >
              {justLoaded
                ? `Got it! ${itemCount(s.bank.items.length)} loaded. Which boss are you after?`
                : "Which boss are you after?"}
            </h2>
            <BossSearch autoFocus={fine} />
            <Link
              href="/bosses"
              className="flex min-h-11 w-full items-center justify-center rounded bg-osrs-gold px-6 py-2 text-sm font-bold text-background hover:brightness-110"
            >
              Browse all bosses →
            </Link>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="text-caption text-osrs-brown leading-snug space-y-2">
      <p className="text-sm text-parchment-dark">
        Hit <span className="text-osrs-brown font-semibold">Copy my bank</span> in the plugin,
        then paste it here!
      </p>
      <BankPaste inline autoFocus={fine} onLoaded={() => setJustLoaded(true)} />
      <p className="text-osrs-muted">No plugin yet? The steps are just below.</p>
    </div>
  );
}

/** The paste box inside the plugin steps, shown only while a bank is loaded:
 *  with no bank the box is at the top of the page instead, and showing two
 *  would be confusing. This one is for pasting a newer copy. */
export function PasteWhenLoaded() {
  const s = useLocalBank();
  if (!(s.connected && s.bank)) return null;
  return (
    <div className="border-b border-osrs-gold/15 pb-3">
      <BankPaste inline />
    </div>
  );
}
