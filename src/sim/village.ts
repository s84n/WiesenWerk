import { ITEMS, ITEM_ID } from '../data/items';
import { WISH_AMOUNT, WISH_CONFIG, WISH_ITEMS } from '../data/village';
import type { Inventory } from './inventory';
import type { ResearchSystem } from './research';
import { hash3Float } from './rng';
import type { StatsSystem } from './stats';

export interface Wish {
  item: number;
  amount: number;
}

/** So oft (Ticks) wird geprüft, ob ein Platz für einen neuen Wunsch frei ist. */
const CHECK_TICKS = 20;

/**
 * Dorfwünsche: bis zu drei offene Wünsche, erfüllt aus dem Vorrat. Nur Gewinn, nie Strafe.
 * Welcher Wunsch kommt, folgt aus Seed und laufender Nummer, ist also nach dem Laden gleich.
 */
export class VillageSystem {
  readonly wishes: Wish[] = [];
  /** Erfüllte Wünsche seit Spielbeginn. */
  fulfilled = 0;
  /** Laufende Nummer des nächsten Wunschs. */
  private counter = 0;
  /** Erhöht sich bei jeder Änderung (für die Oberfläche). */
  version = 0;

  constructor(
    private readonly seed: number,
    private readonly inventory: Inventory,
    private readonly research: ResearchSystem,
    private readonly stats: StatsSystem,
  ) {}

  /** Dorfstufe (0 = am Anfang). */
  get level(): number {
    return Math.floor(this.fulfilled / WISH_CONFIG.perLevel);
  }

  get nextNumber(): number {
    return this.counter;
  }

  /** `chapter` = Zahl der fertigen Kapitel. */
  update(tick: number, chapter: number): void {
    if (tick % CHECK_TICKS !== 0 || chapter < WISH_CONFIG.unlockChapter) return;
    while (this.wishes.length < WISH_CONFIG.open) {
      const wish = this.next(-1);
      if (!wish) return;
      this.wishes.push(wish);
      this.version++;
    }
  }

  /** Erfüllt einen Wunsch aus dem Vorrat. Gibt ihn zurück oder `null`, wenn etwas fehlt. */
  fulfill(slot: number): Wish | null {
    const wish = this.wishes[slot];
    if (!wish || this.inventory.get(wish.item) < wish.amount) return null;
    this.inventory.pay([wish]);
    this.stats.consume(wish.item, wish.amount);
    this.fulfilled++;
    this.research.setVillageLevel(this.level);
    this.replace(slot);
    return wish;
  }

  /** Tauscht einen Wunsch gegen einen anderen (kostenlos). Ohne Alternative bleibt er. */
  swap(slot: number): void {
    if (this.wishes[slot] && this.hasAlternative()) this.replace(slot);
  }

  /** Gibt es überhaupt einen Wunsch, der nicht schon offen ist? */
  hasAlternative(): boolean {
    return this.candidates(-1).length > 0;
  }

  restore(
    fulfilled: number,
    counter: number,
    wishes: readonly (readonly [string, number])[],
  ): void {
    this.fulfilled = Math.max(0, Math.floor(fulfilled));
    this.counter = Math.max(0, Math.floor(counter));
    this.wishes.length = 0;
    for (const [key, amount] of wishes) {
      const item = ITEM_ID[key as keyof typeof ITEM_ID];
      if (item !== undefined && amount > 0 && this.wishes.length < WISH_CONFIG.open)
        this.wishes.push({ item, amount: Math.floor(amount) });
    }
    this.research.setVillageLevel(this.level);
    this.version++;
  }

  save(): { fulfilled: number; counter: number; wishes: [string, number][] } {
    return {
      fulfilled: this.fulfilled,
      counter: this.counter,
      wishes: this.wishes.map((w) => [ITEMS[w.item].key, w.amount]),
    };
  }

  private replace(slot: number): void {
    // Nicht gleich noch einmal dasselbe wünschen, wenn es Alternativen gibt
    const old = this.wishes.splice(slot, 1)[0];
    const wish = this.next(old.item) ?? this.next(-1);
    if (wish) this.wishes.splice(slot, 0, wish);
    this.version++;
  }

  /** Items, die schon hergestellt wurden und gerade nicht gewünscht sind. */
  private candidates(except: number): number[] {
    return WISH_ITEMS.filter(
      (i) =>
        i !== except && this.stats.totalProduced[i] > 0 && !this.wishes.some((w) => w.item === i),
    );
  }

  private next(except: number): Wish | null {
    const list = this.candidates(except);
    if (list.length === 0) return null;
    const n = this.counter++;
    const item = list[Math.floor(hash3Float(n, 71, this.seed) * list.length)];
    const factor = Math.min(WISH_CONFIG.maxFactor, 1 + this.level * WISH_CONFIG.growth);
    return { item, amount: Math.round(WISH_AMOUNT[item] * factor) };
  }
}
