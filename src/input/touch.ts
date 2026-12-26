import type { CameraRig } from '../render/camera-rig';
import type { ToolController } from './tools';

/** Ab so vielen Pixeln gilt ein Finger als „zieht“ statt „tippt“. */
const MOVE_PX = 10;
/** So lange halten, dann wird fortlaufend von Hand abgebaut. */
const HOLD_MS = 350;

type Gesture =
  | 'none'
  /** Ein Finger liegt, noch unklar ob Tippen oder Ziehen. */
  | 'pending'
  /** Ein Finger verschiebt die Karte. */
  | 'pan'
  /** Ein Finger bedient das Werkzeug (Band ziehen, Rahmen, Halten zum Abbauen). */
  | 'tool'
  /** Zwei Finger: verschieben und zoomen. */
  | 'pinch';

/**
 * Touch-Steuerung: Tippen baut oder wählt aus, ein Finger zieht die Karte (bei Bändern, Abriss und
 * Blaupause das Werkzeug), zwei Finger verschieben und zoomen, Halten baut von Hand ab.
 */
export class TouchController {
  private readonly points = new Map<number, { x: number; y: number }>();
  private gesture: Gesture = 'none';
  private startX = 0;
  private startY = 0;
  private distance = 0;
  private holdTimer = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rig: CameraRig,
    private readonly tools: ToolController,
    onFirstTouch: () => void,
  ) {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      onFirstTouch();
      this.down(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (this.points.has(e.pointerId)) this.move(e);
    });
    for (const type of ['pointerup', 'pointercancel'] as const)
      window.addEventListener(type, (e) => {
        if (this.points.has(e.pointerId)) this.up(e, type === 'pointercancel');
      });
  }

  private down(e: PointerEvent): void {
    this.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(this.holdTimer);
    if (this.points.size === 1) {
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.tools.pointAt(e.clientX, e.clientY);
      if (this.tools.dragsWithPointer) {
        this.gesture = 'tool';
        this.tools.press();
      } else {
        this.gesture = 'pending';
        this.holdTimer = window.setTimeout(() => {
          if (this.gesture !== 'pending' || !this.tools.canHarvestHere()) return;
          this.gesture = 'tool';
          this.tools.press();
        }, HOLD_MS);
      }
    } else if (this.points.size === 2) {
      // Zweiter Finger: angefangenes Ziehen verwerfen, nichts bauen
      if (this.gesture === 'tool') this.tools.abort();
      this.startPinch();
    }
  }

  private move(e: PointerEvent): void {
    const p = this.points.get(e.pointerId)!;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.gesture === 'tool') {
      this.tools.pointAt(p.x, p.y);
    } else if (this.gesture === 'pending') {
      if (Math.hypot(p.x - this.startX, p.y - this.startY) < MOVE_PX) return;
      clearTimeout(this.holdTimer);
      this.gesture = 'pan';
      const [x, y] = this.ndc(this.startX, this.startY);
      this.rig.dragStart(x, y);
      this.pan(p.x, p.y);
    } else if (this.gesture === 'pan') {
      this.pan(p.x, p.y);
    } else if (this.gesture === 'pinch') {
      const [cx, cy, d] = this.middle();
      const [x, y] = this.ndc(cx, cy);
      if (d > 0 && this.distance > 0) this.rig.zoomAt(this.distance / d, x, y);
      this.distance = d;
      this.rig.dragMove(x, y);
    }
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    this.points.delete(e.pointerId);
    clearTimeout(this.holdTimer);
    if (this.gesture === 'pinch') {
      // Der übrige Finger schiebt weiter, baut aber nichts
      this.rig.dragEnd();
      const rest = [...this.points.values()][0];
      if (!rest) this.gesture = 'none';
      else if (this.points.size === 1) {
        this.gesture = 'pan';
        const [x, y] = this.ndc(rest.x, rest.y);
        this.rig.dragStart(x, y);
      }
      return;
    }
    if (this.points.size > 0) return;
    const g = this.gesture;
    this.gesture = 'none';
    if (g === 'pan') this.rig.dragEnd();
    else if (cancelled) this.tools.abort();
    else if (g === 'tool') this.tools.release();
    else if (g === 'pending') {
      this.tools.press();
      this.tools.release();
    }
  }

  private startPinch(): void {
    this.rig.dragEnd();
    this.gesture = 'pinch';
    const [cx, cy, d] = this.middle();
    this.distance = d;
    const [x, y] = this.ndc(cx, cy);
    this.rig.dragStart(x, y);
  }

  private pan(px: number, py: number): void {
    const [x, y] = this.ndc(px, py);
    this.rig.dragMove(x, y);
  }

  /** Mitte und Abstand der ersten beiden Finger. */
  private middle(): [number, number, number] {
    const [a, b] = [...this.points.values()];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)];
  }

  private ndc(px: number, py: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1];
  }
}
