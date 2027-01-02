export { runBuild } from "./build/build.ts";
export { mergeConfig, type MergeConfigInput } from "./config/config.ts";
export { resolveContact } from "./web/contact.ts";
export { normalizeOkfConfig } from "./config/okf-config.ts";
export {
  ODRL_POLICY_FILENAME,
  formatContentSignal,
  resolveExplicitPolicyUrl,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
} from "./opendata/usage-policy.ts";
export { validateSiteContent } from "./validate/validate-site.ts";
