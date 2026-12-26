import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  HalfFloatType,
  PCFShadowMap,
  PCFSoftShadowMap,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BUILDINGS } from '../data/buildings';
import { CAMERA_CONFIG, RENDER_CONFIG, SEASON_CONFIG, type QualityPreset } from '../data/config';
import { seasonAt } from '../sim/daylight';
import { PALETTE } from '../data/palette';
import { footprintH, footprintW } from '../sim/buildings';
import type { SimEvent } from '../sim/events';
import type { Simulation } from '../sim/simulation';
import { AmbientLife } from './ambient-life';
import { Village } from './village';
import { Atmosphere } from './atmosphere';
import { Effects } from './effects';
import { BeltView } from './belt-view';
import { BuildPreview } from './build-preview';
import { BuildingsView, buildingGeometries } from './buildings-view';
import { CameraRig } from './camera-rig';
import { renderIcons } from './icons';
import { itemGeometries } from './item-models';
import { GardenView } from './garden-view';
import { OvergrowthView } from './overgrowth';
import { AnimalsView } from './animals';
import { festivalAt } from '../sim/daylight';
import { ITEM_ID } from '../data/items';
import { MachineAnimations, type ViewRect } from './machine-animations';
import { PortMarkers } from './port-markers';
import { BottleneckView } from './bottleneck-view';
import { PowerView } from './power-view';
import { StatusIcons } from './status-icons';
import { LandmarkView } from './landmark-view';
import { Nature } from './nature';
import { Terrain } from './terrain';
import { computeCornerHeights } from './terrain-heights';
import { ChunkVisibility } from './visibility';

const corner = new Vector3();
const SUN_DISTANCE = 120;

/**
 * Die 3D-Darstellung. Liest den Simulationszustand, verändert ihn nie.
 */
export class GameRenderer {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly rig = new CameraRig();
  readonly preview = new BuildPreview();
  /** Ein gemeinsames Material mit Vertex-Farben für fast alle Objekte. */
  readonly material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

  private readonly sun: DirectionalLight;
  private readonly hemi: HemisphereLight;
  private readonly sunDir = new Vector3(-0.55, 1, 0.3).normalize();
  private readonly fog: Fog;
  readonly atmosphere = new Atmosphere();
  readonly effects: Effects;
  private readonly life: AmbientLife;
  private readonly village: Village;
  private readonly landmark: LandmarkView;
  private preset: QualityPreset;
  /** Tag-Nacht-Wechsel an (sonst fester goldener Nachmittag). */
  dayNight = true;
  /** Jahreszeiten wechseln (Einstellung), sonst immer Sommer. */
  seasons = true;
  /** Fotomodus: fest gewählte Jahreszeit (0..3) oder null = wie im Spiel. */
  photoSeason: number | null = null;
  private nextLeaves = 0;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private readonly water: Mesh;
  private readonly seabed: Mesh;

  private sim: Simulation | null = null;
  private terrain: Terrain | null = null;
  private nature: Nature | null = null;
  private buildings: BuildingsView | null = null;
  private belts: BeltView | null = null;
  private ports: PortMarkers | null = null;
  readonly animations: MachineAnimations;
  private readonly gardens: GardenView;
  private readonly overgrowth: OvergrowthView;
  private readonly animals: AnimalsView;
  /** Läuft gerade ein Dorffest (für die Meldung in der Oberfläche)? */
  get festival(): boolean {
    return this.village.festival;
  }
  private readonly viewRect: ViewRect = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly status = new StatusIcons();
  private readonly powerView = new PowerView();
  private readonly bottleneckView = new BottleneckView();
  /** Strom-Ansicht (Taste V) bzw. beim Bauen von Strom-Gebäuden. */
  showPower = false;
  /** Engpass-Ansicht (Taste B). */
  showBottlenecks = false;
  /** Fotomodus: Hilfsanzeigen (Symbole, Anschlusspfeile, Vorschau) aus. */
  photoMode = false;
  /** Fotomodus: gewählte Tageszeit (0..1) oder null = Spielzeit. */
  photoTime: number | null = null;
  private itemIconUrls: string[] | null = null;
  private visibility: ChunkVisibility | null = null;
  private appliedVersion = -1;
  private icons: string[] | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    preset: QualityPreset,
  ) {
    this.preset = preset;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: preset.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    // Zähler für die Debug-Anzeige gelten für das ganze Bild (auch mit Nachbearbeitung)
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = preset.softShadows ? PCFSoftShadowMap : PCFShadowMap;

    this.scene.background = new Color(PALETTE.fog);
    this.fog = new Fog(PALETTE.fog, 1, 1000);
    this.scene.fog = this.fog;

    this.hemi = new HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.5);
    this.scene.add(this.hemi);
    this.sun = new DirectionalLight(PALETTE.sun, 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = SUN_DISTANCE * 2;
    this.scene.add(this.sun, this.sun.target);

    // Wasser: halbtransparente Oberfläche über einem dunkleren Meeresgrund
    const big = new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2);
    const waterMat = new MeshLambertMaterial({
      color: PALETTE.water,
      transparent: true,
      opacity: 0.72,
    });
    this.atmosphere.patchWater(waterMat);
    this.atmosphere.patchMaterial(this.material);
    this.water = new Mesh(big, waterMat);
    this.water.position.y = RENDER_CONFIG.waterLevel;
    this.water.renderOrder = 1;
    this.seabed = new Mesh(big, new MeshLambertMaterial({ color: PALETTE.waterDeep }));
    this.seabed.position.y = -1.6;
    this.scene.add(
      this.water,
      this.seabed,
      this.preview.group,
      this.status.mesh,
      this.powerView.group,
      this.bottleneckView.mesh,
    );

    this.animations = new MachineAnimations(this.material);
    this.gardens = new GardenView(this.material);
    this.scene.add(this.gardens.group);
    this.overgrowth = new OvergrowthView(this.material);
    this.scene.add(this.overgrowth.group);
    this.animals = new AnimalsView(this.material);
    this.scene.add(this.animals.group);
    this.effects = new Effects(this.material);
    this.life = new AmbientLife(this.material);
    this.scene.add(this.life.group);
    this.village = new Village(this.material);
    this.scene.add(this.village.group);
    this.landmark = new LandmarkView(this.material);
    this.scene.add(this.landmark.group);
    this.effects.amount = preset.particles;
    this.animations.particles = preset.particles;
    this.scene.add(this.animations.group, this.atmosphere.group, this.effects.group);
    this.resize();
  }

  /** Grafikstufe ändern (Kantenglättung wirkt erst nach Neuladen). */
  setQuality(preset: QualityPreset): void {
    const old = this.preset;
    this.preset = preset;
    if (old.shadowMapSize !== preset.shadowMapSize) {
      this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (old.softShadows !== preset.softShadows) {
      this.renderer.shadowMap.type = preset.softShadows ? PCFSoftShadowMap : PCFShadowMap;
      this.scene.traverse((o) => {
        const m = (o as Mesh).material;
        if (m && !Array.isArray(m)) m.needsUpdate = true;
      });
    }
    this.buildings?.setBlobShadows(!preset.shadows);
    this.effects.amount = preset.particles;
    this.animations.particles = preset.particles;
    this.resize();
  }

  /** Nachbearbeitung für „Ultra“: sanftes Leuchten heller Stellen (Glut, Fenster, Wasser). */
  private ensureComposer(): EffectComposer {
    if (this.composer) return this.composer;
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    const target = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(this.scene, this.rig.camera));
    this.bloom = new UnrealBloomPass(size.clone(), 0.3, 0.4, 0.88);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;
    return composer;
  }

  /** Bilder der Gebäude für die Bauleiste (werden beim ersten Aufruf erzeugt). */
  buildingIcons(): string[] {
    this.icons ??= renderIcons(this.renderer, this.material, buildingGeometries());
    return this.icons;
  }

  /** Bilder der Items für Vorrat, Kosten und Infofenster. */
  itemIcons(): string[] {
    this.itemIconUrls ??= renderIcons(this.renderer, this.material, itemGeometries(), 48);
    return this.itemIconUrls;
  }

  /** Baut die Darstellung für eine neue Simulation auf (ersetzt die alte vollständig). */
  setSimulation(sim: Simulation): void {
    this.disposeWorld();
    const world = sim.world;
    this.sim = sim;
    const heights = computeCornerHeights(world);
    this.terrain = new Terrain(world, heights, this.material);
    this.nature = new Nature(world, heights, this.material);
    this.buildings = new BuildingsView(world, this.material);
    this.buildings.setBlobShadows(!this.preset.shadows);
    this.life.setWorld(world);
    this.village.reset();
    this.landmark.dispose();
    this.belts = new BeltView(world, this.material);
    this.ports = new PortMarkers(world, this.material);
    this.visibility = new ChunkVisibility(world);
    this.appliedVersion = -1;
    this.powerView.reset();
    this.scene.add(
      this.terrain.group,
      this.nature.group,
      this.buildings.group,
      this.belts.group,
      this.ports.group,
    );
    // Vorhandene Gebäude übernehmen (Stresstest, später geladene Spielstände)
    const b = sim.buildings;
    for (let id = 0; id < b.highWater; id++) if (b.alive[id]) this.onAdded(sim, id);
    for (let i = 0; i < world.tiles.length; i++) {
      if (world.tiles[i] === 1 && !sim.trees.hasTree(i)) this.nature.refreshTile(sim, i);
    }

    const center = world.size / 2;
    this.water.position.x = this.seabed.position.x = center;
    this.water.position.z = this.seabed.position.z = center;
    this.rig.setBounds(world.size);
    this.rig.reset(world.startX + 0.5, world.startY + 0.5);
  }

  /** Übernimmt Änderungen aus der Simulation (nur die betroffenen Instanzen). */
  handleEvents(events: readonly SimEvent[]): void {
    const sim = this.sim;
    if (!sim || !this.nature || !this.buildings) return;
    this.village.handleEvents(events);
    for (const e of events) {
      switch (e.type) {
        case 'treeChanged':
          this.nature.refreshTile(sim, e.tile);
          if (!sim.trees.hasTree(e.tile))
            this.effects.leaves(
              (e.tile % sim.world.size) + 0.5,
              Math.floor(e.tile / sim.world.size) + 0.5,
            );
          break;
        case 'coverChanged':
          this.belts?.refreshTile(sim, e.tile);
          this.effects.leaves(
            (e.tile % sim.world.size) + 0.5,
            Math.floor(e.tile / sim.world.size) + 0.5,
          );
          break;
        case 'buildingAdded':
          this.onAdded(sim, e.id, true);
          if (BUILDINGS[sim.buildings.type[e.id]].behavior.kind === 'landmark')
            this.landmark.markDirty();
          break;
        case 'landmarkStage':
          this.landmark.markDirty(true);
          break;
        case 'researched':
        case 'upgraded':
        case 'chapterCompleted':
        case 'wishFulfilled':
          this.effects.sparkle(this.rig.x, this.rig.z);
          break;
        case 'buildingUpgraded':
          this.buildings.refreshBadge(sim, e.id);
          break;
        case 'buildingReplaced':
        case 'buildingRotated':
          this.belts?.refreshAround(
            sim,
            sim.world.index(sim.buildings.x[e.id], sim.buildings.y[e.id]),
          );
          break;
        case 'buildingRemoved':
          if (BUILDINGS[e.buildingType].behavior.kind === 'landmark') this.landmark.markDirty();
          if (BUILDINGS[e.buildingType].behavior.kind === 'belt') {
            this.belts?.refreshAround(sim, sim.world.index(e.x, e.y));
          } else {
            this.buildings.removed(e.id, e.buildingType);
            this.ports?.removed(e.id);
            this.belts?.refreshPerimeter(sim, e.buildingType, e.x, e.y, e.rot);
          }
          this.refreshFootprint(sim, e.buildingType, e.x, e.y, e.rot);
          {
            const def = BUILDINGS[e.buildingType];
            this.effects.dust(
              e.x,
              e.y,
              footprintW(def, e.rot),
              footprintH(def, e.rot),
              def.behavior.kind !== 'belt',
            );
          }
          break;
      }
    }
  }

  /** `built`: gerade gebaut (Aufploppen, Staub) statt beim Laden übernommen. */
  private onAdded(sim: Simulation, id: number, built = false): void {
    const b = sim.buildings;
    if (built) {
      const def = BUILDINGS[b.type[id]];
      const rot = b.rot[id];
      this.effects.dust(
        b.x[id],
        b.y[id],
        footprintW(def, rot),
        footprintH(def, rot),
        !sim.isBelt(id),
      );
    }
    if (sim.isBelt(id)) {
      this.belts?.refreshAround(sim, sim.world.index(b.x[id], b.y[id]));
    } else {
      this.buildings?.added(sim, id, built);
      this.ports?.added(sim, id);
      this.belts?.refreshPerimeter(sim, b.type[id], b.x[id], b.y[id], b.rot[id]);
    }
    this.refreshFootprint(sim, b.type[id], b.x[id], b.y[id], b.rot[id]);
  }

  private refreshFootprint(sim: Simulation, type: number, x: number, y: number, rot: number): void {
    const def = BUILDINGS[type];
    const w = footprintW(def, rot);
    const h = footprintH(def, rot);
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) this.nature?.refreshTile(sim, sim.world.index(tx, ty));
    }
  }

  get visibleChunks(): number {
    return this.visibility?.count ?? 0;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, RENDER_CONFIG.maxPixelRatio, this.preset.pixelRatio),
    );
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.rig.setAspect(w / h);
  }

  /** Bewegt die Kamera um `dt` Sekunden weiter (vor der Eingabeauswertung aufrufen). */
  updateCamera(dt: number): void {
    this.rig.update(dt);
  }

  /** Zeichnet ein Bild. `alpha` (0..1) = Anteil bis zum nächsten Tick, für flüssige Bewegung. */
  render(alpha: number, now: number): void {
    const rig = this.rig;

    this.renderer.info.reset();
    // Tageszeit, Wetter und Licht
    this.atmosphere.update(
      this.sim ? this.sim.tick + alpha : 0,
      this.sim ? this.sim.world.seed : 1,
      now,
      this.preset,
      this.dayNight,
      this.sun,
      this.sunDir,
      this.hemi,
      this.fog,
      this.scene.background as Color,
      rig.x,
      rig.z,
      rig.viewHeight,
      this.photoTime,
      this.photoSeason !== null
        ? this.photoSeason + 0.5
        : seasonAt(this.sim ? this.sim.tick + alpha : 0, this.seasons),
    );
    // Herbst: ab und zu wehen ein paar Blätter durchs Bild
    const autumn = this.atmosphere.seasonMix[2];
    if (autumn > 0.3 && this.sim && now >= this.nextLeaves) {
      this.nextLeaves = now + 1000 / (SEASON_CONFIG.leavesPerSecond * autumn);
      if (rig.viewHeight <= RENDER_CONFIG.lodViewHeight) {
        const r = rig.viewHeight * 0.6;
        this.effects.leaves(rig.x + (Math.random() - 0.5) * r, rig.z + (Math.random() - 0.5) * r);
      }
    }

    // Sonne und Schattenbereich folgen dem Bildausschnitt
    this.sun.target.position.set(rig.x, 0, rig.z);
    this.sun.position.copy(this.sunDir).multiplyScalar(SUN_DISTANCE).add(this.sun.target.position);
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const extent = Math.min(
      RENDER_CONFIG.shadowMaxExtent,
      rig.viewHeight * Math.max(aspect, 1.8) * 0.6,
    );
    const sc = this.sun.shadow.camera;
    if (sc.right !== extent) {
      sc.left = sc.bottom = -extent;
      sc.right = sc.top = extent;
      sc.updateProjectionMatrix();
    }

    // Leichter Dunst, der mit dem Zoom mitwächst
    this.fog.near = CAMERA_CONFIG.distance + rig.viewHeight * 0.4;
    this.fog.far = CAMERA_CONFIG.distance + rig.viewHeight * 2.6;

    if (this.visibility && this.nature && this.buildings) {
      this.visibility.update(rig.camera);
      const changed = this.visibility.version !== this.appliedVersion;
      this.appliedVersion = this.visibility.version;
      this.nature.applyVisible(this.visibility.visible, this.visibility.count, changed);
      this.buildings.apply(this.visibility.visible, this.visibility.count, changed);
      this.ports?.apply(this.visibility.visible, this.visibility.count, changed);
      if (this.belts && this.sim) {
        this.belts.apply(this.visibility.visible, this.visibility.count, changed);
        this.updateItems(this.sim, alpha);
        this.buildings.updatePop(this.sim, now);
        this.buildings.setNightGlow(this.atmosphere.glow);
        this.landmark.update(this.sim, this.effects);
        this.effects.update(now);
        this.life.update(
          now,
          this.viewRect,
          rig.viewHeight,
          1 - this.atmosphere.glow,
          this.atmosphere.rain,
          this.preset.details,
        );
        this.village.festival = festivalAt(
          this.sim.tick,
          this.dayNight && this.photoTime === null,
          this.village.housesPlaced.length,
          this.sim.stats.totalProduced[ITEM_ID.cake],
        );
        this.animals.update(
          this.sim,
          now,
          this.viewRect,
          rig.viewHeight <= RENDER_CONFIG.lodViewHeight,
          1 - this.atmosphere.glow,
          this.atmosphere.rain,
          this.village.housesPlaced,
          rig.camera,
          rig.x,
          rig.z,
          rig.viewHeight,
        );
        this.village.update(
          this.sim,
          now,
          this.viewRect,
          rig.viewHeight <= RENDER_CONFIG.lodViewHeight,
          1 - this.atmosphere.glow,
        );
        this.animations.update(
          this.sim,
          now,
          this.viewRect,
          rig.viewHeight <= RENDER_CONFIG.lodViewHeight,
        );
        this.gardens.update(
          this.sim,
          now,
          this.viewRect,
          rig.viewHeight <= RENDER_CONFIG.lodViewHeight,
          1 - this.atmosphere.glow,
          this.effects,
        );
        this.overgrowth.update(
          this.sim,
          now,
          this.viewRect,
          rig.viewHeight <= RENDER_CONFIG.lodViewHeight,
        );
        this.status.update(this.sim, now);
        this.powerView.update(this.sim, now, this.showPower && !this.photoMode);
        this.bottleneckView.update(this.sim, now, this.showBottlenecks && !this.photoMode);
        // Fotomodus: nur die Welt, keine Hilfsanzeigen
        this.status.mesh.visible = !this.photoMode;
        this.preview.group.visible = !this.photoMode;
        if (this.ports) this.ports.group.visible = !this.photoMode;
      }
      this.nature.setDetailVisible(
        this.preset.details && rig.viewHeight < RENDER_CONFIG.detailMaxViewHeight,
      );
      const far = rig.viewHeight > RENDER_CONFIG.lodViewHeight;
      this.nature.setLowDetail(far);
      this.sun.castShadow = !far && this.preset.shadows;
    }

    if (this.preset.bloom) {
      const composer = this.ensureComposer();
      // nachts etwas mehr Leuchten
      this.bloom!.strength = 0.22 + 0.1 * this.atmosphere.glow;
      composer.render();
    } else {
      this.renderer.render(this.scene, rig.camera);
    }
  }

  /** Items auf Bändern im sichtbaren Ausschnitt (weit herausgezoomt ausgeblendet). */
  /** Glockenschläge des Uhrturms seit dem letzten Abholen (für den Ton). */
  takeChime(): number {
    return this.landmark.takeChime();
  }

  /** Bauhilfe: Anschlüsse aller Gebäude kräftig zeigen, solange gebaut wird. */
  setPortHighlight(on: boolean): void {
    this.ports?.setHighlight(on);
  }

  /** Zeigt die Laufrichtung aller sichtbaren Bänder deutlich (während Bänder gebaut werden). */
  setBeltDirections(on: boolean): void {
    if (this.belts) this.belts.showDirections = on;
  }

  private updateItems(sim: Simulation, alpha: number): void {
    const rig = this.rig;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < 4; k++) {
      if (!rig.groundAt(k & 1 ? 1 : -1, k & 2 ? 1 : -1, corner)) continue;
      minX = Math.min(minX, corner.x);
      maxX = Math.max(maxX, corner.x);
      minY = Math.min(minY, corner.z);
      maxY = Math.max(maxY, corner.z);
    }
    const show = rig.viewHeight <= RENDER_CONFIG.lodViewHeight;
    this.viewRect.minX = minX - 2;
    this.viewRect.minY = minY - 2;
    this.viewRect.maxX = maxX + 2;
    this.viewRect.maxY = maxY + 2;
    this.belts?.updateItems(sim, alpha, minX - 2, minY - 2, maxX + 2, maxY + 2, show);
  }

  private disposeWorld(): void {
    for (const part of [this.terrain, this.nature, this.buildings, this.belts, this.ports]) {
      if (!part) continue;
      this.scene.remove(part.group);
      part.dispose();
    }
    this.terrain = null;
    this.nature = null;
    this.buildings = null;
    this.belts = null;
    this.ports = null;
    this.visibility = null;
    this.sim = null;
  }
}
