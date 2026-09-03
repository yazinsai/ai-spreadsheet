# Grid Cell Interactions

## Goal

Restore expected spreadsheet behavior in `components/Grid.tsx`:

1. `Cmd+C` / `Ctrl+C` copies the selected cell's exact displayed value.
2. Cells whose complete value is an `http://` or `https://` URL render as links and open in a new tab.
3. Non-AI cells can enter edit mode and persist changes; AI-result cells remain read-only.

## Root Cause

- The installed `react-data-grid@7.0.0-beta.57` runtime considers a cell editable only when the column has a `renderEditCell` function. The current code only sets `editable`, so the grid never enters edit mode.
- This version delegates clipboard serialization to `onCellCopy`. No callback is currently supplied, so `Cmd+C` emits no copied text.
- The custom `Cell` renderer always renders its value inside a plain `<span>`, so URL values cannot be opened.

## Implementation Plan

### 1. Add a real text editor

- Add a small controlled text editor using `RenderEditCellProps<GridRow>`.
- Wire it to every non-AI column through `renderEditCell`.
- Update the temporary grid row through `onRowChange` while typing.
- Commit on blur or Enter and cancel on Escape, preserving normal `react-data-grid` keyboard navigation.
- Keep AI columns read-only by omitting their editor and retaining the current AI formula/header workflow.

### 2. Implement selected-cell copying

- Add `onCellCopy` to `DataGrid`.
- Read the selected row and column supplied by the grid event.
- Serialize nullish values as an empty string and all other values with `String(value)`.
- Call `event.clipboardData.setData('text/plain', value)` and `event.preventDefault()` so both macOS `Cmd+C` and Windows/Linux `Ctrl+C` copy exactly one selected cell.

### 3. Render safe clickable URLs

- Treat only complete, parseable `http:` and `https:` cell values as links; ordinary text containing a URL remains editable text.
- Render valid URL values as `<a target="_blank" rel="noopener noreferrer">`.
- Stop the anchor click from triggering edit mode while allowing the grid cell to remain selectable around it.
- Keep the current truncation and delayed full-value popover behavior.

### 4. Add focused regression coverage

- Add a lightweight Vitest/jsdom test setup and `npm test` script because the repository currently has no test runner.
- Cover URL classification, link rendering/target safety, exact clipboard serialization, editor commit on Enter/blur, editor cancellation on Escape, and AI-column non-editability.
- Keep the interaction helpers/components small enough to test without mounting the entire 10k-row grid.

### 5. Verify

- Run the focused tests.
- Run `npm run lint`.
- Run `npm run build`.
- Browser-check the exact reported flow: select a cell and press `Cmd+C`, open a URL cell, edit a normal cell via double-click/Enter, reload to confirm persistence, and confirm AI cells still cannot be directly edited.

## Files Expected to Change

- `components/Grid.tsx`
- `components/Grid.test.tsx`
- `package.json`
- `package-lock.json`
- `.claude/tasks/grid-cell-interactions.md` (append implementation notes as work completes)

## Scope Decisions

- Link activation is limited to full-cell `http(s)` URLs. Auto-linking arbitrary substrings would conflict with editing and requires richer text parsing.
- Links open in a new tab so spreadsheet state is not lost.
- Copy is single-cell only; range copy/paste is outside this request.

## Implementation Notes

- Added `react-data-grid`'s built-in `textEditor` renderer to non-AI columns. This matches the installed beta's actual editability check and preserves its Enter, Escape, blur, and focus behavior.
- Added `onCellCopy` serialization using the event clipboard payload. Browser verification confirmed macOS `Meta+C` copied the selected value exactly.
- Added full-cell `http:`/`https:` URL detection and safe new-tab anchors without changing non-link rendering or AI status indicators.
- Added Vitest, jsdom, Testing Library, and fake IndexedDB test infrastructure. Six component tests cover copy, safe links, Enter commit, blur commit, Escape cancellation, and read-only AI cells.
- Verification completed:
  - `npm test`: 6 passing
  - `npm run lint`: 0 errors; one pre-existing unused-variable warning in `lib/store.ts:212`
  - `npm run build`: successful
  - Browser: editing, `Cmd+C`, link attributes, and opening the link in a new tab all passed
