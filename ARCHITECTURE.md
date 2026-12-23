# Focus Ink architecture

Focus Ink runs inside GNOME Shell 50 and 51 on Wayland. A session owns one monitor and one overlay. The extension either magnifies a live desktop or shows a frozen snapshot. Both modes use the same viewport and stroke renderer.

## Processes and ownership

```mermaid
flowchart TD
    P["Preferences process · GTK 4 and libadwaita"] --> S["GSettings"]
    S --> E["FocusInk · GNOME Shell"]
    K["Global shortcuts"] --> E
    N["Touch navigation pad"] --> E
    E --> V["View · scale and translation"]
    E --> L["Live · clone of Main.uiGroup"]
    E --> F["Frozen · Shell.Screenshot"]
    V --> R["Clipped monitor view and Cairo ink"]
    L --> R
    F --> R
    V --> T["TouchMapping · live only"]
```

| Module | Responsibility |
| --- | --- |
| [extension.js](extension/extension.js) | Registers shortcuts, dispatches commands, owns overlays, handles input, renders strokes and closes sessions. |
| [view.js](extension/view.js) | Maps monitor coordinates to content, clamps panning and anchors zoom. No Shell dependencies. |
| [touch.js](extension/touch.js) | Composes the inverse view transform with each eligible touchscreen’s original calibration. |
| [pad.js](extension/pad.js) | Draws the touch controls, locates their input targets and handles tap, hold and drag gestures. |
| [prefs.js](extension/prefs.js) | Edits settings in a separate process. GDK supplies display connector names. |
| [Settings schema](extension/schemas/org.gnome.shell.extensions.focus-ink.gschema.xml) | Defines shortcut arrays, display selector, navigation pad switch, initial zoom and stroke width. |

Shell imports Clutter, Meta, Shell and St. Preferences imports GTK, GDK and Adwaita. Settings cross the process boundary through GSettings. The extension has no background service or network dependency.

## Session transitions

`enable()` registers five keybindings and watches the display layout, session mode and live monitor preference. Both global shortcuts and the pad route zoom and pen commands through `command()`.

| Current state | Event | Result |
| --- | --- | --- |
| Idle | Live zoom | Resolve the configured monitor and start a live clone. A missing connector produces a notification. |
| Idle | Frozen zoom, zoom in or draw | Capture the stage asynchronously. Draw starts at 1×. The other actions use the configured initial scale. |
| Live | Draw | Toggle input capture on the selected monitor. Enabling the pen pauses pointer tracking. Disabling it clears live ink. |
| Live | Toggle live, exit pad button or zoom out to 1× | Close the overlay and restore input mapping. |
| Frozen | Draw | Switch pan and pen tools while preserving strokes. |
| Frozen | Escape, right click or toggle frozen zoom | Release the modal grab and discard the snapshot and ink. |
| Either | Switch modes | Close the current session before starting the other. |

A display layout or session mode change closes the session. Changing the live target closes live zoom. A pending capture holds a token. Closing invalidates the token, so a late screenshot cannot reopen the overlay after disable.

## Rendering and input

**Live.** A clipped actor on the stage contains a clone of `Main.uiGroup`. Keeping the clone outside its source avoids recursion. The live desktop keeps repainting. The Mutter cursor tracker signals changes. A single queued callback before redraw coalesces pointer movement. The pointer has no periodic idle timer. A one-shot source hides the zoom hint after 1.1 seconds. Holding a pan button starts a repeat source after 350 ms. Releasing it, reaching the boundary or closing the session stops repeats. Moving to a different display leaves the selected display at its last position.

**Frozen.** Shell captures the entire stage in memory. Focus Ink clips the image to the monitor under the pointer and takes a modal grab. Other displays keep updating, but the grab affects desktop-wide input. The extension writes no snapshot or annotation file.

**Ink.** Stroke points are stored in content coordinates. Cairo applies the viewport transform at paint time, so ink moves with the content. The live pen accepts a mouse or one touch contact. Frozen mode supports freehand strokes, lines, rectangles and arrows.

## Coordinate model

Each axis uses monitor-local logical pixels. Let `m` be the monitor origin in stage space, `s` the zoom factor, `t` the viewport translation and `p` a point in the unscaled monitor.

```text
displayed point = s × p + t
content point   = (displayed point − t) / s
stage clone offset inside the overlay = t − s × m
```

For example, at 2× with a pointer at 300, setting the translation to −300 keeps 300 under the pointer. A tap at 500 corresponds to content coordinate 400. Each axis is clamped so neighboring displays stay outside the viewport.

For eligible physical touchscreens, Focus Ink composes the inverse transform with Mutter’s device matrix. Live drawing accepts those coordinates directly and inversely transforms mouse coordinates. Pad faces stay at 56 logical pixels. Mouse input uses screen coordinates, while touch targets on a mapped display use the inverse transform. A device spanning multiple displays is skipped. Cleanup restores a matrix only if it still matches the value Focus Ink applied.

## Cleanup and verification

`close()` invalidates captures, disconnects pointer tracking, cancels pending frames and timers, restores device mappings, balances compositor unredirect changes, releases modal input and destroys the actor tree. `disable()` also disconnects settings and Shell signals and removes registered keybindings. Each device restoration is isolated. The final cleanup runs even when a device raises an error. The integration test simulates an unplugged device during disable.

- Install development tools with Node.js 24 and `npm ci --ignore-scripts`. Run `make lint` for JavaScript and process-specific import checks. Node.js is unnecessary at runtime.
- `make check` validates metadata, schema and viewport math without creating an archive.
- `make preferences` exercises keyboard editing in an isolated GTK window. `make shexli` analyzes the extension directory.
- `make integration` rebuilds the ZIP and tests an instrumented copy in a private two-monitor Shell. Virtual input bypasses physical calibration. Verify real taps, hotplug and mixed scaling separately.
- [Publishing guide](PUBLISHING.md) covers packaging. [UI review](UI-REVIEW.md) describes proposed changes.
