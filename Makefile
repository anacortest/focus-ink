UUID := $(shell python3 -c 'import json; print(json.load(open("extension/metadata.json"))["uuid"])')
DEST := $(or $(XDG_DATA_HOME),$(HOME)/.local/share)/gnome-shell/extensions/$(UUID)

.PHONY: check integration install pack
check:
	glib-compile-schemas --strict --dry-run extension/schemas
	python3 tests/package.py
	gjs -m tests/view.js

integration: pack
	bash tests/gnome.sh

install: check
	mkdir -p "$(DEST)/schemas"
	install -m 644 extension/*.js extension/metadata.json LICENSE "$(DEST)/"
	install -m 644 extension/schemas/*.xml "$(DEST)/schemas/"
	glib-compile-schemas --strict "$(DEST)/schemas"

pack: check
	gnome-extensions pack --force --extra-source="$(CURDIR)/LICENSE" --extra-source=view.js --extra-source=touch.js --extra-source=pad.js extension
	python3 tests/package.py "$(UUID).shell-extension.zip"

.PHONY: release
release: integration
	sha256sum "$(UUID).shell-extension.zip" > "$(UUID).shell-extension.zip.sha256"
