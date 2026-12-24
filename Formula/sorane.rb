class Sorane < Formula
  desc "OKF-native static site generator"
  homepage "https://sorane.dev"
  url "https://registry.npmjs.org/@sorane/cli/-/cli-0.11.0.tgz"
  sha256 "190f4ece920f6a8c56398bc4993c0b3667369f2a56f1a90caf23a5f78d673b4e"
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
