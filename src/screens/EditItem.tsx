import React, { useMemo, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import { useTheme, space, type, fonts } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { checkItem, distinct, formatQty, newId, parseQty, UNITS, type Item } from '../stock';
import { moneyPlain, parseMoney } from '../money';
import { addPhoto, deletePhoto, photoUri } from '../photos';
import { Bar, Choice, Entry, FormScroll, Go, Hint, Key, Label, Plain, Press, type Work } from '../ui/Shelf';
import { savedHaptic } from '../ui/motion';

/**
 * A new item, or changes to one. Only the name is needed. The quantity of
 * a new item is its starting stock; changing it on an existing item is
 * recorded as a correction (stock in and out are the way for deliveries
 * and sales).
 */
export default function EditItem({ id, code: scanned, onBack, onSaved, onDeleted, onScanCode, pendingCode }: { id: string | null; code?: string | null; onBack: () => void; onSaved: (id: string) => void; onDeleted: (id: string) => void; onScanCode: () => void; pendingCode?: string | null }) {
  const theme = useTheme();
  const data = useData();
  const { say } = useApp();
  const loc = data.locale.tag;
  const existing = id ? data.items.find((i) => i.id === id) ?? null : null;
  const [itemId] = useState(() => existing?.id ?? newId());
  const [name, setName] = useState(existing?.name ?? '');
  const [qty, setQty] = useState(existing ? formatQty(existing.qty, 'en-US').replace(/,/g, '') : '');
  const [unit, setUnit] = useState(existing?.unit ?? 'each');
  const [code, setCode] = useState(existing?.code ?? scanned ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [cost, setCost] = useState(existing?.cost != null ? moneyPlain(existing.cost) : '');
  const [price, setPrice] = useState(existing?.price != null ? moneyPlain(existing.price) : '');
  const [reorder, setReorder] = useState(existing?.reorderAt != null ? formatQty(existing.reorderAt, 'en-US').replace(/,/g, '') : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [photo, setPhoto] = useState<string | null>(existing?.photo ?? null);
  const [work, setWork] = useState<Work>('idle');
  const locations = useMemo(() => distinct(data.items.map((i) => i.location)), [data.items]);
  const categories = useMemo(() => distinct(data.items.map((i) => i.category)), [data.items]);

  // A code scanned from the code field's scan key arrives here.
  const [lastPending, setLastPending] = useState<string | null>(null);
  if (pendingCode && pendingCode !== lastPending) {
    setLastPending(pendingCode);
    setCode(pendingCode);
  }

  const qtyN = qty.trim() ? parseQty(qty) : 0;
  const reorderN = reorder.trim() ? parseQty(reorder) : null;
  const costN = cost.trim() ? parseMoney(cost) : null;
  const priceN = price.trim() ? parseMoney(price) : null;
  const why = (() => {
    if (qtyN == null) return 'The quantity is not a number.';
    if (reorder.trim() && reorderN == null) return 'The reorder level is not a number.';
    if (cost.trim() && costN == null) return 'The cost is not an amount of money.';
    if (price.trim() && priceN == null) return 'The price is not an amount of money.';
    const c = checkItem({ name, qty: qtyN, reorderAt: reorderN, cost: costN, price: priceN });
    return c.ok ? null : c.why;
  })();

  const save = async () => {
    setWork('busy');
    const now = Date.now();
    const item: Item = {
      id: itemId,
      name,
      qty: qtyN ?? 0,
      unit,
      photo,
      code: code || null,
      location,
      category,
      cost: costN,
      price: priceN,
      reorderAt: reorderN,
      notes,
      sample: existing?.sample ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      await data.saveItem(item);
      savedHaptic();
      setWork('done');
      setTimeout(() => onSaved(item.id), 300);
    } catch {
      setWork('idle');
      Alert.alert('The item was not saved', 'Try once more. If it keeps happening, close the app and open it again.');
    }
  };

  const pickPhoto = async (from: 'camera' | 'library') => {
    const res = await addPhoto(from, itemId);
    if (res.ok) {
      if (photo && photo !== existing?.photo) deletePhoto(photo);
      setPhoto(res.name);
    } else if (res.why === 'denied') say('The camera is off for Inventory. Turn it on in the Settings app, or choose a photo.');
    else if (res.why === 'failed') say('The photo did not save. Try once more.');
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, 'Its history goes too. Counts you kept still show it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await data.deleteItem(existing.id);
          say('Item deleted.');
          // Back to the list, past this item's own page, which has nothing left to show.
          onDeleted(existing.id);
        },
      },
    ]);
  };

  const uri = photoUri(photo);
  const unitOptions = (UNITS.includes(unit) ? UNITS : [unit, ...UNITS]).map((u) => ({ id: u, label: u }));

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} backLabel="Cancel" title={existing ? 'Edit item' : 'New item'} />
      {/* The focused field scrolls fully above the keyboard (FormScroll, build 2). */}
      <FormScroll contentContainerStyle={styles.scroll}>
        <Entry theme={theme} label="Name" value={name} onChangeText={setName} placeholder="Like Paper cups 12 oz" maxLength={80} autoFocus={!existing && !scanned} returnKeyType="next" />
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Entry theme={theme} label={existing ? 'On hand' : 'How many you have'} value={qty} onChangeText={setQty} placeholder="0" keyboardType="decimal-pad" style={[type.figure]} />
          </View>
          <View style={{ flex: 1 }}>
            <Entry theme={theme} label="Reorder level" value={reorder} onChangeText={setReorder} placeholder="None" keyboardType="decimal-pad" style={[type.figure]} />
          </View>
        </View>
        {existing ? <Hint theme={theme}>A change here is kept in the history as a correction. Use Stock in and Stock out for deliveries and sales.</Hint> : <Hint theme={theme}>At or under the reorder level, the item shows on the low stock list.</Hint>}
        <View>
          <Label theme={theme}>Unit</Label>
          <Choice theme={theme} label="Unit" options={unitOptions} value={unit} onChange={setUnit} />
        </View>
        <Entry
          theme={theme}
          label="Barcode or SKU"
          value={code}
          onChangeText={setCode}
          placeholder="Scan it or type it"
          style={{ fontFamily: fonts.code }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={120}
          right={<Key theme={theme} icon="scan" label="Scan the code" onPress={onScanCode} color={theme.accent} />}
        />
        <Entry theme={theme} label="Location" value={location} onChangeText={setLocation} placeholder="Like Back room, Shelf B" maxLength={60} />
        <Suggest values={locations} current={location} onPick={setLocation} />
        <Entry theme={theme} label="Category" value={category} onChangeText={setCategory} placeholder="Like Packaging" maxLength={60} />
        <Suggest values={categories} current={category} onPick={setCategory} />
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Entry theme={theme} label="Cost each" value={cost} onChangeText={setCost} placeholder="0.00" keyboardType="decimal-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Entry theme={theme} label="Price each" value={price} onChangeText={setPrice} placeholder="0.00" keyboardType="decimal-pad" />
          </View>
        </View>
        <View>
          <Label theme={theme}>Photo</Label>
          <View style={styles.photoRow}>
            {uri ? <Image source={{ uri }} style={[styles.photo, { borderColor: theme.edge }]} accessibilityLabel="The item's photo" /> : null}
            <View style={{ flex: 1, gap: space.s }}>
              <Plain theme={theme} label={uri ? 'Take another' : 'Take a photo'} icon="camera" onPress={() => pickPhoto('camera')} />
              <Plain theme={theme} label="Choose a photo" icon="photo" onPress={() => pickPhoto('library')} />
              {uri ? <Plain theme={theme} label="Remove photo" onPress={() => setPhoto(null)} /> : null}
            </View>
          </View>
        </View>
        <Entry theme={theme} label="Notes" value={notes} onChangeText={setNotes} placeholder="Supplier, size, anything" multiline maxLength={1000} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <Go theme={theme} label="Save item" onPress={save} why={why} work={work} />
        {existing ? <Plain theme={theme} label="Delete item" icon="trash" danger onPress={remove} /> : null}
      </FormScroll>
    </View>
  );
}

/** Places and categories already used, one tap to reuse. */
function Suggest({ values, current, onPick }: { values: string[]; current: string; onPick: (v: string) => void }) {
  const theme = useTheme();
  const shown = values.filter((v) => v.toLowerCase() !== current.trim().toLowerCase()).slice(0, 8);
  if (shown.length === 0) return null;
  return (
    <View style={styles.suggest}>
      {shown.map((v) => (
        <Press key={v} onPress={() => onPick(v)} style={[styles.chip, { borderColor: theme.edge, backgroundColor: theme.well }]} accessibilityRole="button" accessibilityLabel={`Use ${v}`}>
          <Text style={[type.small, { color: theme.ink }]}>{v}</Text>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, gap: space.l, paddingBottom: space.xxl * 2 },
  two: { flexDirection: 'row', gap: space.m },
  photoRow: { flexDirection: 'row', gap: space.m, alignItems: 'flex-start' },
  photo: { width: 110, height: 110, borderRadius: 10, borderWidth: 1 },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: -space.s },
  chip: { minHeight: 40, paddingHorizontal: space.m, borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
});
