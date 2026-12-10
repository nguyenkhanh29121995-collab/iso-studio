# V87 — flow variable tooltip, live environment in flow blocks

## Bugs fixed

1. **Typing in a flow block's quick-edit field overwrote the environment variable.** This affected the URL, param values and header values.
   - The quick-edit fields reused the environment editor's `data-inline-env` hook. That hook carries `input` / `change` / `blur` handlers which call `setEnvValue()`.
   - Editing the URL `{{los-master}}api/1.0/...` therefore wrote the whole URL into `los-master` of the active environment.
   - That is why the tooltip showed the URL repeated as the "value". The variable's real value had been replaced.
2. **The tooltip showed the wrong value and a stale environment.**
   - It displayed the whole field resolved, not the variable's value.
   - It was computed once at render time, so it never followed an environment switch.
   - It ignored the block's own environment override.
3. **Flow blocks did not follow the workspace environment switch.** A block on "Use workspace env" kept showing the old state until the canvas was re-rendered.

## What changed

The change is in `frontend/src/runtime/workspaceRuntime.js` and the same code in `postman-clone.html`.

- **New read-only hook.** Quick-edit fields and variable rows use a new hook, `data-flow-var`. It only shows a tooltip and never writes to an environment.
- **Tooltip content, resolved at hover time.**
  - It lists every `{{variable}}` in the field with its value, with nested variables resolved.
  - It resolves against the block's environment: the override if one is set and still exists, otherwise the current workspace environment. This is the same rule the flow runner uses.
  - The footer says which: `From UAT · workspace environment` or `From SIT · this block's environment`. Undefined variables show as "unresolved".
- **Where the tooltip appears.**
  - The Variables list on each card.
  - The Input tab.
  - The quick-edit URL, param and header value fields.
- **"Use workspace env" option.** It now reads e.g. `UAT (workspace)`.
  - `syncEnvSel()` updates it in place on every environment switch, so the canvas is not re-rendered and an open quick-edit popup stays open.

## Verified

Tested headless against the running backend, in the classic page with jQuery served locally:

- Hover shows the UAT value; switching the workspace to SIT updates the option label to `SIT (workspace)` and the tooltip to the SIT value.
- A block override to UAT shows the UAT value with "this block's environment".
- Typing in the quick-edit URL leaves the environment variables unchanged.

## Action for existing data

Before this fix, editing a flow block could have overwritten environment variables. Check `los-master`, and any variable used in a flow URL, param or header you edited, in the environment that was active at the time.
