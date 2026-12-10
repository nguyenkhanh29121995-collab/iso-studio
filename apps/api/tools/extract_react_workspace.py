from pathlib import Path
import sys,difflib
# V95: workspaceRuntime.js is the SOURCE OF TRUTH. postman-clone.html (the /classic UI) is frozen.
# This tool used to overwrite frontend/src/runtime/workspaceRuntime.js from postman-clone.html on
# every `npm run extract`; by V94 the two had diverged (~860 runtime-only lines: V89 tab isolation,
# V93 menu anchoring, V94 cURL/pm.sendRequest …), so running it silently reverted shipped fixes.
# Default now: write the classic extraction next to the runtime and print how far they diverge.
# Overwriting requires --overwrite-runtime AND --i-know-this-reverts-runtime-only-fixes.
from html.parser import HTMLParser
import json,re,hashlib
root=Path(__file__).resolve().parents[1]
html=(root/'postman-clone.html').read_text()
body_marker='\n<body>'
start=html.index(body_marker)+len(body_marker)
stop=html.index('\n<script>\n$(function(){',start)
head=html[:html.index(body_marker)]
styles='\n'.join(re.findall(r'<style[^>]*>([\s\S]*?)</style>',head))
# React owns the visual shell and its Studio design system. Keep the
# hand-maintained component/CSS files intact when the legacy feature engine is
# refreshed; overwriting them here would remove the modern integrations.
markup=html[start:stop]
class JSX(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.result=[]
 def handle_starttag(self,tag,attrs):
  tokens=[];names={'class':'className','for':'htmlFor','tabindex':'tabIndex','spellcheck':'spellCheck','autocomplete':'autoComplete','autocorrect':'autoCorrect','autocapitalize':'autoCapitalize','checked':'defaultChecked','readonly':'readOnly','colspan':'colSpan','rowspan':'rowSpan'}
  for name,val in attrs:
   name=names.get(name,name)
   if name=='style': val={re.sub(r'-([a-z])',lambda m:m[1].upper(),k.strip()):v.strip() for decl in val.split(';') if ':' in decl for k,v in [decl.split(':',1)]}
   elif name=='tabIndex':val=int(val)
   elif name in ('defaultChecked','hidden','disabled','multiple','readOnly') or val is None:val=True
   elif name in ('spellCheck','aria-hidden','aria-expanded'):val=val=='true'
   tokens.append(name+'={'+json.dumps(val,ensure_ascii=False)+'}')
  void=tag in ('input','br','hr','img','meta','link')
  self.result.append('<'+tag+(' '+' '.join(tokens) if tokens else '')+(' />' if void else '>'))
 def handle_endtag(self,tag):
  if tag not in ('input','br','hr','img','meta','link'):self.result.append('</'+tag+'>')
 def handle_data(self,data):
  if data.strip():self.result.append('{'+json.dumps(data,ensure_ascii=False)+'}')
 def handle_comment(self,data):pass
bounds={
'TopBar':(0,markup.index('<div class="body">')),
'LeftSidebar':(markup.index('  <aside class="sidebar"'),markup.index('  <main class="main">')),
'RequestWorkspace':(markup.index('  <main class="main">'),markup.index('   <div class="right-splitter"')),
'InspectorPanels':(markup.index('   <div class="right-splitter"'),markup.index('\n</div>\n\n<input type="file"')),
'ConsoleAndOverlays':(markup.index('<input type="file"'),len(markup)),
}
# JSX and bounds remain available for migration/parity analysis. Shell
# components are intentionally not regenerated; stable IDs are verified by
# the React and backend suites.
script=html[stop+len('\n<script>\n$(function(){'):html.rindex('</script>')]
script=script[script.index('"use strict";')+len('"use strict";'):script.rfind('});')]
script=re.sub(r'^(document|window)\.addEventListener\(',r'lifecycle.listen(\1,',script,flags=re.M)
pre='''// Feature engine extracted from the complete workspace. React owns the shell and lifecycle.\nimport jquery from 'jquery';\nimport { createRuntimeLifecycle } from './lifecycle';\n\nlet activeRuntime = null;\nexport function mountWorkspaceRuntime(views) {\n  if (activeRuntime) throw new Error('Workspace runtime already mounted');\n  const lifecycle = createRuntimeLifecycle(jquery);\n  const $ = jquery;\n  window.$ = window.jQuery = $;\n  const {setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame,\n    cancelAnimationFrame, MutationObserver, ResizeObserver} = lifecycle;\n  activeRuntime = lifecycle;\n  try {\n'''
post='''\n  return {\n    dispose() { if (activeRuntime === lifecycle) { views.clear(); lifecycle.dispose(); delete window.$; delete window.jQuery; activeRuntime = null; } },\n    snapshot() { return {theme: document.documentElement.dataset.theme, environment: state.env,\n      tabs: state.tabs.map(t=>({id:t.id,kind:t.kind||'request',savedId:t.savedId})),\n      active:state.active, collections:state.collections.length}; },\n  };\n  } catch (error) { views.clear(); lifecycle.dispose(); activeRuntime = null; throw error; }\n}\n'''
extracted=pre+script+post
runtime_path=root/'frontend/src/runtime/workspaceRuntime.js'
overwrite='--overwrite-runtime' in sys.argv
if overwrite and '--i-know-this-reverts-runtime-only-fixes' not in sys.argv:
    print('Refusing to overwrite workspaceRuntime.js: it is the source of truth since V95.')
    print('Add --i-know-this-reverts-runtime-only-fixes if you really mean it.'); sys.exit(2)
current=runtime_path.read_text() if runtime_path.exists() else ''
diff=[l for l in difflib.unified_diff(extracted.splitlines(),current.splitlines(),lineterm='',n=0)
      if l[:1] in '+-' and not l.startswith(('+++','---'))]
only_runtime=sum(1 for l in diff if l.startswith('+')); only_classic=sum(1 for l in diff if l.startswith('-'))
print(f'Divergence: {only_runtime} lines only in workspaceRuntime.js, {only_classic} only in postman-clone.html')
if not overwrite:
    out=root/'frontend/src/runtime/.classic-extract.js'
    out.write_text(extracted)
    print(f'Wrote {out.relative_to(root)} for comparison; workspaceRuntime.js left untouched.')
    sys.exit(0)
runtime_path.write_text(extracted)
manifest={'baseline':'postman-clone.html','sha256':hashlib.sha256(html.encode()).hexdigest(),'namedFunctions':sorted(set(re.findall(r'\bfunction\s+(\w+)\s*\(',script))),'apiPaths':sorted(set(re.findall(r'[\"\'](/api/[^\"\'\s`?]+)',script))),'staticIds':sorted(set(re.findall(r'id="([^"]+)"',markup))),'themes':re.findall(r"id:'([^']+)'",html[html.index('const THEMES='):html.index('function renderThemeMenu')])}
(root/'frontend/src/runtime/parity-manifest.json').write_text(json.dumps(manifest,indent=2))
print(f"Extracted {len(script)} chars; {len(manifest['namedFunctions'])} functions; {len(manifest['staticIds'])} controls; {len(manifest['apiPaths'])} API paths")
