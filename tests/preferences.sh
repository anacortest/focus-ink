#!/bin/bash
# Exercise GTK with a virtual X display and in-memory GSettings.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GSETTINGS_SCHEMA_DIR=$tmp GSETTINGS_BACKEND=memory GDK_BACKEND=x11 GTK_A11Y=none
glib-compile-schemas --strict --targetdir="$tmp" extension/schemas
sed '/^import {ExtensionPreferences}/c class ExtensionPreferences { metadata = JSON.parse(new TextDecoder().decode(GLib.file_get_contents("extension/metadata.json")[1])); getSettings() {return settings;} }' extension/prefs.js > "$tmp/test.js"
cat >> "$tmp/test.js" <<'JS'
import GLib from 'gi://GLib';
Adw.init();
const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.focus-ink'});
const window = new Adw.PreferencesWindow({title: 'Focus Ink Test', default_height: 800});
new Preferences().fillPreferencesWindow(window);
const key = 'focus-ink-live';
settings.connect('changed::' + key, () => print('saved ' + settings.get_strv(key).join() + '.'));
window.present();
function find(widget) {
    if (widget instanceof Adw.ActionRow && widget.title === shortcuts[key])
        return widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling()) {
        const match = find(child);
        if (match)
            return match;
    }
    return null;
}
find(window).grab_focus();
window.connect('notify::visible-dialog', () => {
    const dialog = window.visible_dialog;
    if (dialog)
        dialog.connect('notify::body', () => print(dialog.body));
});
const loop = new GLib.MainLoop(null, false);
loop.run();
JS
gjs -m "$tmp/test.js" >"$tmp/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat "$tmp/log"; rm -rf "$tmp"' EXIT
id=$(timeout 6 xdotool search --sync --onlyvisible --name 'Focus Ink Test' |head -1)
xdotool windowfocus "$id"
send() { xdotool key --clearmodifiers "$@"; sleep 0.6; }
sleep 0.6
send Return
send ctrl+alt+d
grep -q 'Already used by .*Toggle Drawing' "$tmp/log"
send Escape
send Return
send ctrl+alt+k
send Escape
if grep -q '^saved ' "$tmp/log"; then exit 1; fi
send Return
send ctrl+alt+j
send Return
grep -qi '^saved .*j\.' "$tmp/log"
send Tab
send space
grep -q '^saved \.' "$tmp/log"
send Tab
send space
grep -qi '^saved .*v\.' "$tmp/log"
! grep -E 'CRITICAL|JS ERROR' "$tmp/log"
