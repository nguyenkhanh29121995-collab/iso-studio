import { useEffect, useState } from 'react';

/* Monaco must follow the SURFACE the app actually paints, not only the theme name.
   workspace.css forces `.monaco-editor{background:var(--input)}`, so a light surface with the
   'vs-dark' Monaco theme (e.g. Chibi Studio) got pale pastel tokens on white plus vs-dark's
   near-black current-line border. Known light themes short-circuit; anything else is decided by
   the luminance of the resolved --input colour. */
const LIGHT_APP_THEMES = new Set(['light', 'paper', 'solarized-light', 'ghlight', 'chibi', 'apple']);

function surfaceIsLight(): boolean {
  try {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;color:var(--input)';
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number) ?? [];
    probe.remove();
    if (rgb.length < 3) return false;
    const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
  } catch {
    return false;
  }
}

export function monacoThemeFor(appTheme: string): 'light' | 'vs-dark' {
  return LIGHT_APP_THEMES.has(appTheme) || surfaceIsLight() ? 'light' : 'vs-dark';
}

/** Monaco theme that tracks live theme switches (data-theme) and late theme stylesheets. */
export function useMonacoTheme(): 'light' | 'vs-dark' {
  const read = () => monacoThemeFor(document.documentElement.dataset.theme || 'dark');
  const [theme, setTheme] = useState<'light' | 'vs-dark'>(read);
  useEffect(() => {
    let frame = 0;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setTheme(read())); };
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    update();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return theme;
}
