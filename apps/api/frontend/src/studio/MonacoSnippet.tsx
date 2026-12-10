import type { EditorProps, OnMount } from '@monaco-editor/react';
import { type ComponentType, Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary, lazyWithRetry, markMonacoUnavailable } from '../components/ErrorBoundary';
import { useMonacoTheme } from './editorTheme';
import { configureMonacoLoader } from './monacoLoader';

// The generic is explicit and only `default` is returned: returning the whole module namespace made
// TypeScript infer lazyWithRetry's props as `never` (TS2322).
const Editor = lazyWithRetry<EditorProps>(() => import('@monaco-editor/react').then(mod => {
  configureMonacoLoader(mod.loader);
  return { default: mod.default as ComponentType<EditorProps> };
}));

function languageForSnippet(value: string) {
  if (value.startsWith('python')) return 'python';
  if (value.startsWith('javascript') || value.startsWith('node')) return 'javascript';
  if (value.startsWith('typescript')) return 'typescript';
  if (value.startsWith('java')) return 'java';
  if (value.startsWith('csharp')) return 'csharp';
  if (value.startsWith('php')) return 'php';
  if (value.startsWith('ruby')) return 'ruby';
  if (value.startsWith('go')) return 'go';
  if (value.startsWith('rust')) return 'rust';
  if (value.startsWith('swift')) return 'swift';
  if (value.startsWith('powershell')) return 'powershell';
  return 'shell';
}

export function MonacoSnippet() {
  const [value, setValue] = useState('// Select a request to generate a code snippet.');
  const [snippet, setSnippet] = useState('curl');
  const [active, setActive] = useState(false);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const editorTheme = useMonacoTheme();
  const isTest = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

  useEffect(() => {
    const source = document.getElementById('codeView');
    const select = document.getElementById('codeLang') as HTMLSelectElement | null;
    if (!source) return;
    const sync = () => {
      // The legacy renderer stores one highlighted source line per child div.
      // HTMLElement.textContent concatenates those divs without line breaks,
      // turning a valid multiline snippet into one unreadable line in Monaco.
      const lines = Array.from(source.children).map(line => {
        const text = (line.textContent ?? '').replace(/\u00a0/g, ' ');
        return /^\s*$/.test(text) ? '' : text.replace(/[\t ]+$/g, '');
      });
      // &nbsp; is used only to give an empty legacy line height. Do not pass
      // that invisible character to Monaco, and do not add a synthetic final
      // newline after the last real source line.
      while (lines.length && lines[lines.length - 1] === '') lines.pop();
      setValue(lines.length ? lines.join('\n') : (source.textContent || '// No snippet available.').trimEnd());
      setSnippet(select?.value || 'curl');
    };
    sync();
    const sourceObserver = new MutationObserver(sync);
    sourceObserver.observe(source, { childList: true, subtree: true, characterData: true });
    select?.addEventListener('change', sync);
    return () => {
      sourceObserver.disconnect();
      select?.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    const pane = document.getElementById('codePane');
    if (!pane) return;
    const sync = () => setActive(pane.classList.contains('active'));
    const observer = new MutationObserver(sync);
    observer.observe(pane, { attributes: true, attributeFilter: ['class'] });
    sync();
    return () => observer.disconnect();
  }, []);

  const formatDocument = () => {
    window.setTimeout(() => editorRef.current?.getAction('editor.action.formatDocument')?.run(), 0);
  };

  const handleMount: OnMount = editor => {
    editorRef.current = editor;
    formatDocument();
  };

  useEffect(() => {
    if (active) formatDocument();
  }, [active, value, snippet]);


  if (isTest) return <pre className="monaco-test-fallback" data-testid="monaco-snippet">{value}</pre>;
  if (!active) return <div className="monaco-deferred">Monaco loads when Code Laboratory opens.</div>;
  return <div className="monaco-snippet" data-testid="monaco-snippet">
    <ErrorBoundary name="Code Laboratory editor" mode="silent" onError={() => markMonacoUnavailable('editor-error')} onRetry={Editor.reset}>
    <Suspense fallback={<div className="monaco-loading">Preparing Code Laboratory…</div>}>
      <Editor
        height="100%"
        language={languageForSnippet(snippet)}
        theme={editorTheme}
        value={value}
        onMount={handleMount}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          fontFamily: 'JetBrains Mono, SFMono-Regular, Consolas, monospace',
          fontSize: 13,
          lineHeight: 21,
          lineNumbersMinChars: 3,
          folding: true,
          automaticLayout: true,
          scrollBeyondLastLine: false,
          padding: { top: 14, bottom: 14 },
          renderLineHighlight: 'all',
          overviewRulerBorder: false,
          wordWrap: 'on',
          formatOnPaste: true,
          formatOnType: true,
          autoIndent: 'full',
        }}
      />
    </Suspense>
    </ErrorBoundary>
  </div>;
}
