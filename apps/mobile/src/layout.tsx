import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';

export const MAX_WIDTH = 640;
export const SPLIT_WIDTH = 900;

/** From here a list and the opened item fit side by side: unfolded phones and tablets held upright. */
export const PAIR_WIDTH = 700;
/** A phone held sideways is wide too, but too short for two panes. */
export const PAIR_HEIGHT = 500;

const Sides = createContext(0);
/** The width the pages really have: the window without its side edges (see SideSafe). */
export const useRoomWidth = () => useWindowDimensions().width - useContext(Sides);

/** The side edges by reading direction (the phone gives left and right), for what covers the whole window: sheets, toasts, full-screen photos. */
export const sideEdges = ({ left, right }: { left: number; right: number }) => (I18nManager.isRTL ? { start: right, end: left } : { start: left, end: right });

/**
 * Keeps the whole app off the screen's side edges: the camera strip at the side of a folding iPhone, or the camera hole and
 * buttons of a phone held sideways. Zero on other phones. Everything inside sees no side edges, so no page has to know.
 */
export function SideSafe({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { start, end } = sideEdges(insets);
  const inner = useMemo(() => ({ ...insets, left: 0, right: 0 }), [insets]);
  return (
    <Sides.Provider value={start + end}>
      <SafeAreaInsetsContext.Provider value={inner}>
        <View testID="side-safe" style={[styles.fill, { backgroundColor: colors.bg, paddingStart: start, paddingEnd: end }]}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </Sides.Provider>
  );
}

/** Big tablets and landscape iPads: the side menu, and the chat beside Home. */
export const useWide = () => useRoomWidth() >= SPLIT_WIDTH;

/** Unfolded phones and tablets show the list and the opened item side by side. */
export function usePair(): boolean {
  const { height } = useWindowDimensions();
  const room = useRoomWidth();
  return room >= PAIR_WIDTH && height >= PAIR_HEIGHT;
}

/**
 * A list whose items open beside it when there is room, else as their own page. Folding the phone while an item is open
 * goes on to that item's page, so the person never loses their place.
 */
export function usePicked(open: (id: string) => void) {
  const pair = usePair();
  const nav = useNavigation();
  const [picked, setPicked] = useState<string | null>(null);
  const was = useRef(pair);
  useEffect(() => {
    if (was.current && !pair && picked) {
      if (nav.isFocused()) open(picked);
      setPicked(null);
    }
    was.current = pair;
  }, [pair, picked, nav, open]);
  const pick = useCallback((id: string) => (pair ? setPicked(id) : open(id)), [pair, open]);
  return { pair, picked, pick };
}

/** How many cards fit side by side: 1 on phones, 2 on small tablets, 3 on big ones. */
export const columnsFor = (width: number) => (width >= 1000 ? 3 : width >= 700 ? 2 : 1);
export function useColumns(): number {
  return columnsFor(useRoomWidth());
}

/** The same items in rows of `columns`, for a list that draws a row at a time. */
export const inRows = <T,>(items: readonly T[], columns: number): T[][] => Array.from({ length: Math.ceil(items.length / columns) }, (_, r) => items.slice(r * columns, (r + 1) * columns));

/** Cards side by side in equal widths: what a list row holds on a tablet. On a phone (one column) it is the card alone. */
export function Columns({ columns, gap = 0, children }: { columns: number; gap?: number; children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  if (columns === 1) return <>{items}</>;
  const rows = inRows(items, columns);
  return (
    <>
      {rows.map((row, r) => (
        <View key={r} style={[styles.cardRow, { gap }]}>
          {Array.from({ length: columns }, (_, c) => <View key={c} style={styles.cardCell}>{row[c]}</View>)}
        </View>
      ))}
    </>
  );
}

/** Keeps a form or detail screen a readable width, centred, on tablets and iPads. Phones are unchanged. */
export function narrow<P extends object>(Screen: React.ComponentType<P>): React.ComponentType<P> {
  function Narrow(props: P) {
    return (
      <View style={styles.outer}>
        <View style={styles.inner}><Screen {...props} /></View>
      </View>
    );
  }
  Narrow.displayName = `Narrow(${Screen.displayName || Screen.name || 'Screen'})`;
  return Narrow;
}

/** List on the start side, detail beside it. */
export function Split({ list, detail }: { list: React.ReactNode; detail: React.ReactNode }) {
  return (
    <View style={styles.split}>
      <View style={styles.listPane}>{list}</View>
      <View style={styles.detailPane}>{detail}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  split: { flex: 1, flexDirection: 'row' },
  listPane: { flex: 2, minWidth: 320, maxWidth: 440 },
  detailPane: { flex: 3, minWidth: 0 },
  cardRow: { flexDirection: 'row' },
  cardCell: { flex: 1, minWidth: 0 },
  outer: { flex: 1, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: MAX_WIDTH },
});
