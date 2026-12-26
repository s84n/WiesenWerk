import { describe, expect, it } from 'vitest';
import {
  autosaveSlot,
  isAutosaveSlot,
  newWorldId,
  worldAfterLoad,
} from '../src/core/autosave-slots';

describe('Platz fürs automatische Speichern', () => {
  it('jede Welt bekommt einen eigenen Platz', () => {
    const a = autosaveSlot(newWorldId(1000, 0.1));
    const b = autosaveSlot(newWorldId(1000, 0.2));
    expect(a).not.toBe(b);
    expect(isAutosaveSlot(a)).toBe(true);
    expect(isAutosaveSlot('autosave')).toBe(true);
    expect(isAutosaveSlot('sabc')).toBe(false);
  });

  it('Weiterspielen behält den Platz der Welt', () => {
    const slots = [{ slot: 'autosave-w', playSeconds: 500 }];
    expect(worldAfterLoad('w', 'autosave-w', 500, slots, 'neu')).toBe('w');
    expect(worldAfterLoad('w', 's1', 600, slots, 'neu')).toBe('w');
    expect(worldAfterLoad('w', 's1', 600, [], 'neu')).toBe('w');
  });

  it('ein älterer Stand überschreibt den neueren nicht', () => {
    const slots = [{ slot: 'autosave-w', playSeconds: 500 }];
    expect(worldAfterLoad('w', 's1', 100, slots, 'neu')).toBe('neu');
    expect(worldAfterLoad('w', null, 100, slots, 'neu')).toBe('neu');
  });

  it('Stände ohne Kennung (vor dieser Änderung) bekommen eine neue', () => {
    expect(worldAfterLoad(undefined, 'autosave', 100, [], 'neu')).toBe('neu');
  });
});
