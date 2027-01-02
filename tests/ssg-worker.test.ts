import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { build } from "esbuild";
import { setTimeout as delay } from "node:timers/promises";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Miniflare,
  convertV4MiniflareOptions,
  Response as MFResponse,
  type RequestInit as MFRequestInit,
} from "miniflare";
import { bundleWorker, engineId } from "../packages/ssg-worker/scripts/bundle.ts";
import { pushSources } from "../packages/ssg-worker/scripts/push-sources.ts";
import { fixture, now, ORIGIN } from "./helpers/admin-fixture.ts";

const PUBLIC = "https://public.sorane.example";
const sha = (kind: string, data: Buffer) =>
  createHash("sha1").update(`${kind} ${data.length}\0`).update(data).digest("hex");
const sha256Hex = (data: string) => createHash("sha256").update(data).digest("hex");
type Entry = { name: string; mode: string; hash: string; type: string };
type Repo = { tree: string; trees: Record<string, Entry[]>; blobs: Record<string, string> };
function repository(files: Record<string, string>, modes: Record<string, string> = {}): Repo {
  const blobs: Repo["blobs"] = {},
    trees: Repo["trees"] = {};
  function tree(prefix: string): string {
    const names = [
      ...new Set(
        Object.keys(files)
          .filter((p) => p.startsWith(prefix))
          .map((p) => p.slice(prefix.length).split("/")[0]),
      ),
    ];
    const entries = names
      .map((name): Entry => {
        const path = prefix + name;
        if (files[path] === undefined)
          return { name, mode: "40000", type: "tree", hash: tree(path + "/") };
        const data = Buffer.from(files[path]),
          hash = sha("blob", data),
          mode = modes[path] ?? "100644";
        blobs[hash] = data.toString("base64");
        return { name, mode, hash, type: mode === "120000" ? "symlink" : "blob" };
      })
      .sort((a, b) =>
        Buffer.compare(
          Buffer.from(a.name + (a.type === "tree" ? "/" : "\0")),
          Buffer.from(b.name + (b.type === "tree" ? "/" : "\0")),
        ),
      );
    const bytes = Buffer.concat(
      entries.map((e) =>
        Buffer.concat([Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.hash, "hex")]),
      ),
    );
    const hash = sha("tree", bytes);
    trees[hash] = entries;
    return hash;
  }
  return { tree: tree(""), trees, blobs };
}
const markdown = (profile = "0.1", title = "Hello Artifacts") =>
  `---\ntype: article\ntitle: ${title}\ntimestamp: 2026-10-08T00:00:00Z\nprofile: sorane-okf/${profile}\n---\n\n# ${title}\n\nBuilt by the real sorane engine.\n`;
const files = {
  "sorane.yaml": "site:\n  title: Artifacts test\n",
  "content/index.md":
    "---\ntype: index\ntitle: Artifacts site\nprofile: sorane-okf/0.1\n---\n\nWelcome.\n",
  "content/hello.md": markdown(),
  "static/note.txt": "inert asset",
};
const pushSource = {
  site: "alpha",
  repository: "alpha",
  repositoryId: "immutable-repository-id",
  ref: "refs/heads/main",
  accountId: "1".repeat(32),
  subscriptionId: "2".repeat(32),
  enabledAt: 1,
};
test("push configuration is opt-in, bounded and pins each source", () => {
  assert.deepEqual(pushSources("[]"), []);
  assert.deepEqual(pushSources(JSON.stringify([pushSource])), [pushSource]);
  for (const value of [
    [{ ...pushSource, ref: "refs/heads/../other" }],
    [{ ...pushSource, subscriptionId: "any" }],
    [{ ...pushSource, extra: true }],
    [pushSource, pushSource],
    [pushSource, { ...pushSource, site: "beta" }],
    Array(11).fill(pushSource),
    [{ ...pushSource, enabledAt: 0 }],
  ])
    assert.throws(() => pushSources(JSON.stringify(value)));
});

test("Workers filesystem confines asynchronous builds and guards both copy paths", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sorane-worker-test-")),
    entry = join(dir, "worker.ts");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const guard = new URL("../packages/ssg-worker/src/safe-fs.ts", import.meta.url).pathname;
  writeFileSync(
    entry,
    `import {isolated} from ${JSON.stringify(guard)};
    import {mkdirSync,writeFileSync,readFileSync,copyFileSync,existsSync} from 'node:fs';
    export default {async fetch(request){const root='/tmp'+new URL(request.url).pathname;return isolated(root,async()=>{
      mkdirSync(root,{recursive:true});writeFileSync(root+'/local','private data');await Promise.resolve();
      const blocked=[];for(const run of [()=>readFileSync('/bundle/private'),()=>writeFileSync(root+'/../escape','x'),
        ()=>copyFileSync('/bundle/private',root+'/copy'),()=>copyFileSync(root+'/local','/tmp/escape')]){
        try{run();blocked.push(false)}catch(e){blocked.push(e.message==='filesystem_path_outside_build')}
      }return Response.json({blocked,ancestor:existsSync('/tmp'),local:String(readFileSync(root+'/local'))});
    })}};`,
  );
  const output = await bundleWorker(entry),
    mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: output.outputFiles[0].text,
        compatibilityDate: "2026-10-08",
        compatibilityFlags: ["nodejs_compat", "disallow_importable_env"],
      }),
    );
  t.after(() => mf.dispose());
  const responses = await Promise.all([
    mf.dispatchFetch("https://test.example/first"),
    mf.dispatchFetch("https://test.example/second"),
  ]);
  for (const response of responses)
    assert.deepEqual(await response.json(), {
      blocked: [true, true, true, true],
      ancestor: false,
      local: "private data",
    });
});

test("Artifacts → actual sorane engine → preview → exact candidate approval → R2 publication", async (t) => {
  const commits: Record<string, Repo> = {};
  function add(source: Record<string, string>, modes?: Record<string, string>) {
    const id = randomUUID().replaceAll("-", "") + "a".repeat(8);
    commits[id] = repository(source, modes);
    return id;
  }
  const good = add(files),
    invalid = add({
      ...files,
      "content/hello.md":
        "---\ntype: article\nprofile: sorane-okf/9.9\n---\n\nUnsupported profile.",
    });
  const unsafe = add({
    ...files,
    "content/hello.md": markdown() + "\n[unsafe](javascript:alert(1))",
  });
  const symlink = add({ ...files, leak: "/bundle/secret" }, { leak: "120000" });
  const traversal = add({ ...files, "sorane.yaml": "build:\n  content_dir: ../secret\n" });
  const reservedStatic = add({ ...files, "sorane.yaml": "build:\n  static_dir: assets\n" });
  const activeStatic = add({ ...files, "static/evil.svg": "<svg onload='alert(1)'/>" });
  const fonts = add({ ...files, "sorane.yaml": "fonts:\n  enabled: true\n" });
  const large = add({ ...files, "static/large.txt": "x".repeat(262145) });
  const corrupt = add(files);
  const blob = Object.keys(commits[corrupt].blobs)[0];
  commits[corrupt].blobs[blob] = Buffer.from("wrong bytes").toString("base64");
  const badTree = add(files);
  commits[badTree].trees[commits[badTree].tree][0].name = "tampered";
  const v2 = add({ ...files, "content/hello.md": markdown("0.2", "Profile two") });
  const v3 = add({ ...files, "content/hello.md": markdown("0.3", "Profile three") });
  const automatic = add({
    ...files,
    "content/hello.md": markdown("0.1", "Push-triggered proposal"),
  });
  const refusedPush = add({ ...files, "content/hello.md": markdown("0.1", "Refused push") });
  const rollbackPush = add({ ...files, "content/hello.md": markdown("0.1", "Rollback push") });
  const nativeContact = add({
    ...files,
    "sorane.yaml":
      "design_system: guide\nsite:\n  title: Native contact\n  contact:\n    page: contact.html\n    form:\n      enabled: true\n  footer:\n    show_contact: true\n",
    "DesignSystems/guide/tokens.yaml": "colors:\n  link: '#164a8a'\n",
    "content/contact.md": markdown("0.1", "Native inquiry"),
  });
  const cmsBase = add({
    ...files,
    "content/search.md":
      "---\ntype: article\nprofile: sorane-okf/0.1\nview: search\ntitle: Search\n---\n",
  });
  const policyCatalog = add({
    "sorane.yaml":
      "site:\n  title: Policy Open Data\n  organization:\n    name: Example Agency\n    url: https://public.sorane.example\n  open_data:\n    dcat_catalog: true\n  mcp:\n    enabled: true\n  websub_hub: https://hub.sorane.example/\n  usage_policy:\n    tdm: deny\n    ai_training: deny\n    ai_input: allow\n    search: allow\n    rules:\n      - location: /public-*\n        tdm: allow\n        ai_training: allow\nbuild:\n  outputs:\n    md_alternate: true\n    catalog: true\n    llms_txt: true\n    feed: true\n",
    "content/index.md":
      "---\ntype: index\ntitle: Policy Open Data\nprofile: sorane-okf/0.3\n---\n\nWelcome.\n",
    "content/open-data/public-note.md":
      "---\ntype: article\ntitle: Open Note\nprofile: sorane-okf/0.3\n---\n\nAllowed for TDM.\n",
    "content/city-data.md":
      "---\ntype: dataset\ntitle: City Data\ndescription: Metrics\nresource: https://public.sorane.example/data/city\nlicense: CC-BY-4.0\nprofile: sorane-okf/0.3\npublisher:\n  name: Example Agency\ndistributions:\n  - title: CSV\n    format: csv\n    accessURL: /static/city.csv\n    checksum: sha256:0123456789abcdef\n---\n\nCity metrics.\n",
    "static/city.csv": "id,val\n1,42\n",
  });
  const sourceScript = `import {WorkerEntrypoint,RpcTarget} from 'cloudflare:workers';
    const commits=${JSON.stringify(commits)};
    class Repo extends RpcTarget {
      constructor(){super();this.current=null;}
      info(){return {name:'alpha',id:'immutable-repository-id'};}
      readCommit(hash){const c=this.current=commits[hash];return c?{hash,treeHash:c.tree,committedAt:1}:null;}
      readTree(hash){return this.current?.trees[hash]??null;}
      readBlob(hash){const b=this.current?.blobs[hash];return b?new Blob([Uint8Array.from(atob(b),ch=>ch.charCodeAt(0))]):null;}
    }
    export default class Source extends WorkerEntrypoint {get(name){if(name!=='alpha')throw Error('unknown repo');return new Repo();}}
  `;
  const ssg = await bundleWorker();
  const probeDir = mkdtempSync(join(tmpdir(), "sorane-push-test-"));
  t.after(() => rmSync(probeDir, { recursive: true, force: true }));
  const probeEntry = join(probeDir, "worker.ts");
  writeFileSync(
    probeEntry,
    `import {admitPush} from ${JSON.stringify(new URL("../packages/ssg-worker/src/push.ts", import.meta.url).pathname)};
    export default {async fetch(request,env){try{return Response.json({proposal:await admitPush(await request.json(),env)});}catch{return new Response('Admission refused',{status:503});}}};`,
  );
  const probe = await bundleWorker(probeEntry);
  const publicBundle = await build({
    entryPoints: [new URL("../packages/public-worker/src/worker.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    target: "es2023",
  });
  const common = {
    modules: true,
    compatibilityDate: "2026-10-08",
    compatibilityFlags: ["nodejs_compat", "disallow_importable_env"],
  };
  let feedVersion = 1,
    feedFailure = false,
    feedRequests = 0;
  let mirrorPath = "/release#notes";
  const f = await fixture(t, {
    engine: engineId(),
    bucket: "pipeline-bucket",
    sourceService: { name: "builder", entrypoint: "ContentSource" },
    bindings: { SOURCE_FEED_ORIGINS: "https://feeds.example" },
    feed: (request) => {
      if (request.url === "https://feeds.example/bulletin.atom") {
        return new MFResponse(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>alternate-id</id>
          <title>Independent bulletin</title><link href="${mirrorPath}"/><updated>2026-12-02T00:00:00Z</updated>
        </entry></feed>`);
      }
      assert.equal(request.url, "https://feeds.example/releases.atom");
      feedRequests++;
      if (feedFailure) return new MFResponse("Unavailable", { status: 503 });
      const etag = `"release-${feedVersion}"`;
      if (request.headers.get("If-None-Match") === etag)
        return new MFResponse(null, { status: 304 });
      return new MFResponse(
        `<feed xmlns="http://www.w3.org/2005/Atom">
        <entry><id>previous</id><title>Before the date boundary</title><link href="/old"/><updated>2026-11-30T14:59:59Z</updated></entry>
        <entry><id>good</id><title>Official release ${feedVersion}</title><link href="/release"/><updated>2026-11-30T15:00:00Z</updated></entry>
        <entry><id>undated</id><title>Needs a date</title><link href="/undated"/></entry>
      </feed>`,
        { headers: { ETag: etag, "Content-Type": "application/atom+xml" } },
      );
    },
    workers: [
      { ...common, name: "source", script: sourceScript },
      {
        ...common,
        name: "push-probe",
        script: probe.outputFiles[0].text,
        d1Databases: { DB: "pipeline-db" },
        bindings: {
          ARTIFACTS_NAMESPACE: "test-namespace",
          ARTIFACTS_PUSH_SOURCES: JSON.stringify([pushSource]),
        },
        serviceBindings: { ARTIFACTS: "source" },
      },
      {
        ...common,
        name: "builder",
        script: ssg.outputFiles[0].text,
        d1Databases: { DB: "pipeline-db" },
        r2Buckets: { BUILDS: "pipeline-bucket" },
        bindings: {
          ARTIFACTS_NAMESPACE: "test-namespace",
          PUBLIC_ORIGIN: PUBLIC,
          BUILD_QUEUE_NAME: "test-builds",
          ARTIFACTS_PUSH_SOURCES: JSON.stringify([pushSource]),
        },
        serviceBindings: { ARTIFACTS: "source" },
        queueConsumers: { "test-builds": { maxBatchSize: 1, maxBatchTimeout: 0, maxRetries: 0 } },
        outboundService: () => {
          assert.fail("content builds must not make outbound HTTP requests");
          return new MFResponse("blocked", { status: 403 });
        },
      },
      {
        ...common,
        name: "public",
        routes: [PUBLIC + "/*"],
        script: publicBundle.outputFiles[0].text,
        d1Databases: { DB: "pipeline-db" },
        r2Buckets: { BUILDS: "pipeline-bucket" },
        bindings: { PUBLIC_ORIGIN: PUBLIC },
      },
    ],
  });
  await f.seedSite("alpha", {
    editor: "editor",
    publisher: "publisher",
    owner: "owner",
    viewer: "viewer",
  });
  const editor = await f.login("editor"),
    publisher = await f.login("publisher"),
    owner = await f.login("owner"),
    viewer = await f.login("viewer");
  let publicWorker = await f.mf.getWorker("public"),
    bucket = await f.mf.getR2Bucket("BUILDS", "public");
  const fetchPublic = (path: string, init?: MFRequestInit) =>
    publicWorker.fetch(new URL(path, PUBLIC).href, init);
  const revision = async () =>
    await f.db.prepare("SELECT revision FROM site WHERE id='alpha'").first<number>("revision");
  async function submit(commit: string) {
    const id = randomUUID();
    const response = await editor.post("/api/sites/alpha/proposals", {
      operationId: id,
      revision: await revision(),
      commit,
      message: "Build and review",
    });
    assert.equal(response.status, 201, await response.text());
    return id;
  }
  async function completed(id: string) {
    for (let i = 0; i < 100; i++) {
      const row = await f.db
        .prepare("SELECT * FROM build_job WHERE proposal_id=?")
        .bind(id)
        .first<Record<string, unknown>>();
      if (row?.status === "ready" || row?.status === "failed") return row;
      await delay(50);
    }
    assert.fail("build did not finish");
  }
  const id = await submit(good),
    ready = await completed(id),
    candidate = String(ready.candidate_digest);
  assert.equal(ready.status, "ready", JSON.stringify(ready));
  assert.equal(ready.engine_id, engineId());
  assert.equal(ready.tree_hash, commits[good].tree);
  assert.equal(ready.repository_id, "immutable-repository-id");
  assert.equal((await fetchPublic("/alpha/")).status, 404, "build completion does not publish");
  const path = `/api/sites/alpha/proposals/${id}`;
  await t.test(
    "browser preview forms provide a link without a cross-origin form redirect",
    async () => {
      const response = await f.request(path + "/preview", {
        method: "POST",
        headers: {
          Cookie: owner.cookie,
          Origin: ORIGIN,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ csrf: owner.headers["X-CSRF-Token"] }).toString(),
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Location"), null);
      assert.match(
        response.headers.get("Content-Security-Policy")!,
        /form-action 'self' https:\/\/mikaki\.example;/,
      );
      const html = await response.text();
      const url = /href="(https:\/\/public\.sorane\.example\/preview\/[^\"]+)"/.exec(html)?.[1];
      assert.ok(url);
      assert.match(html, /rel="noreferrer"/);
      assert.equal((await publicWorker.fetch(url)).status, 200);
      assert.equal((await fetchPublic("/alpha/")).status, 404, "preview must not publish");
    },
  );
  await t.test(
    "preview serves generated HTML and assets using a short-lived, session-bound ticket",
    async () => {
      const response = await viewer.post(path + "/preview", {});
      assert.equal(response.status, 201);
      const ticket = (await response.json()) as { url: string; expires_at: number };
      assert.ok(ticket.expires_at <= now() + 60);
      const preview = await publicWorker.fetch(ticket.url);
      assert.equal(preview.status, 200);
      assert.equal(preview.headers.get("Cache-Control"), "no-store");
      assert.equal(preview.headers.get("X-Sorane-Candidate"), candidate);
      assert.match(await preview.text(), /Hello Artifacts/);
      const page = await publicWorker.fetch(ticket.url + "hello.html");
      assert.match(await page.text(), /Built by the real sorane engine/);
      assert.equal(
        await (await publicWorker.fetch(ticket.url + "static/note.txt")).text(),
        "inert asset",
      );
      assert.equal((await publicWorker.fetch(ticket.url.replace(/.$/, "x/"))).status, 404);
      assert.equal((await publicWorker.fetch(ticket.url + "_headers")).status, 404);
      await f.backchannel(viewer.sid);
      assert.equal(
        (await publicWorker.fetch(ticket.url)).status,
        404,
        "logout invalidates existing tickets",
      );
    },
  );
  await t.test("only the exact ready candidate and current engine can be approved", async () => {
    const value = {
      operationId: randomUUID(),
      revision: await revision(),
      commit: good,
      candidate,
    };
    assert.equal((await editor.post(path + "/approve", value)).status, 403);
    assert.equal(
      (await publisher.post(path + "/approve", { ...value, candidate: "0".repeat(64) })).status,
      409,
    );
    await f.reconfigure({ EXPECTED_ENGINE: "0".repeat(64) });
    assert.equal((await publisher.post(path + "/approve", value)).status, 409);
    await f.reconfigure({ EXPECTED_ENGINE: engineId() });
    publicWorker = await f.mf.getWorker("public");
    bucket = await f.mf.getR2Bucket("BUILDS", "public");
    const response = await publisher.post(path + "/approve", value);
    assert.equal(response.status, 201, await response.clone().text());
    assert.equal(((await response.json()) as { deployed: boolean }).deployed, true);
    assert.equal((await publisher.post(path + "/approve", value)).status, 200);
    const output = await fetchPublic("/alpha/hello.html");
    assert.equal(output.status, 200);
    assert.match(await output.text(), /Hello Artifacts/);
    assert.equal(output.headers.get("X-Sorane-Candidate"), candidate);
    assert.equal(
      (
        await fetchPublic("/alpha/hello.html", {
          headers: { "If-None-Match": output.headers.get("ETag")! },
        })
      ).status,
      304,
    );
    const etag = output.headers.get("ETag")!;
    for (const value of [`W/${etag}`, `"other,tag", W/${etag}`, "*"]) {
      const cached = await fetchPublic("/alpha/hello.html", {
        headers: { "If-None-Match": value },
      });
      assert.equal(cached.status, 304);
      assert.equal((await cached.arrayBuffer()).byteLength, 0);
      assert.equal(cached.headers.get("X-Sorane-Candidate"), candidate);
    }
    for (const value of ['W/"other"', `${etag}junk`, `${etag},`])
      assert.equal(
        (await fetchPublic("/alpha/hello.html", { headers: { "If-None-Match": value } })).status,
        200,
      );
    assert.equal(
      (
        await fetchPublic("/alpha/hello.html", {
          method: "HEAD",
          headers: { "If-None-Match": `W/${etag}` },
        })
      ).status,
      304,
    );
    assert.equal((await fetchPublic("/alpha/hello.html", { method: "HEAD" })).status, 200);
    assert.equal((await fetchPublic("/alpha/", { method: "POST" })).status, 405);
    await assert.rejects(
      f.db
        .prepare("UPDATE build_job SET candidate_digest=? WHERE proposal_id=?")
        .bind("1".repeat(64), id)
        .run(),
      /immutable/,
    );
    await assert.rejects(
      f.db.prepare("UPDATE site SET artifact_repository='other' WHERE id='alpha'").run(),
      /immutable/,
    );
  });
  await t.test(
    "invalid, oversized, escaped and inconsistent source never replaces publication",
    async () => {
      for (const [commit, expected] of [
        [invalid, "validation_failed"],
        [unsafe, "validation_failed"],
        [symlink, "source_symlink_or_submodule"],
        [traversal, "invalid_build_directory"],
        [reservedStatic, "invalid_build_directory"],
        [activeStatic, "active_static_asset_disallowed"],
        [fonts, "feature_requires_linux_build_profile"],
        [large, "source_size_limit"],
        [corrupt, "blob_hash_mismatch"],
        [badTree, "tree_hash_mismatch"],
      ]) {
        const badId = await submit(commit),
          job = await completed(badId);
        assert.equal(job.status, "failed", JSON.stringify(job));
        assert.equal(job.error, expected);
        assert.equal(job.candidate_digest, null);
        assert.equal(
          (
            await publisher.post(`/api/sites/alpha/proposals/${badId}/approve`, {
              operationId: randomUUID(),
              revision: await revision(),
              commit,
              candidate,
            })
          ).status,
          409,
        );
        assert.equal((await fetchPublic("/alpha/")).headers.get("X-Sorane-Candidate"), candidate);
      }
      for (const commit of [v2, v3])
        assert.equal(
          (await completed(await submit(commit))).status,
          "ready",
          "precompiled profile validators work in workerd",
        );
    },
  );
  const event = (commit: string) => ({
    type: "cf.artifacts.repo.pushed",
    source: { type: "artifacts.repo", namespace: "test-namespace", repoName: "alpha" },
    payload: { ref: "refs/heads/main", before: good, after: commit },
    metadata: {
      accountId: pushSource.accountId,
      eventSubscriptionId: pushSource.subscriptionId,
      eventSchemaVersion: 1,
      eventTimestamp: new Date().toISOString(),
    },
  });
  const probePush = async (value: unknown) =>
    (await f.mf.getWorker("push-probe")).fetch("https://fixture.example/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
  await t.test(
    "a real Queue event admits an audited service proposal once and leaves publication unchanged",
    async () => {
      const producer = await f.mf.getQueueProducer("BUILD_QUEUE", "admin"),
        before = await revision();
      await Promise.all([producer.send(event(automatic)), producer.send(event(automatic))]);
      let proposal: string | null = null;
      for (let i = 0; i < 100 && !proposal; i++) {
        proposal = await f.db
          .prepare("SELECT proposal_id FROM artifact_push WHERE commit_id=?")
          .bind(automatic)
          .first<string>("proposal_id");
        if (!proposal) await delay(50);
      }
      assert.ok(proposal);
      const job = await completed(proposal);
      assert.equal(job.status, "ready");
      assert.notEqual(job.candidate_digest, candidate);
      assert.equal(await revision(), before! + 1);
      const audit = await f.db
        .prepare("SELECT actor_kind,actor_sub FROM admin_operation WHERE id=?")
        .bind(proposal)
        .first();
      assert.deepEqual(audit, {
        actor_kind: "artifacts",
        actor_sub: `artifacts:${pushSource.subscriptionId}`,
      });
      assert.equal(
        await f.db
          .prepare("SELECT expected_repository_id FROM proposal WHERE id=?")
          .bind(proposal)
          .first<string>("expected_repository_id"),
        pushSource.repositoryId,
      );
      assert.equal((await fetchPublic("/alpha/")).headers.get("X-Sorane-Candidate"), candidate);
      const html = await (await owner.get("/sites/alpha?view=review")).text();
      assert.match(html, /Artifactsのpushで自動作成/);
      await assert.rejects(
        f.db
          .prepare(
            "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at,actor_kind) VALUES(?,'alpha','service','proposal.approve','{}',1,1,'artifacts')",
          )
          .bind(randomUUID())
          .run(),
        /Artifacts can only submit/,
      );
    },
  );
  await t.test(
    "wrong sources, subscriptions, accounts, refs and event schemas admit no work",
    async () => {
      const before = await revision(),
        base = event(refusedPush);
      for (const value of [
        { ...base, type: "cf.artifacts.repo.deleted" },
        { ...base, source: { ...base.source, namespace: "other" } },
        { ...base, source: { ...base.source, repoName: "other" } },
        { ...base, payload: { ...base.payload, ref: "refs/heads/other" } },
        { ...base, payload: { ...base.payload, after: "0".repeat(40) } },
        { ...base, metadata: { ...base.metadata, accountId: "3".repeat(32) } },
        { ...base, metadata: { ...base.metadata, eventSubscriptionId: "3".repeat(32) } },
        { ...base, metadata: { ...base.metadata, eventSchemaVersion: 2 } },
        { ...base, metadata: { ...base.metadata, eventTimestamp: "1970-01-01T00:00:00Z" } },
      ]) {
        const response = await probePush(value);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { proposal: null });
      }
      assert.equal(await revision(), before);
      assert.equal(
        await f.db
          .prepare("SELECT count(*) AS n FROM artifact_push WHERE commit_id=?")
          .bind(refusedPush)
          .first<number>("n"),
        0,
      );
    },
  );
  await t.test("push receipt failure rolls back proposal, audit, job and revision", async () => {
    const before = await revision(),
      auditCount = await f.db
        .prepare("SELECT count(*) AS n FROM admin_operation")
        .first<number>("n"),
      jobCount = await f.db.prepare("SELECT count(*) AS n FROM build_job").first<number>("n");
    await f.db
      .prepare(
        "CREATE TRIGGER refuse_push BEFORE INSERT ON artifact_push BEGIN SELECT RAISE(ABORT,'receipt unavailable'); END",
      )
      .run();
    assert.equal((await probePush(event(rollbackPush))).status, 503);
    assert.equal(await revision(), before);
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM proposal WHERE commit_id=?")
        .bind(rollbackPush)
        .first<number>("n"),
      0,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM admin_operation").first<number>("n"),
      auditCount,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM build_job").first<number>("n"),
      jobCount,
    );
    await f.db.prepare("DROP TRIGGER refuse_push").run();
  });
  const hashText = (text: string) => createHash("sha256").update(text).digest("hex");
  const draftValue = async (changes: unknown[], repositoryId = "immutable-repository-id") => ({
    operationId: randomUUID(),
    revision: await revision(),
    commit: good,
    message: "Manuscript draft",
    repositoryId,
    changes,
  });
  const draftText = markdown("0.1", "Reviewed manuscript");
  let draftProposal = "",
    draftCandidate = "";
  await t.test(
    "a Markdown replacement is built from the exact base and previewed without Git or publication writes",
    async () => {
      const changes = [
        { path: "content/hello.md", before: hashText(files["content/hello.md"]), text: draftText },
        { path: "content/new.md", before: null, text: markdown("0.1", "New draft article") },
      ];
      const value = await draftValue(changes),
        response = await owner.post("/api/sites/alpha/drafts", value);
      assert.equal(response.status, 201, await response.clone().text());
      draftProposal = value.operationId;
      const receipt = (await response.json()) as { draft_digest: string },
        job = await completed(draftProposal);
      assert.equal(job.status, "ready", JSON.stringify(job));
      draftCandidate = String(job.candidate_digest);
      assert.notEqual(draftCandidate, candidate);
      const manifest = JSON.parse(await (await bucket.get(`manifests/${draftCandidate}`))!.text());
      assert.equal(manifest.commit, good);
      assert.equal(manifest.tree, commits[good].tree);
      assert.equal(manifest.repository, "immutable-repository-id");
      assert.deepEqual(manifest.draft, { schema: 1, digest: receipt.draft_digest });
      assert.equal(
        (await fetchPublic("/alpha/hello.html")).headers.get("X-Sorane-Candidate"),
        candidate,
      );
      const preview = await owner.post(`/api/sites/alpha/proposals/${draftProposal}/preview`, {});
      assert.equal(preview.status, 201);
      const ticket = (await preview.json()) as { url: string };
      assert.match(
        await (await publicWorker.fetch(ticket.url + "hello.html")).text(),
        /Reviewed manuscript/,
      );
      assert.match(
        await (await publicWorker.fetch(ticket.url + "new.html")).text(),
        /New draft article/,
      );
      assert.equal(
        files["content/hello.md"].includes("Reviewed manuscript"),
        false,
        "the Artifacts fixture remains unchanged",
      );
      assert.equal(
        (
          await publisher.post(`/api/sites/alpha/proposals/${draftProposal}/approve`, {
            operationId: randomUUID(),
            revision: await revision(),
            commit: good,
            candidate,
          })
        ).status,
        409,
      );
    },
  );
  await t.test(
    "draft source identity, path boundaries and before hashes are checked by the actual builder",
    async () => {
      for (const [changes, repo, reason] of [
        [
          [
            {
              path: "content/hello.md",
              before: hashText(files["content/hello.md"]),
              text: draftText,
            },
          ],
          "substituted-repository",
          "repository_identity_mismatch",
        ],
        [
          [{ path: "content/hello.md", before: "0".repeat(64), text: draftText }],
          "immutable-repository-id",
          "draft_base_mismatch",
        ],
        [
          [{ path: "content/hello.md", before: null, text: draftText }],
          "immutable-repository-id",
          "draft_base_mismatch",
        ],
        [
          [{ path: "README.md", before: null, text: "outside content" }],
          "immutable-repository-id",
          "draft_path_not_content",
        ],
        [
          [
            {
              path: "content/hello.md",
              before: hashText(files["content/hello.md"]),
              text: markdown() + "\n[bad](javascript:alert(1))",
            },
          ],
          "immutable-repository-id",
          "validation_failed",
        ],
      ] as const) {
        const value = await draftValue([...changes], repo),
          response = await owner.post("/api/sites/alpha/drafts", value);
        assert.equal(response.status, 201);
        const job = await completed(value.operationId);
        assert.equal(job.status, "failed", JSON.stringify(job));
        assert.equal(job.error, reason);
        assert.equal(job.candidate_digest, null);
        assert.equal((await fetchPublic("/alpha/")).headers.get("X-Sorane-Candidate"), candidate);
      }
      const deleted = await draftValue([
        { path: "content/hello.md", before: hashText(files["content/hello.md"]), text: null },
      ]);
      assert.equal((await owner.post("/api/sites/alpha/drafts", deleted)).status, 201);
      assert.equal((await completed(deleted.operationId)).status, "ready");
      const preview = await owner.post(
          `/api/sites/alpha/proposals/${deleted.operationId}/preview`,
          {},
        ),
        ticket = (await preview.json()) as { url: string };
      assert.equal((await publicWorker.fetch(ticket.url + "hello.html")).status, 404);
    },
  );
  await t.test(
    "missing or corrupted retained draft data never falls back to a plain commit build",
    async () => {
      const payload = JSON.stringify({
          schema: 1,
          repository: "immutable-repository-id",
          changes: [
            {
              path: "content/hello.md",
              before: hashText(files["content/hello.md"]),
              text: draftText,
            },
          ],
        }),
        digest = hashText(payload);
      for (const [expected, stored, body] of [
        [digest, null, null],
        [digest, "0".repeat(64), payload],
        [digest, digest, payload.replace("Reviewed manuscript", "Substituted text")],
      ] as const) {
        const proposal = randomUUID();
        await f.db.batch([
          f.db
            .prepare(
              "INSERT INTO admin_operation(id,site_id,actor_sub,action,payload,site_revision,created_at) VALUES(?,'alpha','owner','proposal.submit','{}',1,1)",
            )
            .bind(proposal),
          f.db
            .prepare(
              "INSERT INTO proposal(id,site_id,commit_id,message,submitted_by,created_at,expected_repository_id,draft_digest) VALUES(?,'alpha',?,'Integrity fixture','owner',1,'immutable-repository-id',?)",
            )
            .bind(proposal, good, expected),
          ...(stored
            ? [
                f.db
                  .prepare("INSERT INTO proposal_draft(proposal_id,digest,payload) VALUES(?,?,?)")
                  .bind(proposal, stored, body),
              ]
            : []),
          f.db.prepare("INSERT INTO build_job(proposal_id) VALUES(?)").bind(proposal),
        ]);
        await (await f.mf.getQueueProducer("BUILD_QUEUE", "admin")).send({ proposalId: proposal });
        const job = await completed(proposal);
        assert.equal(job.status, "failed");
        assert.equal(job.error, "draft_digest_mismatch");
        assert.equal(job.candidate_digest, null);
        assert.equal((await fetchPublic("/alpha/")).headers.get("X-Sorane-Candidate"), candidate);
      }
    },
  );
  await t.test("membership removal invalidates preview; damaged objects fail closed", async () => {
    const response = await editor.post(path + "/preview", {}),
      ticket = (await response.json()) as { url: string };
    assert.equal(response.status, 201);
    assert.equal((await publicWorker.fetch(ticket.url)).status, 200);
    assert.equal(
      (
        await owner.post("/api/sites/alpha/members/remove", {
          operationId: randomUUID(),
          revision: await revision(),
          sub: "editor",
        })
      ).status,
      201,
    );
    assert.equal((await publicWorker.fetch(ticket.url)).status, 404);
    const manifest = JSON.parse(await (await bucket.get(`manifests/${candidate}`))!.text()) as {
      files: { path: string; digest: string }[];
    };
    const page = manifest.files.find((f) => f.path === "hello.html")!;
    await bucket.put(`blobs/${page.digest}`, "corrupted");
    assert.equal((await fetchPublic("/alpha/hello.html")).status, 503);
  });
  await t.test(
    "an exact human approval publishes the existing draft bytes without rebuilding",
    async () => {
      const before = await f.db
        .prepare("SELECT completed_at FROM build_job WHERE proposal_id=?")
        .bind(draftProposal)
        .first("completed_at");
      const value = {
        operationId: randomUUID(),
        revision: await revision(),
        commit: good,
        candidate: draftCandidate,
      };
      assert.equal(
        (await publisher.post(`/api/sites/alpha/proposals/${draftProposal}/approve`, value)).status,
        201,
      );
      const output = await fetchPublic("/alpha/hello.html");
      assert.equal(output.status, 200);
      assert.match(await output.text(), /Reviewed manuscript/);
      assert.equal(output.headers.get("X-Sorane-Candidate"), draftCandidate);
      assert.equal(
        await f.db
          .prepare("SELECT completed_at FROM build_job WHERE proposal_id=?")
          .bind(draftProposal)
          .first("completed_at"),
        before,
      );
    },
  );
  await t.test(
    "the article editor reads private immutable source and preserves the whole retained draft",
    async () => {
      const reader = await f.login("viewer");
      const link = `/sites/alpha/editor?${new URLSearchParams({ proposal: draftProposal, path: "content/hello.md" })}`;
      const html = await (await owner.get(link)).text();
      assert.match(html, /Reviewed manuscript/);
      assert.match(html, /name="title"/);
      assert.doesNotMatch(html, /name="commit"|name="repositoryId"|name="changes"/);
      assert.match(html, /<textarea[^>]*data-title-heading=/);
      assert.doesNotMatch(
        html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)![1],
        /# Reviewed manuscript/,
        "the body displays prose without repeating the title",
      );
      const read = await reader.get(link);
      assert.equal(read.status, 200);
      const readHtml = await read.text();
      assert.match(readHtml, /readonly/);
      assert.match(readHtml, /<h1>原稿を読む<\/h1>/);
      assert.doesNotMatch(readHtml, /type="submit"[^>]*>保存して確認へ/);
      const value = {
        operationId: randomUUID(),
        revision: await revision(),
        proposalId: draftProposal,
        path: "content/hello.md",
        title: "直感的な編集 <script>",
        body: "# 直感的な編集\n\n" + "本文を直接編集できます。".repeat(900),
      };
      assert.equal((await reader.post("/api/sites/alpha/editor", value)).status, 403);
      assert.equal(
        (await owner.post("/api/sites/alpha/editor", { ...value, repositoryId: "self-selected" }))
          .status,
        400,
      );
      assert.equal(
        (await owner.post("/api/sites/alpha/editor", value, { Origin: "https://evil.example" }))
          .status,
        403,
      );
      const save = await owner.post("/api/sites/alpha/editor", value);
      assert.equal(save.status, 201, await save.clone().text());
      assert.equal(
        (await owner.post("/api/sites/alpha/editor", value)).status,
        200,
        "exact retry after a lost save reply",
      );
      const job = await completed(value.operationId);
      assert.equal(job.status, "ready", JSON.stringify(job));
      const retained = (await (
        await owner.get(`/api/sites/alpha/proposals/${value.operationId}/draft`)
      ).json()) as { changes: { path: string; before: string | null; text: string }[] };
      assert.equal(retained.changes.length, 2);
      assert.equal(
        retained.changes.find((c) => c.path === "content/hello.md")!.before,
        hashText(files["content/hello.md"]),
      );
      assert.match(
        retained.changes.find((c) => c.path === "content/hello.md")!.text,
        /timestamp: 2026-10-08/,
      );
      assert.equal(
        retained.changes.find((c) => c.path === "content/new.md")!.text,
        markdown("0.1", "New draft article"),
      );
      const preview = await owner.post(
          `/api/sites/alpha/proposals/${value.operationId}/preview`,
          {},
        ),
        ticket = (await preview.json()) as { url: string };
      const output = await (await publicWorker.fetch(ticket.url + "hello.html")).text();
      assert.match(output, /本文を直接編集/);
      assert.match(output, /<title>直感的な編集 &lt;script&gt;<\/title>/);
      assert.equal(
        (await fetchPublic("/alpha/hello.html")).headers.get("X-Sorane-Candidate"),
        draftCandidate,
        "saving never publishes",
      );
      const existing = await owner.get(`/sites/alpha?proposal=${value.operationId}`);
      assert.match(await existing.text(), /直感的な編集 &lt;script&gt;/);
      const noChange = {
        ...value,
        operationId: randomUUID(),
        revision: await revision(),
        proposalId: value.operationId,
      };
      assert.equal((await owner.post("/api/sites/alpha/editor", noChange)).status, 400);
      assert.equal(
        (
          await owner.post("/api/sites/alpha/editor", {
            ...noChange,
            path: "sorane.yaml",
            body: "escape",
          })
        ).status,
        404,
      );
      const unavailable = await owner.post("/api/sites/alpha/editor", {
        ...noChange,
        proposalId: randomUUID(),
      });
      assert.equal(unavailable.status, 404);
      const fresh = {
        ...noChange,
        path: "",
        title: "新しい記事",
        body: "# 新しい記事\n\n本文です。",
      };
      const created = await owner.post("/api/sites/alpha/editor", fresh);
      assert.equal(created.status, 201, await created.clone().text());
      assert.equal(
        (await owner.post("/api/sites/alpha/editor", fresh)).status,
        200,
        "new article timestamp is stable on retry",
      );
      assert.equal((await completed(fresh.operationId)).status, "ready");
      const data = (await (
        await owner.get(`/api/sites/alpha/proposals/${fresh.operationId}/draft`)
      ).json()) as { changes: { path: string; before: string | null }[] };
      assert.equal(data.changes.length, 3);
      assert.equal(
        data.changes.find((c) => c.path.endsWith(`article-${fresh.operationId.slice(0, 8)}.md`))!
          .before,
        null,
      );
      const rebuild = {
        operationId: randomUUID(),
        revision: await revision(),
        proposalId: fresh.operationId,
      };
      assert.equal((await owner.post("/api/sites/alpha/editor/rebuild", rebuild)).status, 201);
      assert.equal(
        (await completed(rebuild.operationId)).candidate_digest,
        (await completed(fresh.operationId)).candidate_digest,
        "rebuild keeps exact source and output",
      );
    },
  );
  await t.test(
    "the actual Workers engine generates contact forms and only human-approved publication enables receipt",
    async () => {
      const proposal = randomUUID();
      const submitted = await owner.post("/api/sites/alpha/proposals", {
        operationId: proposal,
        revision: await revision(),
        commit: nativeContact,
        message: "Enable native inquiries",
      });
      assert.equal(submitted.status, 201);
      const built = await completed(proposal);
      assert.equal(built.status, "ready", JSON.stringify(built));
      const digest = String(built.candidate_digest),
        manifest = JSON.parse(await (await bucket.get(`manifests/${digest}`))!.text());
      assert.deepEqual(manifest.contact, { schema: 1, page: "contact.html" });
      const send = () =>
        fetchPublic("/alpha/_contact", {
          method: "POST",
          headers: { Origin: PUBLIC, "Content-Type": "application/json" },
          body: JSON.stringify({
            request_id: randomUUID(),
            email: "pipeline@example.test",
            subject: "Pipeline inquiry",
            body: "Actual engine output",
            consent: true,
          }),
        });
      assert.equal((await send()).status, 404);
      const preview = await owner.post(`/api/sites/alpha/proposals/${proposal}/preview`, {}),
        ticket = (await preview.json()) as { url: string };
      const page = await publicWorker.fetch(ticket.url + "contact.html");
      assert.equal(page.status, 200);
      const previewHtml = await page.text();
      assert.match(previewHtml, /data-sorane-contact/);
      assert.match(previewHtml, /<a href="\.\/contact\.html">お問い合わせ<\/a>/);
      const stylesheet = previewHtml.match(
        /href="\.\/(assets\/design-system-[a-f0-9]{12}\.css)"/,
      )?.[1];
      assert.ok(stylesheet);
      assert.match(
        await (await publicWorker.fetch(ticket.url + stylesheet)).text(),
        /--link: #164a8a;/,
      );
      assert.match(page.headers.get("Content-Security-Policy")!, /connect-src 'none'/);
      assert.match(page.headers.get("Content-Security-Policy")!, /script-src 'none'/);
      assert.match(page.headers.get("Content-Security-Policy")!, /img-src 'self' data:/);
      assert.equal(
        page.headers.get("Strict-Transport-Security"),
        "max-age=63072000; includeSubDomains; preload",
      );
      assert.equal(
        (
          await publisher.post(`/api/sites/alpha/proposals/${proposal}/approve`, {
            operationId: randomUUID(),
            revision: await revision(),
            commit: nativeContact,
            candidate: digest,
          })
        ).status,
        201,
      );
      const live = await fetchPublic("/alpha/contact.html");
      assert.match(await live.text(), /action="\/alpha\/_contact"/);
      assert.match(
        await (await fetchPublic("/alpha/index.html")).text(),
        /<a href="\.\/contact\.html">お問い合わせ<\/a>/,
      );
      const received = await send();
      assert.equal(received.status, 201, await received.clone().text());
      const inbox = await owner.get("/api/sites/alpha/inquiries");
      assert.equal(((await inbox.json()) as any).inquiries[0].subject, "Pipeline inquiry");

      const extraParams = new URLSearchParams();
      for (let i = 0; i < 18; i++) extraParams.append(`f${i}`, "v");
      assert.equal(
        (
          await fetchPublic("/alpha/_contact", {
            method: "POST",
            headers: { Origin: PUBLIC, "Content-Type": "application/x-www-form-urlencoded" },
            body: extraParams.toString(),
          })
        ).status,
        400,
      );

      for (let i = 1; i <= 5; i++) {
        const r = await fetchPublic("/alpha/_contact", {
          method: "POST",
          headers: {
            Origin: PUBLIC,
            "Content-Type": "application/json",
            "CF-Connecting-IP": `2001:db8:abcd:1::${i}`,
          },
          body: JSON.stringify({
            request_id: randomUUID(),
            email: `u${i}@example.test`,
            subject: "Rate test",
            body: "IPv6 bucket",
            consent: true,
          }),
        });
        assert.equal(r.status, 201);
      }
      const sixth = await fetchPublic("/alpha/_contact", {
        method: "POST",
        headers: {
          Origin: PUBLIC,
          "Content-Type": "application/json",
          "CF-Connecting-IP": "2001:db8:abcd:1::9999",
        },
        body: JSON.stringify({
          request_id: randomUUID(),
          email: "u6@example.test",
          subject: "Rate test",
          body: "Same /64",
          consent: true,
        }),
      });
      assert.equal(sixth.status, 429);
    },
  );
  await t.test(
    "dated feed collection and document catalogue flow through the news editor to exact HTML, Atom and search publication",
    async () => {
      assert.equal(
        (
          await owner.post("/api/sites/alpha/members", {
            operationId: randomUUID(),
            revision: await revision(),
            sub: "editor",
            role: "editor",
          })
        ).status,
        201,
      );
      const proposed = await submit(cmsBase);
      const baseBuilt = await completed(proposed);
      assert.equal(baseBuilt.status, "ready", JSON.stringify(baseBuilt));
      // The current revision is read at the time of each approval.
      const approval = async (proposal: string, candidate: string) =>
        publisher.post(`/api/sites/alpha/proposals/${proposal}/approve`, {
          operationId: randomUUID(),
          revision: await revision(),
          commit: cmsBase,
          candidate,
        });
      assert.equal((await approval(proposed, String(baseBuilt.candidate_digest))).status, 201);
      const root = "/api/sites/alpha/cms";
      const post = async (path: string, data: unknown, status: number, actor = owner) => {
        const response = await actor.post(root + path, data);
        const value = await response.json();
        assert.equal(response.status, status, JSON.stringify(value));
        return value as any;
      };
      const source = {
        title: "Fixture releases",
        homepage: "https://feeds.example/",
        feed: "https://feeds.example/releases.atom",
      };
      await post("/policy", { since: "2026-12-01" }, 200);
      await post("/sources", { ...source, feed: "https://unapproved.example/atom" }, 400);
      await post("/sources", source, 403, editor);
      const { id: sourceId } = await post("/sources", source, 201);
      await post(
        "/documents",
        {
          documents: [
            {
              id: "standard-2024",
              title: "A current 2024 standard",
              publisher: "Standards",
              url: "https://standards.example/spec",
              version: "2024 Edition",
              kind: "標準",
              state: "現行",
              document_date: "2024-08-13",
              checked_on: "2026-12-12",
              description: "Current reference.",
            },
          ],
        },
        200,
      );
      const cron = await f.request("/cdn-cgi/local/scheduled?format=json");
      assert.equal(cron.status, 200, await cron.clone().text());
      assert.equal(feedRequests, 1);
      const items = async () =>
        ((await (await owner.get(root + "/news")).json()) as any).items as any[];
      let entries = await items();
      assert.equal(entries.length, 2);
      assert.ok(entries.some((item) => item.title === "Needs a date" && item.source_at === null));
      const id = entries.find((item) => item.title === "Official release 1").id;
      const known = entries.find((item) => item.id === id);
      assert.equal(known.source_at, "2026-11-30T15:00:00.000Z");
      const sources = async () =>
        ((await (await owner.get(root + "/sources")).json()) as any).sources;
      assert.equal((await sources())[0].changed_count, 2);
      assert.match(await (await owner.get("/sites/alpha?view=cms")).text(), /2026-12-01/);
      assert.match(
        await (await owner.get("/sites/alpha?view=cms&tab=documents")).text(),
        /A current 2024 standard/,
      );
      const directoryProposal = randomUUID();
      await post(
        "/build",
        { operationId: directoryProposal, revision: await revision() },
        201,
        editor,
      );
      const directory = await completed(directoryProposal);
      assert.equal(directory.status, "ready", JSON.stringify(directory));
      assert.equal(
        (await approval(directoryProposal, String(directory.candidate_digest))).status,
        201,
      );
      assert.match(
        await (await fetchPublic("/alpha/cms-documents.html")).text(),
        /A current 2024 standard/,
      );
      await post(`/sources/${sourceId}/run`, {}, 201);
      assert.equal((await sources())[0].outcome, "unchanged");
      feedFailure = true;
      await post(`/sources/${sourceId}/run`, {}, 201);
      assert.equal((await sources())[0].error, "http_503");
      assert.equal((await items()).length, 2);
      feedFailure = false;
      feedVersion++;
      await post(`/sources/${sourceId}/run`, {}, 201);
      entries = await items();
      const changed = entries.find((item) => item.id === id);
      assert.equal(changed.title, "Official release 2");
      assert.equal(
        await f.db
          .prepare("SELECT count(*) AS n FROM cms_item_revision WHERE item_id=?")
          .bind(id)
          .first("n"),
        2,
      );
      const document = {
        id: "release-spec",
        title: "Release specification",
        publisher: "Upstream Publisher",
        url: "https://feeds.example/release#spec",
        version: "1.0",
        kind: "標準",
        state: "現行",
        document_date: "2026-12-01",
        checked_on: "2026-12-12",
        description: "Official release documentation.",
      };
      await post("/documents", { documents: [document] }, 200);
      await post("/documents", { documents: [document] }, 200);
      await post("/documents", { documents: [{ ...document, version: "1.1" }] }, 200);
      const get = async (tail: string) => (await (await owner.get(root + tail)).json()) as any;
      const history = (await get("/documents/release-spec/history")).revisions;
      assert.deepEqual(
        history.map((row: any) => row.snapshot.version),
        ["1.1", "1.0"],
      );
      assert.equal(history[0].resource_id, changed.resource_id);
      const savedDoc = (await get("/documents")).documents.find(
        (row: any) => row.id === document.id,
      );
      assert.equal(savedDoc.resource_id, changed.resource_id);
      const { id: mirrorId } = await post(
        "/sources",
        {
          title: "Alternate feed",
          homepage: "https://feeds.example/#newsletter",
          feed: "https://feeds.example/bulletin.atom",
        },
        201,
      );
      const feedRows = await sources();
      assert.equal(feedRows[0].provider_id, feedRows[1].provider_id);
      await post(`/sources/${mirrorId}/run`, {}, 201);
      assert.equal(
        (await items()).length,
        2,
        "a second collection path does not create a second news candidate",
      );
      const resourcePath = `/resources/${changed.resource_id}`;
      let resource = (await get(resourcePath)).resource;
      assert.equal(resource.primary_item_id, id);
      assert.equal(resource.documents[0].publisher, "Upstream Publisher");
      assert.deepEqual(
        new Set(resource.observations.map((row: any) => row.source_title)),
        new Set(["Fixture releases", "Alternate feed"]),
      );
      const mirror = resource.observations.find((row: any) => row.source_id === mirrorId);
      await post(
        `/news/${mirror.item_id}`,
        {
          title: "Duplicate",
          body: "Duplicate story",
          sourceRevision: mirror.digest,
          newsRevision: 0,
          eventDate: "2026-12-02",
        },
        409,
        editor,
      );
      mirrorPath = "/moved";
      await post(`/sources/${mirrorId}/run`, {}, 201);
      resource = (await get(resourcePath)).resource;
      assert.deepEqual(resource.urls, [
        "https://feeds.example/moved",
        "https://feeds.example/release",
      ]);
      mirrorPath = "/undated";
      const { run: conflictRun } = await post(`/sources/${mirrorId}/run`, {}, 201);
      const { conflicts } = await get(`/sources/${mirrorId}/runs/${conflictRun}/conflicts`);
      assert.equal(conflicts.length, 1);
      assert.equal(conflicts[0].existing_resource_id, changed.resource_id);
      assert.equal(conflicts[0].url, "https://feeds.example/undated");
      assert.equal((await sources()).find((row: any) => row.id === mirrorId).conflict_count, 1);
      resource = (await get(resourcePath)).resource;
      assert.equal(
        resource.observations.find((row: any) => row.source_id === mirrorId && row.current).url,
        "https://feeds.example/moved",
      );
      assert.match(
        await (
          await owner.get(`/sites/alpha?view=cms&tab=resources&resource=${changed.resource_id}`)
        ).text(),
        /Alternate feed/,
      );
      assert.match(
        await (await owner.get("/sites/alpha?view=cms&tab=documents&document=release-spec")).text(),
        /1.0/,
      );
      await f.seedSite("registry-isolation", { owner: "owner" });
      assert.equal(
        (await owner.get(`/api/sites/registry-isolation/cms${resourcePath}`)).status,
        404,
      );
      const manuscript = {
        title: "December PQC migration note",
        body: "Check deployed TLS key agreement profiles.",
        sourceRevision: changed.current_revision,
        newsRevision: 0,
        eventDate: "2026-12-01",
      };
      await post(
        `/news/${id}`,
        { ...manuscript, sourceRevision: known.current_revision },
        409,
        editor,
      );
      await post(`/news/${id}`, { ...manuscript, eventDate: "2026-11-30" }, 409, editor);
      assert.equal((await post(`/news/${id}`, manuscript, 201, editor)).revision, 1);
      const submitNews = async () => {
        const proposalId = randomUUID();
        await post(
          `/news/${id}/build`,
          { operationId: proposalId, revision: await revision(), newsRevision: 1 },
          201,
          editor,
        );
        const build = await completed(proposalId);
        assert.equal(build.status, "ready", JSON.stringify(build));
        return { proposalId, digest: String(build.candidate_digest) };
      };
      const next = await submitNews(),
        stale = await submitNews();
      const retained = (await (
        await owner.get(`/api/sites/alpha/proposals/${next.proposalId}/draft`)
      ).json()) as { changes: { path: string; text: string }[] };
      assert.match(
        retained.changes.find((c) => c.path.startsWith("content/news-"))!.text,
        /author: Upstream Publisher/,
      );
      assert.doesNotMatch(
        retained.changes.find((c) => c.path.endsWith("cms-sources.md"))!.text,
        /Alternate feed/,
      );
      const article = `news-${id.slice(0, 32)}.html`;
      assert.equal((await fetchPublic(`/alpha/${article}`)).status, 404);
      const ticket = (await (
        await owner.post(`/api/sites/alpha/proposals/${next.proposalId}/preview`, {})
      ).json()) as { url: string };
      const expected = await (await publicWorker.fetch(ticket.url + article)).text();
      assert.match(expected, /December PQC migration note/);
      assert.match(expected, /https:\/\/feeds.example\/release/);
      assert.equal((await approval(next.proposalId, next.digest)).status, 201);
      assert.equal((await approval(stale.proposalId, stale.digest)).status, 409);
      assert.equal(await (await fetchPublic(`/alpha/${article}`)).text(), expected);
      assert.match(
        await (await fetchPublic("/alpha/cms-documents.html")).text(),
        /A current 2024 standard/,
      );
      assert.match(await (await fetchPublic("/alpha/cms-sources.html")).text(), /Fixture releases/);
      assert.match(
        await (await fetchPublic("/alpha/feed.xml")).text(),
        /December PQC migration note/,
      );
      assert.match(await (await fetchPublic("/alpha/search.html")).text(), /assets\/search.mjs/);
      assert.match(
        await (await fetchPublic("/alpha/assets/search-index.json")).text(),
        /December PQC migration note/,
      );
      await post("/policy", { since: "2026-12-02" }, 200);
      assert.ok(
        (await items()).some((item) => item.id === id),
        "a more recent observation keeps the same candidate visible after moving the date cutoff",
      );
    },
  );

  await t.test(
    "Workers pipeline emits and serves DCAT Turtle, ODRL, TDMRep and policy response headers",
    async () => {
      const sha256Hex = (value: string) => createHash("sha256").update(value).digest("hex");
      const proposal = randomUUID();
      const submitted = await owner.post("/api/sites/alpha/proposals", {
        operationId: proposal,
        revision: await revision(),
        commit: policyCatalog,
        message: "Enable DCAT & usage policy",
      });
      assert.equal(submitted.status, 201, await submitted.clone().text());
      const built = await completed(proposal);
      assert.equal(built.status, "ready", JSON.stringify(built));
      const digest = String(built.candidate_digest),
        manifest = JSON.parse(await (await bucket.get(`manifests/${digest}`))!.text());
      assert.equal(manifest.usagePolicy.schema, 1);
      assert.equal(manifest.usagePolicy.tdmReservation, 1);
      assert.equal(manifest.usagePolicy.contentSignal, "ai-train=no, search=yes, ai-input=yes");
      assert.equal(manifest.usagePolicy.odrlPath, "policy.odrl.jsonld");
      assert.ok(
        manifest.usagePolicy.pathPolicies.some(
          (p: { location: string; tdmReservation: number }) =>
            p.location === "/public-*" && p.tdmReservation === 0,
        ),
      );
      assert.ok(
        manifest.usagePolicy.pathPolicies.some(
          (p: { location: string; tdmReservation: number }) =>
            p.location === "/public-note.html" && p.tdmReservation === 0,
        ),
      );
      assert.ok(
        built.governance_summary && String(built.governance_summary).includes('"mcpEnabled":true'),
      );
      const reviewHtml = await (await owner.get("/sites/alpha?view=review")).text();
      assert.match(reviewHtml, /データ連携・ポリシー/);
      assert.match(reviewHtml, /Remote MCP/);
      const preview = await owner.post(`/api/sites/alpha/proposals/${proposal}/preview`, {}),
        ticket = (await preview.json()) as { url: string };
      const previewRes = await publicWorker.fetch(ticket.url + "city-data.html");
      assert.equal(previewRes.status, 200);
      assert.equal(
        previewRes.headers.get("TDM-Reservation"),
        null,
        "preview never emits live usage policy headers",
      );
      assert.equal(
        (
          await publisher.post(`/api/sites/alpha/proposals/${proposal}/approve`, {
            operationId: randomUUID(),
            revision: await revision(),
            commit: policyCatalog,
            candidate: digest,
          })
        ).status,
        201,
      );
      const live = await fetchPublic("/alpha/city-data.html");
      assert.equal(live.status, 200);
      assert.equal(live.headers.get("TDM-Reservation"), "1");
      assert.equal(
        live.headers.get("TDM-Policy"),
        `${PUBLIC}/alpha/policy.odrl.jsonld#site-policy`,
      );
      assert.equal(live.headers.get("Content-Signal"), "ai-train=no, search=yes, ai-input=yes");
      const openNote = await fetchPublic("/alpha/public-note.html");
      assert.equal(openNote.status, 200);
      assert.equal(openNote.headers.get("TDM-Reservation"), "0");
      assert.equal(
        openNote.headers.get("TDM-Policy"),
        null,
        "tdmReservation=0 omits TDM-Policy header",
      );
      assert.equal(
        openNote.headers.get("Content-Signal"),
        "ai-train=yes, search=yes, ai-input=yes",
      );
      assert.match(
        live.headers.get("Link")!,
        /<https:\/\/public\.sorane\.example\/alpha\/city-data\.md>; rel="alternate"; type="text\/markdown"/,
      );
      assert.match(
        live.headers.get("Link")!,
        /<https:\/\/public\.sorane\.example\/alpha\/policy\.odrl\.jsonld>; rel="describedby"; type="application\/ld\+json"/,
      );
      assert.match(
        live.headers.get("Link")!,
        /<https:\/\/public\.sorane\.example\/alpha\/_mcp>; rel="service-desc"; type="application\/json"; title="MCP"/,
      );
      assert.equal(live.headers.get("Vary"), "Accept");
      const llmsRes = await fetchPublic("/alpha/llms.txt");
      assert.equal(llmsRes.status, 200);
      assert.match(await llmsRes.text(), /_mcp/);

      // Content Negotiation: browser Accept stays HTML; explicit Accept: text/markdown / text/turtle negotiates
      const browserRes = await fetchPublic("/alpha/city-data.html", {
        headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
      });
      assert.equal(browserRes.headers.get("Content-Type"), "text/html; charset=utf-8");
      const mdNeg = await fetchPublic("/alpha/city-data.html", {
        headers: { Accept: "text/markdown, text/html;q=0.5" },
      });
      assert.equal(mdNeg.headers.get("Content-Type"), "text/markdown; charset=utf-8");
      assert.match(await mdNeg.text(), /type: dataset/);
      const rootTtl = await fetchPublic("/alpha/", {
        headers: { Accept: "text/turtle, text/html;q=0.5" },
      });
      assert.equal(rootTtl.headers.get("Content-Type"), "text/turtle; charset=utf-8");
      assert.match(await rootTtl.text(), /a dcat:Catalog/);

      // Remote MCP (read-only)
      assert.equal(
        (
          await publicWorker.fetch(ticket.url + "_mcp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
          })
        ).status,
        405,
        "preview rejects POST /_mcp",
      );
      const mcpOpt = await fetchPublic("/alpha/_mcp", { method: "OPTIONS" });
      assert.equal(mcpOpt.status, 204);
      assert.equal(mcpOpt.headers.get("Access-Control-Allow-Origin"), "*");
      assert.match(mcpOpt.headers.get("Access-Control-Allow-Headers")!, /MCP-Protocol-Version/);
      const mcpInit = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
      });
      assert.equal(mcpInit.status, 200);
      assert.equal(mcpInit.headers.get("MCP-Protocol-Version"), "2025-03-26");
      assert.equal(mcpInit.headers.get("Access-Control-Allow-Origin"), "*");
      assert.equal(
        ((await mcpInit.json()) as { result: { serverInfo: { name: string } } }).result.serverInfo
          .name,
        "sorane-public-mcp",
      );
      const mcpList = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" }),
      });
      assert.ok(
        ((await mcpList.json()) as { result: { tools: { name: string }[] } }).result.tools.some(
          (tool) => tool.name === "search_content",
        ),
      );
      const mcpCall = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "get_page", arguments: { path: "city-data.html" } },
        }),
      });
      assert.equal(mcpCall.status, 200);
      assert.match(
        ((await mcpCall.json()) as { result: { content: { text: string }[] } }).result.content[0]!
          .text,
        /City metrics/,
      );
      const mcpSearch = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 11,
          method: "tools/call",
          params: { name: "search_content", arguments: { query: "City" } },
        }),
      });
      assert.equal(mcpSearch.status, 200);
      const searchPayload = JSON.parse(
        ((await mcpSearch.json()) as { result: { content: { text: string }[] } }).result.content[0]!
          .text,
      ) as { hits: { title: string }[] };
      assert.ok(searchPayload.hits.some((h) => h.title === "City Data"));
      const mcpPolicy = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_usage_policy", arguments: {} },
        }),
      });
      assert.match(
        ((await mcpPolicy.json()) as { result: { content: { text: string }[] } }).result.content[0]!
          .text,
        /tdm:mine/,
      );
      const mcpRead = await fetchPublic("/alpha/_mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 4,
          method: "resources/read",
          params: { uri: "sorane://alpha/catalog-dcat.ttl" },
        }),
      });
      assert.match(
        ((await mcpRead.json()) as { result: { contents: { text: string }[] } }).result.contents[0]!
          .text,
        /a dcat:Dataset/,
      );
      const ttl = await fetchPublic("/alpha/catalog-dcat.ttl");
      assert.equal(ttl.status, 200);
      assert.equal(ttl.headers.get("Content-Type"), "text/turtle; charset=utf-8");
      assert.match(await ttl.text(), /a dcat:Dataset/);
      const odrl = await fetchPublic("/alpha/policy.odrl.jsonld");
      assert.equal(odrl.status, 200);
      assert.equal(odrl.headers.get("Content-Type"), "application/ld+json; charset=utf-8");
      const tdmrep = await fetchPublic("/alpha/.well-known/tdmrep.json");
      assert.equal(tdmrep.status, 200);
      assert.equal(tdmrep.headers.get("Content-Type"), "application/json; charset=utf-8");
      const feedRes = await fetchPublic("/alpha/feed.xml");
      assert.equal(feedRes.status, 200);
      assert.match(feedRes.headers.get("Link")!, /<https:\/\/hub\.sorane\.example\/>; rel="hub"/);
      assert.match(
        await feedRes.text(),
        /<link href="https:\/\/hub\.sorane\.example\/" rel="hub" \/>/,
      );
      const tamperedHub = JSON.parse(await (await bucket.get(`manifests/${digest}`))!.text());
      tamperedHub.websubHub = "http://evil.example/hub";
      const tamperedHubBody = JSON.stringify(tamperedHub),
        tamperedHubDigest = sha256Hex(tamperedHubBody);
      await bucket.put(`manifests/${tamperedHubDigest}`, tamperedHubBody, {
        httpMetadata: { contentType: "application/json" },
      });
      await f.db
        .prepare("UPDATE site_publication SET candidate_digest=? WHERE site_id='alpha'")
        .bind(tamperedHubDigest)
        .run();
      assert.equal(
        (await fetchPublic("/alpha/feed.xml")).status,
        503,
        "non-https websubHub fails closed",
      );
      const tampered = JSON.parse(await (await bucket.get(`manifests/${digest}`))!.text());
      tampered.usagePolicy = {
        ...tampered.usagePolicy,
        tdmPolicy: "https://evil.example\r\nX-Injected: 1",
      };
      const tamperedBody = JSON.stringify(tampered),
        tamperedDigest = sha256Hex(tamperedBody);
      await bucket.put(`manifests/${tamperedDigest}`, tamperedBody, {
        httpMetadata: { contentType: "application/json" },
      });
      await f.db
        .prepare("UPDATE site_publication SET candidate_digest=? WHERE site_id='alpha'")
        .bind(tamperedDigest)
        .run();
      assert.equal(
        (await fetchPublic("/alpha/city-data.html")).status,
        503,
        "tampered manifest usagePolicy fails closed",
      );
    },
  );
});

test("maintenance preserves all live blob references and skips young or foreign objects", async () => {
  const { collectBuildObjects } = await import(
    new URL("../packages/ssg-worker/src/garbage-collect.ts", import.meta.url).href
  );
  const { POLICY } = await import("../packages/ssg-worker/src/manifest.ts");
  const referenced = "1".repeat(64);
  const manifest = JSON.stringify({ schema: 1, policy: POLICY, files: [{ digest: referenced }] });
  const id = createHash("sha256").update(manifest).digest("hex");
  const clock = Date.now();
  const orphan = `blobs/${"2".repeat(64)}`;
  const keys = [
    { key: `manifests/${id}`, uploaded: new Date(0) },
    { key: `blobs/${referenced}`, uploaded: new Date(0) },
    { key: orphan, uploaded: new Date(0) },
    { key: `blobs/${"3".repeat(64)}`, uploaded: new Date(clock) },
    { key: "blobs/foreign", uploaded: new Date(0) },
  ];
  const deleted: string[] = [];
  const db = {
    prepare: () => ({
      bind: () => ({
        first: async () => null,
        all: async () => ({ results: [{ digest: id }] }),
      }),
    }),
  };
  const bucket = {
    get: async () => ({ size: Buffer.byteLength(manifest), text: async () => manifest }),
    list: async ({ prefix }: { prefix: string }) => ({
      objects: keys.filter(({ key }) => key.startsWith(prefix)),
      truncated: false,
    }),
    delete: async (objects: string[]) => {
      deleted.push(...objects);
    },
  };
  assert.deepEqual(await collectBuildObjects(db, bucket, false, clock), {
    retained: 2,
    eligible: 1,
    deleted: 0,
  });
  assert.deepEqual(deleted, []);
  assert.deepEqual(await collectBuildObjects(db, bucket, true, clock), {
    retained: 2,
    eligible: 1,
    deleted: 1,
  });
  assert.deepEqual(deleted, [orphan]);
});
