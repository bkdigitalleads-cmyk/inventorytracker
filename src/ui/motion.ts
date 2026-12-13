import * as Haptics from 'expo-haptics';

/**
 * Quiet motion: sheets and modals fade (no slides or bounces), and
 * feedback comes by touch.
 */
export const MODAL_ANIMATION = 'fade' as const;
/** The upgrade screen's fade, drawn in the app (Paywall.tsx). */
export const COVER_FADE_MS = 220;

/** Saved, applied, a file out: a soft confirmation. */
export const savedHaptic = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
/** Picking an option, a plus or a minus. */
export const tick = () => Haptics.selectionAsync().catch(() => {});
/** A barcode read. */
export const scanHaptic = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
/** Something refused (taking out more than is on hand). */
export const nopeHaptic = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
