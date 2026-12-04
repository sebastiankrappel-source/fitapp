import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, ReactNode, useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

import { useSegments } from 'expo-router';

import { fmt, parseNum } from '@/lib/format';
import { colors } from '@/lib/theme';
import { ask } from './feedback';
import { anim, tap, useCountUp } from './motion';

export { colors };

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Scrollbarer Bildschirm mit Standard-Abständen. */
export function Screen({ children }: { children: ReactNode }) {
  // Neue Seiten schieben sich leicht von rechts herein, Tabs blenden von unten ein
  const inTabs = (useSegments() as string[])[0] === '(tabs)';
  return (
    <ScrollView
      {...({ dataSet: { screen: '1' } } as object)}
      style={[{ flex: 1, backgroundColor: colors.bg }, inTabs ? anim.fadeUp : anim.pageIn]}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      // iPhone: Inhalt beginnt unter der durchsichtigen Titelleiste statt dahinter
      contentInsetAdjustmentBehavior="automatic"
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  small?: boolean;
};

export function Button({ title, onPress, variant = 'primary', icon, style, disabled, small }: ButtonProps) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        tap(pressed && !disabled),
        style,
      ]}
    >
      {icon && <Ionicons name={icon} size={small ? 16 : 18} color={v.fg} />}
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

const buttonVariants = {
  primary: { bg: colors.primary, fg: colors.onPrimary },
  secondary: { bg: colors.primarySoft, fg: colors.primaryText },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  ghost: { bg: 'transparent', fg: colors.primary },
};

export function IconButton({ icon, onPress, color = colors.muted, size = 22 }: {
  icon: IconName;
  onPress: () => void;
  color?: string;
  size?: number;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1, padding: 4 }, tap(pressed, 0.88)]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, props.style]} />;
}

/** Zahlenfeld, das Komma und Punkt akzeptiert. */
export function NumberField({ value, onChange, placeholder = '0', style, integer }: {
  value: number;
  onChange: (n: number) => void;
  placeholder?: string;
  style?: TextInputProps['style'];
  integer?: boolean;
}) {
  const toText = (n: number) => (n ? String(n).replace('.', ',') : '');
  const [text, setText] = useState(toText(value));

  // Wert wurde von außen geändert → Textfeld anpassen
  useEffect(() => {
    if (parseNum(text) !== value) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <Input
      value={text}
      onChangeText={(t) => {
        setText(t);
        onChange(parseNum(t));
      }}
      keyboardType={integer ? 'number-pad' : 'decimal-pad'}
      placeholder={placeholder}
      selectTextOnFocus
      style={[{ textAlign: 'center' }, style]}
    />
  );
}

export function Chip({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }, tap(pressed, 0.94)]}
    >
      <Text style={[styles.chipText, active && { color: colors.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={36} color={colors.border} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function ProgressBar({ value, max, color = colors.primary }: { value: number; max: number; color?: string }) {
  const pct = useCountUp(max > 0 ? Math.min(1, value / max) : 0);
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: value > max ? colors.danger : color }]} />
    </View>
  );
}

/** Einfaches Balkendiagramm. zeroBased=false zoomt auf den Wertebereich (gut für Körpergewicht). */
export function BarChart({ data, color = colors.primary, height = 130, zeroBased = true }: {
  data: { label: string; value: number }[];
  color?: string;
  height?: number;
  zeroBased?: boolean;
}) {
  const values = data.map((d) => d.value).filter((v) => v > 0);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, max);
  const low = zeroBased ? 0 : min - Math.max(max - min, 1) * 0.5;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: height + 40, gap: 4 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
          <Text style={styles.barValue} numberOfLines={1}>
            {d.value ? fmt(d.value) : ''}
          </Text>
          <View
            style={{
              width: '70%',
              maxWidth: 32,
              height: d.value > 0 ? Math.max(3, ((d.value - low) / (max - low)) * height) : 3,
              backgroundColor: d.value > 0 ? color : colors.border,
              borderRadius: 4,
            }}
          />
          <Text style={styles.barLabel} numberOfLines={1}>
            {d.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Sicherheitsabfrage (funktioniert auf Handy und im Browser). */
export function confirmAction(
  title: string,
  message: string,
  okLabel: string,
  onConfirm: () => void,
  destructive = false,
) {
  if (Platform.OS === 'web') {
    void ask({ title, message, ok: okLabel, destructive }).then((ok) => ok && onConfirm());
    return;
  }
  Alert.alert(title, message, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

export function confirmDelete(title: string, message: string, onConfirm: () => void) {
  confirmAction(title, message, 'Löschen', onConfirm, true);
}

/** Kachel mit großer Zahl und Beschriftung. */
export function StatTile({ label, value, color = colors.text, unit }: {
  label: string;
  value: string;
  color?: string;
  unit?: string;
}) {
  return (
    <View style={styles.tile}>
      <Text style={[styles.tileValue, { color }, value.length > 6 && { fontSize: value.length > 8 ? 16 : 19 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? <Text style={styles.tileUnit}> {unit}</Text> : null}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: 16, gap: 16, paddingBottom: 48 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
    minWidth: 0,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipText: { fontSize: 14, color: colors.text },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  emptyText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: colors.bg, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5 },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 2,
  },
  tileValue: { fontSize: 22, fontWeight: '700' },
  tileUnit: { fontSize: 13, fontWeight: '500', color: colors.muted },
  tileLabel: { fontSize: 12, color: colors.muted },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  barValue: { fontSize: 10, color: colors.muted, marginBottom: 2 },
  barLabel: { fontSize: 10, color: colors.muted, marginTop: 4 },
  /** kleine Überschrift über Gruppen und in Karten */
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, color: colors.muted },
});

/** Umschalter mit 2–4 Möglichkeiten (z. B. Muskeln | Ausführung | Verlauf). */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: colors.seg }} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 10,
              alignItems: 'center',
              backgroundColor: on ? colors.segOn : 'transparent',
              boxShadow: on ? '0 1px 3px rgba(0,0,0,0.15)' : undefined,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: on ? colors.text : colors.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type MenuItem = { icon: IconName; title: string; sub?: string; onPress: () => void; color?: string; right?: string };

/** Einheitliche Liste mit Verweisen (Symbol, Titel, Untertitel, Pfeil) in einer Karte. */
export function MenuList({ items, title }: { items: MenuItem[]; title?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {title && <Text style={styles.label}>{title.toUpperCase()}</Text>}
      <View style={[styles.card, { padding: 0, gap: 0, overflow: 'hidden' }]}>
        {items.map((it, i) => (
          <Pressable
            key={it.title}
            onPress={it.onPress}
            accessibilityRole="link"
            style={({ pressed }) => [
              styles.row,
              { gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52, backgroundColor: pressed ? colors.bg : 'transparent', transitionProperty: 'background-color', transitionDuration: '120ms' } as ViewStyle,
              i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
            ]}
          >
            <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={it.icon} size={19} color={it.color ?? colors.primaryText} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[styles.text, { fontWeight: '600' }]}>{it.title}</Text>
              {!!it.sub && <Text style={[styles.muted, { fontSize: 12 }]} numberOfLines={2}>{it.sub}</Text>}
            </View>
            {!!it.right && <Text style={[styles.muted, { fontSize: 13 }]}>{it.right}</Text>}
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Einheitliche Blätter-Leiste: ‹ Titel › (Tag, Woche, Monat, Jahr) */
export function Pager({ title, onPrev, onNext, prevDisabled, nextDisabled, onTitle, label = 'Zeitraum' }: {
  title: string;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  onTitle?: () => void;
  label?: string;
}) {
  const arrow = (dir: 'back' | 'forward', off: boolean | undefined, fn: () => void) => (
    <Pressable
      onPress={() => !off && fn()}
      disabled={off}
      hitSlop={10}
      accessibilityLabel={dir === 'back' ? `Voriger ${label}` : `Nächster ${label}`}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: off ? 'transparent' : colors.primarySoft, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={dir === 'back' ? 'chevron-back' : 'chevron-forward'} size={22} color={off ? colors.border : colors.primaryText} />
    </Pressable>
  );
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      {arrow('back', prevDisabled, onPrev)}
      <Pressable onPress={onTitle} disabled={!onTitle} style={{ flex: 1 }}>
        <Text style={[styles.h2, { textAlign: 'center', fontSize: 19 }]} numberOfLines={1}>{title}</Text>
      </Pressable>
      {arrow('forward', nextDisabled, onNext)}
    </View>
  );
}
