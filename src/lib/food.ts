// Lebensmittel suchen (Open Food Facts, kostenlos und offen), Barcode lesen, Foto verkleinern.

import { Platform } from 'react-native';

import { pickPhotoNative } from './nativeFiles';

export type Food = { name: string; brand?: string; kcal: number; protein: number; carbs: number; fat: number; fiber: number; serving?: number };

type OffProduct = { product_name?: string; product_name_de?: string; brands?: string; serving_quantity?: number | string; nutriments?: Record<string, number> };

function toFood(p: OffProduct): Food | null {
  const n = p.nutriments ?? {};
  const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : undefined);
  const name = p.product_name_de || p.product_name;
  if (!name || kcal === undefined) return null;
  const r = (v?: number) => Math.round((v ?? 0) * 10) / 10;
  return {
    name,
    brand: p.brands?.split(',')[0],
    kcal: Math.round(kcal),
    protein: r(n.proteins_100g),
    carbs: r(n.carbohydrates_100g),
    fat: r(n.fat_100g),
    fiber: r(n.fiber_100g),
    serving: Number(p.serving_quantity) || undefined,
  };
}

const FIELDS = 'product_name,product_name_de,brands,nutriments,serving_quantity';

export async function searchFood(q: string): Promise<Food[]> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&lc=de&cc=de&fields=${FIELDS}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Die Lebensmittel-Datenbank ist gerade nicht erreichbar.');
  const j = await res.json();
  return ((j.products ?? []) as OffProduct[]).map(toFood).filter((x): x is Food => !!x);
}

export async function foodByBarcode(code: string): Promise<Food | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (!res.ok) return null;
  const j = await res.json();
  return j.status === 1 || j.product ? toFood(j.product) : null;
}

/** Werte für eine Menge in Gramm */
export function forGrams(f: Food, g: number) {
  const k = g / 100;
  const r = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: Math.round(f.kcal * k), protein: r(f.protein), carbs: r(f.carbs), fat: r(f.fat), fiber: r(f.fiber) };
}

/** Gesprochenes ohne KI grob zerlegen: „200 g Haferflocken und eine Banane“ → [{q:'Haferflocken', g:200}, {q:'Banane'}] */
export function splitSpoken(text: string) {
  return text
    .split(/,|\bund\b|\bdazu\b|\bmit\b/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /(\d+[.,]?\d*)\s*(g|gramm|ml)\b/i.exec(s);
      const g = m ? Number(m[1].replace(',', '.')) : undefined;
      const q = s.replace(/(\d+[.,]?\d*)\s*(g|gramm|ml)\b/i, '').replace(/\b(ein|eine|einen|einem|zwei|drei|portion|stück|schüssel|glas|tasse)\b/gi, '').trim();
      return { q, g };
    })
    .filter((x) => x.q.length > 1);
}

/** Foto wählen oder aufnehmen und auf max. 1024 px verkleinern (als Base64-JPEG) */
export function pickPhoto(): Promise<{ base64: string; mime: string; preview: string } | null> {
  if (Platform.OS !== 'web') return pickPhotoNative(1024);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1024 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', 0.82);
        resolve({ base64: url.split(',')[1], mime: 'image/jpeg', preview: url });
      };
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(file);
    };
    input.click();
  });
}

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type ZX = { BrowserMultiFormatReader: new () => { decodeFromVideoDevice: (id: undefined, v: HTMLVideoElement, cb: (r: { getText: () => string } | null) => void) => Promise<unknown>; reset: () => void } };

function loadZxing(): Promise<ZX> {
  const w = window as unknown as { ZXing?: ZX };
  if (w.ZXing) return Promise.resolve(w.ZXing);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
    s.onload = () => (w.ZXing ? resolve(w.ZXing) : reject(new Error('Scanner konnte nicht geladen werden.')));
    s.onerror = () => reject(new Error('Scanner konnte nicht geladen werden (keine Verbindung?).'));
    document.head.appendChild(s);
  });
}

/** Kamera starten und den ersten erkannten Barcode melden. Gibt eine Stopp-Funktion zurück. */
export async function scanBarcode(host: HTMLElement, onCode: (code: string) => void): Promise<() => void> {
  const video = document.createElement('video');
  video.setAttribute('playsinline', 'true');
  video.muted = true;
  video.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:16px';
  host.appendChild(video);
  let stopped = false;
  const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
  if (BD) {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    video.srcObject = stream;
    await video.play();
    const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    const loop = async () => {
      if (stopped) return;
      try {
        const r = await det.detect(video);
        if (r[0]) {
          onCode(r[0].rawValue);
          return;
        }
      } catch {}
      setTimeout(loop, 250);
    };
    loop();
    return () => {
      stopped = true;
      stream.getTracks().forEach((t) => t.stop());
      video.remove();
    };
  }
  const ZXing = await loadZxing();
  const reader = new ZXing.BrowserMultiFormatReader();
  await reader.decodeFromVideoDevice(undefined, video, (r) => {
    if (r && !stopped) {
      stopped = true;
      onCode(r.getText());
    }
  });
  return () => {
    stopped = true;
    reader.reset();
    video.remove();
  };
}
