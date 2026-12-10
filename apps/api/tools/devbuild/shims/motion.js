import { createElement, forwardRef, Fragment } from 'react';
const strip = p => { const o = {}; for (const k in p) if (!/^(initial|animate|exit|transition|variants|whileHover|whileTap|whileFocus|layout|layoutId|drag.*|onAnimation.*)$/.test(k)) o[k] = p[k]; return o; };
export const motion = new Proxy({}, { get: (_, tag) => forwardRef((p, ref) => createElement(tag, Object.assign(strip(p), { ref }))) });
export const AnimatePresence = ({ children }) => createElement(Fragment, null, children);
