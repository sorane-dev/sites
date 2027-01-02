import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const evidenceDir = "build-evidence";
const manifestPath = `${evidenceDir}/site-manifest.json`;
const provenancePath = `${evidenceDir}/site-provenance.intoto.jsonl`;
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    dist: { type: "string" },
    name: { type: "string" },
    source: { type: "string", multiple: true },
    "hash-usage": { type: "string", multiple: true },
    "build-sbom": { type: "string" },
    "tls-observations": { type: "string" },
  },
});
const [command] = positionals;
if (positionals.length !== 1 || !["prepare", "verify"].includes(command) || !values.dist) {
  throw new Error("Expected prepare or verify and --dist <directory>");
}

const dist = resolve(values.dist);
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const writeJson = (path, data) =>
  writeFileSync(join(dist, evidenceDir, path), JSON.stringify(data, null, 2) + "\n", {
    flag: "wx",
  });

function listFiles(directory = "") {
  const entries = readdirSync(join(dist, directory), { withFileTypes: true });
  // Keep the manifest order independent of the build runner's locale.
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return entries.flatMap((entry) => {
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return listFiles(path);
    if (!entry.isFile()) throw new Error(`Unexpected entry in site output: ${path}`);
    if (path === manifestPath || path === provenancePath) return [];
    return [{ path, sha256: sha256(join(dist, path)) }];
  });
}

function bom(scope, components) {
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    version: 1,
    metadata: {
      component: { type: "application", name: values.name },
      properties: [{ name: "sorane:scope", value: scope }],
    },
    components,
  };
}

if (command === "prepare") {
  if (!values.name || !values["build-sbom"] || !values["tls-observations"]) {
    throw new Error("Expected --name, --build-sbom and --tls-observations");
  }
  if (!existsSync(join(dist, "index.html"))) throw new Error("Site is missing index.html");
  if (existsSync(join(dist, evidenceDir)))
    throw new Error(`${evidenceDir} is reserved for release evidence`);
  const files = listFiles();
  const buildSbom = readJson(values["build-sbom"]);
  if (buildSbom.bomFormat !== "CycloneDX" || !buildSbom.components?.length) {
    throw new Error("Expected a populated CycloneDX build dependency SBOM");
  }
  buildSbom.metadata.properties ??= [];
  buildSbom.metadata.properties.push({
    name: "sorane:scope",
    value:
      "Dependency graph from the site generator's npm lockfile, including optional and development entries.",
  });

  const observations = readJson(values["tls-observations"]);
  if (!Array.isArray(observations) || !observations.length)
    throw new Error("Expected TLS observations");
  const crypto = [
    {
      "bom-ref": "sha256",
      type: "cryptographic-asset",
      name: "SHA-256",
      description: "Build-time hashing for the site file manifest.",
      cryptoProperties: {
        assetType: "algorithm",
        algorithmProperties: { primitive: "hash", cryptoFunctions: ["digest"] },
        oid: "2.16.840.1.101.3.4.2.1",
      },
      properties: (values["hash-usage"] ?? []).map((value) => ({
        name: "sorane:build:sha256-use",
        value,
      })),
    },
  ];
  for (const { host, measuredAt, client, group, cipher, signature } of observations) {
    if (
      ![host, measuredAt, client, group, cipher, signature].every(
        (value) => typeof value === "string" && value.length,
      )
    ) {
      throw new Error("Incomplete TLS observation");
    }
    crypto.push({
      "bom-ref": `tls:${host}:${group}`,
      type: "cryptographic-asset",
      name: `TLS 1.3 for ${host} with ${group}`,
      description:
        "Externally observed TCP connection to the public edge using the specified client group and hostname verification.",
      cryptoProperties: {
        assetType: "protocol",
        protocolProperties: { type: "tls", version: "1.3" },
      },
      properties: [
        { name: "sorane:tls:measured-at", value: measuredAt },
        { name: "sorane:tls:client", value: client },
        { name: "sorane:tls:group", value: group },
        { name: "sorane:tls:cipher-suite", value: cipher },
        { name: "sorane:tls:handshake-signature", value: signature },
      ],
    });
  }

  mkdirSync(join(dist, evidenceDir));
  writeJson(
    "sbom.json",
    bom(
      "File inventory for the static deployment, including provider control files.",
      files.map(({ path, sha256: digest }) => ({
        "bom-ref": `file:${path}`,
        type: "file",
        name: path,
        hashes: [{ alg: "SHA-256", content: digest }],
      })),
    ),
  );
  writeJson("build-sbom.json", buildSbom);
  const cbom = bom(
    "Static site build hashing, detected browser cryptography calls, and dated external TLS 1.3 observations. Provider internals and separately deployed service code are outside this scope.",
    crypto,
  );
  for (const { path } of files) {
    if (!/\.(?:m?js)$/.test(path)) continue;
    if (/\bcrypto\.randomUUID\s*\(/.test(readFileSync(join(dist, path), "utf8"))) {
      // The JavaScript calls a browser API whose underlying RNG varies by platform.
      cbom.metadata.properties.push({ name: "sorane:browser:webcrypto-randomuuid", value: path });
    }
  }
  writeJson("cbom.json", cbom);
  writeJson("site-manifest.json", {
    version: 1,
    site: values.name,
    sources: values.source ?? [],
    files: listFiles(),
  });
}

const manifest = readJson(join(dist, manifestPath));
if (manifest.version !== 1 || !Array.isArray(manifest.files))
  throw new Error("Invalid site manifest");
if (values.source && JSON.stringify(manifest.sources) !== JSON.stringify(values.source)) {
  throw new Error("Site manifest does not match the expected build sources");
}
const actual = listFiles();
if (JSON.stringify(actual) !== JSON.stringify(manifest.files)) {
  throw new Error("Site files do not match the SHA-256 manifest");
}
console.log(`Verified ${actual.length} files in the static deployment manifest`);
