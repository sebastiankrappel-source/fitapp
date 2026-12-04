import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { askPersist, dbGet, dbSet, hasIDB, snapshotIfDue } from './db';
import { ActivityIndicator, AppState, Platform, Text, View } from 'react-native';

import { applyTheme, ThemeMode } from './theme';

// ---------- Datentypen ----------

export type SportType =
  | 'run' | 'ride' | 'strength' | 'other'
  | 'walk' | 'hike' | 'mtb' | 'swim' | 'rowing' | 'elliptical' | 'spinning' | 'yoga' | 'hiit'
  | 'trailrun' | 'nordicwalk' | 'roadbike' | 'inline' | 'golf' | 'horse'
  | 'openwater' | 'sup' | 'kayak' | 'xcski' | 'ski' | 'snowboard'
  | 'treadmill' | 'stairs' | 'pilates' | 'mobility' | 'functional' | 'circuit' | 'jumprope' | 'dance' | 'boxing' | 'martial' | 'climbing'
  | 'tennis' | 'badminton' | 'squash' | 'tabletennis' | 'soccer' | 'basketball' | 'volleyball' | 'handball';

/** warmup = Aufwärmsatz (zählt nicht für Bestwerte, Volumen und Verlauf) */
export type WorkoutSet = { id: string; reps: number; weight: number; done: boolean; warmup?: boolean; /** Anstrengung 1–10 */ rpe?: number };
/** linkNext = mit der nächsten Übung als Supersatz verbunden (keine Pause dazwischen) */
export type WorkoutExercise = { id: string; name: string; sets: WorkoutSet[]; linkNext?: boolean };

/** Pulswert: t = Sekunden seit Trainingsbeginn (ohne Pausen). */
export type HrSample = { t: number; bpm: number };

/** GPS-Punkt: t = Sekunden seit Trainingsbeginn (ohne Pausen), seg = Abschnitt (neu nach jeder Pause). */
export type TrackPoint = { t: number; lat: number; lon: number; alt?: number; seg: number };

export type Workout = {
  id: string;
  type: SportType;
  name: string;
  startedAt: string; // ISO-Zeitstempel
  finishedAt?: string;
  /** Summe aller Pausen in Millisekunden */
  pausedMs: number;
  /** Gesetzt, solange das Training gerade pausiert ist */
  pausedAt?: string;
  /** true = die Pause kam von der Auto-Pause (geht beim Weiterlaufen von selbst weiter) */
  autoPaused?: boolean;
  exercises: WorkoutExercise[];
  hr: HrSample[];
  track: TrackPoint[];
  /** Name des Pulsgurts, falls verbunden */
  hrDevice?: string;
  /** Pulsabfall in der ersten Minute nach dem Training (Schläge) */
  hrRecovery?: number;
  /** Wetter beim Start (Open-Meteo) */
  weather?: Weather;
  /** Höhe aus dem Geländemodell an ausgewählten Streckenpunkten (genauer als GPS-Höhe) */
  dem?: { i: number[]; alt: number[] };
  /** Schrittfrequenz (Schritte pro Minute) aus dem Bewegungssensor */
  cadence?: { t: number; spm: number }[];
  /** Laufschuh (id aus data.shoes) */
  shoeId?: string;
  /** Intervall-Programm, mit dem gelaufen wurde */
  interval?: { name: string; steps: IntervalStep[] };
  /** Abschnitte des Intervall-Programms (Start/Ende in aktiven Sekunden) */
  laps?: { label: string; kind: IntervalStep['kind']; t0: number; t1: number; d0: number; d1: number }[];
  /** Geplante Route, der gefolgt wurde */
  routeId?: string;
  /** Notiz zum Training */
  note?: string;
  /** Von Hand eingetragene Strecke (km), wenn es keine GPS-Spur gibt */
  manualKm?: number;
  /** Fotos (ids im Fotospeicher des Geräts) */
  photos?: string[];
  /** Mobility-Routine nach dem Training erledigt */
  mobilityDone?: string;
};

/** Ein Abschnitt eines Intervall-Trainings: nach Strecke (m) oder Zeit (s) */
export type IntervalStep = { kind: 'warmup' | 'work' | 'rest' | 'cooldown'; m?: number; s?: number };

/** Erholungsmessung am Morgen */
export type RecoveryEntry = {
  date: string; // YYYY-MM-DD
  /** Ruhepuls */
  rhr: number;
  /** Herzfrequenzvariabilität (RMSSD in ms) */
  hrv: number;
  /** Schlaf: 1 = schlecht, 2 = mittel, 3 = gut */
  sleep?: 1 | 2 | 3;
  /** 0–100, null solange noch keine Vergleichswerte da sind */
  score: number | null;
};

/** Eine Nacht. date = Tag des Aufwachens (YYYY-MM-DD) */
export type SleepEntry = {
  date: string;
  /** Einschlafen und Aufwachen (ISO) */
  start: string;
  end: string;
  /** Geschlafene Minuten (ohne Wachphasen) */
  asleepMin: number;
  /** Wach im Bett (Minuten), falls bekannt */
  awakeMin?: number;
  /** Schlafphasen in Minuten, falls eine Uhr sie gemessen hat */
  stages?: { deep: number; rem: number; core: number };
  source: 'health' | 'manual';
};

/** Tagebuch eines Tages (date = der Tag, um den es geht) */
export type DiaryEntry = { answers: Record<string, boolean>; note?: string; summary?: string };
export type DiaryQuestion = { id: string; text: string; cat: string; hint?: string };

/** Startseite: Reihenfolge der Bereiche und Werte im Dashboard */
export type HomeLayout = { sections: string[]; hidden: string[]; dashboard: string[] };

export type BodyMeasure = { date: string; waist?: number; hip?: number; chest?: number; arm?: number; thigh?: number; fat?: number };

export type SavedRoute = { id: string; name: string; points: [number, number][]; dist: number; up?: number; created: string };
export type Segment = { id: string; name: string; points: [number, number][]; dist: number; type: 'run' | 'ride'; created: string };

export type Shoe = { id: string; name: string; limitKm: number; startKm: number; retired?: boolean };

export type Weather = { temp: number; hum: number; wind: number; code: number };

export type PlanExercise = {
  id: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
  /** Anzahl Aufwärmsätze vor den Arbeitssätzen */
  warmup?: number;
  /** Mit der nächsten Übung als Supersatz verbunden */
  linkNext?: boolean;
};

/** Einstellungen fürs Laufen und Radfahren (alles abschaltbar) */
export type RunSettings = {
  autoPause: boolean;
  kmAnnounce: boolean;
  zoneAlert: boolean;
  /** Zielzone für die Ansage, 0 = Zone 1 … 4 = Zone 5 */
  targetZone: number;
  /** Ansage-Abstand: z. B. 'km:1', 'km:0.5', 'min:5' */
  announceEvery?: string;
  /** Was angesagt wird (alles an, wenn nicht gesetzt) */
  announceSay?: AnnounceSay;
};

export type AnnounceSay = { time: boolean; split: boolean; avg: boolean; hr: boolean; route: boolean; pause: boolean };

/** Hintergrundkarte. 'karte' = Modern (seit 2026-12-04), 'osm' = die alte Standardkarte */
export type MapLayer = 'karte' | 'hell' | 'dunkel' | 'luftbild' | 'hybrid' | 'topo' | 'outdoor' | 'rad' | 'osm';
/** Zusätzliche Ebenen über der Karte */
export type MapOverlay = 'wandern' | 'winter' | 'relief' | 'heatmap';

/** Wochenziele: Trainings gesamt, davon Krafttrainings, Outdoor-Kilometer, aktive Minuten */
export type WeekGoals = { workouts: number; strength: number; km: number; minutes: number };
export type Plan = { id: string; name: string; exercises: PlanExercise[] };

export type BodyWeight = { date: string; kg: number }; // date = YYYY-MM-DD
export type Meal = {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  /** Menge in Gramm, falls bekannt */
  grams?: number;
};
export type Goals = { kcal: number; protein: number; carbs: number; fat: number };

/** Persönliche Werte für Pulszonen und Kalorien. 0 = automatisch. */
export type Profile = {
  age: number;
  sex: 'm' | 'w';
  weightKg: number;
  maxHr: number;
  restHr: number;
  /** Körpergröße in cm, für den Grundumsatz. 0/leer = Schätzung */
  heightCm?: number;
  /** Eigene Pulszonen: ab welchem Puls Zone 1 bis 5 beginnt. Leer = automatisch aus dem Maximalpuls */
  hrZones?: number[];
};

export type AppData = {
  version: 2;
  workouts: Workout[];
  plans: Plan[];
  bodyWeights: BodyWeight[];
  meals: Meal[];
  goals: Goals;
  profile: Profile;
  /** Notiz pro Übung, z. B. Sitzhöhe an der Maschine */
  exerciseNotes: Record<string, string>;
  /** Pausenzeit zwischen Sätzen in Sekunden */
  restSec: number;
  /** Darstellung: wie System, hell oder dunkel */
  theme: ThemeMode;
  /** Wochenziele (0 = kein Ziel) */
  weekGoals: WeekGoals;
  runSettings: RunSettings;
  /** Kartenansicht: Straßenkarte oder Luftbild */
  mapLayer: MapLayer;
  mapOverlays?: MapOverlay[];
  /** Zeitpunkt des letzten Backups (ISO) */
  lastBackup?: string;
  /** „Später“ bei der Backup-Erinnerung gedrückt (ISO) */
  backupSnooze?: string;
  recovery: RecoveryEntry[];
  shoes: Shoe[];
  /** Neue Läufe bekommen automatisch diesen Schuh */
  defaultShoe?: string;
  /** Schritte pro Tag (aus Apple Health importiert) */
  steps: Record<string, number>;
  /** Aktiver Trainingsplan */
  runPlan?: { id: string; start: string };
  /** Schon gefeierte Abzeichen */
  badgesSeen?: string[];
  sleep: SleepEntry[];
  /** Weckzeit "HH:MM" und Grundbedarf an Schlaf in Minuten */
  sleepSettings: { wake: string; needMin: number };
  diary: Record<string, DiaryEntry>;
  /** Ausgewählte Tagebuchfragen (ids) und eigene Fragen */
  diaryQuestions: string[];
  customQuestions: DiaryQuestion[];
  homeLayout: HomeLayout;
  /** Ruhepuls und HRV (SDNN) aus Apple Health, pro Tag */
  vitals: Record<string, { rhr?: number; hrv?: number }>;
  bodyMeasures: BodyMeasure[];
  /** Zyklus: Startdaten der Periode */
  cycle: { enabled: boolean; starts: string[]; length: number };
  routes: SavedRoute[];
  segments: Segment[];
  /** Jahresziel in km (0 = keins) */
  yearGoalKm: number;
  /** Geräte im eigenen Studio (leer = alle) */
  equipment: string[];
  /** Werte unten in der Laufansicht (alt, wird nicht mehr angezeigt) */
  runFields: string[];
  /** Mittlerer Wert der Laufansicht (wie Strava): lap | avg | now | gap */
  runMid?: string;
  /** Schlüssel für Google Gemini (nur auf dem Gerät gespeichert) */
  geminiKey?: string;
  /** Geplante Einheiten im Trainingskalender */
  schedule: PlannedItem[];
  /** Verschobene Einheiten des Laufplans: "Woche-Einheit" → Datum */
  runPlanMoves: Record<string, string>;
  /** Koffein (Tassen) und Alkohol (Getränke) pro Tag, mit Uhrzeit des letzten */
  intake: Record<string, Intake>;
};

export type PlannedItem = { id: string; date: string; title: string; kind: 'kraft' | 'sport' | 'notiz'; planId?: string; sport?: SportType; note?: string };
export type Intake = { coffee: number; alcohol: number; lastCoffee?: string; lastAlcohol?: string };

export const DEFAULT_HOME: HomeLayout = {
  sections: ['werte', 'tag', 'nacht', 'genuss', 'tagebuch', 'dashboard', 'plan', 'woche', 'muskeln', 'essen', 'letzte'],
  hidden: [],
  dashboard: ['hrv', 'rhr', 'steps', 'vo2', 'weekKm'],
};

// ---------- Hilfsfunktionen ----------

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function planExercise(name: string, sets: number, reps: number): PlanExercise {
  return { id: newId(), name, sets, reps, weight: 0 };
}

const DEFAULT_DATA: AppData = {
  version: 2,
  workouts: [],
  plans: [
    {
      id: 'beispiel-ganzkoerper',
      name: 'Ganzkörper (Beispiel)',
      exercises: [
        planExercise('Kniebeugen', 3, 10),
        planExercise('Bankdrücken', 3, 10),
        planExercise('Rudern (Langhantel)', 3, 10),
        planExercise('Schulterdrücken', 3, 10),
        planExercise('Plank (Unterarmstütz)', 3, 1),
      ],
    },
  ],
  bodyWeights: [],
  meals: [],
  goals: { kcal: 2200, protein: 140, carbs: 250, fat: 70 },
  profile: { age: 30, sex: 'm', weightKg: 75, maxHr: 0, restHr: 60 },
  exerciseNotes: {},
  restSec: 90,
  theme: 'auto',
  weekGoals: { workouts: 4, strength: 2, km: 15, minutes: 180 },
  runSettings: { autoPause: true, kmAnnounce: true, zoneAlert: true, targetZone: 1 },
  mapLayer: 'karte',
  recovery: [],
  shoes: [],
  steps: {},
  sleep: [],
  sleepSettings: { wake: '06:30', needMin: 450 },
  diary: {},
  diaryQuestions: ['koffein', 'stress', 'draussen', 'alkohol', 'spaetessen', 'handy', 'krank', 'muskelkater'],
  customQuestions: [],
  homeLayout: DEFAULT_HOME,
  vitals: {},
  bodyMeasures: [],
  cycle: { enabled: false, starts: [], length: 28 },
  routes: [],
  segments: [],
  yearGoalKm: 0,
  equipment: [],
  runFields: ['time', 'dist', 'pace', 'hr'],
  schedule: [],
  runPlanMoves: {},
  intake: {},
};

/** Ältere gespeicherte Daten auf das aktuelle Format bringen. */
export function migrate(raw: Partial<AppData> & Record<string, unknown>): AppData {
  const data = { ...DEFAULT_DATA, ...raw } as AppData;
  data.profile = { ...DEFAULT_DATA.profile, ...data.profile };
  data.weekGoals = { ...DEFAULT_DATA.weekGoals, ...data.weekGoals };
  data.runSettings = { ...DEFAULT_DATA.runSettings, ...data.runSettings };
  data.workouts = (data.workouts ?? []).map((w) => ({
    ...w,
    type: w.type ?? 'strength',
    pausedMs: w.pausedMs ?? 0,
    exercises: w.exercises ?? [],
    hr: w.hr ?? [],
    track: w.track ?? [],
  }));
  data.recovery = data.recovery ?? [];
  data.shoes = data.shoes ?? [];
  data.steps = data.steps ?? {};
  data.sleepSettings = { ...DEFAULT_DATA.sleepSettings, ...data.sleepSettings };
  data.cycle = { ...DEFAULT_DATA.cycle, ...data.cycle };
  const home = { ...DEFAULT_HOME, ...data.homeLayout };
  // neue Bereiche, die es beim Speichern noch nicht gab, hinten anhängen
  home.sections = [...home.sections, ...DEFAULT_HOME.sections.filter((x) => !home.sections.includes(x) && !home.hidden.includes(x))];
  data.homeLayout = home;
  data.version = 2;
  return data;
}

const STORAGE_KEY = 'fitapp-data-v1';
const DB_KEY = 'data';

/** Gespeicherte Daten als JSON-Text laden */
async function loadRaw(): Promise<string | null> {
  if (Platform.OS === 'web' && hasIDB()) {
    try {
      const v = await dbGet<string>(DB_KEY);
      if (v) return v;
    } catch {
      // IndexedDB nicht verfügbar → unten localStorage
    }
  }
  return AsyncStorage.getItem(STORAGE_KEY);
}

/** Speichern. Web: IndexedDB (viel Platz) plus eine Tageskopie; der alte localStorage-Eintrag wird danach freigegeben. */
async function saveRaw(d: AppData) {
  const json = JSON.stringify(d);
  if (Platform.OS === 'web' && hasIDB()) {
    await dbSet(DB_KEY, json);
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    snapshotIfDue(key, json, d.workouts.length).catch(() => {});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // egal
    }
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY, json);
}

// ---------- Speicher (React Context) ----------

type Store = {
  data: AppData;
  /** Ändert die Daten. Bekommt die aktuellen Daten und gibt neue Daten zurück. */
  update: (change: (data: AppData) => AppData) => void;
};

const StoreContext = createContext<Store | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);

  const [saveError, setSaveError] = useState<string | null>(null);

  // Beim Start: gespeicherte Daten vom Gerät laden (Web: IndexedDB, frühere Versionen: localStorage)
  useEffect(() => {
    loadRaw()
      .then((raw) => setData(raw ? migrate(JSON.parse(raw)) : DEFAULT_DATA))
      .catch(() => setData(DEFAULT_DATA));
    if (Platform.OS === 'web') askPersist();
  }, []);

  // Bei Änderungen speichern: gebündelt (höchstens alle 1,5 s), beim Verlassen der App sofort
  const pending = useRef<AppData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushSave = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const d = pending.current;
    if (!d) return;
    pending.current = null;
    saveRaw(d)
      .then(() => setSaveError(null))
      .catch((e) => setSaveError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => {
    if (!data) return;
    pending.current = data;
    if (!timer.current) timer.current = setTimeout(flushSave, 1500);
  }, [data, flushSave]);
  useEffect(() => {
    if (Platform.OS !== 'web') {
      // iPhone-App: beim Wechsel in den Hintergrund sofort speichern
      const sub = AppState.addEventListener('change', (s) => s !== 'active' && flushSave());
      return () => sub.remove();
    }
    const onHide = () => document.visibilityState === 'hidden' && flushSave();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushSave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushSave);
    };
  }, [flushSave]);

  // Darstellung (hell/dunkel) anwenden
  const theme = data?.theme ?? 'auto';
  useEffect(() => applyTheme(theme), [theme]);

  const update = useCallback((change: (data: AppData) => AppData) => {
    setData((current) => (current ? change(current) : current));
  }, []);

  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <StoreContext.Provider value={{ data, update }}>
      {children}
      {saveError && (
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: 90, backgroundColor: '#B91C1C', borderRadius: 12, padding: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Speichern hat nicht geklappt</Text>
          <Text style={{ color: '#fff', fontSize: 13 }}>Bitte sofort unter Profil ein Backup speichern. ({saveError})</Text>
        </View>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore muss innerhalb von <DataProvider> verwendet werden');
  return store;
}
