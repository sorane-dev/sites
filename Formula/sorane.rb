class Sorane < Formula
  desc "OKF-native static site generator"
  homepage "https://sorane.dev"
  url "https://registry.npmjs.org/@sorane/cli/-/cli-0.16.0.tgz"
  sha256 "b2e34aecd82ca3eb2ffcd2bb82058fde4b8e563d1c61cdb76e5c31b2109acc36"
  license "MIT"

  depends_on "node"

  def install
    # better-sqlite3 needs its install script to fetch or compile the native binding.
    system "npm", "install", *std_npm_args(ignore_scripts: false)
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match "usage: sorane", shell_output("#{bin}/sorane 2>&1")
  end
end
