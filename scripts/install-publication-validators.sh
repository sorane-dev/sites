#!/usr/bin/env bash
# SPDX-License-Identifier: MIT OR Apache-2.0
set -euo pipefail
dest=${1:?expected validator installation directory}
mkdir -p "$dest"
dest="$(cd "$dest" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl --retry 3 --max-time 180 -fsSL -o "$tmp/epubcheck.zip" \
  https://github.com/w3c/epubcheck/releases/download/v5.4.0/epubcheck-5.4.0.zip
echo "33350c61038e71dfb3d45a76aed04bf5481e6d5500cb780f6e98db8bbd15a28c  $tmp/epubcheck.zip" | sha256sum -c -
unzip -qo "$tmp/epubcheck.zip" -d "$dest"
curl --retry 3 --max-time 180 -fsSL -o "$tmp/verapdf-installer.zip" https://software.verapdf.org/releases/1.30/verapdf-greenfield-1.30.4-installer.zip
echo "04415ef3f149526a3048b9889723e81320ddf013bd891bcc7f0f297f3eadcc23  $tmp/verapdf-installer.zip" | sha256sum -c -
unzip -q "$tmp/verapdf-installer.zip" -d "$tmp/extract"
cat > "$tmp/auto-install.xml" <<EOF
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<AutomatedInstallation langpack="eng">
  <com.izforge.izpack.panels.htmlhello.HTMLHelloPanel id="welcome"/>
  <com.izforge.izpack.panels.target.TargetPanel id="install_dir">
    <installpath>${dest}/verapdf</installpath>
  </com.izforge.izpack.panels.target.TargetPanel>
  <com.izforge.izpack.panels.packs.PacksPanel id="sdk_pack_select">
    <pack index="0" name="veraPDF GUI" selected="false"/>
    <pack index="1" name="veraPDF Mac and *nix Scripts" selected="true"/>
    <pack index="2" name="veraPDF Corpus and Validation Model" selected="false"/>
    <pack index="3" name="veraPDF Documentation" selected="false"/>
    <pack index="4" name="veraPDF Sample Plugins" selected="false"/>
  </com.izforge.izpack.panels.packs.PacksPanel>
  <com.izforge.izpack.panels.install.InstallPanel id="install"/>
  <com.izforge.izpack.panels.finish.FinishPanel id="finish"/>
</AutomatedInstallation>
EOF
mkdir -p "$dest/verapdf"
installer_dir="$(find "$tmp/extract" -maxdepth 2 -name "verapdf-install" -printf '%h\n' | head -n 1)"
"$installer_dir/verapdf-install" "$tmp/auto-install.xml"
test -x "$dest/verapdf/verapdf"
test -f "$dest/epubcheck-5.4.0/epubcheck.jar"
