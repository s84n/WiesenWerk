import { RENDER_CONFIG } from '../data/config';
import { ITEMS } from '../data/items';
import { TEXTS } from '../data/texts';
import { WISH_CONFIG } from '../data/village';
import type { SettingsStore } from '../core/settings';
import type { Simulation } from '../sim/simulation';
import { el, formatNumber, itemIcon, itemName } from './dom';
import { icon } from './icons';

/** Name einer Dorfstufe; nach dem letzten Namen wird weitergezählt („Stadt 2“). */
export function villageName(level: number): string {
  const names = TEXTS.village.levels;
  const last = names.length - 1;
  return level <= last ? names[level] : TEXTS.village.levelBeyond(names[last], level - last + 1);
}

/** Tempo-Bonus des Dorfs in Prozent. */
export function villageBonus(level: number): number {
  return Math.round(Math.min(level, WISH_CONFIG.bonusLevels) * WISH_CONFIG.bonusPerLevel * 100);
}

interface Row {
  item: number;
  amount: number;
  stock: HTMLElement;
  fill: HTMLElement;
  give: HTMLButtonElement;
}

/**
 * Dorfwünsche unter der Aufgabenliste: offene Wünsche mit Vorrat, „Schenken“ und Tausch-Knopf.
 * Erscheint, sobald das Dorf den ersten Wunsch hat; ein Klick auf den Kopf klappt sie zu.
 */
export class WishesPanel {
  private readonly panel: HTMLElement;
  private readonly count: HTMLElement;
  private readonly title: HTMLElement;
  private readonly list: HTMLElement;
  private rows: Row[] = [];
  private shownVersion = -1;
  private shownInventory = -1;
  private shownSim: Simulation | null = null;
  private lastUpdate = 0;

  constructor(
    parent: HTMLElement,
    private readonly getSim: () => Simulation,
    private readonly settings: SettingsStore,
  ) {
    this.panel = el('div', 'panel goals-panel wishes-panel');
    const head = el('button', 'goals-head wishes-head');
    head.title = TEXTS.village.wishesToggle;
    this.title = el('span', 'goals-title');
    this.count = el('span', 'goals-count');
    head.append(this.title, this.count);
    head.addEventListener('click', () => {
      this.settings.set('wishesOpen', !this.settings.value.wishesOpen);
      this.applyOpen();
      head.blur();
    });
    this.list = el('div', 'wishes-list');
    this.panel.append(head, this.list);
    this.panel.style.display = 'none';
    this.applyOpen();
    parent.append(this.panel);
  }

  update(sim: Simulation, visible: boolean, now: number): void {
    const v = sim.village;
    const show = visible && (v.wishes.length > 0 || v.fulfilled > 0);
    this.panel.style.display = show ? '' : 'none';
    if (!show) return;
    if (v.version !== this.shownVersion || sim !== this.shownSim) {
      this.shownVersion = v.version;
      this.shownSim = sim;
      this.shownInventory = -1;
      this.build(sim);
    } else if (
      sim.inventory.version === this.shownInventory ||
      now - this.lastUpdate < 1000 / RENDER_CONFIG.uiUpdatesPerSecond
    ) {
      return;
    }
    this.lastUpdate = now;
    this.shownInventory = sim.inventory.version;
    for (const r of this.rows) {
      const have = Math.min(r.amount, sim.inventory.get(r.item));
      r.stock.textContent = `${formatNumber(have)} / ${formatNumber(r.amount)}`;
      r.fill.style.width = `${(have / r.amount) * 100}%`;
      const ready = have >= r.amount;
      r.give.disabled = !ready;
      r.give.title = ready ? TEXTS.village.giveTip : TEXTS.village.notYet;
    }
  }

  private applyOpen(): void {
    this.panel.classList.toggle('closed', !this.settings.value.wishesOpen);
  }

  private build(sim: Simulation): void {
    const v = sim.village;
    const t = TEXTS.village;
    const inLevel = v.fulfilled % WISH_CONFIG.perLevel;
    this.title.textContent = `${t.wishes} · ${villageName(v.level)}`;
    this.count.textContent = t.progress(inLevel, WISH_CONFIG.perLevel);
    this.count.title = t.progressTip(
      v.fulfilled,
      WISH_CONFIG.perLevel - inLevel,
      villageBonus(v.level),
    );
    this.list.replaceChildren();
    this.rows = v.wishes.map((w, slot) => {
      const row = el('div', 'wish');
      const text = el('div', 'wish-text');
      const name = el('div', 'wish-name', itemName(w.item));
      name.append(el('span', 'wish-reason', ` ${t.reasons[ITEMS[w.item].key]}`));
      const stock = el('span', 'wish-stock');
      const bar = el('div', 'wish-bar');
      const fill = el('div', 'wish-fill');
      bar.append(fill);
      const line = el('div', 'wish-line');
      line.append(bar, stock);
      text.append(name, line);
      const give = el('button', 'button small', t.give);
      give.addEventListener('click', () => {
        give.blur();
        this.getSim().enqueue({ type: 'fulfillWish', slot });
      });
      const swap = el('button', 'wish-swap');
      swap.append(icon('swap', 14));
      swap.title = t.swap;
      swap.setAttribute('aria-label', t.swap);
      swap.addEventListener('click', () => {
        swap.blur();
        this.getSim().enqueue({ type: 'swapWish', slot });
      });
      const picture = itemIcon(w.item);
      picture.classList.add('wish-icon');
      row.append(picture, text, give, swap);
      this.list.append(row);
      return { item: w.item, amount: w.amount, stock, fill, give };
    });
  }
}
