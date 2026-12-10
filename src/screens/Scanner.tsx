/**
 * The scanner. Asks for the camera the first time it opens (never during
 * onboarding), and reads EAN-13, UPC-A, Code 128 and QR with expo-camera
 * (AVFoundation on iOS; see docs/scanning.md). One read at a time: after a
 * code is read the scanner stops listening until the person acts on it.
 *
 * Without the camera (refused, restricted, or a phone without one) the
 * same screen is a field to type the code, and everything else in the app
 * works as before. Typing is always offered, camera or not.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useTheme, space, type, Theme } from '../theme';
import { readScan, SCAN_TYPES, cleanCode } from '../barcode';
import Icon from '../ui/Icon';
import { Bar, Entry, Go, Hint, Plain, Press } from '../ui/Shelf';
import { scanHaptic } from '../ui/motion';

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
  const busy = useRef(false);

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
    onCode(read.code);
  };

  const submitTyped = () => {
    const c = cleanCode(typed);
    if (!c) return;
    setTyped('');
    setTyping(false);
    onCode(c);
  };

  const cameraOk = perm?.granted === true && !mountError;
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
          <View style={[styles.frame, { backgroundColor: '#000' }]}>
            {/* Stays mounted while a result is shown, but stops listening. */}
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: [...SCAN_TYPES] }}
              onBarcodeScanned={paused ? undefined : onScanned}
              enableTorch={torch}
              onMountError={() => setMountError(true)}
            />
            <Aim theme={theme} />
          </View>
          <View style={styles.under}>
            <Hint theme={theme} style={{ textAlign: 'center' }}>
              {purpose === 'count' ? 'Each scan adds one to that item in the count.' : 'Hold the barcode or QR code inside the frame.'}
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

/** The frame in the middle of the picture: four corners, nothing more. */
function Aim({ theme }: { theme: Theme }) {
  const c = { position: 'absolute' as const, width: 36, height: 36, borderColor: '#FFFFFF' };
  return (
    <View pointerEvents="none" style={styles.aim} accessible accessibilityLabel="The camera picture. Hold a code inside the frame.">
      <View style={[c, { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5 }]} />
      <View style={[c, { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5 }]} />
      <View style={[c, { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5 }]} />
      <View style={[c, { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5 }]} />
      <View style={[styles.laser, { backgroundColor: theme.accent }]} />
    </View>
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
  aim: { width: 270, height: 170, justifyContent: 'center' },
  laser: { height: 2, marginHorizontal: 16, opacity: 0.9 },
  under: { padding: space.l, gap: space.m },
  row: { flexDirection: 'row', gap: space.s },
  typeBox: { padding: space.l, gap: space.l },
  link: { minHeight: 48, justifyContent: 'center' },
});
