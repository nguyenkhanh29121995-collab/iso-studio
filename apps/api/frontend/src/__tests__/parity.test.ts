import { describe, expect, it } from 'vitest';
import manifest from '../runtime/parity-manifest.json';
import workspaceRuntime from '../runtime/workspaceRuntime.js?raw';

describe('React migration parity manifest', () => {
  it('carries the complete workspace surface', () => {
    expect(manifest.namedFunctions.length).toBeGreaterThanOrEqual(573);
    expect(manifest.themes.length).toBe(18);
    expect(manifest.staticIds.length).toBeGreaterThanOrEqual(84);
    expect(manifest.apiPaths.length).toBeGreaterThanOrEqual(62);
    for (const name of ['send', 'renderResponse', 'renderFlowTab', 'renderAIPanel', 'renderToolsBody', 'renderDocsOut', 'openKnowledgeHome', 'renderRunnerConfigTab', 'flowMovePaint']) {
      expect(manifest.namedFunctions).toContain(name);
    }
  });

  it('keeps compact left-sidebar widths open below 180px', () => {
    expect(workspaceRuntime).toContain('closeAtEnd=rawWidth<=58');
    expect(workspaceRuntime).toContain('if(rawWidth>58) state.ui.sidebarWidth=Math.max(59');
    expect(workspaceRuntime).not.toContain('closeAtEnd=rawWidth<180');
  });

  it('isolates modal size and repairs structured-editor Backspace', () => {
    expect(workspaceRuntime).toContain('const MODAL_SIZE_BY_FEATURE={}');
    expect(workspaceRuntime).toContain("caret&&caret.offset===0&&caret.index>0");
    expect(workspaceRuntime).toContain('const TRASH_ICON=');
  });

  it('provides the request-tab overflow dropdown', () => {
    expect(workspaceRuntime).toContain('function renderTabOverflow()');
    expect(workspaceRuntime).toContain("data-tab-overflow");
  });

  it('routes saved and preview workflow edges through the zigzag router', () => {
    expect(workspaceRuntime).toContain('Q${b.x},${b.y}');
    expect(workspaceRuntime).toContain("el.setAttribute('d',flowOrthogonalPath");
    expect(workspaceRuntime).not.toContain('C${x1+60}');
  });
});
