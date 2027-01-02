class Sorane < Formula
  desc "OKF-native static site generator"
  homepage "https://sorane.dev"
  url "https://registry.npmjs.org/@sorane/cli/-/cli-1.1.1.tgz"
  sha256 "c246e04aed29db7bcdb5aa356b9370b292e1410594aade5e34f5e9ca0c153b33"
  license "MIT"

  depends_on "node"

  def install
    # better-sqlite3 needs its install script to fetch or compile the native binding.
    system "npm", "install", *std_npm_args(ignore_scripts: false)
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match "usage: sorane", shell_output("#{bin}/sorane --help")
    assert_match "1.1.1", shell_output("#{bin}/sorane --version")
  end
end
