AEROGEL := ../zig-out/bin/aerogel --config ./aerogel.cfg.json
TOOL := ../zig-out/bin/aerogel-tool

.PHONY: build build-native build-host generate-types build-frontend \
	run run-macos run-windows run-dist run-package \
	package package-debug inspect unpack

build: generate-types

build-native:
	cd native && zig build -Doptimize=ReleaseSmall

build-host:
	$(MAKE) -C .. build

# The typed bridge client, from the message layouts the native library publishes.
generate-types: build-native build-host
	$(TOOL) types --library ./native/libnative.so --output ./src/aerogel-types.ts

# The apps and the shared UI are one bun workspace, set up in aerogel's own folder.
../node_modules: package.json ../package.json ../bun.lock
	cd .. && bun install
	touch ../node_modules

build-frontend: generate-types ../node_modules
	bun run build

run: generate-types ../node_modules
	$(AEROGEL)

run-macos run-windows: run-%: generate-types ../node_modules
	$(AEROGEL) --variant $*

# Aerogel serves the built dist/, without a Vite dev server.
run-dist: build-frontend
	$(AEROGEL) --variant dist

# A single self-extracting file: the aerogel host with the native library and the built
# frontend appended. Runs on its own (`./diskspace-package`).
package: build-frontend
	$(MAKE) -C .. build-prod
	$(TOOL) package --config ./aerogel.cfg.json \
		--buildPackage ./diskspace-package --aerogelBinary ../zig-out/bin/aerogel-prod

package-debug: build-frontend
	$(MAKE) -C .. build-debug
	$(TOOL) package --config ./aerogel.cfg.json --debug \
		--buildPackage ./diskspace-package-debug --aerogelBinary ../zig-out/bin/aerogel-debug

inspect unpack:
	$(TOOL) $@ ./diskspace-package

run-package: package
	./diskspace-package
