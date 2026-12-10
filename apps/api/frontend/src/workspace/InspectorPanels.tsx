import { memo } from 'react';
import { Bot, Braces, ChartNoAxesColumnIncreasing, CircuitBoard, Copy, DatabaseZap, Info, Settings2, SlidersHorizontal, X } from 'lucide-react';
import { MonacoSnippet } from '../studio/MonacoSnippet';

export const InspectorPanels = memo(function InspectorPanels() {
  return <>
    <div className="right-splitter" id="rightSplitter" title="Drag to resize"/>
    <aside className="right-sidebar" id="rightSidebar">
      <nav className="right-rail" aria-label="Tools">
        <div className="rail-orbit" aria-hidden="true"><i/></div>
        <button type="button" data-right-panel="env" title="Environment"><DatabaseZap/></button>
        <button type="button" data-right-panel="code" title="Code snippet"><Braces/></button>
        <button type="button" data-right-panel="details" title="Request details"><Info/></button>
        <button type="button" data-right-panel="tools" title="Workspace tools"><ChartNoAxesColumnIncreasing/></button>
        <button type="button" data-right-panel="console" title="Console"><Settings2/></button>
        <button type="button" id="engineeringCenterButton" title="Engineering Center"><CircuitBoard/></button>
        <span className="rail-spacer"/>
        <button type="button" data-right-panel="ai" title="AI assistant"><Bot/></button>
      </nav>
      <div className="right-content">
        <section className="right-panel" id="envPane"/>
        <section className="right-panel" id="flowPane"/>
        <section className="right-panel" id="detailsPane"/>
        <section className="right-panel" id="toolsPane"/>
        <section className="right-panel ai-panel" id="aiPane"/>
        <section className="right-panel" id="codePane">
          <div className="drawer-head code-drawer-head">
            <div className="code-heading">
              <span className="drawer-kicker">LIVE GENERATOR</span>
              <h3><Braces/> Code laboratory</h3>
              <p>Production-ready snippet synchronized with your request.</p>
            </div>
            <div className="code-toolbar">
              <div className="code-language">
                <SlidersHorizontal/>
                <select className="sel" id="codeLang" aria-label="Snippet language"/>
              </div>
              <button className="iconbtn" id="codeSettings" title="Code settings"><Settings2/></button>
              <button className="iconbtn" id="copyDrawerCurl" title="Copy snippet"><Copy/></button>
              <button className="iconbtn" id="closeCodeDrawer" title="Close"><X/></button>
            </div>
          </div>
          <div className="drawer-body studio-code-body">
            <div className="code-lines legacy-code-source" id="codeView"/>
            <MonacoSnippet/>
          </div>
        </section>
      </div>
    </aside>
  </>;
});
