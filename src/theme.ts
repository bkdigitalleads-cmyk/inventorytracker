import { useColorScheme } from 'react-native';

/**
 * "The shelf label." A working tool for a stockroom, read at arm's length
 * with one hand, often in a dim back room: printed-label black on plain
 * stock paper, big figures, big plus and minus, nothing decorative.
 *
 * One accent, label orange, and it means "do this": the main button, the
 * scan key, the plus and minus. Low stock is marked with a solid black tag
 * (white in dark), not a color, so it reads in any light and in print.
 * Picked choices are solid ink. Dark follows the system.
 */
export interface Theme {
  /** The paper: the screen background. */
  bg: string;
  /** Labels and bins: cards, sheets, rows. */
  card: string;
  /** Inputs and quiet wells. */
  well: string;
  /** Pressed rows and segment tracks. */
  pressed: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  /** Hairlines between rows. */
  rule: string;
  /** The edge of a card or a field. */
  edge: string;
  /** The one accent: the main button, the scan key, plus and minus. */
  accent: string;
  onAccent: string;
  /** Picked and the low tag: solid ink. */
  solid: string;
  onSolid: string;
  danger: string;
  /** The scanner's frame around the camera. */
  scanFrame: string;
  scrim: string;
  /** Marks and words over the camera picture (corners, focus ring, zoom, hint), and the picked zoom's letters. */
  onPicture: string;
  onPicturePicked: string;
  isDark: boolean;
}

export const lightTheme: Theme = {
  bg: '#F4F4F1',
  card: '#FFFFFF',
  well: '#EDEDE9',
  pressed: '#E4E4DF',
  ink: '#0E0F10',
  inkSoft: '#45494E',
  inkFaint: '#6E7379',
  rule: '#DFDFDA',
  edge: '#C8C9C4',
  accent: '#C2410C',
  onAccent: '#FFFFFF',
  solid: '#0E0F10',
  onSolid: '#FFFFFF',
  danger: '#A61B12',
  scanFrame: '#0E0F10',
  scrim: 'rgba(10, 10, 10, 0.5)',
  onPicture: '#FFFFFF',
  onPicturePicked: '#0E0F10',
  isDark: false,
};

export const darkTheme: Theme = {
  bg: '#0C0D0E',
  card: '#17191B',
  well: '#111315',
  pressed: '#24272A',
  ink: '#F3F3F0',
  inkSoft: '#B6BABE',
  inkFaint: '#8C9196',
  rule: '#2A2D31',
  edge: '#3A3E42',
  accent: '#FF7A3D',
  onAccent: '#1C0A02',
  solid: '#F3F3F0',
  onSolid: '#0C0D0E',
  danger: '#FF8A80',
  scanFrame: '#000000',
  scrim: 'rgba(0, 0, 0, 0.65)',
  onPicture: '#FFFFFF',
  onPicturePicked: '#0C0D0E',
  isDark: true,
};

/** Follows the system: light unless the phone is in dark mode. */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

/** Corners: small and square-ish, like a printed shelf label. */
export const radius = { card: 10, small: 8, key: 14 };

/** The spacing scale. Every margin, padding and gap is one of these. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };

/**
 * Atkinson Next Tab: Atkinson Hyperlegible Next (SIL OFL), made for
 * telling look-alike letters and digits apart (0 and O, 1 and l, 5 and S,
 * 8 and B), with its tabular figures made the default by store/fonts.py,
 * so columns of quantities line up. Build 2: its zero is plain (no slash),
 * because in the big numbers the slashed zero read as another character;
 * barcodes and SKU codes keep the slashed zero in Atkinson Next Code
 * (fonts.code). Used for every word in the app; sizes follow Dynamic Type.
 */
export const fonts = {
  regular: 'ANT-Regular',
  semibold: 'ANT-SemiBold',
  bold: 'ANT-Bold',
  heavy: 'ANT-ExtraBold',
  /** Barcodes and SKU codes only: Atkinson Next Code, the same face with the slashed zero. */
  code: 'ANT-Code',
};

/**
 * One type scale, larger than usual because the phone is held at arm's
 * length in one hand:
 *  - giant 72: the quantity on an item and in a count
 *  - title 30: screen titles and onboarding lines
 *  - figure 26: a number in a row or a total
 *  - body 18, strong 18: rows, fields, text
 *  - small 15: second lines
 *  - label 13: capitals over a group
 *  - button 18: buttons
 */
export const type = {
  giant: { fontFamily: fonts.heavy, fontSize: 72, lineHeight: 80, letterSpacing: -1.5 },
  title: { fontFamily: fonts.heavy, fontSize: 30, lineHeight: 35, letterSpacing: -0.4 },
  figure: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 31 },
  body: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 24 },
  strong: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20 },
  label: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 16, letterSpacing: 1, textTransform: 'uppercase' as const },
  button: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 22 },
};

/** Every control is at least this tall. */
export const TOUCH = 48;
/** The main button and the plus and minus keys. */
export const BIG = 60;

/** UI font files for useFonts in App.tsx. The PDF preview uses the same names. */
export const UI_FONT_FILES = {
  [fonts.regular]: require('../assets/fonts/AtkinsonNextTab-Regular.ttf'),
  [fonts.semibold]: require('../assets/fonts/AtkinsonNextTab-SemiBold.ttf'),
  [fonts.bold]: require('../assets/fonts/AtkinsonNextTab-Bold.ttf'),
  [fonts.heavy]: require('../assets/fonts/AtkinsonNextTab-ExtraBold.ttf'),
  [fonts.code]: require('../assets/fonts/AtkinsonNextCode-Regular.ttf'),
};
