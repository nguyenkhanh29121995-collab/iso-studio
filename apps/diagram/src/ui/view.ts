/** The live 3D view, for the components drawn over it (rulers, minimap, overlays, the sim tags). The view is
 *  presentation like them, so they use it directly; the editor's actions (state/) only see the narrow
 *  Renderer port in state/ports.ts. CanvasView sets both when it makes the view and clears both when it goes. */
import type { SceneRenderer } from '../render/SceneRenderer';

export const view: { renderer: SceneRenderer | null } = { renderer: null };
