/** What the editor's actions need from the 3D view, as an interface. render/SceneRenderer.ts implements it, and
 *  the canvas (ui/CanvasView.tsx) puts the live renderer in `env.renderer` (state/actions.ts). state/ never
 *  imports render/: a test can hand it a stand-in, and the view can change without touching the actions. */
import type { DiagramNode, Id, Rect, Vec2 } from '../core/types';

export interface Inset { left: number; top: number; right: number; bottom: number }
/** where the camera looks from: centre, zoom, and in 3D its turn (az) and tilt (el) */
export interface Camera { x: number; y: number; zoom: number; az: number; el: number }

export interface Renderer {
  /** the element the view draws in (its size and colours are the canvas's) */
  readonly host: HTMLElement;
  /** the camera now; `goal` is where it is gliding to */
  readonly view: { x: number; y: number; zoom: number; goal: null | { x: number; y: number; zoom?: number } };
  /** stop drawing while nothing on screen can change (admin panel open, frame hidden) */
  setPaused(paused: boolean): void;
  fitTo(r: Rect | null, animate?: boolean, pad?: number, insets?: Inset | Inset[]): void;
  setZoom(z: number): void;
  /** turn the 3D view a quarter to the left (-1) or right (1) */
  orbit(dir: 1 | -1): void;
  focus(p: Vec2): void;
  flyTo(c: Camera): void;
  captureCamera(): Camera;
  /** the page point under a screen point, or null when the pointer is off the page */
  screenToPlane(cx: number, cy: number, elevation?: number): Vec2 | null;
  /** the drawn route of a connector, in page points */
  routeOf(id: Id): Vec2[] | undefined;
  exportPng(o: { scale: number; transparent: boolean; fit: boolean; background: string; bounds?: Rect | null }): Promise<{ blob: Blob; width: number; height: number }>;
  /** paints the simulation's call and status tags as they are on screen, for a recorded video frame
   *  (loaded on first use: only a recording needs it) */
  simCaptionPainter(): Promise<(ctx: CanvasRenderingContext2D, scale: number) => void>;
  /** the shapes drawn inside a page rectangle */
  queryNodes(r: Rect): DiagramNode[];
  /** record the 3D view for `durationMs` as a video; `onTick` moves the animation to each frame's time */
  recordSimulation(durationMs: number, onTick: (at: number) => void, onProgress?: (p: number) => void,
    onPaint?: (ctx: CanvasRenderingContext2D, at: number, width: number, height: number) => void): Promise<Blob>;
}
