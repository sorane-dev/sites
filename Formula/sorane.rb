class Sorane < Formula
  desc "OKF-native static site generator"
  homepage "https://sorane.dev"
  url "https://registry.npmjs.org/@sorane/cli/-/cli-1.0.0.tgz"
  sha256 "33eb03d5d4db31314aabc9f509d4a0f0577a74b251e53464546958accb377299"
  license "MIT"

  depends_on "node"

  def install
    # better-sqlite3 needs its install script to fetch or compile the native binding.
    system "npm", "install", *std_npm_args(ignore_scripts: false)
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match "usage: sorane", shell_output("#{bin}/sorane --help")
    assert_match "1.0.0", shell_output("#{bin}/sorane --version")
  end
end
