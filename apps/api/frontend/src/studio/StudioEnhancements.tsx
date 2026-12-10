import { Suspense, useEffect, useState } from 'react';
import { ErrorBoundary, lazyWithRetry } from '../components/ErrorBoundary';

const MetricsStudio = lazyWithRetry<Record<string, never>>(() => import('./MetricsStudio').then(module => ({ default: module.MetricsStudio })));
const WorkflowStudio = lazyWithRetry<Record<string, never>>(() => import('./WorkflowStudio').then(module => ({ default: module.WorkflowStudio })));
const EngineeringCenter = lazyWithRetry<Record<string, never>>(() => import('./EngineeringCenter').then(module => ({ default: module.EngineeringCenter })));

/** Mounted only after the user asks for it: replays the open request the chunk missed. */
function EngineeringCenterOnDemand() {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('engineering:navigate', { detail: {} }));
  }, []);
  return <EngineeringCenter/>;
}

export function StudioEnhancements() {
  const [loadMetrics, setLoadMetrics] = useState(false);
  const [loadWorkflow, setLoadWorkflow] = useState(false);
  // The Engineering Center is a large chunk that most sessions never open, so it is
  // mounted on the first request to open it and then told to open itself.
  const [loadEngineering, setLoadEngineering] = useState(false);

  useEffect(() => {
    const detect = () => {
      if (document.querySelector('[data-tool="metrics"].active')) setLoadMetrics(true);
      if (document.querySelector('.flow-head')) setLoadWorkflow(true);
    };
    const observer = new MutationObserver(detect);
    const activate = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[data-tool="metrics"]')) setLoadMetrics(true);
      if (target?.closest('[data-flow-open], [data-left-panel="flows"]')) setLoadWorkflow(true);
      if (target?.closest('#engineeringCenterButton')) setLoadEngineering(true);
    };
    const navigate = () => setLoadEngineering(true);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', activate, true);
    window.addEventListener('engineering:navigate', navigate);
    detect();
    return () => {
      observer.disconnect();
      document.removeEventListener('click', activate, true);
      window.removeEventListener('engineering:navigate', navigate);
    };
  }, []);

  return <>
    <div className="studio-ambient" aria-hidden="true">
      <i/><i/>
    </div>
    {/* One boundary per feature: a failing chunk must not take the workspace down with it. */}
    {loadMetrics && <ErrorBoundary name="Metrics Studio" onRetry={MetricsStudio.reset}>
      <Suspense fallback={null}><MetricsStudio/></Suspense>
    </ErrorBoundary>}
    {loadWorkflow && <ErrorBoundary name="Workflow Studio" onRetry={WorkflowStudio.reset}>
      <Suspense fallback={null}><WorkflowStudio/></Suspense>
    </ErrorBoundary>}
    {loadEngineering && <ErrorBoundary name="Engineering Center" onRetry={EngineeringCenter.reset}>
      <Suspense fallback={null}><EngineeringCenterOnDemand/></Suspense>
    </ErrorBoundary>}
  </>;
}
