/**
 * Speicherplätze fürs automatische Speichern: jede Welt hat ihren eigenen, damit ein neues Spiel
 * nie den Stand einer anderen Welt überschreibt. Reine Rechnung ohne Browser (siehe Tests).
 */

/** Bis 2026-12 gab es nur diesen einen Platz für alle Welten; er bleibt gültig. */
export const LEGACY_AUTOSAVE_SLOT = 'autosave';
const PREFIX = 'autosave-';

export function autosaveSlot(world: string): string {
  return PREFIX + world;
}

export function isAutosaveSlot(slot: string): boolean {
  return slot === LEGACY_AUTOSAVE_SLOT || slot.startsWith(PREFIX);
}

/** Neue, praktisch einmalige Kennung einer Welt. */
export function newWorldId(now: number, random: number): string {
  return `${now.toString(36)}-${Math.floor(random * 0x7fffffff).toString(36)}`;
}

/**
 * Welche Kennung gilt nach dem Laden? Normalerweise die gespeicherte. Eine neue gibt es, wenn der
 * Stand noch keine hat oder wenn das automatisch Gespeicherte dieser Welt schon weiter ist: Wer
 * einen alten Stand nur ansehen will, soll seinen neueren nicht verlieren.
 */
export function worldAfterLoad(
  saved: string | undefined,
  loadedSlot: string | null,
  loadedSeconds: number,
  slots: readonly { slot: string; playSeconds: number }[],
  fresh: string,
): string {
  if (!saved) return fresh;
  const own = autosaveSlot(saved);
  if (loadedSlot === own) return saved;
  const auto = slots.find((s) => s.slot === own);
  return auto && auto.playSeconds > loadedSeconds ? fresh : saved;
}
