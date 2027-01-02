import { contentTypeForPath } from "@sorane/core/workers";

export function contentType(path: string): string {
  return contentTypeForPath(path);
}
