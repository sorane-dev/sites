import type { DiagramsConfig } from "../config/config.ts";
import { isGovXmlEnabled } from "./compile-gov-xml.ts";
import { isMermaidBuildEnabled } from "./compile-mermaid.ts";
import { isNativeFenceCompileEnabled } from "./compile-native-fences.ts";

export function needsAsyncDiagramCompile(config?: DiagramsConfig): boolean {
  return (
    isNativeFenceCompileEnabled(config) ||
    isGovXmlEnabled(config) ||
    isMermaidBuildEnabled(config)
  );
}
