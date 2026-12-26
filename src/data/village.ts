import { ITEM_ID, type ItemKey } from './items';

/**
 * Dorfwünsche: das Ziel über den Uhrturm hinaus. Die Bewohner wünschen sich Waren, die deine Fabrik
 * schon einmal hergestellt hat. Ohne Zeitdruck: Wünsche warten beliebig lange und lassen sich
 * kostenlos gegen andere tauschen. Jeder erfüllte Wunsch lässt eine Familie einziehen, alle
 * `perLevel` Wünsche steigt die Dorfstufe.
 */
export const WISH_CONFIG = {
  /** Wünsche gibt es, sobald so viele Kapitel der Aufgaben fertig sind. */
  unlockChapter: 3,
  /** So viele Wünsche stehen gleichzeitig offen. */
  open: 3,
  /** Erfüllte Wünsche je Dorfstufe. */
  perLevel: 5,
  /** Je Dorfstufe werden Wünsche um diesen Anteil größer … */
  growth: 0.2,
  /** … höchstens bis zu diesem Vielfachen. */
  maxFactor: 5,
  /** Je Dorfstufe laufen Fertigung und Abbau dauerhaft schneller (Anteil) … */
  bonusPerLevel: 0.01,
  /** … bis zu dieser Stufe (danach wächst nur noch das Dorf). */
  bonusLevels: 10,
} as const;

/** Mögliche Wünsche mit Grundmenge. Im Spielstand steht der Item-Schlüssel. */
const WISHES: readonly { item: ItemKey; amount: number }[] = [
  { item: 'plank', amount: 60 },
  { item: 'stoneBrick', amount: 50 },
  { item: 'charcoal', amount: 40 },
  { item: 'copperSheet', amount: 30 },
  { item: 'frame', amount: 20 },
  { item: 'motor', amount: 10 },
  { item: 'glass', amount: 40 },
  { item: 'gear', amount: 30 },
  { item: 'lens', amount: 20 },
  { item: 'clockwork', amount: 10 },
  { item: 'steelFrame', amount: 10 },
  { item: 'instrument', amount: 5 },
  { item: 'apple', amount: 30 },
  { item: 'vegetable', amount: 30 },
  { item: 'honey', amount: 15 },
  { item: 'flowers', amount: 30 },
  { item: 'cake', amount: 10 },
];

/** Grundmenge je Item-ID (0 = wird nie gewünscht). */
export const WISH_AMOUNT: readonly number[] = (() => {
  const out = new Array<number>(Object.keys(ITEM_ID).length).fill(0);
  for (const w of WISHES) out[ITEM_ID[w.item]] = w.amount;
  return out;
})();

export const WISH_ITEMS: readonly number[] = WISHES.map((w) => ITEM_ID[w.item]);
