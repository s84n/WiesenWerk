import { parseBlueprint, type Blueprint } from '../sim/blueprint';

const KEY = 'wiesenwerk-blaupause';

/** Die letzte Blaupause bleibt in diesem Browser erhalten und gilt für alle Welten. */
export function loadBlueprint(): Blueprint | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseBlueprint(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveBlueprint(bp: Blueprint): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(bp));
  } catch {
    // ohne Speicher gilt die Blaupause bis zum Neuladen
  }
}
