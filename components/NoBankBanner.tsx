"use client";

// Top-of-cockpit invitation shown while no bank is loaded. Without a bank the
// boss page runs in Budget mode, which is a fine way to plan, but the whole
// point of the app is "from your own bank", and the analytics said most
// visitors never get that far: the bank card lives in the setup rail, which
// lands at the very bottom of the page on a phone. So the way in stays right
// here, above the loadout.
//
// It is one row, not the open paste box it used to be: the tall box (headline,
// paragraph, textarea, file links) pushed the setup off the first screen, so a
// first-time visitor saw "load a bank" before any answer. One tap on the row
// opens the same paste box in place, with the file option underneath.
//
// Hidden from `lg` up, where the setup rail's "Load your bank" box is already
// on the first screen and a second invitation would just repeat it.
//
// The boss page only mounts this once it knows no cached bank is on its way
// (lib/noBankLayout.ts), so a returning visitor never sees it flash.

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { BankFileButtons, BankPaste } from "@/components/BankConnect";

// A mouse or trackpad, as opposed to a finger: the same check the /bank page
// makes (app/bank/BankStatus.tsx). Only then does the paste box take the
// cursor when it opens. On a phone that would pop the keyboard over the page.
function useFinePointer(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: fine)").matches,
    () => false,
  );
}

export function NoBankBanner() {
  const [open, setOpen] = useState(false);
  const fine = useFinePointer();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className="lg:hidden w-full min-h-11 osrs-panel rounded-lg px-4 py-2.5 mb-4 text-left text-sm font-semibold hover:underline"
      >
        {/* The gold sits on its own span: `.osrs-panel` sets a colour on the
            button itself and wins over a colour utility there. */}
        <span className="text-osrs-gold">Got the plugin? Paste your bank →</span>
      </button>
    );
  }

  return (
    <section
      aria-label="Load your bank"
      className="lg:hidden osrs-panel rounded-lg p-4 mb-4 text-caption text-osrs-brown leading-snug"
    >
      <BankPaste startOpen autoFocus={fine} onClose={() => setOpen(false)} />
      <div className="mt-3 border-t border-osrs-gold/15 pt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-osrs-muted">Prefer the bank.json file?</span>
        <BankFileButtons secondary />
        <Link href="/bank" className="text-osrs-brown hover:text-osrs-gold hover:underline">
          How does this work?
        </Link>
      </div>
    </section>
  );
}
