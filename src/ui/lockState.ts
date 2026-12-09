import { createContext } from 'react';

/**
 * Whether the Face ID lock screen is up. Lock.tsx provides it; Sheet reads
 * it and hides while locked, because iOS draws a Modal above the lock
 * screen. The sheet's own state lives in its parent, so nothing typed is lost.
 */
export const LockCtx = createContext<{ locked: boolean; unlock: () => void }>({ locked: false, unlock: () => {} });
