import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/data/goals';
import { ITEM_ID } from '../src/data/items';
import { WISH_AMOUNT, WISH_CONFIG, WISH_ITEMS } from '../src/data/village';
import { TEXTS } from '../src/data/texts';
import { ITEMS } from '../src/data/items';
import { copyArea, parseBlueprint } from '../src/sim/blueprint';
import { PlaceResult, checkPlacement } from '../src/sim/placement';
import { SAVE_VERSION, deserialize, migrate, serialize } from '../src/sim/serialize';
import { Simulation } from '../src/sim/simulation';
import { generateWorld } from '../src/sim/worldgen';
import { B, build, makeSim, run } from './helpers';

const META = { name: 'Test', savedAt: 0 };

/** Drei Kapitel fertig, vier Waren schon hergestellt. */
function withVillage(sim: Simulation): Simulation {
  for (let c = 0; c < WISH_CONFIG.unlockChapter; c++) sim.goals.chapterDone[c] = 1;
  for (const k of ['plank', 'stoneBrick', 'frame', 'glass'] as const)
    sim.stats.totalProduced[ITEM_ID[k]] = 1;
  run(sim, 20);
  return sim;
}

describe('Dorfwünsche', () => {
  it('erscheinen erst nach den ersten Kapiteln und nur für schon Hergestelltes', () => {
    const early = makeSim();
    early.stats.totalProduced[ITEM_ID.plank] = 5;
    run(early, 40);
    expect(early.village.wishes).toHaveLength(0);

    const sim = withVillage(makeSim());
    expect(sim.village.wishes).toHaveLength(WISH_CONFIG.open);
    const items = sim.village.wishes.map((w) => w.item);
    expect(new Set(items).size).toBe(WISH_CONFIG.open);
    for (const i of items) expect(sim.stats.totalProduced[i]).toBeGreaterThan(0);
  });

  it('Schenken zieht die Ware ab, zählt und bringt einen neuen Wunsch', () => {
    const sim = withVillage(makeSim());
    const { item, amount } = sim.village.wishes[0];
    const before = sim.inventory.get(item);
    sim.clearEvents();
    sim.enqueue({ type: 'fulfillWish', slot: 0 });
    sim.flushCommands();
    expect(sim.inventory.get(item)).toBe(before - amount);
    expect(sim.village.fulfilled).toBe(1);
    expect(sim.village.wishes).toHaveLength(WISH_CONFIG.open);
    expect(sim.village.wishes[0].item).not.toBe(item);
    expect(sim.events).toContainEqual({ type: 'wishFulfilled', item, amount, level: -1 });
  });

  it('ohne genug Vorrat passiert nichts', () => {
    const sim = withVillage(makeSim());
    const { item, amount } = sim.village.wishes[1];
    sim.inventory.amounts[item] = amount - 1;
    sim.enqueue({ type: 'fulfillWish', slot: 1 });
    sim.enqueue({ type: 'fulfillWish', slot: 9 });
    sim.flushCommands();
    expect(sim.inventory.get(item)).toBe(amount - 1);
    expect(sim.village.fulfilled).toBe(0);
  });

  it('Tauschen kostet nichts; ohne Alternative bleibt der Wunsch', () => {
    const sim = withVillage(makeSim());
    const old = sim.village.wishes[0].item;
    const stock = Array.from(sim.inventory.amounts);
    sim.enqueue({ type: 'swapWish', slot: 0 });
    sim.flushCommands();
    expect(sim.village.wishes[0].item).not.toBe(old);
    expect(Array.from(sim.inventory.amounts)).toEqual(stock);

    sim.stats.totalProduced.fill(0);
    const same = { ...sim.village.wishes[0] };
    sim.enqueue({ type: 'swapWish', slot: 0 });
    sim.flushCommands();
    expect(sim.village.wishes[0]).toEqual(same);
  });

  it('Dorfstufen geben einen begrenzten Bonus und größere Wünsche', () => {
    const sim = withVillage(makeSim());
    for (let i = 0; i < WISH_CONFIG.perLevel; i++) {
      sim.enqueue({ type: 'fulfillWish', slot: 0 });
      sim.flushCommands();
    }
    expect(sim.village.level).toBe(1);
    expect(sim.research.crafterSpeed).toBe(1010);
    expect(sim.research.extractorSpeed).toBe(1010);
    const w = sim.village.wishes[0];
    expect(w.amount).toBe(Math.round(WISH_AMOUNT[w.item] * 1.2));
    sim.village.restore(1000, 1000, []);
    expect(sim.research.crafterSpeed).toBe(1100);
  });

  it('läuft nach Speichern und Laden identisch weiter', () => {
    const sim = withVillage(new Simulation(generateWorld(4711)));
    sim.inventory.amounts.fill(1000);
    sim.enqueue({ type: 'fulfillWish', slot: 1 });
    sim.flushCommands();
    const copy = deserialize(
      migrate(JSON.parse(JSON.stringify(serialize(sim, META, [0, 0, 1, 0])))),
    );
    for (const s of [sim, copy]) {
      s.enqueue({ type: 'fulfillWish', slot: 0 });
      s.enqueue({ type: 'swapWish', slot: 2 });
      run(s, 60);
    }
    expect(copy.village.save()).toEqual(sim.village.save());
    expect(serialize(copy, META, [])).toEqual(serialize(sim, META, []));
  });

  it('Spielstände der Version 9 laden ohne Wünsche', () => {
    const data = serialize(
      new Simulation(generateWorld(4711)),
      META,
      [0, 0, 1, 0],
    ) as unknown as Record<string, unknown>;
    delete data.village;
    data.version = 9;
    const next = migrate(data);
    expect(next.version).toBe(SAVE_VERSION);
    expect(deserialize(next).village.save()).toEqual({ fulfilled: 0, counter: 0, wishes: [] });
  });

  it('jeder Wunsch hat einen Grund als Text', () => {
    for (const i of WISH_ITEMS) expect(TEXTS.village.reasons[ITEMS[i].key]).toBeTruthy();
    expect(WISH_CONFIG.unlockChapter).toBeLessThan(CHAPTERS.length);
  });
});

describe('Grenze für Ausgabestellen', () => {
  it('drei ab Start, mehr per Forschung', () => {
    const sim = makeSim();
    for (let i = 0; i < 4; i++) build(sim, B.dispenser, 2 + i * 3, 4);
    expect(sim.typeCount[B.dispenser]).toBe(3);
    expect(checkPlacement(sim, B.dispenser, 20, 20, 0)).toBe(PlaceResult.Limit);
    sim.research.restore(['storage'], {});
    expect(sim.research.dispenserLimit).toBe(6);
    expect(checkPlacement(sim, B.dispenser, 20, 20, 0)).toBe(PlaceResult.Ok);
    sim.research.restore(['storage', 'warehousing', 'logistics3'], {});
    expect(sim.research.dispenserLimit).toBe(Infinity);
  });

  it('mehr Ausgabestellen aus alten Spielständen bleiben beim Laden stehen', () => {
    const sim = new Simulation(generateWorld(4711));
    sim.inventory.amounts.fill(1000);
    sim.research.dispenserLimit = 99;
    const { startX, startY } = sim.world;
    for (let dy = -6; dy <= 6; dy += 2)
      for (let dx = -6; dx <= 6; dx += 2)
        if (sim.typeCount[B.dispenser] < 5) build(sim, B.dispenser, startX + dx, startY + dy);
    expect(sim.typeCount[B.dispenser]).toBe(5);
    const copy = deserialize(migrate(serialize(sim, META, [0, 0, 1, 0])));
    expect(copy.typeCount[B.dispenser]).toBe(5);
    expect(copy.research.dispenserLimit).toBe(3);
  });
});

describe('Gespeicherte Blaupause', () => {
  it('übersteht Speichern und Lesen, Beschädigtes wird verworfen', () => {
    const sim = makeSim();
    build(sim, B.furnace, 4, 4, 1);
    build(sim, B.depot, 8, 4);
    const bp = copyArea(sim, 3, 3, 12, 8)!;
    expect(parseBlueprint(JSON.parse(JSON.stringify(bp)))).toEqual(bp);
    expect(parseBlueprint(null)).toBeNull();
    expect(parseBlueprint({ w: 1, h: 1, entries: [] })).toBeNull();
    const bad = { ...bp, entries: [{ ...bp.entries[0], building: 9999 }] };
    expect(parseBlueprint(bad)).toBeNull();
  });
});
