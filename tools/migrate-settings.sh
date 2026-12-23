#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Run separately from the extension. Never overwrite existing preferences.
set -eu
old=/org/gnome/shell/extensions/focusink/
new=/org/gnome/shell/extensions/focus-ink/
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$(dirname "$0")/.."
glib-compile-schemas --strict --targetdir="$tmp" extension/schemas
settings() {
    gsettings --schemadir "$tmp" "$1" org.gnome.shell.extensions.focus-ink "${@:2}"
}
keys=$(settings list-keys)
for key in $keys; do
    value=$(dconf read "$old${key/focus-ink-/focusink-}")
    current=$(dconf read "$new$key")
    if [[ -n $value && -z $current ]]; then
        settings set "$key" "$value"
        printf 'Copied %s\n' "$key"
    fi
done
