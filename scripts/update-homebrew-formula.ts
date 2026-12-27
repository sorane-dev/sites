#!/usr/bin/env node
/**
 * Sync Formula/sorane.rb with the published @sorane/cli tarball URL and SHA-256.
 *
 * Usage:
 *   node scripts/update-homebrew-formula.ts [version]
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const pkg = JSON.parse(readFileSync(join(ROOT, "packages/cli/package.json"), "utf8")) as {
  version: string;
};
const version = process.argv[2] ?? pkg.version;
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  throw new Error(`invalid semver version: ${JSON.stringify(version)}`);
}
const url = `https://registry.npmjs.org/@sorane/cli/-/cli-${version}.tgz`;

const res = await fetch(url);
if (!res.ok) {
  throw new Error(`failed to fetch ${url}: HTTP ${res.status}`);
}
const bytes = Buffer.from(await res.arrayBuffer());
const sha256 = createHash("sha256").update(bytes).digest("hex");

const isV1OrLater = Number(version.split(".")[0]) >= 1;
const testBlock = isV1OrLater
  ? `  test do
    assert_match "usage: sorane", shell_output("#{bin}/sorane --help")
    assert_match "${version}", shell_output("#{bin}/sorane --version")
  end`
  : `  test do
    assert_match "usage: sorane", shell_output("#{bin}/sorane 2>&1")
  end`;

const formula = `class Sorane < Formula
  desc "OKF-native static site generator"
  homepage "https://sorane.dev"
  url "${url}"
  sha256 "${sha256}"
  license "MIT"

  depends_on "node"

  def install
    # better-sqlite3 needs its install script to fetch or compile the native binding.
    system "npm", "install", *std_npm_args(ignore_scripts: false)
    bin.install_symlink libexec.glob("bin/*")
  end

${testBlock}
end
`;

writeFileSync(join(ROOT, "Formula/sorane.rb"), formula, "utf8");
process.stdout.write(`Formula/sorane.rb updated to ${version} (sha256=${sha256})\n`);
