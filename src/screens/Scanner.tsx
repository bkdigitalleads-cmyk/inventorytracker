/**
 * The scanner. Asks for the camera the first time it opens (never during
 * onboarding), and reads EAN-13, UPC-A, Code 128 and QR with expo-camera
 * (AVFoundation on iOS; see docs/scanning.md). One read at a time: after a
 * code is read the scanner stops listening until the person acts on it.
 *
 * Build 2 (Brian: "it would take a while and i couldn't focus"): codes are
 * read anywhere in the picture (expo-camera sets no region, so the frame
 * now marks the whole picture); the camera opens at about 2x, with a 1x
 * and 2x switch, so the phone is held back where it can focus; iOS keeps
 * focusing on its own (autofocus 'off' is continuous autofocus); a tap on
 * the picture focuses again, with a ring where it was tapped; and after 4
 * seconds with no read one line says what to do. src/scanCamera.ts holds
 * the values and docs/scanning.md the reasons and the limits.
 *
 * Without the camera (refused, restricted, or a phone without one) the
 * same screen is a field to type the code, and everything else in the app
 * works as before. Typing is always offered, camera or not.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useTheme, space, type, fonts, Theme } from '../theme';
import { readScan, SCAN_TYPES, cleanCode } from '../barcode';
import Icon from '../ui/Icon';
import { Bar, Entry, Go, Hint, Plain, Press } from '../ui/Shelf';
import { scanHaptic, tick } from '../ui/motion';
import { REFOCUS_MS, SLOW_HINT, SLOW_HINT_MS, START_ZOOM, ZOOM, type ZoomLevel } from '../scanCamera';

export type ScanPurpose = 'find' | 'code' | 'count';

const TITLES: Record<ScanPurpose, string> = { find: 'Scan', code: 'Scan the code', count: 'Scan to count' };

export default function Scanner({ purpose, onBack, onCode, paused = false }: { purpose: ScanPurpose; onBack: () => void; onCode: (code: string) => void; paused?: boolean }) {
  const theme = useTheme();
  const [perm, requestPerm] = useCameraPermissions();
  const [asked, setAsked] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [torch, setTorch] = useState(false);
  const [mountError, setMountError] = useState(false);
  const [zoom, setZoom] = useState<ZoomLevel>(START_ZOOM);
  const [focusOnce, setFocusOnce] = useState(false);
  const [ring, setRing] = useState<{ x: number; y: number; key: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const [reads, setReads] = useState(0);
  const busy = useRef(false);
  const refocusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The first time Scan is tapped: iOS asks, with our usage text. Never again after a no.
  useEffect(() => {
    if (!perm || asked) return;
    if (!perm.granted && perm.canAskAgain && perm.status === 'undetermined') {
      setAsked(true);
      requestPerm().catch(() => {});
    }
  }, [perm, asked, requestPerm]);

  // Listening again once the result is dealt with.
  useEffect(() => {
    if (!paused) busy.current = false;
  }, [paused]);

  const onScanned = (r: BarcodeScanningResult) => {
    if (busy.current || paused) return;
    const read = readScan({ type: r.type, data: r.data });
    if (!read) return; // a misread: keep looking
    busy.current = true;
    scanHaptic();
    setReads((n) => n + 1);
    onCode(read.code);
  };

  const cameraOk = perm?.granted === true && !mountError;
  const live = cameraOk && !typing && !paused;

  // No read for 4 seconds while the camera is looking: one line on what to do. Starts over after each read, a tap or a zoom change.
  useEffect(() => {
    setSlow(false);
    if (!live) return;
    const t = setTimeout(() => setSlow(true), SLOW_HINT_MS);
    return () => clearTimeout(t);
  }, [live, reads, zoom, ring?.key]);

  useEffect(() => () => {
    if (refocusTimer.current) clearTimeout(refocusTimer.current);
  }, []);

  // A tap on the picture: iOS focuses once more ('on'), then goes back to focusing on its own ('off').
  const refocus = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    setRing({ x: locationX, y: locationY, key: Date.now() });
    if (refocusTimer.current) clearTimeout(refocusTimer.current);
    setFocusOnce(false);
    refocusTimer.current = setTimeout(() => {
      setFocusOnce(true);
      refocusTimer.current = setTimeout(() => setFocusOnce(false), REFOCUS_MS);
    }, 30);
  };

  const submitTyped = () => {
    const c = cleanCode(typed);
    if (!c) return;
    setTyped('');
    setTyping(false);
    onCode(c);
  };

  const deciding = perm == null || (!perm.granted && perm.canAskAgain && perm.status === 'undetermined');

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} title={TITLES[purpose]} backLabel={purpose === 'find' ? 'Close' : 'Back'} />
      {deciding ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.inkSoft} />
        </View>
      ) : cameraOk && !typing ? (
        <View style={{ flex: 1 }}>
          <View style={[styles.frame, { backgroundColor: theme.scanFrame }]}>
            {/* Stays mounted while a result is shown, but stops listening. */}
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: [...SCAN_TYPES] }}
              onBarcodeScanned={paused ? undefined : onScanned}
              enableTorch={torch}
              zoom={ZOOM[zoom]}
              autofocus={focusOnce ? 'on' : 'off'}
              onMountError={() => setMountError(true)}
            />
            <Pressable style={StyleSheet.absoluteFill} onPress={refocus} accessibilityRole="button" accessibilityLabel="The camera picture" accessibilityHint="Focuses the camera again. A code anywhere in the picture is read." />
            <Aim theme={theme} />
            {ring ? <FocusRing key={ring.key} x={ring.x} y={ring.y} color={theme.onPicture} /> : null}
            <View style={styles.overPicture} pointerEvents="box-none">
              {slow ? (
                <View style={[styles.pill, { backgroundColor: theme.scrim }]} pointerEvents="none" accessibilityLiveRegion="polite">
                  <Text style={[type.strong, { color: theme.onPicture, textAlign: 'center' }]}>{SLOW_HINT}</Text>
                </View>
              ) : null}
              <View style={[styles.zoom, { backgroundColor: theme.scrim }]} accessibilityRole="radiogroup" accessibilityLabel="Zoom">
                {(['1x', '2x'] as ZoomLevel[]).map((z) => {
                  const on = z === zoom;
                  return (
                    <Pressable
                      key={z}
                      onPress={() => {
                        if (on) return;
                        tick();
                        setZoom(z);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={z === '1x' ? 'Zoom 1 times' : 'Zoom 2 times'}
                      hitSlop={6}
                      style={[styles.zoomKey, on && { backgroundColor: theme.onPicture }]}
                    >
                      <Text style={[type.strong, { color: on ? theme.onPicturePicked : theme.onPicture, fontSize: 15 }]}>{z}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
          <View style={styles.under}>
            <Hint theme={theme} style={{ textAlign: 'center' }}>
              {purpose === 'count' ? 'Each scan adds one to that item in the count.' : 'Point the camera at a barcode or QR code. Tap the picture to focus.'}
            </Hint>
            <View style={styles.row}>
              <Plain theme={theme} label={torch ? 'Light off' : 'Light'} icon="flash" onPress={() => setTorch(!torch)} style={{ flex: 1 }} />
              <Plain theme={theme} label="Type it" icon="keyboard" onPress={() => setTyping(true)} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      ) : (
        <TypeCode theme={theme} typed={typed} setTyped={setTyped} onSubmit={submitTyped} cameraOff={!cameraOk} canAsk={perm?.canAskAgain === true} onAllow={() => requestPerm().catch(() => {})} onCamera={cameraOk ? () => setTyping(false) : undefined} purpose={purpose} />
      )}
    </View>
  );
}

/** Four corners around the whole picture (a code is read anywhere in it) and the scan line. */
function Aim({ theme }: { theme: Theme }) {
  const c = { position: 'absolute' as const, width: 36, height: 36, borderColor: theme.onPicture };
  return (
    <View pointerEvents="none" style={styles.aim}>
      <View style={[c, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5 }]} />
      <View style={[c, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5 }]} />
      <View style={[c, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5 }]} />
      <View style={[c, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5 }]} />
      <View style={[styles.laser, { backgroundColor: theme.accent }]} />
    </View>
  );
}

/** Where the picture was tapped: a ring that shrinks a little and fades. */
function FocusRing({ x, y, color }: { x: number; y: number; color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 900, useNativeDriver: true }).start();
  }, [a]);
  const size = 72;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, borderColor: color },
        { opacity: a.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1.3, 1, 1] }) }] },
      ]}
    />
  );
}

function TypeCode({
  theme,
  typed,
  setTyped,
  onSubmit,
  cameraOff,
  canAsk,
  onAllow,
  onCamera,
  purpose,
}: {
  theme: Theme;
  typed: string;
  setTyped: (s: string) => void;
  onSubmit: () => void;
  cameraOff: boolean;
  canAsk: boolean;
  onAllow: () => void;
  onCamera?: () => void;
  purpose: ScanPurpose;
}) {
  return (
    <View style={styles.typeBox}>
      {cameraOff ? (
        <View style={{ gap: space.s }}>
          <Icon name="camera" size={40} color={theme.inkSoft} />
          <Text style={[type.strong, { color: theme.ink, fontSize: 20 }]}>The camera is off for Inventory.</Text>
          <Hint theme={theme}>Type the number under the barcode, or the SKU, and it works the same way. Everything else in the app works without the camera.</Hint>
        </View>
      ) : null}
      <Entry
        theme={theme}
        label="Barcode or SKU"
        value={typed}
        onChangeText={setTyped}
        placeholder="Like 036000291452"
        style={{ fontFamily: fonts.code }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        maxLength={120}
      />
      <Go theme={theme} label={purpose === 'code' ? 'Use this code' : purpose === 'count' ? 'Count it' : 'Find'} onPress={onSubmit} why={cleanCode(typed) ? null : 'Type a code first.'} />
      {onCamera ? <Plain theme={theme} label="Use the camera" icon="scan" onPress={onCamera} /> : null}
      {cameraOff ? (
        canAsk ? (
          <Plain theme={theme} label="Allow the camera" icon="camera" onPress={onAllow} />
        ) : (
          <Press onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button" style={styles.link}>
            <Text style={[type.strong, { color: theme.ink, textDecorationLine: 'underline', textAlign: 'center' }]}>Turn the camera on in the Settings app</Text>
          </Press>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  aim: { position: 'absolute', top: space.l, bottom: space.l, left: space.l, right: space.l, justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 2 },
  overPicture: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'flex-end', alignItems: 'center', padding: space.l, paddingBottom: space.xl, gap: space.m },
  pill: { borderRadius: 12, paddingHorizontal: space.m, paddingVertical: space.s, maxWidth: 320 },
  zoom: { flexDirection: 'row', borderRadius: 24, padding: 4, gap: 4 },
  zoomKey: { width: 44, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  laser: { height: 2, marginHorizontal: 16, opacity: 0.9 },
  under: { padding: space.l, gap: space.m },
  row: { flexDirection: 'row', gap: space.s },
  typeBox: { padding: space.l, gap: space.l },
  link: { minHeight: 48, justifyContent: 'center' },
});
