# Focus Ink

Focus Ink magnifies one monitor at a time on GNOME Shell 51. Use **live zoom** to work in an app, or **frozen zoom** to annotate a snapshot during a presentation. Other displays keep updating at their normal scale.

| Default shortcut | What it does |
| --- | --- |
| `Ctrl+Alt+V` | Toggle live zoom on the configured display |
| `Ctrl+Alt+Z` | Start frozen zoom under the pointer or exit the frozen view |
| `Ctrl+Alt+D` | Toggle the live pen during live zoom, switch tools in a frozen view, or start drawing at 1× when idle |
| `Ctrl+Alt+=` | Zoom in by a factor of 1.25, or start frozen zoom when idle |
| `Ctrl+Alt+-` | Zoom out while active |

**Compatibility** — Focus Ink targets GNOME Shell 51. Tests run on GNOME Shell 51.2 under Wayland. Native X11 sessions are untested. The extension does not check the session protocol at startup.

## Install or update

**Upgrading from the local prototype?** GNOME treats the published UUID as a separate extension. First disable the old copy to avoid duplicate shortcuts. Optionally copy your saved preferences from the old dconf path. This script preserves both the old settings and any preferences already set for the new extension.

```sh
gnome-extensions disable focusink@macropad-utils.local
bash tools/migrate-settings.sh
```

For a fresh install, skip those two commands. Building from source needs Make, Python 3, GLib schema tools, GJS and GNOME Shell 51. The optional migration also needs the dconf command line tool.


From the repository root, run the following command as your desktop user. It validates the schema, runs the coordinate tests and installs the extension under your user data directory.

```sh
make install
```

Log out and back in to load the new code. Open **Extensions → Focus Ink** to enable it and open preferences, or use the following commands.

```sh
gnome-extensions enable focus-ink@anacortest.github.io
gnome-extensions prefs focus-ink@anacortest.github.io
```

## Preferences

- **Live zoom** selects the target display and enables the optional touch navigation pad.
- **Global shortcuts** lets you change all five shortcuts above. Enter a GTK shortcut such as `<Control><Alt>v` and press Enter. Clear the entry to disable it. Focus Ink checks for duplicates among its own shortcuts. If a shortcut does nothing, check for conflicts with GNOME or other apps.
- **New sessions** sets starting magnification from 2× to 12× (default 2×) and pen width from 1 to 32 pixels (default 4). Both zoom modes support up to 16×.

## Live zoom on one display

Open preferences and choose **Live zoom → Display**. Select a display by connector (for example HDMI-1), the primary display, or the display under the pointer at activation (default). The selection applies to live zoom only. A disconnected target prevents activation. Reopen preferences after reconnecting displays to refresh the list.

Press **Ctrl+Alt+V** to toggle live zoom. Adjust magnification with **Ctrl+Alt+=** and **Ctrl+Alt+−**. Zooming out to 1× exits. Move the pointer to pan. The pixel beneath it stays aligned for clicking. Moving to a different display leaves the zoom in place and the other display at normal size. When starting from another display, the target initially zooms around its center.

With the live pen off, applications keep receiving mouse and keyboard input, including Escape and scrolling. Starting frozen zoom with `Ctrl+Alt+Z` ends live zoom. Changing the display setting, display layout or session mode also ends it. Use extended displays, since mirrored outputs share one image. Turn off GNOME’s built-in zoom to avoid applying its desktop-wide scaling.

### Drawing during live zoom

Press **Ctrl+Alt+D** (or your configured drawing shortcut) to toggle the same live pen as the touch pad. This works even with the pad disabled or no touchscreen connected. A blue **Live pen** label appears on the zoomed monitor. Left-drag or draw with one finger. The view keeps updating, but pointer tracking pauses so the canvas stays steady. Use the zoom shortcuts or navigation pad to change the view.

Press the drawing shortcut again or tap the pad’s pen button to discard the live ink and resume normal interaction at the current zoom. The pen only captures input on the zoomed monitor. For shapes and multiple colors, use frozen drawing.

## Touchscreens

During live zoom, Focus Ink temporarily adjusts the GNOME 51 device matrix for touchscreens mapped entirely to the zoomed monitor. This keeps taps and drags aligned as the view pans or changes scale. The original matrix is restored on exit unless GNOME has already replaced it. The extension leaves mouse, touchpad, pen and other display mappings alone.

A touchscreen mapped across multiple displays cannot be corrected independently with one matrix. Assign it to its display first. Restart live zoom after connecting or remapping a touchscreen. For a hardware check, use a drawing app at 2× and tap near each corner of the zoomed canvas, then exit zoom and repeat at 1×. Virtual touchscreen events bypass the physical libinput transform, so the integration test checks the matrix directly.

### Touch navigation arrows

Enable **Preferences → Live zoom → Touch navigation arrows** before starting live zoom. The pad appears only on a display with a matching touchscreen mapping.

| Left | Center | Right |
| --- | --- | --- |
| Zoom out | Pan up | Zoom in |
| Pan left | Move pad | Pan right |
| Live pen | Pan down | Exit live zoom |

- Tap a magnifier to zoom one step. Zooming out to 1× exits. The red close button exits immediately.
- Tap the pen to draw in red with one finger. The blue button indicates drawing is active. The live view keeps updating. Ink follows the desktop coordinates as you pan and zoom. Tap the pen again to clear the ink and return input to the app. Exiting also discards the ink.
- Tap an arrow to pan 14% of the visible width or height.
- Hold for more than 350 ms to continue moving. Dim arrows indicate the boundary.
- Drag the center handle to reposition the pad anywhere on the zoomed display.
- Tap the center to switch to the opposite lower corner. It starts on the right each session.

The view stays put after release. Move the mouse before resuming mouse clicks so the view realigns with the pointer. With the pen off, touch elsewhere to interact with apps. The pad is off by default and does not appear in frozen zoom or frozen drawing mode.

## Frozen zoom and drawing controls

Move the pointer to the display you want to capture before starting. Frozen mode takes keyboard and pointer input across the desktop. Press Escape before interacting with another window. Annotations stay attached to the captured content as you zoom or pan. Exiting or switching to live zoom discards them.

For example, press `Ctrl+Alt+D`, select yellow with `Y`, then hold `Ctrl+Shift` and drag with the left mouse button to draw an arrow. Press `H` to hide the status label.

| Shortcut or gesture | Action |
| --- | --- |
| Ctrl+Alt+Z | Start zoom at the pointer or exit |
| Ctrl+Alt+D | Start drawing at 1× or switch between pan and pen |
| Ctrl+Alt+= / Ctrl+Alt+− | Zoom in / out. Zoom in also starts a session |
| Wheel, touchpad scroll, + / − | Zoom around the pointer from 1× to 16× |
| Left drag | Pan in zoom mode or draw in pen mode |
| Middle drag | Pan with either tool |
| D | Switch tools |
| Shift / Ctrl / Ctrl+Shift while drawing | Line / rectangle / arrow |
| R G B Y W K | Select red, green, blue, yellow, white or black ink |
| [ / ] | Narrow or widen the pen |
| Z or Backspace / C | Undo last stroke / clear all |
| H | Hide or show the status label |
| Escape or right click | Exit and discard annotations |

Frozen mode uses GNOME's in-memory screenshot of the whole stage and clips the view to the selected display. It writes no screenshots to disk. A monitor layout or session mode change closes the overlay. Live zoom instead displays a clipped, scaled copy of the active desktop without taking a screenshot.

## Testing and packaging

See [Publishing Focus Ink](PUBLISHING.md) for the upload checklist, reviewer notes and release workflow.


The integration test exercises simulated keyboard shortcuts, mouse drawing, live pixel updates, display isolation, touchscreen mapping and restoration, navigation pad gestures, all four corner buttons and live ink placement. Check touch alignment and mixed display scaling on real hardware before relying on them for a presentation.


- `make check` validates the settings schema and runs coordinate tests with GJS.
- `make integration` launches a temporary headless GNOME Shell on a private session bus with two virtual monitors. Runs the packaged code and requires GNOME Shell 51, gnome-extensions, unzip, dbus-run-session and timeout.
- `make pack` builds `focus-ink@anacortest.github.io.shell-extension.zip` in the repository root.
- `make release` builds and verifies the ZIP, runs the integration test and writes a SHA-256 checksum.
- `gnome-extensions disable focus-ink@anacortest.github.io` stops the extension.

## License

Focus Ink can be redistributed and modified under the [GNU General Public License](LICENSE), version 3 or any later version (`GPL-3.0-or-later`).
