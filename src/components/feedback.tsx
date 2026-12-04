import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, ReactNode, useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/lib/theme';
import type { AppData } from '@/lib/store';
import { anim, tap } from './motion';

type IconName = ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------------ Ereignisse */

type ToastEv = { kind: 'toast'; id: number; text: string; icon?: IconName; undo?: () => void; ms: number };
type AskEv = { kind: 'ask'; id: number; title: string; message?: string; ok: string; cancel: string; destructive?: boolean; resolve: (ok: boolean) => void };
export type SheetAction = { label: string; icon?: IconName; destructive?: boolean; onPress: () => void };
type ActionsEv = { kind: 'actions'; id: number; title?: string; actions: SheetAction[] };
type CelebrateEv = { kind: 'celebrate'; id: number; title: string; sub?: string; icon?: IconName };
type CustomEv = { kind: 'custom'; id: number; title?: string; content: ReactNode; dark?: boolean };
type Ev = ToastEv | AskEv | ActionsEv | CelebrateEv | CustomEv;
type EvIn = Ev extends infer E ? (E extends Ev ? Omit<E, 'id'> : never) : never;

let listener: ((e: Ev) => void) | null = null;
let nextId = 1;
const emit = (e: EvIn) => listener?.({ ...e, id: nextId++ } as Ev);

/** Kurzer Hinweis unten, verschwindet von selbst (z. B. „Gespeichert ✓“). Mit undo: „Rückgängig“-Knopf. */
export function toast(text: string, opts: { icon?: IconName; undo?: () => void; ms?: number } = {}) {
  emit({ kind: 'toast', text, icon: opts.icon ?? (opts.undo ? 'trash-outline' : 'checkmark-circle'), undo: opts.undo, ms: opts.ms ?? (opts.undo ? 5000 : 2200) });
}

/** Schöne Nachfrage als Blatt von unten (statt des grauen Browser-Fensters). */
export function ask(o: { title: string; message?: string; ok: string; cancel?: string; destructive?: boolean }) {
  return new Promise<boolean>((resolve) => {
    if (!listener) return resolve(typeof window !== 'undefined' ? window.confirm(`${o.title}\n\n${o.message ?? ''}`) : false);
    emit({ kind: 'ask', title: o.title, message: o.message, ok: o.ok, cancel: o.cancel ?? 'Abbrechen', destructive: o.destructive, resolve });
  });
}

/** Auswahl von Schnellaktionen (lange drücken, Plus-Knopf) */
/** Eigenes Blatt (z. B. Kartentypen) über allem anzeigen, auch wenn der Auslöser in einem kleinen Kasten sitzt */
export function openSheet(title: string | undefined, content: ReactNode, dark?: boolean) {
  emit({ kind: 'custom', title, content, dark });
}

export function actionSheet(title: string | undefined, actions: SheetAction[]) {
  emit({ kind: 'actions', title, actions });
}

/** Kleine Feier: Konfetti und Abzeichen */
export function celebrate(title: string, sub?: string, icon: IconName = 'trophy') {
  emit({ kind: 'celebrate', title, sub, icon });
}

/**
 * Sofort löschen und 5 Sekunden „Rückgängig“ anbieten, statt vorher nachzufragen.
 * Rückgängig stellt die Daten von vor dem Löschen wieder her.
 */
export function removeWithUndo(label: string, update: (fn: (d: AppData) => AppData) => void, remove: (d: AppData) => AppData) {
  let before: AppData | null = null;
  update((d) => {
    before = d;
    return remove(d);
  });
  toast(label, { undo: () => before && update(() => before as AppData) });
}

/* ------------------------------------------------------------------ Blatt von unten */

/**
 * Blatt, das von unten hochfedert. Nach unten wischen oder daneben tippen schließt es.
 * dark = Farben der Laufansicht.
 */
export function BottomSheet({ open, onClose, title, children, dark, scroll = true }: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  dark?: boolean;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [dy, setDy] = useState(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const drag = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: (_, g) => setDy(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.8) closeRef.current();
        setDy(0);
      },
      onPanResponderTerminate: () => setDy(0),
    }),
  ).current;
  // Ein Blatt, das durch langes Drücken aufgeht, nicht gleich beim Loslassen wieder schließen
  const openedAt = useRef(0);
  useEffect(() => {
    if (!open) setDy(0);
    else openedAt.current = Date.now();
  }, [open]);
  if (!open) return null;
  const backdrop = () => {
    if (Date.now() - openedAt.current > 450) onClose();
  };
  const bg = dark ? '#141414' : colors.card;
  const fg = dark ? '#FFFFFF' : colors.text;
  const handle = dark ? '#48484A' : colors.border;
  const Body = scroll ? ScrollView : View;
  return (
    <View style={{ position: 'fixed' as 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 2000 }}>
      <Pressable onPress={backdrop} accessibilityLabel="Schließen" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }, anim.fadeIn]} />
      <View
        style={[
          { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: insets.bottom + 8, maxWidth: 640, marginHorizontal: 'auto' } as ViewStyle,
          anim.sheetUp,
        ]}
      >
        <View style={{ transform: [{ translateY: dy }] }}>
          <View {...drag.panHandlers} style={{ paddingTop: 8, paddingBottom: title ? 4 : 8 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: handle }} />
            {title ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 }}>
                <Text style={{ flex: 1, color: fg, fontSize: 18, fontWeight: '700' }}>{title}</Text>
                <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Schließen" style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: dark ? '#2A2A2C' : colors.seg, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close" size={20} color={fg} />
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
        <Body style={{ transform: [{ translateY: dy }] }} contentContainerStyle={scroll ? { padding: 16, gap: 14 } : undefined}>
          {scroll ? children : <View style={{ padding: 16, gap: 14 }}>{children}</View>}
        </Body>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ Host */

/** Zeigt Hinweise, Nachfragen, Schnellaktionen und Feiern. Einmal in der App eingebunden. */
export function FeedbackHost() {
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<ToastEv[]>([]);
  const [askEv, setAsk] = useState<AskEv | null>(null);
  const [actions, setActions] = useState<ActionsEv | null>(null);
  const [party, setParty] = useState<CelebrateEv | null>(null);
  const [custom, setCustom] = useState<CustomEv | null>(null);

  useEffect(() => {
    listener = (e) => {
      if (e.kind === 'toast') {
        setToasts((t) => [...t.slice(-1), e]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== e.id)), e.ms);
      } else if (e.kind === 'ask') setAsk(e);
      else if (e.kind === 'actions') setActions(e);
      else if (e.kind === 'custom') setCustom(e);
      else {
        setParty(e);
        setTimeout(() => setParty((p) => (p?.id === e.id ? null : p)), 3200);
      }
    };
    return () => {
      listener = null;
    };
  }, []);

  const answer = (ok: boolean) => {
    askEv?.resolve(ok);
    setAsk(null);
  };

  return (
    <>
      <View pointerEvents="box-none" style={{ position: 'fixed' as 'absolute', left: 12, right: 12, bottom: insets.bottom + 74, zIndex: 3000, alignItems: 'center', gap: 8 }}>
        {toasts.map((t) => (
          <View
            key={t.id}
            accessibilityRole="alert"
            style={[
              {
                flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 520, width: '100%',
                backgroundColor: 'rgba(28,30,36,0.94)', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14,
                backdropFilter: 'blur(14px)', boxShadow: '0 6px 24px rgba(0,0,0,0.25)',
              } as ViewStyle,
              anim.toastIn,
            ]}
          >
            <Ionicons name={t.icon ?? 'checkmark-circle'} size={20} color={t.undo ? '#FCA5A5' : '#86EFAC'} />
            <Text style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: '600' }}>{t.text}</Text>
            {t.undo && (
              <Pressable
                onPress={() => {
                  t.undo?.();
                  setToasts((x) => x.filter((y) => y.id !== t.id));
                  toast('Wiederhergestellt', { icon: 'arrow-undo' });
                }}
                hitSlop={10}
                style={({ pressed }) => tap(pressed)}
              >
                <Text style={{ color: '#A5B4FC', fontWeight: '800', fontSize: 15 }}>Rückgängig</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>

      <BottomSheet open={!!askEv} onClose={() => answer(false)} scroll={false}>
        {askEv && (
          <View style={{ gap: 14 }}>
            <View style={{ gap: 6, alignItems: 'center' }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: askEv.destructive ? colors.dangerSoft : colors.primarySoft }}>
                <Ionicons name={askEv.destructive ? 'trash-outline' : 'help'} size={26} color={askEv.destructive ? colors.danger : colors.primaryText} />
              </View>
              <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>{askEv.title}</Text>
              {askEv.message ? <Text style={{ color: colors.muted, fontSize: 15, textAlign: 'center' }}>{askEv.message}</Text> : null}
            </View>
            <SheetButton label={askEv.ok} onPress={() => answer(true)} color={askEv.destructive ? colors.danger : colors.primary} filled />
            <SheetButton label={askEv.cancel} onPress={() => answer(false)} color={colors.text} />
          </View>
        )}
      </BottomSheet>

      <BottomSheet open={!!custom} onClose={() => setCustom(null)} title={custom?.title} dark={custom?.dark}>
        {custom?.content}
      </BottomSheet>
      <BottomSheet open={!!actions} onClose={() => setActions(null)} title={actions?.title} scroll={false}>
        {actions && (
          <View style={{ gap: 4 }}>
            {actions.actions.map((a) => (
              <Pressable
                key={a.label}
                onPress={() => {
                  setActions(null);
                  a.onPress();
                }}
                style={({ pressed }) => [
                  { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, paddingHorizontal: 10, borderRadius: 14, backgroundColor: pressed ? colors.seg : 'transparent' },
                  tap(pressed, 0.98),
                ]}
              >
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: a.destructive ? colors.dangerSoft : colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={a.icon ?? 'ellipse-outline'} size={20} color={a.destructive ? colors.danger : colors.primaryText} />
                </View>
                <Text style={{ fontSize: 16, fontWeight: '600', color: a.destructive ? colors.danger : colors.text }}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </BottomSheet>

      {party && <Celebration ev={party} onClose={() => setParty(null)} />}
    </>
  );
}

function SheetButton({ label, onPress, color, filled }: { label: string; onPress: () => void; color: string; filled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? color : colors.seg },
        tap(pressed),
      ]}
    >
      <Text style={{ color: filled ? '#fff' : color, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

const CONFETTI = ['#F97316', '#4F46E5', '#22C55E', '#EAB308', '#EC4899', '#06B6D4'];

function Celebration({ ev, onClose }: { ev: CelebrateEv; onClose: () => void }) {
  const pieces = useRef(
    Array.from({ length: 42 }, (_, i) => ({
      left: Math.random() * 100,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 10,
      color: CONFETTI[i % CONFETTI.length],
      dur: 1600 + Math.random() * 1400,
      delay: Math.random() * 500,
      round: Math.random() < 0.3,
    })),
  ).current;
  return (
    <Pressable onPress={onClose} accessibilityLabel="Schließen" style={{ position: 'fixed' as 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 4000, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {pieces.map((p, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: `${p.left}%`, width: p.w, height: p.h, borderRadius: p.round ? p.w : 2, backgroundColor: p.color },
            anim.confetti,
            { animationDuration: `${p.dur}ms`, animationDelay: `${p.delay}ms` } as object,
          ]}
        />
      ))}
      <View style={[{ backgroundColor: colors.card, borderRadius: 24, paddingVertical: 24, paddingHorizontal: 28, alignItems: 'center', gap: 8, maxWidth: 320, boxShadow: '0 12px 40px rgba(0,0,0,0.3)' } as ViewStyle, anim.pop]}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={ev.icon ?? 'trophy'} size={38} color="#D97706" />
        </View>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{ev.title}</Text>
        {ev.sub ? <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center' }}>{ev.sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ Bausteine */

/** Schimmernder Platzhalter, solange etwas lädt */
export function Skeleton({ height = 16, width = '100%', radius = 8, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: ViewStyle }) {
  return <View style={[{ height, width, borderRadius: radius, backgroundColor: colors.seg }, anim.shimmer, style]} />;
}

/**
 * Listeneintrag, den man nach links wischt: dahinter erscheinen „Bearbeiten“ und „Löschen“.
 * Ganz durchgewischt = sofort löschen.
 */
export function SwipeRow({ children, onDelete, onEdit, onPress, onLongPress, radius = 16 }: {
  children: ReactNode;
  onDelete?: () => void;
  onEdit?: () => void;
  /** Antippen (z. B. öffnen) */
  onPress?: () => void;
  /** Lange drücken (Schnellaktionen) – funktioniert mit Finger und Maus */
  onLongPress?: () => void;
  radius?: number;
}) {
  const [x, setX] = useState(0);
  const fired = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startXY = useRef({ x: 0, y: 0 });
  const fire = () => {
    if (fired.current || !onLongPress) return;
    fired.current = true;
    onLongPress();
  };
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  type T = { nativeEvent: { touches?: { pageX: number; pageY: number }[] } };
  const touchProps = (onLongPress
    ? {
        onTouchStart: (e: T) => {
          fired.current = false;
          const t = e.nativeEvent.touches?.[0];
          if (t) startXY.current = { x: t.pageX, y: t.pageY };
          clear();
          timer.current = setTimeout(fire, 480);
        },
        onTouchMove: (e: T) => {
          const t = e.nativeEvent.touches?.[0];
          if (t && Math.abs(t.pageX - startXY.current.x) + Math.abs(t.pageY - startXY.current.y) > 10) clear();
        },
        onTouchEnd: clear,
        onTouchCancel: clear,
      }
    : {}) as object;
  const [w, setW] = useState(0);
  const [dragging, setDragging] = useState(false);
  const base = useRef(0);
  const btnW = 80;
  const open = (onEdit ? 2 : 1) * btnW;
  const ref = useRef({ onDelete, w, open });
  ref.current = { onDelete, w, open };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderGrant: () => setDragging(true),
      onPanResponderMove: (_, g) => setX(Math.min(0, base.current + g.dx)),
      onPanResponderRelease: (_, g) => {
        setDragging(false);
        const nx = base.current + g.dx;
        const { onDelete: del, w: width, open: o } = ref.current;
        if (del && width && nx < -width * 0.6) {
          setX(-width);
          setTimeout(() => {
            del();
            base.current = 0;
            setX(0);
          }, 180);
          return;
        }
        const to = nx < -o / 2 ? -o : 0;
        base.current = to;
        setX(to);
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        setX(base.current);
      },
    }),
  ).current;
  const close = () => {
    base.current = 0;
    setX(0);
  };
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderRadius: radius, overflow: 'hidden' }}>
      {x < 0 && <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, flexDirection: 'row', width: Math.max(open, -x) }}>
        {onEdit && (
          <Pressable onPress={() => { close(); onEdit(); }} style={{ flex: 1, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: 2 }} accessibilityLabel="Bearbeiten">
            <Ionicons name="create-outline" size={22} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Bearbeiten</Text>
          </Pressable>
        )}
        {onDelete && (
          <Pressable onPress={() => { close(); onDelete(); }} style={{ flex: 1, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', gap: 2 }} accessibilityLabel="Löschen">
            <Ionicons name="trash-outline" size={22} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Löschen</Text>
          </Pressable>
        )}
      </View>}
      <View
        {...pan.panHandlers}
        {...touchProps}
        style={
          {
            userSelect: 'none',
            WebkitTouchCallout: 'none',
            transform: [{ translateX: x }],
            transitionProperty: dragging ? 'none' : 'transform',
            transitionDuration: '220ms',
            transitionTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
            touchAction: 'pan-y',
          } as ViewStyle
        }
      >
        {onPress ? (
          <Pressable
            onPress={() => {
              if (!fired.current && x === 0) onPress();
              fired.current = false;
            }}
            onLongPress={fire}
            delayLongPress={480}
            style={({ pressed }) => tap(pressed, 0.985)}
          >
            {children}
          </Pressable>
        ) : (
          children
        )}
      </View>
    </View>
  );
}
