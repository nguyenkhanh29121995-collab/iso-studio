import { createElement, useEffect, useRef } from 'react';
// stand-in for @monaco-editor/react: a plain textarea (the app's own offline fallback behaves the same)
export const loader = { config() {}, init() { return Promise.reject(new Event('error')); } };
export default function Editor(p) {
  const ref = useRef(null);
  useEffect(() => { if (p.onMount) { try { p.onMount({ getValue: () => ref.current && ref.current.value, setValue: v => { if (ref.current) ref.current.value = v; }, focus: () => ref.current && ref.current.focus(), onDidChangeModelContent() { return { dispose() {} }; }, updateOptions() {}, layout() {}, getModel: () => null, getDomNode: () => ref.current }, {}); } catch (_) {} } }, []);
  return createElement('textarea', { ref, className: 'monaco-fallback', value: p.value ?? p.defaultValue ?? '', readOnly: p.options && p.options.readOnly, onChange: e => p.onChange && p.onChange(e.target.value), style: { width: '100%', height: p.height || '100%' } });
}
export const DiffEditor = Editor;
