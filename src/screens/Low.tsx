import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { formatQty, lowItems, lowLine, shortBy } from '../stock';
import Icon from '../ui/Icon';
import { Bin, Head, Hint, Plain } from '../ui/Shelf';
import { ItemRow } from './StockList';

/** Everything at or under its reorder level, the emptiest first, with how many to order. */
export default function Low({ onOpen, onExport }: { onOpen: (id: string) => void; onExport: () => void }) {
  const theme = useTheme();
  const data = useData();
  const loc = data.locale.tag;
  const list = useMemo(() => lowItems(data.items), [data.items]);
  const withLevel = data.items.filter((i) => i.reorderAt != null).length;

  const header = (
    <View style={{ gap: space.m, paddingBottom: space.m }}>
      <View style={{ minHeight: 52, justifyContent: 'center' }}>
        <Head theme={theme}>Low stock</Head>
      </View>
      <Text style={[type.strong, { color: theme.ink }]}>{lowLine(list.length)}</Text>
      {list.length > 0 ? <Plain theme={theme} label="Share the low stock list" icon="share" onPress={onExport} /> : null}
    </View>
  );

  return (
    <FlatList
      data={list}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={header}
      contentContainerStyle={styles.scroll}
      renderItem={({ item, index }) => {
        const order = shortBy(item);
        return (
          <ItemRow
            theme={theme}
            item={item}
            first={index === 0}
            last={index === list.length - 1}
            locale={loc}
            onPress={() => onOpen(item.id)}
            right={
              <View style={{ alignItems: 'flex-end', minWidth: 96 }}>
                <Text style={[type.figure, { color: theme.ink }]}>
                  {formatQty(item.qty, loc)}
                  <Text style={[type.small, { color: theme.inkSoft }]}> of {formatQty(item.reorderAt ?? 0, loc)}</Text>
                </Text>
                {order != null ? <Text style={[type.small, { color: theme.inkSoft, fontSize: 13 }]}>Order {formatQty(order, loc)}+</Text> : null}
              </View>
            }
          />
        );
      }}
      ListEmptyComponent={
        <Bin theme={theme} style={{ padding: space.xl, alignItems: 'center', gap: space.m }}>
          <Icon name="check" size={44} color={theme.ink} weight={2.4} />
          <Hint theme={theme} style={{ textAlign: 'center' }}>
            {withLevel === 0 ? 'Set a reorder level on an item and it shows here when its stock gets that low.' : 'Every item with a reorder level is above it.'}
          </Hint>
        </Bin>
      }
    />
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, paddingBottom: space.xxl },
});
