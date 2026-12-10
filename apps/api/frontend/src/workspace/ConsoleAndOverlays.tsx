import { memo } from "react";

export const ConsoleAndOverlays = memo(function ConsoleAndOverlays() {
  return <>
<input type={"file"} id={"colFile"} accept={".json,.wsdl,.xml"} hidden={true} /><input type={"file"} id={"flowImportFile"} accept={".json"} hidden={true} /><footer className={"footbar"} id={"footbar"}><div className={"foot-drag"} id={"footDrag"}></div><div className={"foot-tabs"}><button data-foot={"console"} className={"active"}>{"Console"}<span className={"cnt"} id={"consoleCount"}></span></button><button data-foot={"monitors"}>{"Monitor log"}<span className={"cnt"} id={"monitorCount"}></span></button><span className={"grow"}></span><label className={"foot-filter"}><input type={"checkbox"} id={"consoleAuto"} defaultChecked={true} />{" Follow"}</label><button className={"iconbtn"} id={"footClear"} title={"Clear"}>{"⌫"}</button><button className={"iconbtn"} id={"footToggle"} title={"Show or hide"}>{"▲"}</button></div><div className={"foot-body"} id={"footBody"}></div></footer><div className={"overlay"} id={"overlay"}><div className={"modal"} id={"modal"}></div></div><div className={"toast"} id={"toast"}></div>
  </>;
});
