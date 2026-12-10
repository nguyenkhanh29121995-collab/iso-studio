/* V95: Monaco is served from this app (frontend-dist/monaco/vs, copied by build/aewPublicAssets.mjs)
   whenever the installed monaco-editor package ships its AMD build, so Code laboratory and the
   Engineering Center editors work offline. When it does not, @monaco-editor/react keeps using its
   CDN default and ui-fixes.js still falls back to the offline viewer if that fails. */
declare const __AEW_MONACO_LOCAL__: boolean | undefined;

type MonacoLoader = { config: (options: { paths?: { vs?: string } }) => void };
let configured = false;

export function configureMonacoLoader(loader: MonacoLoader | undefined) {
  if (configured || !loader) return;
  configured = true;
  const local = typeof __AEW_MONACO_LOCAL__ !== 'undefined' && __AEW_MONACO_LOCAL__;
  if (local) loader.config({ paths: { vs: '/monaco/vs' } });
}
