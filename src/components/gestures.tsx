import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View, ViewStyle } from 'react-native';

import { colors } from '@/lib/theme';
import { FIXED } from './fixed';

const EDGE = 24;
const TABS = ['/', '/training', '/history', '/stats', '/nutrition', '/plus'];

/** Sichtbare Seite (das zuletzt angezeigte Element mit data-screen) */
function currentPage(): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-screen]')).filter((el) => el.offsetParent !== null);
  return all[all.length - 1] ?? null;
}

/**
 * Zurück durch Wischen vom linken Rand (wie in iPhone-Apps): Die Seite geht mit dem Finger mit,
 * ab etwa einem Drittel der Breite geht es zurück.
 */
export function EdgeSwipeBack() {
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const [dx, setDx] = useState<number | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let start: { x: number; y: number; page: HTMLElement | null; active: boolean } | null = null;
    let last = 0;
    const blocked = () => {
      const p = (pathRef.current || '/').replace(/^\/fitapp/, '') || '/';
      return TABS.includes(p) || p.startsWith('/record') || p.startsWith('/start') || !router.canGoBack();
    };
    const setPage = (page: HTMLElement | null, x: number, anim: boolean) => {
      if (!page) return;
      page.style.transition = anim ? 'transform 220ms cubic-bezier(0.2,0.8,0.2,1)' : 'none';
      page.style.transform = x ? `translateX(${x}px)` : '';
      page.style.boxShadow = x ? '-8px 0 24px rgba(0,0,0,0.18)' : '';
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX > EDGE || blocked()) return;
      start = { x: t.clientX, y: t.clientY, page: currentPage(), active: false };
      last = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      const mx = t.clientX - start.x, my = t.clientY - start.y;
      if (!start.active) {
        if (Math.abs(my) > 14 && Math.abs(my) > mx) { start = null; return; }
        if (mx < 10) return;
        start.active = true;
      }
      e.preventDefault();
      last = Math.max(0, mx);
      setPage(start.page, last, false);
      setDx(last);
    };
    const onEnd = () => {
      if (!start) return;
      const s = start;
      start = null;
      setDx(null);
      if (!s.active) return;
      const w = window.innerWidth;
      if (last > w * 0.33) {
        setPage(s.page, w, true);
        setTimeout(() => {
          router.back();
          setPage(s.page, 0, false);
        }, 200);
      } else setPage(s.page, 0, true);
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  if (dx === null) return null;
  const p = Math.min(1, dx / (typeof window !== 'undefined' ? window.innerWidth * 0.33 : 120));
  return (
    <View
      pointerEvents="none"
      style={{ position: FIXED, left: 6, top: '45%', zIndex: 5000, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: p >= 1 ? colors.primary : 'rgba(30,30,34,0.6)', opacity: 0.3 + p * 0.7, transform: [{ scale: 0.7 + p * 0.3 }] } as ViewStyle}
    >
      <Ionicons name="chevron-back" size={22} color="#fff" />
    </View>
  );
}
