# `@sorane/xml-viewer-assets`

Optional `@sorane/xml` WebAssembly runtime assets (`loader.mjs`, `manifest.json`, `full/sorane_xml.js`, `full/sorane_xml_bg.wasm`) consumed by `@sorane/core` when building pages with `view: gov-xml-viewer`.

Separating the 8+ MiB WebAssembly runtime into an optional package keeps `@sorane/core` and `@sorane/cli` lightweight for sites that do not enable the embedded XML viewer.

## Usage

`@sorane/core` declares `@sorane/xml-viewer-assets` as an optional `peerDependency` and resolves it automatically when installed alongside `@sorane/core` (without forcing non-viewer sites to download the Wasm bundle or breaking strict `npm ci` lockfile checks). Alternatively, point `build.viewer.gov_xml.wasm_dir` in `sorane.yaml` to a project-local `@sorane/xml` Wasm directory.

## License

Package metadata and wrapper files are licensed under MIT. The bundled `@sorane/xml` WebAssembly runtime under `wasm/` is dual-licensed under MIT OR Apache-2.0 (see `wasm/LICENSE-MIT` and `wasm/LICENSE-APACHE`).
