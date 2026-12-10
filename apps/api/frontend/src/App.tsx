import { useLayoutEffect, useState } from 'react';
import { TopBar } from './workspace/TopBar';
import { LeftSidebar } from './workspace/LeftSidebar';
import { RequestWorkspace } from './workspace/RequestWorkspace';
import { InspectorPanels } from './workspace/InspectorPanels';
import { ConsoleAndOverlays } from './workspace/ConsoleAndOverlays';
import { StudioEnhancements } from './studio/StudioEnhancements';
import { createViewRegistry } from './runtime/viewRegistry';

/**
 * The workspace runtime is ~960 KB of jQuery-era logic. Importing it statically put it in
 * the entry chunk, so nothing could paint until all of it had downloaded and parsed.
 * It is now a dynamic import: the shell paints first, then the runtime mounts into it.
 * Helper scripts already attach their observers lazily, so a later mount is safe.
 */
export default function App() {
  const [failure, setFailure] = useState<string | null>(null);
  useLayoutEffect(() => {
    let disposed = false;
    let runtime: { dispose(): void } | null = null;
    import('./runtime/workspaceRuntime')
      .then(({ mountWorkspaceRuntime }) => {
        if (disposed) return;
        const mounted = mountWorkspaceRuntime(createViewRegistry());
        runtime = mounted;
        window.dispatchEvent(new CustomEvent('workspace:react-ready', { detail: mounted.snapshot() }));
      })
      .catch((error) => setFailure(error instanceof Error ? error.message : String(error)));
    return () => { disposed = true; runtime?.dispose(); };
  }, []);
  return <>
    <StudioEnhancements/>
    <TopBar/>
    <div className="body"><LeftSidebar/><RequestWorkspace/><InspectorPanels/></div>
    <ConsoleAndOverlays/>
    {failure && <div className="react-runtime-error" role="alert">Workspace could not start: {failure}</div>}
  </>;
}
