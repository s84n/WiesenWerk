import { BUILDINGS, BUILDING_COSTS, CATEGORIES, type BuildCategory } from '../data/buildings';
import { RENDER_CONFIG } from '../data/config';
import { TEXTS } from '../data/texts';
import type { ToolController } from '../input/tools';
import type { Simulation } from '../sim/simulation';
import { blueprintCost } from '../sim/blueprint';
import { amountsText, el, formatNumber, itemIcon } from './dom';

/** So viele Kostenarten zeigt der Hinweis beim Einfügen einer Blaupause. */
const PASTE_COST_ITEMS = 4;

/** Reiter der Bauleiste: die Schnellwahl (Zahlentasten) oder eine Baukategorie. */
type BuildTab = BuildCategory | 'quick';

/**
 * Bauleiste unten: Kategorien, Gebäude mit Bild, Name und Kosten, Abrissknopf.
 * Nicht bezahlbare Gebäude sind ausgegraut.
 */
export class BuildBar {
  private readonly entries: { type: number; button: HTMLButtonElement }[] = [];
  private readonly tabs = new Map<BuildTab, HTMLButtonElement>();
  private readonly list: HTMLElement;
  private readonly demolishButton: HTMLButtonElement;
  private readonly copyButton: HTMLButtonElement;
  private readonly modeHint: HTMLElement;
  /** Knöpfe „Drehen“ und „Fertig“ für die Touch-Bedienung (ersetzen R und Rechtsklick). */
  private readonly modeButtons: HTMLElement;
  private readonly rotateButton: HTMLButtonElement;
  private category: BuildTab;
  private shownVersion = -1;
  private shownResearch = -1;
  private lastUpdate = 0;
  /** „2 von 3 gebaut“ bei der Ausgabestelle. */
  private dispenserCount: HTMLElement | null = null;
  private dispenserType = -1;
  private shownDispensers = '';

  constructor(
    parent: HTMLElement,
    private readonly tools: ToolController,
    icons: readonly string[],
  ) {
    const wrap = el('div', 'build-wrap');
    this.modeHint = el('div', 'panel mode-hint');
    this.modeHint.style.display = 'none';
    this.modeButtons = el('div', 'mode-buttons');
    this.rotateButton = el('button', 'button small', TEXTS.build.rotate);
    this.rotateButton.addEventListener('click', () => tools.rotate());
    const stop = el('button', 'button small secondary', TEXTS.build.stop);
    stop.addEventListener('click', () => tools.cancel());
    this.modeButtons.append(this.rotateButton, stop);

    const bar = el('div', 'panel build-bar');
    const tabRow = el('div', 'build-tabs');
    // Alle Gebäude bekommen einen Eintrag; gesperrte bleiben bis zur Forschung unsichtbar.
    const available = BUILDINGS.map((_, i) => i);
    this.category = 'quick';
    for (const c of ['quick', ...CATEGORIES] as BuildTab[]) {
      const tab = el(
        'button',
        'build-tab',
        c === 'quick' ? TEXTS.build.quickTab : TEXTS.categories[c],
      );
      tab.dataset.cat = c;
      if (c === 'quick') tab.title = TEXTS.build.quickTabTooltip;
      tab.addEventListener('click', () => {
        this.category = c;
        this.refreshCategory();
        tab.blur();
      });
      tabRow.appendChild(tab);
      this.tabs.set(c, tab);
    }
    // Blaupause und Abriss: am rechten Rand der Karte, unten übereinander
    this.demolishButton = el('button', 'build-action demolish', TEXTS.build.demolishButton);
    this.demolishButton.addEventListener('click', () => {
      tools.toggleDemolish();
      this.demolishButton.blur();
    });
    this.copyButton = el('button', 'build-action blueprint', TEXTS.build.blueprintButton);
    this.copyButton.addEventListener('click', () => {
      tools.toggleCopy();
      this.copyButton.blur();
    });
    const actions = el('div', 'build-actions');
    actions.append(this.copyButton, this.demolishButton);

    this.list = el('div', 'build-list');
    for (const type of available) {
      const def = BUILDINGS[type];
      const text = TEXTS.buildings[def.key];
      const button = el('button', 'build-entry');
      button.dataset.cat = def.category; // Farbstreifen nach Kategorie
      const hotkey = tools.hotbar.indexOf(type);
      button.title = `${text.name} – ${text.description}\n${TEXTS.build.size(def.size[0], def.size[1])}${
        hotkey >= 0 ? `\n${TEXTS.build.hotkey(hotkey + 1)}` : ''
      }`;
      if (hotkey >= 0) button.appendChild(el('span', 'build-key', String(hotkey + 1)));
      const img = el('img', 'build-icon');
      img.src = icons[type] ?? '';
      img.alt = '';
      const cost = el('div', 'build-cost');
      const costs = BUILDING_COSTS[type];
      if (costs.length === 0) cost.textContent = TEXTS.build.free;
      if (def.behavior.kind === 'belt') cost.title = TEXTS.build.perTile;
      for (const c of costs) {
        const chip = el('span', 'cost-chip');
        chip.append(itemIcon(c.item), document.createTextNode(formatNumber(c.amount)));
        cost.appendChild(chip);
      }
      button.append(img, el('div', 'build-name', text.name), cost);
      button.addEventListener('click', () => {
        tools.selectBuilding(type);
        button.blur();
      });
      if (def.behavior.kind === 'dispenser') {
        this.dispenserCount = el('div', 'build-count');
        this.dispenserType = type;
        button.appendChild(this.dispenserCount);
      }
      this.list.appendChild(button);
      this.entries.push({ type, button });
    }

    const card = el('div', 'build-card');
    card.append(this.list, actions);
    bar.append(tabRow, card);
    wrap.append(this.modeButtons, this.modeHint, bar);
    parent.appendChild(wrap);
    this.refreshCategory();
    this.refreshMode();
  }

  /** Nach jeder Änderung von Modus oder Auswahl aufrufen. */
  refreshMode(): void {
    const t = this.tools;
    for (const e of this.entries)
      e.button.classList.toggle('selected', t.mode === 'build' && t.buildType === e.type);
    this.demolishButton.classList.toggle('selected', t.mode === 'demolish');
    this.modeButtons.classList.toggle('active', t.mode !== 'select');
    this.rotateButton.style.display = t.mode === 'build' || t.mode === 'paste' ? '' : 'none';
    this.copyButton.classList.toggle('selected', t.mode === 'copy' || t.mode === 'paste');
    if (t.mode === 'build') {
      const cat = BUILDINGS[t.buildType].category;
      // In der Schnellwahl bleiben, solange das Gebäude dort liegt
      const stay = this.category === 'quick' && t.hotbar.includes(t.buildType);
      if (cat !== this.category && !stay) {
        this.category = cat;
        this.refreshCategory();
      }
      const def = BUILDINGS[t.buildType];
      const name = TEXTS.buildings[def.key].name;
      this.modeHint.textContent =
        def.behavior.kind === 'belt'
          ? TEXTS.build.modeBelt
          : def.behavior.kind === 'pole'
            ? TEXTS.build.modePole
            : def.line
              ? TEXTS.build.modeLine(name)
              : TEXTS.build.modeBuild(name);
      this.modeHint.style.display = '';
    } else if (t.mode === 'demolish') {
      this.modeHint.textContent = TEXTS.build.modeDemolish;
      this.modeHint.style.display = '';
    } else if (t.mode === 'copy') {
      this.modeHint.textContent = TEXTS.build.modeCopy;
      this.modeHint.style.display = '';
    } else if (t.mode === 'paste' && t.blueprint) {
      // Kosten nach Menge sortiert, lange Listen gekürzt (Zeile soll ins Bild passen)
      const cost = blueprintCost(t.blueprint).sort((a, b) => b.amount - a.amount);
      const shown = amountsText(cost.slice(0, PASTE_COST_ITEMS));
      this.modeHint.textContent = TEXTS.build.modePaste(
        t.blueprint.entries.length,
        cost.length > PASTE_COST_ITEMS ? `${shown} …` : shown,
      );
      this.modeHint.style.display = '';
    } else {
      this.modeHint.style.display = 'none';
    }
  }

  /** Graut nicht bezahlbare Gebäude aus (nur bei Änderungen am Vorrat) und zeigt erforschte. */
  update(sim: Simulation, now: number): void {
    if (sim.research.version !== this.shownResearch) {
      this.shownResearch = sim.research.version;
      this.unlocked = sim.research.buildingUnlocked;
      this.refreshCategory();
    }
    if (this.dispenserCount) {
      const n = sim.typeCount[this.dispenserType];
      const max = sim.research.dispenserLimit;
      const key = `${n}/${max}`;
      if (key !== this.shownDispensers) {
        this.shownDispensers = key;
        this.dispenserCount.textContent = Number.isFinite(max) ? `${n} / ${max}` : String(n);
        this.dispenserCount.title = TEXTS.build.dispenserCount(n, max);
      }
    }
    if (sim.inventory.version === this.shownVersion) return;
    if (now - this.lastUpdate < 1000 / RENDER_CONFIG.uiUpdatesPerSecond) return;
    this.lastUpdate = now;
    this.shownVersion = sim.inventory.version;
    for (const e of this.entries) {
      e.button.classList.toggle('unaffordable', !sim.inventory.canAfford(BUILDING_COSTS[e.type]));
    }
  }

  invalidate(): void {
    this.shownVersion = -1;
    this.shownResearch = -1;
    this.lastUpdate = 0;
  }

  /** Freigeschaltete Gebäude (aus der Forschung). */
  private unlocked: Uint8Array = Uint8Array.from(BUILDINGS, (b) => (b.availableFromStart ? 1 : 0));

  private refreshCategory(): void {
    // Kategorien ohne freigeschaltete Gebäude ausblenden
    for (const [c, tab] of this.tabs) {
      if (c === 'quick') continue;
      const any = this.entries.some(
        (e) => this.unlocked[e.type] && BUILDINGS[e.type].category === c,
      );
      tab.style.display = any ? '' : 'none';
      if (!any && c === this.category) this.category = 'quick';
    }
    for (const [c, tab] of this.tabs) tab.classList.toggle('selected', c === this.category);
    const hotbar = this.tools.hotbar;
    for (const e of this.entries) {
      const shown =
        this.category === 'quick'
          ? hotbar.includes(e.type)
          : BUILDINGS[e.type].category === this.category;
      e.button.style.display = this.unlocked[e.type] && shown ? '' : 'none';
    }
  }
}
