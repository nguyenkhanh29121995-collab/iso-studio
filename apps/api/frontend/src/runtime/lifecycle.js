export function createRuntimeLifecycle($) {
  const timeouts=new Set(), intervals=new Set(), frames=new Set(), listeners=[], observers=new Set(); let disposed=false;
  const snapshotJqueryHandlers=target=>{
    const events=($._data&&$._data(target,'events'))||{};
    const seen=new Set();
    Object.keys(events).forEach(type=>(events[type]||[]).forEach(h=>seen.add([type,h.namespace||'',h.selector||'',h.guid||0].join('|'))));
    return seen;
  };
  const baselineDoc=snapshotJqueryHandlers(document), baselineWin=snapshotJqueryHandlers(window);
  const removeRuntimeJqueryHandlers=(target,baseline)=>{
    const events=($._data&&$._data(target,'events'))||{};
    Object.keys(events).forEach(type=>{
      (events[type]||[]).slice().forEach(h=>{
        const key=[type,h.namespace||'',h.selector||'',h.guid||0].join('|');
        if(baseline.has(key)) return;
        const eventName=h.origType+(h.namespace?'.'+h.namespace:'');
        $(target).off(eventName,h.selector,h.handler);
      });
    });
  };
  const setTimeout=(fn,delay,...args)=>{const id=window.setTimeout((...inner)=>{timeouts.delete(id);if(!disposed)fn(...inner)},delay,...args);timeouts.add(id);return id};
  const clearTimeout=id=>{timeouts.delete(id);window.clearTimeout(id)};
  const setInterval=(fn,delay,...args)=>{const id=window.setInterval((...inner)=>{if(!disposed)fn(...inner)},delay,...args);intervals.add(id);return id};
  const clearInterval=id=>{intervals.delete(id);window.clearInterval(id)};
  const requestAnimationFrame=fn=>{const id=window.requestAnimationFrame(time=>{frames.delete(id);if(!disposed)fn(time)});frames.add(id);return id};
  const cancelAnimationFrame=id=>{frames.delete(id);window.cancelAnimationFrame(id)};
  class MutationObserver extends window.MutationObserver{constructor(fn){super(fn);observers.add(this)}disconnect(){observers.delete(this);super.disconnect()}}
  class ResizeObserver extends window.ResizeObserver{constructor(fn){super(fn);observers.add(this)}disconnect(){observers.delete(this);super.disconnect()}}
  return {setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame,MutationObserver,ResizeObserver,
    listen(target,type,handler,options){target.addEventListener(type,handler,options);listeners.push([target,type,handler,options])},
    dispose(){
      disposed=true;
      timeouts.forEach(window.clearTimeout);intervals.forEach(window.clearInterval);frames.forEach(window.cancelAnimationFrame);
      observers.forEach(o=>o.disconnect());listeners.splice(0).forEach(([t,y,h,o])=>t.removeEventListener(y,h,o));
      removeRuntimeJqueryHandlers(document,baselineDoc);removeRuntimeJqueryHandlers(window,baselineWin);
      $('.cselect-menu,.menu,.new-menu,.var-tip,.sugg,.condition-suggest').remove();
      document.body.classList.remove('col-resizing','row-resizing','flow-dragging');
    }
  };
}
