UUID := focusink@macropad-utils.local
DEST := $(or $(XDG_DATA_HOME),$(HOME)/.local/share)/gnome-shell/extensions/$(UUID)

.PHONY: check integration install pack
check:
	glib-compile-schemas --strict --dry-run extension/schemas
	gjs -m tests/view.js

integration: check
	bash tests/gnome.sh

install: check
	mkdir -p "$(DEST)/schemas"
	install -m 644 extension/*.js extension/metadata.json LICENSE "$(DEST)/"
	install -m 644 extension/schemas/*.xml "$(DEST)/schemas/"
	glib-compile-schemas --strict "$(DEST)/schemas"

pack: check
	gnome-extensions pack --force --extra-source="$(CURDIR)/LICENSE" --extra-source=view.js --extra-source=touch.js --extra-source=pad.js extension
