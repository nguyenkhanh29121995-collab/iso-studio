/* The separate React Flow overlay ("◈ Flow Studio") is retired.
   It duplicated the flow canvas with fewer features (no running, debugging, blocks or step settings) and its
   Save rewrote the graph keeping only id/x/y/edges, silently dropping step settings. "Flow Studio" is now a
   full-screen mode of the real canvas (workspaceRuntime.js → flowStudioSet, the "⤢ Studio" button).
   The component stays as a no-op so existing lazy imports keep working. */
export function WorkflowStudio() {
  return null;
}
