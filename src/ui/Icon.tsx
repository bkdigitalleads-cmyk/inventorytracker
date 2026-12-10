import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The app's own line icons, drawn on a 24 point grid with square ends, like
 * marks on a printed label. No icon pack.
 */
export type IconName =
  | 'plus'
  | 'minus'
  | 'scan'
  | 'search'
  | 'box'
  | 'low'
  | 'count'
  | 'gear'
  | 'close'
  | 'back'
  | 'check'
  | 'camera'
  | 'photo'
  | 'share'
  | 'lock'
  | 'trash'
  | 'edit'
  | 'chevron'
  | 'sort'
  | 'keyboard'
  | 'star'
  | 'undo'
  | 'pin'
  | 'tag'
  | 'flash'
  | 'sheet'
  | 'in'
  | 'out';

export default function Icon({ name, size = 24, color, weight = 2 }: { name: IconName; size?: number; color: string; weight?: number }) {
  const p = { stroke: color, strokeWidth: weight, fill: 'none', strokeLinecap: 'square' as const, strokeLinejoin: 'miter' as const };
  let body: React.ReactNode;
  switch (name) {
    case 'plus':
      body = <Path d="M12 4v16M4 12h16" {...p} />;
      break;
    case 'minus':
      body = <Path d="M4 12h16" {...p} />;
      break;
    case 'scan':
      body = (
        <>
          <Path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" {...p} />
          <Path d="M7 7v10M10 7v10M13 7v10M17 7v10" {...p} strokeWidth={weight * 0.9} />
        </>
      );
      break;
    case 'search':
      body = (
        <>
          <Circle cx={10.5} cy={10.5} r={6.5} {...p} />
          <Path d="M15.5 15.5L21 21" {...p} />
        </>
      );
      break;
    case 'box':
      body = <Path d="M3 7l9-4 9 4v10l-9 4-9-4V7zM3 7l9 4 9-4M12 11v10" {...p} />;
      break;
    case 'low':
      body = <Path d="M4 4h16v6H4zM4 14h9v6H4zM17 14v6M14.5 17.5L17 20l2.5-2.5" {...p} />;
      break;
    case 'count':
      body = <Path d="M8 4h8v3H8zM6 5H4v16h16V5h-2M8 12l2.5 2.5L16 9M8 18h8" {...p} />;
      break;
    case 'gear':
      body = (
        <>
          <Circle cx={12} cy={12} r={3.5} {...p} />
          <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" {...p} />
        </>
      );
      break;
    case 'close':
      body = <Path d="M5 5l14 14M19 5L5 19" {...p} />;
      break;
    case 'back':
      body = <Path d="M15 4l-8 8 8 8" {...p} />;
      break;
    case 'chevron':
      body = <Path d="M9 5l7 7-7 7" {...p} />;
      break;
    case 'check':
      body = <Path d="M4 12.5l5 5L20 6.5" {...p} />;
      break;
    case 'camera':
      body = (
        <>
          <Path d="M3 7h4l2-3h6l2 3h4v13H3V7z" {...p} />
          <Circle cx={12} cy={13} r={4} {...p} />
        </>
      );
      break;
    case 'photo':
      body = (
        <>
          <Rect x={3} y={4} width={18} height={16} {...p} />
          <Path d="M3 16l5-5 4 4 3-3 6 6" {...p} />
          <Circle cx={16} cy={8.5} r={1.5} {...p} />
        </>
      );
      break;
    case 'share':
      body = <Path d="M12 3v12M7 8l5-5 5 5M5 12v9h14v-9" {...p} />;
      break;
    case 'sheet':
      body = <Path d="M5 3h10l4 4v14H5V3zM15 3v4h4M8 11h8M8 15h8M8 19h5" {...p} />;
      break;
    case 'lock':
      body = (
        <>
          <Rect x={5} y={10} width={14} height={11} {...p} />
          <Path d="M8 10V7a4 4 0 018 0v3" {...p} />
        </>
      );
      break;
    case 'trash':
      body = <Path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" {...p} />;
      break;
    case 'edit':
      body = <Path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" {...p} />;
      break;
    case 'sort':
      body = <Path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" {...p} />;
      break;
    case 'keyboard':
      body = (
        <>
          <Rect x={2} y={6} width={20} height={13} {...p} />
          <Path d="M6 10h1M10 10h1M14 10h1M18 10h0.5M6 14h1M18 14h0.5M10 14h4" {...p} />
        </>
      );
      break;
    case 'star':
      body = <Path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z" {...p} />;
      break;
    case 'undo':
      body = <Path d="M9 5L4 10l5 5M4 10h10a6 6 0 010 12h-3" {...p} />;
      break;
    case 'pin':
      body = <Path d="M4 6h16v12H4zM8 6V4h8v2M8 11h8M8 14h5" {...p} />;
      break;
    case 'tag':
      body = (
        <>
          <Path d="M3 3h8l10 10-8 8L3 11V3z" {...p} />
          <Circle cx={7.5} cy={7.5} r={1.5} {...p} />
        </>
      );
      break;
    case 'flash':
      body = <Path d="M13 2L5 14h6l-1 8 8-12h-6l1-8z" {...p} />;
      break;
    case 'in':
      body = <Path d="M12 3v12M7 10l5 5 5-5M4 21h16" {...p} />;
      break;
    case 'out':
      body = <Path d="M12 15V3M7 8l5-5 5 5M4 21h16" {...p} />;
      break;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}
