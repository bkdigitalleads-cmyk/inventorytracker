/**
 * How the scanner's camera is set (build 2), as plain values checked by
 * `npm test`. The reasons are in docs/scanning.md.
 *
 * Zoom: expo-camera 57 takes zoom as 0 to 1 and sets the iPhone's zoom
 * factor to `maxZoom ^ zoom` (ios/Current/CameraSessionManager.swift
 * `updateZoom`), where maxZoom is the camera format's own maximum, which
 * JavaScript cannot read. Between iPhones it runs from 16 to about 190, so
 * one setting cannot be exactly 2x everywhere. 0.15 gives 1.5x on a
 * maximum of 16, 2.1x on 123.75 and 2.2x on 190: about 2x on the iPhones
 * of the last several years. Zooming in lets a person hold the phone
 * farther back, past the closest distance the main camera can focus, which
 * is what blurred Brian's close-up barcode.
 */
export type ZoomLevel = '1x' | '2x';

export const ZOOM: Record<ZoomLevel, number> = { '1x': 0, '2x': 0.15 };

/** The scanner opens at about 2x. */
export const START_ZOOM: ZoomLevel = '2x';

/** The zoom factor iOS ends up with for a camera whose format allows `maxFactor` (the formula in expo-camera's Swift). */
export function zoomFactor(zoom: number, maxFactor: number): number {
  return Math.pow(maxFactor, zoom);
}

/** With no read for this long, the scanner says how to get one. */
export const SLOW_HINT_MS = 4000;
export const SLOW_HINT = 'Hold it a little farther away, or tap to focus.';

/**
 * A tap on the picture asks the camera to focus again: autofocus goes to
 * 'on' (iOS focuses once) for this long, then back to 'off' (iOS keeps
 * focusing on its own, which is continuous autofocus). expo-camera 57 has
 * no way to set the point to focus on, so iOS focuses on the middle of
 * the picture (docs/scanning.md).
 */
export const REFOCUS_MS = 1000;
