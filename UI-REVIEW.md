# Focus Ink UI review

[Preferences](extension/prefs.js) runs in GTK 4 and libadwaita. The overlay uses St and Clutter inside GNOME Shell. This checklist covers both environments.

## Shortcut recording

Select a row in **Global Shortcuts** and press a combination. The recorder displays the proposed keys and action before applying a change. Escape cancels. Tab reaches Disable and Reset. Conflicts name the other Focus Ink action. GNOME and other applications may reserve additional combinations.

Run `make preferences` to exercise keyboard editing, conflict detection, cancellation, disabling and resetting with in-memory settings. Check the focus order with Orca. Preferences also includes **Touch Controls**, **Defaults** and an optional link to PayPal.

Guidance: [Keyboard](https://developer.gnome.org/hig/guidelines/keyboard.html) and [Accessibility](https://developer.gnome.org/hig/guidelines/accessibility.html).

## Navigation pad

The [pad](extension/pad.js) keeps the 3×3 layout and 56-pixel targets. A mouse operates the visible buttons. On calibrated displays, touches use inverse-mapped targets. The center handle switches corners on a tap and moves the pad on a drag.

- Test mouse and touch independently. Check application input outside the pad, especially after moving between monitors.
- Verify that pan stops at the viewport boundary and zoom stops at 16×. Unavailable controls should absorb taps without triggering the app underneath.
- Verify the live pen changes to a check mark and displays the ink warning. Exiting clears temporary ink. Check the button names and toggle state with a screen reader.

Guidance: [Buttons](https://developer.gnome.org/hig/patterns/controls/buttons.html) and [Accessibility](https://developer.gnome.org/hig/guidelines/accessibility.html).

## Contrast and feedback

[Shell styling](extension/stylesheet.css) extends the system button and on-screen display classes. The zoom percentage disappears after 1.1 seconds. Frozen drawing shows the color name, swatch, width and exit hint, with a compact layout when space is limited.

Check over light and dark windows, with high contrast and large text. Confirm each icon is distinguishable and the exit hint fits on the smallest supported display.

Guidance: [UI styling](https://developer.gnome.org/hig/guidelines/ui-styling.html).
