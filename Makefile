UUID := $(shell python3 -c 'import json; print(json.load(open("extension/metadata.json"))["uuid"])')
SHEXLI ?= $(if $(wildcard .venv/bin/shexli),.venv/bin/shexli,shexli)
DEST := $(or $(XDG_DATA_HOME),$(HOME)/.local/share)/gnome-shell/extensions/$(UUID)

.PHONY: lint check integration install pack preferences shexli
check:
	glib-compile-schemas --strict --dry-run extension/schemas
	python3 tests/package.py
	gjs -m tests/view.js

lint:
	./node_modules/.bin/eslint extension tests eslint.config.mjs --max-warnings=0

preferences:
	xvfb-run -a bash tests/preferences.sh

shexli:
	$(SHEXLI) "$(CURDIR)/extension"

integration: pack
	bash tests/gnome.sh

install: check
	mkdir -p "$(DEST)/schemas"
	install -m 644 extension/*.js extension/metadata.json extension/stylesheet.css LICENSE "$(DEST)/"
	install -m 644 extension/schemas/*.xml "$(DEST)/schemas/"
	glib-compile-schemas --strict "$(DEST)/schemas"

pack: check
	gnome-extensions pack --force --extra-source="$(CURDIR)/LICENSE" --extra-source=view.js --extra-source=touch.js --extra-source=pad.js extension
	python3 tests/package.py "$(UUID).shell-extension.zip"

.PHONY: release
release: lint preferences integration
	$(SHEXLI) "$(CURDIR)/$(UUID).shell-extension.zip"
	sha256sum "$(UUID).shell-extension.zip" > "$(UUID).shell-extension.zip.sha256"
