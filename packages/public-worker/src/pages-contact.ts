import { receiveContact } from "./contact.ts";
import { deliverContactNotifications } from "./contact-notifications.ts";
import { handleZeroTrustProxyRequest, type RevocationProxyEnv } from "./revocation-proxy.ts";

/** A same-origin API alongside Pages; no static content or admin cookies here. */
export default {
  async fetch(request, env, ctx): Promise<Response> {
    const headers = {
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "X-Robots-Tag": "noindex, nofollow",
    };
    const error = (status: number) =>
      Response.json(
        { error: status === 404 ? "not_found" : "service_unavailable" },
        { status, headers },
      );
    try {
      const url = new URL(request.url),
        site = String(env.CONTACT_SITE_ID);
      const origins: unknown = JSON.parse(env.CONTACT_ORIGINS);
      if (
        !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(site) ||
        !Array.isArray(origins) ||
        !origins.length ||
        origins.length > 8 ||
        origins.some(
          (value) =>
            typeof value !== "string" ||
            new URL(value).origin !== value ||
            !value.startsWith("https://"),
        )
      )
        return error(503);
      if (!origins.includes(url.origin)) return error(404);
      const proxyResponse = await handleZeroTrustProxyRequest(
        request,
        env as SoranePagesContactEnv & RevocationProxyEnv,
      );
      if (proxyResponse) return proxyResponse;
      if (url.pathname !== "/_contact" || url.search) return error(404);
      if (request.method !== "POST")
        return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
      const policy = await env.DB.withSession("first-primary")
        .prepare(`SELECT policy_digest FROM pages_contact_publication
        WHERE site_id=? AND origin=? AND enabled=1 AND EXISTS(SELECT 1 FROM site_member WHERE site_id=? AND role='owner')`)
        .bind(site, url.origin, site)
        .first<{ policy_digest: string }>();
      if (!policy || !/^[0-9a-f]{64}$/.test(policy.policy_digest)) return error(404);
      const pepper = (env as SoranePagesContactEnv & { CONTACT_IP_PEPPER?: string })
        .CONTACT_IP_PEPPER;
      return await receiveContact(
        request,
        { DB: env.DB, PUBLIC_ORIGIN: url.origin, CONTACT_IP_PEPPER: pepper },
        site,
        policy.policy_digest,
        "pages",
        (receipt) => {
          if (env.NOTIFY) ctx.waitUntil(deliverContactNotifications(env, site, 1, receipt));
        },
      );
    } catch {
      return error(503);
    }
  },
  async scheduled(_event, env): Promise<void> {
    await deliverContactNotifications(env, String(env.CONTACT_SITE_ID));
  },
} satisfies ExportedHandler<SoranePagesContactEnv>;
