import { router, useLocalSearchParams } from 'expo-router';
import { Skeleton, toast } from '@/components/feedback';
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';

import { SecLabel } from '@/components/Daily';
import { MicButton } from '@/components/Mic';
import { Button, Card, Chip, colors, Input, NumberField, Screen, styles } from '@/components/ui';
import { foodFromPhoto, foodFromText, FoodGuess } from '@/lib/ai';
import { dateKey, fmt } from '@/lib/format';
import { Food, foodByBarcode, forGrams, pickPhoto, scanBarcode, searchFood, splitSpoken } from '@/lib/food';
import { newId, useStore } from '@/lib/store';

type Mode = 'suche' | 'barcode' | 'foto' | 'sprache';
type Row = { key: string; name: string; grams: number; per100?: Food; fixed?: FoodGuess; on: boolean };

/** Essen hinzufügen: suchen, Barcode scannen, Foto (Gemini) oder sprechen */
export default function FoodAddScreen() {
  const { mode: m0, date: d0 } = useLocalSearchParams<{ mode?: Mode; date?: string }>();
  const { data, update } = useStore();
  const date = d0 ?? dateKey();
  const [mode, setMode] = useState<Mode>(m0 ?? 'suche');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [photo, setPhoto] = useState<string>();
  const [spoken, setSpoken] = useState('');

  const addRow = (f: Food, g?: number) => setRows((r) => [...r, { key: newId(), name: f.brand ? `${f.name} (${f.brand})` : f.name, grams: g ?? f.serving ?? 100, per100: f, on: true }]);

  const doSearch = async (text = q) => {
    if (!text.trim()) return;
    setBusy(true);
    setMsg(undefined);
    try {
      const r = await searchFood(text);
      setResults(r);
      if (!r.length) setMsg('Nichts gefunden. Versuch einen einfacheren Begriff.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onCode = async (code: string) => {
    setBusy(true);
    setMsg(`Barcode ${code} erkannt, suche …`);
    const f = await foodByBarcode(code).catch(() => null);
    setBusy(false);
    if (f) {
      addRow(f);
      setMsg(`Gefunden: ${f.name}`);
    } else setMsg(`Zum Barcode ${code} gibt es keinen Eintrag. Such das Produkt über den Namen.`);
  };

  const doPhoto = async () => {
    if (!data.geminiKey) return setMsg('Für Fotos brauchst du einen Gemini-Schlüssel (Profil › KI).');
    const p = await pickPhoto();
    if (!p) return;
    setPhoto(p.preview);
    setBusy(true);
    setMsg('Erkenne Essen …');
    try {
      const g = await foodFromPhoto(data.geminiKey, p.base64, p.mime);
      setRows((r) => [...r, ...g.map((x) => ({ key: newId(), name: x.name, grams: x.grams, fixed: x, on: true }))]);
      setMsg(g.length ? 'Bitte prüfen und Mengen anpassen.' : 'Auf dem Foto wurde kein Essen erkannt.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const doSpoken = async () => {
    if (!spoken.trim()) return;
    setBusy(true);
    setMsg(undefined);
    try {
      if (data.geminiKey) {
        const g = await foodFromText(data.geminiKey, spoken);
        setRows((r) => [...r, ...g.map((x) => ({ key: newId(), name: x.name, grams: x.grams, fixed: x, on: true }))]);
      } else {
        // ohne KI: jedes Teil in Open Food Facts suchen und den ersten Treffer nehmen
        for (const part of splitSpoken(spoken)) {
          const r = await searchFood(part.q).catch(() => []);
          if (r[0]) addRow(r[0], part.g);
        }
      }
      setSpoken('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const valuesOf = (r: Row) => {
    if (r.per100) return forGrams(r.per100, r.grams);
    const f = r.fixed!;
    const k = f.grams ? r.grams / f.grams : 1;
    const x = (v: number) => Math.round(v * k * 10) / 10;
    return { kcal: Math.round(f.kcal * k), protein: x(f.protein), carbs: x(f.carbs), fat: x(f.fat), fiber: x(f.fiber) };
  };
  const chosen = rows.filter((r) => r.on);
  const sum = chosen.map(valuesOf).reduce((a, b) => ({ kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat, fiber: a.fiber + b.fiber }), { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

  const save = () => {
    update((d) => ({
      ...d,
      meals: [...d.meals, ...chosen.map((r) => ({ id: newId(), date, name: `${r.name} (${r.grams} g)`, grams: r.grams, ...valuesOf(r) }))],
    }));
    toast(chosen.length > 1 ? `${chosen.length} Lebensmittel eingetragen` : 'Essen eingetragen');
    router.back();
  };

  return (
    <Screen>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Chip label="Suchen" active={mode === 'suche'} onPress={() => setMode('suche')} />
        <Chip label="Barcode" active={mode === 'barcode'} onPress={() => setMode('barcode')} />
        <Chip label="Foto" active={mode === 'foto'} onPress={() => setMode('foto')} />
        <Chip label="Sprechen" active={mode === 'sprache'} onPress={() => setMode('sprache')} />
      </View>

      {mode === 'suche' && (
        <Card>
          <View style={styles.row}>
            <Input value={q} onChangeText={setQ} placeholder="z. B. Skyr, Haferflocken" style={{ flex: 1 }} onSubmitEditing={() => doSearch()} returnKeyType="search" />
            <MicButton value="" onChange={(t) => { setQ(t); }} />
          </View>
          <Button title={busy ? 'Suche …' : 'Suchen'} icon="search" small onPress={() => doSearch()} disabled={busy} />
          {results.slice(0, 15).map((f, i) => (
            <View key={i} style={[styles.row, { paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.text} numberOfLines={1}>{f.name}</Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>{f.brand ? `${f.brand} · ` : ''}{f.kcal} kcal · E {fmt(f.protein)} g je 100 g</Text>
              </View>
              <Button title="+" small variant="secondary" onPress={() => addRow(f)} />
            </View>
          ))}
        </Card>
      )}
      {mode === 'barcode' && <BarcodeCard onCode={onCode} />}
      {mode === 'foto' && (
        <Card>
          <Text style={styles.text}>Fotografiere deinen Teller. Gemini schätzt, was darauf ist und wie viel.</Text>
          {photo && <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="cover" />}
          <Button title={busy ? 'Erkenne …' : 'Foto aufnehmen oder wählen'} icon="camera-outline" onPress={doPhoto} disabled={busy || Platform.OS !== 'web'} />
          {!data.geminiKey && <Button title="Gemini-Schlüssel einrichten" small variant="ghost" onPress={() => router.push('/ai-key')} />}
        </Card>
      )}
      {mode === 'sprache' && (
        <Card>
          <Text style={styles.text}>Sag einfach, was du gegessen hast, z. B. „200 Gramm Skyr mit einer Banane und 30 Gramm Haferflocken“.</Text>
          <View style={[styles.row, { alignItems: 'flex-start' }]}>
            <Input value={spoken} onChangeText={setSpoken} multiline placeholder="Was hast du gegessen?" style={{ flex: 1, minHeight: 70, textAlignVertical: 'top' }} />
            <MicButton value={spoken} onChange={setSpoken} />
          </View>
          <Button title={busy ? 'Rechne …' : 'Übernehmen'} icon="checkmark" small onPress={doSpoken} disabled={busy || !spoken.trim()} />
          <Text style={[styles.muted, { fontSize: 12 }]}>{data.geminiKey ? 'Gemini schätzt die Nährwerte.' : 'Ohne Gemini-Schlüssel sucht die App jedes Teil in Open Food Facts.'}</Text>
        </Card>
      )}
      {msg && <Text style={[styles.text, { color: colors.primaryText }]}>{msg}</Text>}

      {busy && rows.length === 0 && (
        <View style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} height={52} radius={12} />)}
        </View>
      )}
      {rows.length > 0 && (
        <Card>
          <SecLabel>Auswahl</SecLabel>
          {rows.map((r) => {
            const v = valuesOf(r);
            return (
              <View key={r.key} style={[styles.row, { opacity: r.on ? 1 : 0.4 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.text} numberOfLines={2} onPress={() => setRows(rows.map((x) => (x.key === r.key ? { ...x, on: !x.on } : x)))}>{r.on ? '☑' : '☐'} {r.name}</Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>{v.kcal} kcal · E {fmt(v.protein)} · KH {fmt(v.carbs)} · F {fmt(v.fat)} · Ballaststoffe {fmt(v.fiber)} g</Text>
                </View>
                <NumberField value={r.grams} integer onChange={(g) => setRows(rows.map((x) => (x.key === r.key ? { ...x, grams: g } : x)))} style={{ width: 70 }} />
                <Text style={styles.muted}>g</Text>
              </View>
            );
          })}
          <Text style={[styles.text, { fontWeight: '700' }]}>Zusammen: {fmt(sum.kcal)} kcal · {fmt(Math.round(sum.protein))} g Eiweiß</Text>
          <Button title="Eintragen" icon="add" onPress={save} disabled={!chosen.length} />
        </Card>
      )}
      <Text style={[styles.muted, { fontSize: 11 }]}>Nährwerte: Open Food Facts (offene Datenbank, ODbL). Werte vom Foto sind Schätzungen.</Text>
    </Screen>
  );
}

function BarcodeCard({ onCode }: { onCode: (c: string) => void }) {
  const host = useRef<unknown>(null);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string>();
  const [code, setCode] = useState('');
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const start = async () => {
    setErr(undefined);
    setOn(true);
    try {
      stop.current = await scanBarcode(host.current as unknown as HTMLElement, (c) => {
        stop.current();
        setOn(false);
        onCode(c);
      });
    } catch (e) {
      setOn(false);
      setErr(e instanceof Error ? e.message : 'Kamera nicht verfügbar.');
    }
  };
  return (
    <Card>
      <View ref={host as never} style={{ height: on ? 260 : 0, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }} />
      {on ? (
        <Button title="Abbrechen" variant="ghost" small onPress={() => { stop.current(); setOn(false); }} />
      ) : (
        <Button title="Kamera starten" icon="barcode-outline" onPress={start} disabled={Platform.OS !== 'web'} />
      )}
      {err && <Text style={{ color: colors.danger }}>{err}</Text>}
      <View style={styles.row}>
        <Input value={code} onChangeText={setCode} placeholder="oder Nummer eintippen" keyboardType="number-pad" style={{ flex: 1 }} />
        <Button title="Suchen" small variant="secondary" onPress={() => code.trim() && onCode(code.trim())} />
      </View>
    </Card>
  );
}
