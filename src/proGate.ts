/**
 * The gate in front of every Pro feature, as plain logic (no React), checked
 * by `npm test`. `ask` opens the upgrade screen and resolves once it closes;
 * nothing can leave a tap waiting on a screen that never opened.
 *
 * Build 2: in build 1 the upgrade screen was an iOS modal. If iOS refused to
 * present it (another sheet still on screen or mid-animation), React Native
 * still counted it as shown, the promise never resolved, and every later
 * locked tap set the same state again and did nothing. The screen is now an
 * in-app cover (src/screens/Paywall.tsx), so showing it is a state change
 * only, and this gate always hands the newest tap the screen.
 */
export interface ProGate<R> {
  /** Resolves true at once with Pro; otherwise shows the upgrade screen and resolves when it closes. */
  ask(reason: R): Promise<boolean>;
  /** The upgrade screen closed. The tap waiting on it learns whether Pro is on, on the next tick (after a purchase has set it). */
  closed(): void;
  /** Why the upgrade screen is open, or null. */
  readonly open: R | null;
}

export function createProGate<R>(opts: { isPro: () => boolean; show: (reason: R | null) => void }): ProGate<R> {
  let open: R | null = null;
  let waiting: ((v: boolean) => void) | null = null;
  return {
    ask(reason: R) {
      if (opts.isPro()) return Promise.resolve(true);
      // A tap while it is open (or stuck) answers the older one and shows this one.
      const older = waiting;
      waiting = null;
      older?.(false);
      return new Promise<boolean>((resolve) => {
        waiting = resolve;
        open = reason;
        opts.show(reason);
      });
    },
    closed() {
      open = null;
      opts.show(null);
      const r = waiting;
      waiting = null;
      if (r) setTimeout(() => r(opts.isPro()), 0);
    },
    get open() {
      return open;
    },
  };
}

/** Resolves with the fallback when the store takes longer than `ms`, so the upgrade screen never waits forever. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      }
    );
  });
}
