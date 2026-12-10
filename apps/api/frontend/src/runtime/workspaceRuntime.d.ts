import type { createViewRegistry } from './viewRegistry';
export type WorkspaceRuntime={dispose():void;snapshot():{theme?:string;environment:string;tabs:Array<{id:string;kind:string;savedId?:string}>;active:string|null;collections:number}};
export function mountWorkspaceRuntime(views:ReturnType<typeof createViewRegistry>):WorkspaceRuntime;
