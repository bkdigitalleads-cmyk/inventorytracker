import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState as RNAppState, Keyboard, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { useTheme, space, type } from './theme';
import { useApp } from './state';
import { useData } from './data';
import { lockActive } from './gates';
import Icon from './ui/Icon';
import { Go } from './ui/Shelf';
import { LockCtx } from './ui/lockState';

/**
 * Face ID lock (Pro): covers the app on launch and on every return from the
 * background until Face ID (or the phone's passcode) says it is the owner.
 * The app stays mounted underneath, so a count in progress is still there.
 */
export default function LockGate({ children }: { children: React.ReactNode }) {
  const { isPro, ready } = useApp();
  const data = useData();
  const on = lockActive(isPro, data.prefs.lockOn);
  const [locked, setLocked] = useState(true);
  const busy = useRef(false);
  const wasBackground = useRef(false);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Open Inventory' });
      if (res.success) setLocked(false);
    } finally {
      busy.current = false;
    }
  }, []);

  // Locked at launch when the lock is on; ask once things have loaded.
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || !data.loaded || asked.current) return;
    asked.current = true;
    if (on) unlock();
    else setLocked(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.loaded]);

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s === 'background') {
        wasBackground.current = true;
        if (on) {
          Keyboard.dismiss();
          setLocked(true);
        }
      } else if (s === 'active' && wasBackground.current) {
        wasBackground.current = false;
        if (on) unlock();
      }
    });
    return () => sub.remove();
  }, [on, unlock]);

  const isLocked = on && locked && ready && data.loaded;
  return (
    <LockCtx.Provider value={{ locked: isLocked, unlock }}>
      <View style={{ flex: 1 }} accessibilityElementsHidden={isLocked} importantForAccessibility={isLocked ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      <LockCover />
    </LockCtx.Provider>
  );
}

/**
 * The lock screen, drawn over the app. Sheets (iOS Modals, drawn above
 * everything) hide themselves while it is up (ui/lockState.ts).
 */
export function LockCover() {
  const theme = useTheme();
  const { locked, unlock } = useContext(LockCtx);
  if (!locked) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: theme.bg }]} accessibilityViewIsModal>
      <Icon name="lock" size={48} color={theme.ink} weight={2} />
      <Text style={[type.title, { color: theme.ink, textAlign: 'center' }]}>Inventory is locked.</Text>
      <Text style={[type.body, { color: theme.inkSoft, textAlign: 'center' }]}>Your stock list opens with Face ID.</Text>
      <Go theme={theme} label="Open with Face ID" onPress={unlock} style={{ alignSelf: 'stretch', marginTop: space.l }} />
    </View>
  );
}

/**
 * Before the lock is turned on: checks the phone can do it and that it is
 * the owner. Returns null when it may be turned on, or why not.
 */
export async function checkCanLock(): Promise<string | null> {
  try {
    if (!(await LocalAuthentication.hasHardwareAsync())) return 'This iPhone has no Face ID or Touch ID.';
    if (!(await LocalAuthentication.isEnrolledAsync())) return 'Set up Face ID in the Settings app first.';
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on the lock' });
    return res.success ? null : 'The lock stays off.';
  } catch {
    return 'Face ID did not answer. Try again.';
  }
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', padding: space.xxl, gap: space.m, zIndex: 1000 },
});
