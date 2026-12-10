# V57 — AI Tests syntax/value contrast

## Root cause
The AI Tests tokenizer was already producing semantic classes (`tk-kw`, `tk-str`, `tk-num`, `tk-field`, `tk-pm`, etc.), but the Orbit overrides used several near-white colours. That made syntax, fields, API members and values appear almost identical.

## Fix
- Keywords: purple
- `pm` API: cyan
- Functions: light cyan/blue
- Fields/properties: blue
- Variables: neutral white
- Assertions: pink
- Chai chain words: violet
- Test titles / strings: orange
- Numbers: green
- Literal values (`true`, `false`, `null`, etc.): yellow
- Operators: cyan-blue
- Punctuation/comments: muted
- Updated legend to use the same semantic colours

No editor DOM, scrolling, selection, splitter, resize or animation logic was changed.
