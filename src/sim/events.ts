/**
 * Ereignisse, die die Simulation an Darstellung und Oberfläche meldet.
 * Sie werden einmal pro Bild abgeholt und danach verworfen.
 */
export type SimEvent =
  | { type: 'buildingAdded'; id: number }
  | {
      type: 'buildingRemoved';
      id: number;
      buildingType: number;
      x: number;
      y: number;
      rot: number;
      /** Rezept vor dem Abriss (−1 = keins), für „Rückgängig“. */
      recipe: number;
    }
  /** Bandfeld gedreht; `oldRot` = Richtung vorher (für „Rückgängig“). */
  | { type: 'buildingRotated'; id: number; oldRot: number }
  | { type: 'treeChanged'; tile: number }
  /** Hecke oder Rosenbogen über einem Band gebaut oder entfernt. */
  | { type: 'coverChanged'; tile: number }
  | { type: 'harvested'; item: number; amount: number }
  | { type: 'commandFailed'; reason: number; buildingType: number }
  /** Bandfeld durch eine andere Bandstufe ersetzt. */
  | { type: 'buildingReplaced'; id: number; oldType: number }
  /** Bergwerk oder Holzfäller auf Stufe 2 aufgewertet. */
  | { type: 'buildingUpgraded'; id: number }
  | { type: 'researched'; node: number }
  | { type: 'upgraded'; upgrade: number }
  | { type: 'goalCompleted'; goal: number }
  /** Blaupause eingefügt: so viele von allen Gebäuden wurden gebaut. */
  | { type: 'blueprintPlaced'; built: number; total: number }
  /** Ein Bauabschnitt des Uhrturms ist fertig; `stage` = Zahl der fertigen Abschnitte. */
  | { type: 'landmarkStage'; stage: number }
  /** Dorfwunsch erfüllt; `level` = neue Dorfstufe, falls sie dabei gestiegen ist (sonst −1). */
  | { type: 'wishFulfilled'; item: number; amount: number; level: number }
  /** Ein Kapitel der Aufgaben ist fertig (Geschenk liegt schon im Vorrat). */
  | { type: 'chapterCompleted'; chapter: number };
