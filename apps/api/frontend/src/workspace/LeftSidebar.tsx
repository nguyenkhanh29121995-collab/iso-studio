import { memo } from "react";
import { Boxes, BrainCircuit, Clock3, GitBranch, Settings2, SlidersHorizontal } from "lucide-react";

export const LeftSidebar = memo(function LeftSidebar() {
  return <>
<aside className={"sidebar"} id={"leftSidebar"}><nav className={"left-rail"} aria-label={"Workspace"}><div className="rail-cap">W</div><button type={"button"} data-left-panel={"collections"} data-rail-item={"collections"} title={"Collections"}><Boxes/></button><button type={"button"} data-left-panel={"environments"} data-rail-item={"environments"} title={"Environments"}><SlidersHorizontal/></button><button type={"button"} data-left-panel={"history"} data-rail-item={"history"} title={"History"}><Clock3/></button><button type={"button"} data-left-panel={"flows"} data-rail-item={"flows"} title={"Flows"}><GitBranch/></button><button type={"button"} data-left-panel={"knowledge"} data-rail-item={"knowledge"} title={"Knowledge"}><BrainCircuit/></button><span className={"rail-spacer"}></span><button type={"button"} id={"openWorkspaceSettings"} title={"Workspace settings"}><Settings2/></button></nav><div className={"side-body"} id={"sideBody"}></div></aside><div className={"side-splitter"} id={"sideSplitter"} title={"Drag to resize · double-click to reset"}></div>
  </>;
});
