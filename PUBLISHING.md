# Publishing Focus Ink

The project slug is `focus-ink`. The user-facing name is **Focus Ink**. The GNOME Shell UUID is `focus-ink@anacortest.github.io`. Keep this UUID stable after the first submission so users receive updates.

## Before the first upload

1. Confirm control of the GitHub account `anacortest` and check for naming conflicts on [GNOME Extensions](https://extensions.gnome.org/).
2. Verify the [repository](https://github.com/anacortest/focus-ink) and its issue tracker are accessible while signed out. Keep the README links and [metadata URL](extension/metadata.json) in sync.
3. Review the [metadata conventions](https://gjs.guide/extensions/overview/anatomy.html) and [GNOME review guidelines](https://gjs.guide/extensions/review-guidelines/review-guidelines.html). GNOME Extensions assigns the numeric version. Only declare Shell versions actually tested.
4. Test with the old prototype disabled. Check live zoom on each monitor, toggling the live pen, frozen drawing and escape, changing shortcuts, locking the session and disabling the extension during zoom. Check real touches near each display corner at 1× and 2× and confirm normal mapping after exit. Test mixed scaling on hardware.
5. Capture a listing screenshot with a demo document and the navigation pad visible. Keep private desktop content and notifications out of the image.

## Build and submit

Run the integration tests on both GNOME Shell 50 and 51. Use Wayland with Make, Python 3, GLib schema tools, GJS, `gnome-extensions`, `unzip`, `dbus-run-session`, `timeout` and `sha256sum`. Linting also needs Node.js 24 and npm. These are development tools only. The preferences test uses Xvfb, xauth and xdotool. Install [Shexli](https://pypi.org/project/shexli/) in a development-only virtual environment. Run the following from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -U shexli
make shexli
npm ci --ignore-scripts
make release
sha256sum -c focus-ink@anacortest.github.io.shell-extension.zip.sha256
```

The build compares every packaged file with its source. Integration tests instrument a temporary extracted copy in a private two-monitor Wayland session. The ZIP contains the extension, preferences, helper modules, XML schema and GPL license. Test code, migration tooling and compiled schemas stay outside it.

Review the analyzer output for both the directory and ZIP. Shexli 0.2.1 returns success even for findings. It flags every major version above 50 as EGO-M-004, including the tested GNOME Shell 51.2 environment. Check with an updated analyzer before submission. Keep the actual tested version in metadata.

After reviewing the results, sign in to [GNOME Extensions](https://extensions.gnome.org/upload/) and submit only `focus-ink@anacortest.github.io.shell-extension.zip`. Keep the checksum locally. Review feedback before submitting another build.

After publication, replace the installation placeholder in the [README](README.md) with the public GNOME Extensions listing.

## Reviewer notes

- Live zoom clips a non-interactive clone of the Shell UI to one display. The optional pad receives touch input and live pen mode captures drawing input on that display.
- Frozen mode holds a screenshot of the whole stage in memory and shows a clipped view of the selected display. Closing drops the snapshot and annotations. The extension does not save or transmit screenshots.
- Touch alignment uses Mutter’s device matrix for touchscreens mapped wholly to the selected display. Focus Ink restores the previous mapping unless another component has already replaced it. Virtual tests inspect the matrix because simulated touches bypass physical calibration.
- The extension runs in normal user sessions. Disable closes the overlay, cancels scheduled callbacks and removes shortcuts, disconnects signals and releases grabs. The extension has no network service, telemetry or external runtime scripts.


## Physical touchscreen checklist

1. Use extended displays and assign the touchscreen to one display. In a drawing app, mark the center and corners at normal scale.
2. Start live zoom on that display. At 2× and 4×, tap the center and corners and drag a line. Confirm the application receives the visible coordinates exactly once.
3. Pan by holding a pad arrow, drag the center handle, and repeat. Check mouse input on the other display. Repeat with mixed scaling and a rotated output if available.
4. Exit, disable while zoomed, and disconnect the display during separate sessions. Verify normal input and primary monitor scale after each step. If another tool changed calibration, confirm Focus Ink leaves the new mapping in place.
5. Check the pad with Orca, high contrast and large text. Confirm the close action announces that ink will be discarded and that unavailable arrows cannot activate the app behind them.

## Support link

The [donation metadata rules](https://gjs.guide/extensions/overview/anatomy.html#donations) use `custom` for the full PayPal hosted URL. The `paypal` field expects a PayPal.Me handle. The preferences link reads the same metadata and opens only on user activation. The README badge is local and excluded from the extension ZIP.
