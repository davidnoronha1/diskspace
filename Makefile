all: build

setup:
	# No setup needed with Zig

build-proto-js:
	bunx protobufjs-cli --target static-module --wrap es6 -o ./src/proto/types.js ./app.proto
	bunx pbts -o ./src/proto/types.d.ts ./src/proto/types.js
	bunx protobufjs-cli --target json -o ./native/schemas.json ./app.proto

build-proto-c:
	protoc-c --c_out=./native/src ./app.proto

build-proto:
	$(MAKE) build-proto-js
	$(MAKE) build-proto-c

build-native:
	cd native && zig build -Doptimize=ReleaseSmall

generate-types: build-native
	../zig-out/bin/aerogel-tool types --library ./native/libnative.so --output ./src/aerogel-types.ts

run: generate-types
	$(MAKE) -C .. build
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json

run-firefox: generate-types
	$(MAKE) -C .. build
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json \
		--variant firefox

run-macos: generate-types
	$(MAKE) -C .. build
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json \
		--variant macos

run-windows: generate-types
	$(MAKE) -C .. build
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json \
		--variant windows

run-published:
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json

# Runs with the built dist/ frontend served by aerogel (no separate Vite dev server needed)
run-dist: generate-types build-frontend
	$(MAKE) -C .. build
	../zig-out/bin/aerogel \
		--config ./aerogel.cfg.json \
		--variant dist

run-native: build-native
	cd native && zig build dbg
	./native/native-dbg

build-frontend:
	bun run build

build-host:
	$(MAKE) -C .. build-prod

# A single self-extracting file: the aerogel host binary with diskspace's native lib and
# built frontend (gzip-compressed solid tar archive) appended.
# Runs standalone with zero flags and nothing else installed (`./diskspace-package`).
package: generate-types build-frontend build-host
	$(MAKE) -C .. build
	../zig-out/bin/aerogel-tool package \
		--config ./aerogel.cfg.json \
		--buildPackage ./diskspace-package \
		--aerogelBinary ../zig-out/bin/aerogel-prod

package-debug: generate-types build-frontend
	$(MAKE) -C .. build-debug
	$(MAKE) -C .. build
	../zig-out/bin/aerogel-tool package \
		--config ./aerogel.cfg.json \
		--debug \
		--buildPackage ./diskspace-package-debug \
		--aerogelBinary ../zig-out/bin/aerogel-debug

inspect:
	$(MAKE) -C .. build
	../zig-out/bin/aerogel-tool inspect ./diskspace-package

unpack:
	$(MAKE) -C .. build
	../zig-out/bin/aerogel-tool unpack ./diskspace-package

run-package: package
	./diskspace-package

build: build-native generate-types
