# Publishing Focus Ink

The project slug is `focus-ink`. The user-facing name is **Focus Ink**. The GNOME Shell UUID is `focus-ink@anacortest.github.io`. Keep this UUID stable after the first submission so users receive updates.

## Before the first upload

1. Confirm control of the GitHub account `anacortest` and check for naming conflicts on [GNOME Extensions](https://extensions.gnome.org/).
2. Once the source repository is public, add its verified HTTPS address as `url` in [metadata.json](extension/metadata.json) so users can report issues. No remote was configured when this package was prepared.
3. Review the [metadata conventions](https://gjs.guide/extensions/overview/anatomy.html) and [GNOME review guidelines](https://gjs.guide/extensions/review-guidelines/review-guidelines.html). GNOME Extensions assigns the numeric version. Only declare Shell versions actually tested.
4. Test with the old prototype disabled. Check live zoom on each monitor, toggling the live pen, frozen drawing and escape, changing shortcuts, locking the session and disabling the extension during zoom. Check real touches near each display corner at 1× and 2× and confirm normal mapping after exit. Test mixed scaling on hardware.
5. Capture a listing screenshot with a demo document and the navigation pad visible. Keep private desktop content and notifications out of the image.

## Build and submit

Run from the repository root on GNOME Shell 51 with the dependencies in the [README](README.md), plus `sha256sum`.

```sh
make release
sha256sum -c focus-ink@anacortest.github.io.shell-extension.zip.sha256
```

The build compares every packaged file with its source. Integration tests instrument a temporary extracted copy in a private two-monitor Wayland session. The ZIP contains the extension, preferences, helper modules, XML schema and GPL license. Test code, migration tooling and compiled schemas stay outside it.

After a successful run, sign in to [GNOME Extensions](https://extensions.gnome.org/upload/) and submit only `focus-ink@anacortest.github.io.shell-extension.zip`. Keep the checksum locally. Review feedback before submitting another build.

## Reviewer notes

- Live zoom clips a non-interactive clone of the Shell UI to one display. The optional pad receives touch input and live pen mode captures drawing input on that display.
- Frozen mode holds a screenshot of the whole stage in memory and shows a clipped view of the selected display. Closing drops the snapshot and annotations. The extension does not save or transmit screenshots.
- Touch alignment uses Mutter’s device matrix for touchscreens mapped wholly to the selected display. Focus Ink restores the previous mapping unless another component has already replaced it. Virtual tests inspect the matrix because simulated touches bypass physical calibration.
- The extension runs in normal user sessions. Disable closes the overlay, removes its timer and shortcuts, disconnects signals and releases grabs. The extension has no network service, telemetry or external runtime scripts.
