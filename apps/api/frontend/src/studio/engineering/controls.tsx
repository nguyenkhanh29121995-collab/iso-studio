/* Shared Engineering Center form controls that use the app's OWN control markup, so every theme
   styles them exactly like the dropdowns outside (.cselect / .cselect-btn / .cselect-menu / .cselect-opt,
   the markup the runtime's openCSelectMenu produces). */
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { statusTone, type Tone } from "./status.ts";
export { statusTone, type Tone };

export type SelectOption = { value: string; label: string; disabled?: boolean };

export function CSelect({
  value, onChange, options, ariaLabel, placeholder = "Select…", disabled = false, className = "",
}: {
  value: string; onChange: (value: string) => void; options: SelectOption[]; ariaLabel: string;
  placeholder?: string; disabled?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  const toggle = () => {
    if (disabled) return;
    setRect(trigger.current?.getBoundingClientRect() || null);
    setOpen((v) => !v);
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (!trigger.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    const reposition = () => setRect(trigger.current?.getBoundingClientRect() || null);
    document.addEventListener("pointerdown", close);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    // Focus the selected option so arrow keys work immediately (same as the runtime picker).
    requestAnimationFrame(() => {
      const el = menu.current?.querySelector<HTMLButtonElement>(".cselect-opt.selected") || menu.current?.querySelector<HTMLButtonElement>(".cselect-opt");
      el?.focus();
    });
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const opts = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>(".cselect-opt:not(:disabled)") || []);
    const at = opts.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); trigger.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); opts[Math.min(opts.length - 1, at + 1)]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); opts[Math.max(0, at - 1)]?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };
  // Keep the menu inside the viewport (flip above when there is no room below).
  const below = rect ? window.innerHeight - rect.bottom : 0;
  const top = rect ? (below < 200 && rect.top > below ? Math.max(8, rect.top - Math.min(280, rect.top - 8) - 6) : rect.bottom + 6) : 0;
  return (
    <div className={`cselect${open ? " open" : ""}${disabled ? " disabled" : ""} ${className}`.trim()}>
      <button ref={trigger} type="button" className="cselect-btn" aria-label={ariaLabel} aria-haspopup="listbox"
        aria-expanded={open} disabled={disabled} onClick={toggle}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); toggle(); } }}>
        <span className="cselect-label">{selected?.label || placeholder}</span>
        <span className="method-arrow" aria-hidden="true" />
      </button>
      {open && rect && createPortal(
        <div ref={menu} className="cselect-menu open eng-cselect-menu" role="listbox" aria-label={ariaLabel} onKeyDown={onMenuKey}
          style={{ left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8), top, minWidth: Math.max(rect.width, 160) }}>
          {options.map((o) => (
            <button type="button" role="option" key={o.value} aria-selected={o.value === value} disabled={o.disabled}
              className={`cselect-opt${o.value === value ? " selected" : ""}`}
              onClick={() => { onChange(o.value); setOpen(false); trigger.current?.focus(); }}>
              {o.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- status language
   One mapping for every status the Engineering Center shows (traces, runs, snapshots, queue events,
   health issues, HTTP codes, members…): success = green, error = red, attention = amber, in progress =
   blue, everything else neutral. Rows carry data-tone so the whole row is distinguishable at a glance,
   not only the word. Mapping: ./status.ts (unit-tested in tests/js/statusTone.test.mjs). */
export function StatusBadge({ value, tone, label, title }: { value?: unknown; tone?: Tone; label?: string; title?: string }) {
  const t = tone || statusTone(value);
  const text = label ?? (value === 0 ? "ERR" : String(value ?? ""));
  return <span className={`eng-status tone-${t}`} title={title}>{text}</span>;
}
