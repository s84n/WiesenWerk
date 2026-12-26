import type { ItemKey } from './items';

/**
 * Technische Grundwerte des Spiels. Balancing-Zahlen (Rezepte, Kosten, ...) kommen
 * in eigene Datendateien, sobald die jeweilige Phase sie braucht.
 */
export const SIM_CONFIG = {
  /** Feste Simulationsrate: 20 Ticks pro Sekunde, ein Tick = 50 ms. */
  ticksPerSecond: 20,
  /** Höchstens so viele Ticks werden pro Bild nachgeholt, danach läuft das Spiel langsamer. */
  maxTicksPerFrame: 5,
  /** Wählbare Spielgeschwindigkeiten (Faktor auf die Tickrate). */
  speeds: [1, 2, 3] as const,
} as const;

export const RENDER_CONFIG = {
  /** Obergrenze für das Pixelverhältnis (hochauflösende Displays). */
  maxPixelRatio: 2,
  /** Wie oft pro Sekunde Debug-Anzeige und Oberfläche höchstens aktualisiert werden. */
  uiUpdatesPerSecond: 4,
  /** Gelände wird in Blöcken dieser Kantenlänge (Felder) gezeichnet – ein Zeichenaufruf je Block. */
  terrainBlockSize: 32,
  /** Unterhalb dieser Zoomstufe (sichtbare Höhe in Feldern) werden Blumen und Kleinkram gezeichnet. */
  detailMaxViewHeight: 45,
  /** Ab dieser Zoomstufe werden Bäume vereinfacht gezeichnet und Schatten abgeschaltet. */
  lodViewHeight: 55,
  /** Anteil der Wiesenfelder mit Blumen bzw. Grasbüscheln. */
  flowerDensity: 0.1,
  tuftDensity: 0.18,
  /** Höhe der Wasseroberfläche. */
  waterLevel: -0.22,
  /** Größte Kantenlänge des Schattenbereichs in Feldern. */
  shadowMaxExtent: 70,
  shadowMapSize: 2048,
} as const;

export const CAMERA_CONFIG = {
  /** Sichtbare Höhe in Feldern: Start, kleinster und größter Wert. */
  viewHeightStart: 30,
  viewHeightMin: 8,
  viewHeightMax: 110,
  /** Fotomodus: näher heranzoomen und in feinen Schritten drehen. */
  photoViewHeightMin: 3.5,
  photoRotateDeg: 15,
  /** Neigung der Kamera (klassischer Iso-Winkel ≈ 35,26°). */
  elevationDeg: 35.264,
  /** Abstand der Kamera zum Blickpunkt (nur für Tiefe und Nebel relevant). */
  distance: 200,
  /** Verschiebetempo mit der Tastatur: sichtbare Höhen pro Sekunde. */
  keyPanSpeed: 1.1,
  /** Zoomempfindlichkeit des Mausrads. */
  wheelZoomSpeed: 0.0015,
  /** Glättung: höher = schneller am Ziel. */
  smoothing: 12,
} as const;

export const SAVE_CONFIG = {
  /** Automatisch speichern alle … Sekunden (Echtzeit, nur im laufenden Spiel). */
  autosaveSeconds: 120,
  /** Dateiendung für Exporte. */
  fileExtension: '.fabrik',
} as const;

export const SOUND_CONFIG = {
  /** Gesamtlautstärke (0..1). */
  volume: 0.5,
  /** Lautstärke von Wind und Vögeln. */
  ambience: 0.05,
  /** Lautstärke der Arbeitsgeräusche, wenn viele Maschinen im Bild arbeiten. */
  machines: 0.07,
  /** Lautstärke der Turmglocke des Uhrturms. */
  bell: 0.35,
} as const;

/** Grafikstufen. „Ultra“ wählt das Spiel nie selbst, nur der Spieler. */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high', 'ultra'];

export interface QualityPreset {
  /** Echte Schatten (sonst dunkle Flecken unter den Gebäuden). */
  shadows: boolean;
  shadowMapSize: number;
  /** Weichere Schattenkanten. */
  softShadows: boolean;
  /** Höchstes Pixelverhältnis. */
  pixelRatio: number;
  /** Kantenglättung (wirkt nach Neuladen der Seite). */
  antialias: boolean;
  /** Blumen und Grasbüschel. */
  details: boolean;
  /** Bäume und Gras wiegen sich im Wind. */
  sway: boolean;
  /** Anteil der Partikel (Rauch, Funken, Staub). */
  particles: number;
  /** Wolkenschatten, Leuchten (Bloom), Regen, Glühwürmchen. */
  clouds: boolean;
  bloom: boolean;
  weather: boolean;
  fireflies: boolean;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: {
    shadows: false,
    shadowMapSize: 512,
    softShadows: false,
    pixelRatio: 1,
    antialias: false,
    details: false,
    sway: false,
    particles: 0.4,
    clouds: false,
    bloom: false,
    weather: false,
    fireflies: false,
  },
  medium: {
    shadows: true,
    shadowMapSize: 1024,
    softShadows: false,
    pixelRatio: 1.25,
    antialias: true,
    details: true,
    sway: true,
    particles: 0.7,
    clouds: false,
    bloom: false,
    weather: false,
    fireflies: false,
  },
  high: {
    shadows: true,
    shadowMapSize: 2048,
    softShadows: false,
    pixelRatio: 2,
    antialias: true,
    details: true,
    sway: true,
    particles: 1,
    clouds: true,
    bloom: false,
    weather: false,
    fireflies: true,
  },
  ultra: {
    shadows: true,
    shadowMapSize: 4096,
    softShadows: true,
    pixelRatio: 2,
    antialias: true,
    details: true,
    sway: true,
    particles: 1,
    clouds: true,
    bloom: true,
    weather: true,
    fireflies: true,
  },
};

/** Automatische Wahl beim ersten Start: Messdauer und Grenzen der Bildrate. */
export const QUALITY_PROBE = {
  seconds: 4,
  /** Ab dieser Bildrate „Hoch“, ab der zweiten „Mittel“, sonst „Niedrig“. */
  highFps: 55,
  mediumFps: 38,
} as const;

/** Tag und Nacht (rein optisch). */
export const DAY_CONFIG = {
  /** Ein ganzer Tag in Sekunden Spielzeit (Auftraggeber: 20 Minuten). */
  daySeconds: 20 * 60,
  /** Tageszeit zu Spielbeginn (0 = Mitternacht, 0,5 = Mittag): früher Vormittag. */
  startTime: 0.3,
  /** Tageszeit, wenn der Wechsel abgeschaltet ist: goldener Nachmittag. */
  fixedTime: 0.55,
} as const;

/**
 * Jahreszeiten (rein optisch, Ausbaurunde Gemütlichkeit Schritt 4): Frühling, Sommer, Herbst,
 * Winter nacheinander, jede `daysPerSeason` Spieltage lang, mit weichem Übergang am Ende.
 */
export const SEASON_CONFIG = {
  /** So viele Tage (je `DAY_CONFIG.daySeconds`) dauert eine Jahreszeit. */
  daysPerSeason: 2,
  /** Anteil am Ende einer Jahreszeit, in dem sie in die nächste übergeht. */
  blend: 0.15,
  /** Jahreszeit, wenn der Wechsel abgeschaltet ist: Sommer. */
  fixedSeason: 1,
  /** Herbst: so oft je Sekunde wehen ein paar Blätter durchs Bild (höchstens). */
  leavesPerSecond: 1.5,
  /** Winter: Schneeflocken fallen so viel langsamer als Regentropfen. */
  snowSlowdown: 7,
} as const;

/**
 * Kleines Leben der Ausbaurunde Gemütlichkeit (rein optisch): Tiere, Dorffest, Überraschungen.
 */
export const LIFE_CONFIG = {
  /** Schafe je Weide. */
  sheepPerPasture: 4,
  /** Hühner je Dorfhaus (höchstens; manche Häuser haben keine). */
  chickensPerHouse: 2,
  /** Anteil der Schmelzöfen und Backstuben, an denen eine Katze döst. */
  catChance: 0.35,
  /** Anteil der Gärten, durch die in der Dämmerung ein Igel streift. */
  hedgehogChance: 0.3,
  /** Dorffest: ab so vielen Häusern, abends zwischen diesen Tageszeiten. */
  festivalMinHouses: 3,
  festivalFrom: 0.76,
  festivalTo: 0.97,
  /** Ohne viele Kuchen jeden so vielten Tag, ab `festivalCakes` gebackenen Kuchen jeden Abend. */
  festivalEveryDays: 3,
  festivalCakes: 20,
  /** Lichterketten: zu so vielen Häusern (die nächsten zur Feststelle). */
  festivalGarlands: 6,
  /** Regenbogen nach einem Schauer: so viele Sekunden (Echtzeit). */
  rainbowSeconds: 40,
} as const;

/** Wetter (nur Ultra): leichte Regenschauer, gleich für jeden Spielstand mit gleicher Spielzeit. */
export const WEATHER_CONFIG = {
  /** Länge eines Wetterabschnitts in Sekunden Spielzeit. */
  slotSeconds: 150,
  /** Anteil der Abschnitte mit Regen. */
  rainChance: 0.08,
  /** Regentropfen im Bild. */
  drops: 650,
  /** Glühwürmchen in der Nacht (Auftraggeber: deutlich weniger). */
  fireflies: 10,
} as const;

/** Dorf rund um die Zentrale (rein optisch): wächst mit der Zahl der Gebäude. */
export const HUD_CONFIG = {
  /** So viele Waren passen angeheftet in die Kopfzeile. */
  maxPins: 6,
  defaultPins: ['wood', 'stone', 'copperOre', 'copperIngot', 'plank'],
} as const satisfies { maxPins: number; defaultPins: readonly ItemKey[] };

export const VILLAGE_CONFIG = {
  /** Je so viele Gebäude (ohne Bänder, Masten, Deko) zieht eine Familie ein. */
  buildingsPerHouse: 3,
  maxHouses: 48,
  /** Je so viele gebackene Kuchen zieht zusätzlich eine Familie ein. */
  cakesPerHouse: 10,
  /** Häuser stehen in diesem Abstand (Felder) um die Zentrale. */
  minDistance: 3,
  maxDistance: 24,
  /** Neuberechnung nach Bauänderungen höchstens so oft (ms). */
  refreshMs: 500,
} as const;

/**
 * Natur erobert zurück (rein optisch): Gebäude bewachsen mit der Spielzeit seit dem Bau
 * (Gras, Blumen, Efeu am Sockel), wo Arbeiter laufen, entsteht ein Trampelpfad.
 */
export const RECLAIM_CONFIG = {
  /** Ab so vielen Spielminuten nach dem Bau sprießt das erste Grün. */
  startMinutes: 6,
  /** Nach so vielen Spielminuten ist ein Gebäude voll bewachsen. */
  fullMinutes: 40,
  /** Ab diesem Anteil (0..1) wachsen Efeubüsche an den Ecken. */
  ivyFrom: 0.4,
  /** Ab diesem Anteil (0..1) sind Trampelpfade zu sehen. */
  trailFrom: 0.1,
  /** So oft je Sekunde werden die Pflanzen neu gesetzt (wachsen langsam). */
  updatesPerSecond: 2,
} as const;
