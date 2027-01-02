import { tarEntries } from "@sorane/okf";

/**
 * Minimal POSIX ustar tar archive builder for OKF bundles.
 * Rejects control characters, absolute paths, backslashes, path traversal, and paths > 100 bytes.
 */
export function tarBytes(entries: Array<{ path: string; content: string }>): Buffer {
  return tarEntries(entries);
}
