# Focus Ink

Zoom in on one monitor while the others stay at normal size. Draw over a live app or freeze the screen to annotate a snapshot.

**Supported environment:** GNOME Shell 50 and 51 on Wayland (tested on 50.5 and 51.2).

## Installation

**Install from GNOME Extensions** — link coming soon.

<!-- Replace the line above with [Install from GNOME Extensions](https://extensions.gnome.org/extension/EXTENSION_ID/focus-ink/) after publication. -->

Once installed, open **Extensions → Focus Ink → Preferences** to choose a display, customize shortcuts, adjust the starting zoom and pen width, or enable touch controls.

Select a shortcut row to record a new combination, then choose **Apply**. Press Escape to cancel. The buttons beside each shortcut disable it or restore its default.

## Default shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Alt+V` | Toggle live zoom |
| `Ctrl+Alt+Z` | Toggle frozen zoom on the display under the pointer |
| `Ctrl+Alt+D` | Toggle the pen while zoomed or start drawing at 1× |
| `Ctrl+Alt+=` / `Ctrl+Alt+-` | Zoom in or out |

**Live zoom** follows the pointer within the selected display. Turn on the pen to hold the view steady while drawing. Turn it off to clear the ink and resume interacting with the app.

**Frozen zoom** lets you pan and draw on a snapshot. While drawing, hold `Shift` for a line, `Ctrl` for a rectangle, or both for an arrow. Press `Z` to undo or `Esc` to exit and discard annotations.

**Touch Controls** adds a movable pad for touch or mouse during live zoom. Hold an arrow to pan, drag the center to reposition the pad, or use the corners to zoom, draw, and exit.

[GitHub repository](https://github.com/anacortest/focus-ink) · [Report an issue](https://github.com/anacortest/focus-ink/issues) · [Architecture](ARCHITECTURE.md)

## Support Focus Ink

[![Donate via PayPal](docs/donate.svg)](https://www.paypal.com/donate/?hosted_button_id=B9X7MVK25XRS6)

## License

[GNU GPL v3.0 or later](LICENSE)
