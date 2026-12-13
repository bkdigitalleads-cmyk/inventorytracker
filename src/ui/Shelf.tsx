/**
 * The component kit ("the shelf label"). Everything tappable goes through
 * Press, so it shows a pressed state; every control is at least 48 points
 * and the main ones 60. The accent (label orange) is on Go, the scan key
 * and the plus and minus keys only.
 *
 *   Press    a pressable with a pressed state
 *   Go       the main button: label orange, 60 points; a spinner while
 *            working and a check mark when done; when it can not be used
 *            it still answers a tap with the reason
 *   Plain    a second button, outlined in ink, with the same states
 *   Key      a square icon-only button, always labeled for VoiceOver
 *   Bump     the big minus and plus keys
 *   Bin      a card with a 1 point edge
 *   Line     a row inside a Bin
 *   Flip     a Line with a switch
 *   LowTag   the solid LOW tag
 *   Head     a screen title
 *   Hint     small secondary text
 *   Label    capitals over a group
 *   Entry    a text field with its label
 *   Choice   a wrapping set of choices; the picked one is solid ink
 *   Bar      the bar of a screen pushed over the tabs
 *   Toast    a short line near the top for a few seconds
 *   Sheet    a sheet from the bottom over a dimmed screen
 */
import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Keyboard, KeyboardAvoidingView, Modal, Pressable, PressableProps, ScrollView, StyleProp, StyleSheet, Switch, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BIG, TOUCH, Theme, radius, space, type } from '../theme';
import Icon, { IconName } from './Icon';
import { MODAL_ANIMATION, tick } from './motion';
import { LockCtx } from './lockState';

/** How a disabled button says why: the app's Toast line. App.tsx provides it. */
export const WhyContext = createContext<(text: string) => void>(() => {});
/** The Toast line, so a Sheet (a Modal, above the app's own Toast) can show it too. App.tsx provides it. */
export const NoticeContext = createContext<string | null>(null);

export type Work = 'idle' | 'busy' | 'done';

export function Press({
  style,
  pressedStyle,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; pressedStyle?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <Pressable {...rest} style={({ pressed }) => [style, pressed && (pressedStyle ?? { opacity: 0.6 })]}>
      {children}
    </Pressable>
  );
}

interface ButtonProps {
  theme: Theme;
  label: string;
  onPress: () => void;
  /** Set when the button can not be used: it looks off and a tap shows this. */
  why?: string | null;
  work?: Work;
  icon?: IconName;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

function useWhyPress(why: string | null | undefined, work: Work, onPress: () => void) {
  const say = useContext(WhyContext);
  return () => {
    if (work === 'busy') return;
    if (why) {
      say(why);
      return;
    }
    onPress();
  };
}

/** The main button. One per screen. */
export function Go({ theme, label, onPress, why, work = 'idle', icon, hint, style }: ButtonProps) {
  const press = useWhyPress(why, work, onPress);
  const off = !!why;
  return (
    <Press
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={work === 'done' ? `${label}, done` : label}
      accessibilityHint={off ? why ?? undefined : hint}
      accessibilityState={{ disabled: off, busy: work === 'busy' }}
      style={[styles.go, { backgroundColor: off ? theme.well : theme.accent, borderColor: off ? theme.edge : theme.accent }, style]}
      pressedStyle={{ opacity: 0.85 }}
    >
      <ButtonFace theme={theme} label={label} icon={icon} work={work} color={off ? theme.inkFaint : theme.onAccent} />
    </Press>
  );
}

/** A second button: outlined in ink. */
export function Plain({ theme, label, onPress, why, work = 'idle', icon, hint, style, danger = false }: ButtonProps & { danger?: boolean }) {
  const press = useWhyPress(why, work, onPress);
  const off = !!why;
  const ink = off ? theme.inkFaint : danger ? theme.danger : theme.ink;
  return (
    <Press
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={work === 'done' ? `${label}, done` : label}
      accessibilityHint={off ? why ?? undefined : hint}
      accessibilityState={{ disabled: off, busy: work === 'busy' }}
      style={[styles.plain, { borderColor: off ? theme.edge : ink, backgroundColor: theme.card }, style]}
      pressedStyle={{ backgroundColor: theme.pressed }}
    >
      <ButtonFace theme={theme} label={label} icon={icon} work={work} color={ink} />
    </Press>
  );
}

function ButtonFace({ label, icon, work, color }: { theme: Theme; label: string; icon?: IconName; work: Work; color: string }) {
  return (
    <View style={styles.face}>
      {work === 'busy' ? (
        <ActivityIndicator color={color} />
      ) : work === 'done' ? (
        <Icon name="check" size={24} color={color} weight={2.8} />
      ) : icon ? (
        <Icon name={icon} size={22} color={color} weight={2.2} />
      ) : null}
      <Text style={[type.button, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** A square icon-only button. */
export function Key({ theme, icon, label, onPress, size = TOUCH, color, filled = false, why }: { theme: Theme; icon: IconName; label: string; onPress: () => void; size?: number; color?: string; filled?: boolean; why?: string | null }) {
  const press = useWhyPress(why, 'idle', onPress);
  return (
    <Press
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={why ?? undefined}
      accessibilityState={{ disabled: !!why }}
      hitSlop={6}
      style={[styles.key, { width: size, height: size }, filled && { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.edge }]}
      pressedStyle={{ backgroundColor: theme.pressed }}
    >
      <Icon name={icon} size={Math.round(size * 0.5)} color={why ? theme.inkFaint : color ?? theme.ink} weight={2.2} />
    </Press>
  );
}

/** The big minus and plus keys, for stock in and out and for a count. */
export function Bump({ theme, onMinus, onPlus, label, children, minusWhy }: { theme: Theme; onMinus: () => void; onPlus: () => void; label: string; children: React.ReactNode; minusWhy?: string | null }) {
  const say = useContext(WhyContext);
  const key = (sign: 'minus' | 'plus', fn: () => void, why?: string | null) => (
    <Press
      onPress={() => {
        if (why) return say(why);
        tick();
        fn();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${sign === 'minus' ? 'One less' : 'One more'}, ${label}`}
      accessibilityState={{ disabled: !!why }}
      style={[styles.bump, { backgroundColor: why ? theme.well : theme.accent }]}
      pressedStyle={{ opacity: 0.8 }}
    >
      <Icon name={sign} size={34} color={why ? theme.inkFaint : theme.onAccent} weight={3.4} />
    </Press>
  );
  return (
    <View style={styles.bumpRow}>
      {key('minus', onMinus, minusWhy)}
      <View style={{ flex: 1, alignItems: 'center' }}>{children}</View>
      {key('plus', onPlus)}
    </View>
  );
}

/** A card with a 1 point edge. */
export function Bin({ theme, children, style }: { theme: Theme; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bin, { backgroundColor: theme.card, borderColor: theme.edge }, style]}>{children}</View>;
}

/** A row inside a Bin. With onPress it is a button and shows a chevron unless `right` is given. */
export function Line({
  theme,
  first = false,
  icon,
  label,
  sub,
  right,
  onPress,
  hint,
  danger = false,
  labelStyle,
}: {
  theme: Theme;
  first?: boolean;
  icon?: IconName;
  label: string;
  sub?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  hint?: string;
  danger?: boolean;
  labelStyle?: StyleProp<TextStyle>;
}) {
  const body = (
    <>
      {icon ? <Icon name={icon} size={24} color={danger ? theme.danger : theme.ink} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[type.strong, { color: danger ? theme.danger : theme.ink }, labelStyle]}>{label}</Text>
        {sub ? <Text style={[type.small, { color: theme.inkSoft, marginTop: 2 }]}>{sub}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron" size={20} color={theme.inkFaint} /> : null)}
    </>
  );
  const style = [styles.line, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }];
  if (!onPress)
    return (
      <View style={style} accessible accessibilityLabel={sub ? `${label}. ${sub}` : label}>
        {body}
      </View>
    );
  return (
    <Press onPress={onPress} style={style} pressedStyle={{ backgroundColor: theme.pressed }} accessibilityRole="button" accessibilityLabel={sub ? `${label}. ${sub}` : label} accessibilityHint={hint}>
      {body}
    </Press>
  );
}

/** A Line with a switch. */
export function Flip({ theme, first, label, sub, value, onChange, icon }: { theme: Theme; first?: boolean; label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; icon?: IconName }) {
  return (
    <View style={[styles.line, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }]}>
      {icon ? <Icon name={icon} size={24} color={theme.ink} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[type.strong, { color: theme.ink }]}>{label}</Text>
        {sub ? <Text style={[type.small, { color: theme.inkSoft, marginTop: 2 }]}>{sub}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.solid, false: theme.edge }} accessibilityLabel={label} />
    </View>
  );
}

/** LOW: solid ink with paper letters, so it reads in any light and in print. */
export function LowTag({ theme, small = false }: { theme: Theme; small?: boolean }) {
  return (
    <View style={[styles.tag, { backgroundColor: theme.solid }, small && { paddingHorizontal: 5, paddingVertical: 1 }]} accessible accessibilityLabel="Low stock">
      <Text style={[type.label, { color: theme.onSolid, fontSize: small ? 11 : 12, letterSpacing: 1.2 }]}>Low</Text>
    </View>
  );
}

export function Head({ theme, children, style }: { theme: Theme; children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[type.title, { color: theme.ink }, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Hint({ theme, children, style }: { theme: Theme; children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.small, { color: theme.inkSoft }, style]}>{children}</Text>;
}

export function Label({ theme, children, style }: { theme: Theme; children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[type.label, styles.label, { color: theme.inkSoft }, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A text field with its label above. */
export function Entry({ theme, label, style, right, ...rest }: TextInputProps & { theme: Theme; label?: string; right?: React.ReactNode }) {
  const reveal = useContext(RevealContext);
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text style={[type.small, { color: theme.inkSoft, fontFamily: type.strong.fontFamily }]}>{label}</Text> : null}
      <View style={[styles.entry, { backgroundColor: theme.card, borderColor: theme.edge }]}>
        <TextInput
          placeholderTextColor={theme.inkFaint}
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            reveal?.();
            rest.onFocus?.(e);
          }}
          style={[type.body, { color: theme.ink, flex: 1, paddingVertical: space.m }, style]}
        />
        {right}
      </View>
    </View>
  );
}

/** Set by FormScroll: scrolls the focused field fully above the keyboard. */
const RevealContext = createContext<(() => void) | null>(null);

/** Room left between the focused field and the keyboard. */
export const ABOVE_KEYBOARD = space.xl;

/**
 * A form that scrolls (New item, Edit item). Build 2: the focused field
 * always ends up fully above the keyboard. iOS grows the scroll area by
 * the keyboard (automaticallyAdjustKeyboardInsets, in place of a
 * KeyboardAvoidingView, whose resize raced the scroll and left the field
 * half under the keyboard), and on every focus and every keyboard change
 * (the number pad and the letter keyboard are not the same height) the
 * field is measured on screen and scrolled up past the keyboard's top
 * with ABOVE_KEYBOARD to spare.
 */
export function FormScroll({ children, contentContainerStyle }: { children: React.ReactNode; contentContainerStyle?: StyleProp<ViewStyle> }) {
  const ref = useRef<ScrollView>(null);
  const y = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reveal = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    // After iOS has moved the keyboard and the insets.
    timer.current = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const top = keyboardTop.current;
      if (!input || top == null) return;
      input.measureInWindow((_x, fieldTop, _w, h) => {
        const over = fieldTop + h + ABOVE_KEYBOARD - top;
        if (over > 0) ref.current?.scrollTo({ y: y.current + over, animated: true });
      });
    }, 80);
  }, []);
  useEffect(() => {
    const onKeyboard = (e: { endCoordinates: { screenY: number } }) => {
      keyboardTop.current = e.endCoordinates.screenY;
      reveal();
    };
    const subs = [
      Keyboard.addListener('keyboardDidShow', onKeyboard),
      Keyboard.addListener('keyboardDidChangeFrame', onKeyboard),
      Keyboard.addListener('keyboardDidHide', () => {
        keyboardTop.current = null;
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      if (timer.current) clearTimeout(timer.current);
    };
  }, [reveal]);
  return (
    <RevealContext.Provider value={reveal}>
      <ScrollView
        ref={ref}
        automaticallyAdjustKeyboardInsets
        onScroll={(e) => {
          y.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </ScrollView>
    </RevealContext.Provider>
  );
}

/** A wrapping set of choices; the picked one is solid ink. */
export function Choice<T extends string>({ theme, options, value, onChange, label }: { theme: Theme; options: { id: T; label: string }[]; value: T | null; onChange: (v: T) => void; label: string }) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Press
            key={o.id}
            onPress={() => {
              tick();
              onChange(o.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.choice, { backgroundColor: on ? theme.solid : theme.card, borderColor: on ? theme.solid : theme.edge }]}
            pressedStyle={{ opacity: 0.75 }}
          >
            <Text style={[type.small, { color: on ? theme.onSolid : theme.ink, fontFamily: type.strong.fontFamily }]}>{o.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** The bar on a screen pushed over the tabs: back on the left, a title, an optional key on the right. */
export function Bar({ theme, title, onBack, backLabel = 'Back', right }: { theme: Theme; title?: string; onBack: () => void; backLabel?: string; right?: React.ReactNode }) {
  return (
    <View style={styles.bar}>
      <View style={styles.barSide}>
        <Press onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8} style={styles.back} pressedStyle={{ opacity: 0.5 }}>
          <Icon name="back" size={22} color={theme.ink} weight={2.4} />
          <Text style={[type.strong, { color: theme.ink }]}>{backLabel}</Text>
        </Press>
      </View>
      <Text style={[type.strong, styles.barTitle, { color: theme.ink }]} numberOfLines={1} accessibilityRole="header">
        {title ?? ''}
      </Text>
      <View style={[styles.barSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

/** A short line near the top for a few seconds. */
/** The height of the bar on a pushed screen (back, title, a key). */
export const BAR_HEIGHT = TOUCH + 6;

/**
 * The note after a move or a save. Build 2: it sits under the header
 * (below the bar with the back arrow), not over it, so the back arrow
 * never shows beside it. `top` is the safe area's top.
 */
export function Toast({ theme, text, top }: { theme: Theme; text: string | null; top: number }) {
  const fade = useRef(new Animated.Value(0)).current;
  const last = useRef(text);
  if (text) last.current = text;
  useEffect(() => {
    Animated.timing(fade, { toValue: text ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [text, fade]);
  return (
    <Animated.View pointerEvents="none" style={[styles.toast, { top: top + BAR_HEIGHT + space.s, opacity: fade, backgroundColor: theme.solid }]} accessibilityLiveRegion="polite">
      <Text style={[type.strong, { color: theme.onSolid, textAlign: 'center', fontSize: 16 }]}>{last.current}</Text>
    </Animated.View>
  );
}

/** A sheet from the bottom over a dimmed screen. Shrinks above the keyboard and scrolls. */
export function Sheet({ theme, visible, onClose, children, title }: { theme: Theme; visible: boolean; onClose: () => void; children: React.ReactNode; title?: string }) {
  const insets = useSafeAreaInsets();
  const { locked } = useContext(LockCtx);
  const notice = useContext(NoticeContext);
  return (
    <Modal visible={visible && !locked} transparent animationType={MODAL_ANIMATION} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={[styles.sheet, { backgroundColor: theme.bg, borderColor: theme.edge, paddingBottom: Math.max(insets.bottom, space.l) }]}>
          <View style={styles.sheetHead}>
            <Text style={[type.title, { color: theme.ink, flex: 1, fontSize: 24, lineHeight: 29 }]} accessibilityRole="header">
              {title ?? ''}
            </Text>
            <Key theme={theme} icon="close" label="Close" onPress={onClose} size={44} filled />
          </View>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <Toast theme={theme} text={notice} top={insets.top} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  go: { minHeight: BIG, borderRadius: radius.key, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  plain: { minHeight: TOUCH + 4, borderRadius: radius.key, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l },
  face: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  key: { borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  bumpRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  bump: { width: 76, height: 76, borderRadius: radius.key, alignItems: 'center', justifyContent: 'center' },
  bin: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingHorizontal: space.l, paddingVertical: space.m },
  tag: { borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2 },
  label: { marginBottom: space.s, paddingHorizontal: space.xs },
  entry: { minHeight: 54, borderRadius: radius.small, borderWidth: 1.5, paddingHorizontal: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  choice: { minHeight: 44, borderRadius: radius.small, borderWidth: 1.5, paddingHorizontal: space.m, justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: BAR_HEIGHT, paddingHorizontal: space.s },
  barSide: { minWidth: 96 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: TOUCH, paddingRight: space.s },
  barTitle: { flex: 1, textAlign: 'center' },
  toast: { position: 'absolute', left: space.xl, right: space.xl, borderRadius: radius.key, paddingVertical: space.m, paddingHorizontal: space.l },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, paddingHorizontal: space.l, paddingTop: space.m, maxHeight: '94%' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH + 4, marginBottom: space.s },
});
