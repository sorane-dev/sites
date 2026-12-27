import { contentTypeForPath } from "../../core/src/mime-types.ts";

export function contentType(path: string): string {
  return contentTypeForPath(path);
}
