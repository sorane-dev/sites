import test, { before } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

async function moduleAt(name: string) {
  const result = await build({
    entryPoints: [new URL(`../packages/admin-worker/src/${name}.ts`, import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2023",
  });
  return import(
    "data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64")
  );
}
let SCRIPT: string;
let articleBody: (
  body: string,
  title: string,
) => { body: string; heading: { prefix: string; suffix: string } | null };
let editorDraft: (
  source: unknown,
  value: Record<string, unknown>,
  opts?: { actor?: string },
) => Promise<{ draft: { changes: { path: string; text: string | null }[] }; message: string }>;
// Node 23's in-process test runner cannot finish registration after top-level
// asynchronous bundling. Initialise within the test lifecycle instead.
before(async () => {
  const [ui, editor] = await Promise.all([moduleAt("ui"), moduleAt("editor")]);
  SCRIPT = ui.SCRIPT;
  articleBody = editor.articleBody;
  editorDraft = editor.editorDraft;
});

test("the editor detaches only an exact leading title and retains the original separators", () => {
  for (const body of [
    "# 記事のタイトル\n\n本文です。\n",
    "\n#  記事のタイトル  \r\n\r\n本文です。\r\n",
    "# 記事のタイトル",
  ]) {
    const content = articleBody(body, "記事のタイトル");
    assert.ok(content.heading);
    assert.equal(
      content.heading.prefix + "記事のタイトル" + content.heading.suffix + content.body,
      body,
    );
    assert.doesNotMatch(content.body, /記事のタイトル/);
  }
  for (const body of [
    "# 別の見出し\n\n本文です。",
    "本文です。\n\n# 記事のタイトル",
    "```md\n# 記事のタイトル\n```",
    "## 記事のタイトル",
    "記事のタイトル\n===",
  ]) {
    const content = articleBody(body, "記事のタイトル");
    assert.equal(content.heading, null);
    assert.equal(content.body, body);
  }
});

type Event = {
  preventDefault: () => void;
  returnValue?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  key?: string;
};
type Listener = (event: Event) => unknown;
class Target {
  listeners = new Map<string, Listener[]>();
  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  async dispatch(type: string, event: Event = { preventDefault() {} }) {
    for (const listener of this.listeners.get(type) ?? []) await listener(event);
  }
}
class Field extends Target {
  value: string;
  readOnly = false;
  disabled = false;
  dataset: Record<string, string> = {};
  selectionStart = 0;
  selectionEnd = 0;
  constructor(value = "") {
    super();
    this.value = value;
  }
  focus() {}
  setRangeText(value: string, start: number, end: number) {
    this.value = this.value.slice(0, start) + value + this.value.slice(end);
    this.selectionStart = start;
    this.selectionEnd = start + value.length;
  }
}
function editorFixture(
  options: {
    title?: string;
    body?: string;
    heading?: { prefix: string; suffix: string } | null;
    viewer?: boolean;
  } = {},
) {
  const title = new Field(options.title ?? "記事のタイトル"),
    body = new Field(options.body ?? "本文です。\n");
  if (options.heading) body.dataset.titleHeading = JSON.stringify(options.heading);
  const state = { textContent: options.viewer ? "閲覧のみ" : "保存済み" },
    status = { textContent: "" },
    counter = { textContent: "" };
  const button = options.viewer ? null : new Field();
  const tool = new Field();
  tool.dataset.insert = "bold";
  const attributes = new Map<string, string>(),
    editor = new Target(),
    document = new Target(),
    window = new Target();
  const elements: Record<string, Field> = {
    title,
    body,
    revision: new Field("6"),
    csrf: new Field("csrf-token"),
    operationId: new Field("operation"),
    proposalId: new Field("source-proposal"),
    path: new Field("content/article.md"),
  };
  const queries: Record<string, unknown> = {
    "[data-editor-status]": status,
    "[data-save-state]": state,
    "[data-counter]": counter,
    "[type=submit]": button,
  };
  const form = Object.assign(editor, {
    elements,
    action: "https://admin.example/api/sites/demo/editor",
    dataset: { review: "/sites/demo?view=review" },
    querySelector: (selector: string) => queries[selector] ?? null,
    querySelectorAll: () => (options.viewer ? [] : [tool]),
    reportValidity: () => !!title.value,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    requestSubmit: () => editor.dispatch("submit"),
  });
  const page = Object.assign(document, {
    querySelector: (selector: string) => (selector === "[data-editor]" ? form : null),
    querySelectorAll: () => [],
  });
  const requests: {
      url: string;
      headers: Record<string, string>;
      value: Record<string, unknown>;
    }[] = [],
    destinations: string[] = [];
  let resolve!: (response: unknown) => void;
  runInNewContext(SCRIPT, {
    document: page,
    window,
    location: { assign: (url: string) => destinations.push(url) },
    FormData: class {
      form: { elements: Record<string, Field> };
      constructor(form: { elements: Record<string, Field> }) {
        this.form = form;
      }
      *[Symbol.iterator]() {
        for (const [key, field] of Object.entries(this.form.elements)) yield [key, field.value];
      }
    },
    fetch: (url: string, options: { headers: Record<string, string>; body: string }) => {
      requests.push({ url, headers: options.headers, value: JSON.parse(options.body) });
      return new Promise((done) => {
        resolve = done;
      });
    },
  });
  return {
    form,
    document,
    window,
    title,
    body,
    button,
    tool,
    state,
    status,
    counter,
    attributes,
    requests,
    destinations,
    reply: (status: number, value: unknown) =>
      resolve({ ok: status >= 200 && status < 300, status, json: async () => value }),
  };
}

test("save state follows the actual text, including reverting edits and no-op keyboard saves", async () => {
  const f = editorFixture();
  assert.equal(f.button!.disabled, true);
  assert.equal(f.state.textContent, "保存済み");
  f.body.value += "追記";
  await f.form.dispatch("input");
  assert.equal(f.button!.disabled, false);
  assert.equal(f.state.textContent, "未保存の変更");
  let warned = false;
  await f.window.dispatch("beforeunload", {
    preventDefault() {
      warned = true;
    },
  });
  assert.equal(warned, true);
  f.body.value = "本文です。\n";
  await f.form.dispatch("input");
  assert.equal(f.button!.disabled, true);
  warned = false;
  await f.window.dispatch("beforeunload", {
    preventDefault() {
      warned = true;
    },
  });
  assert.equal(warned, false);
  await f.document.dispatch("keydown", { metaKey: true, key: "s", preventDefault() {} });
  assert.equal(f.requests.length, 0);
  assert.equal(f.status.textContent, "変更はありません。");
});

test("changing a title updates the retained Markdown heading and locks the form until saving finishes", async () => {
  const f = editorFixture({ heading: { prefix: "\n#  ", suffix: "  \r\n\r\n" } });
  f.title.value = "新しいタイトル";
  await f.form.dispatch("input");
  const saving = f.form.dispatch("submit");
  assert.equal(f.state.textContent, "保存しています…");
  assert.equal(f.title.readOnly, true);
  assert.equal(f.body.readOnly, true);
  assert.equal(f.tool.disabled, true);
  assert.equal(f.requests[0].value.body, "\n#  新しいタイトル  \r\n\r\n本文です。\n");
  assert.equal(f.requests[0].value.title, "新しいタイトル");
  assert.equal(f.requests[0].value.revision, 6);
  assert.equal("csrf" in f.requests[0].value, false);
  assert.equal(f.requests[0].headers["X-CSRF-Token"], "csrf-token");
  await f.form.dispatch("submit");
  assert.equal(f.requests.length, 1, "a second click or shortcut cannot submit again while saving");
  f.reply(201, { proposal_id: "saved-proposal" });
  await saving;
  assert.deepEqual(f.destinations, ["/sites/demo?view=review#proposal-saved-proposal"]);
  let warned = false;
  await f.window.dispatch("beforeunload", {
    preventDefault() {
      warned = true;
    },
  });
  assert.equal(warned, false);
});

test("a title-only manuscript gets a paragraph separator when a body is added", async () => {
  const f = editorFixture({ body: "", heading: { prefix: "# ", suffix: "" } });
  f.body.value = "最初の段落";
  await f.form.dispatch("input");
  const saving = f.form.dispatch("submit");
  assert.equal(f.requests[0].value.body, "# 記事のタイトル\n\n最初の段落");
  f.reply(201, { proposal_id: "saved" });
  await saving;
});

test("a save conflict retains the text, explains recovery and restores editing", async () => {
  const f = editorFixture();
  f.body.value = "消えてはいけない原稿";
  await f.form.dispatch("input");
  const saving = f.form.dispatch("submit");
  f.reply(409, { error: "site_or_authority_changed" });
  await saving;
  assert.equal(f.body.value, "消えてはいけない原稿");
  assert.match(f.status.textContent, /入力をコピーしてから画面を更新/);
  assert.equal(f.title.readOnly, false);
  assert.equal(f.body.readOnly, false);
  assert.equal(f.tool.disabled, false);
  assert.equal(f.button!.disabled, false);
  assert.equal(f.state.textContent, "保存できませんでした");
  assert.equal(f.destinations.length, 0);
  let warned = false;
  await f.window.dispatch("beforeunload", {
    preventDefault() {
      warned = true;
    },
  });
  assert.equal(warned, true);
});

test("read-only viewers receive no save shortcut or submit handler", async () => {
  const f = editorFixture({ viewer: true });
  assert.equal(f.state.textContent, "閲覧のみ");
  assert.equal(f.counter.textContent, "6 文字");
  assert.equal(f.document.listeners.has("keydown"), false);
  assert.equal(f.form.listeners.has("submit"), false);
  assert.equal(f.window.listeners.has("beforeunload"), false);
});

test("editorDraft preserves untouched frontmatter comments and x-ibis-* keys (OKF v0.3 §4)", async () => {
  const originalText = [
    "---",
    "# ibisOffice managed",
    "type: article",
    "title: Old Title # keep comment",
    "x-ibis-format: document",
    "verified: { by: 'human:alice', at: '2026-06-25T09:00:00Z' }",
    "---",
    "",
    "Old body.",
  ].join("\n");
  const source = {
    proposalId: "00000000-0000-4000-8000-000000000001",
    repositoryId: "demo-repo",
    contentDir: "content",
    createdAt: 1700000000,
    changes: [],
    articles: [{ path: "content/a.md", before: "a".repeat(64), text: originalText }],
  };
  const bodyOnly = await editorDraft(source, {
    path: "content/a.md",
    title: "Old Title",
    body: "New body.",
    operationId: "op-1",
  });
  const bodyOnlyText = bodyOnly.draft.changes[0]!.text!;
  assert.ok(bodyOnlyText.includes("# ibisOffice managed"));
  assert.ok(bodyOnlyText.includes("title: Old Title # keep comment"));
  assert.ok(bodyOnlyText.includes("verified: { by: 'human:alice', at: '2026-06-25T09:00:00Z' }"));

  const titleChanged = await editorDraft(source, {
    path: "content/a.md",
    title: "Updated Title",
    body: "New body.",
    operationId: "op-2",
  });
  const titleChangedText = titleChanged.draft.changes[0]!.text!;
  assert.ok(titleChangedText.includes("# ibisOffice managed"));
  assert.ok(titleChangedText.includes("title: Updated Title # keep comment"));
  assert.ok(titleChangedText.includes("x-ibis-format: document"));
  assert.ok(
    titleChangedText.includes("verified: { by: 'human:alice', at: '2026-06-25T09:00:00Z' }"),
  );

  const withActor = await editorDraft(
    source,
    {
      path: "content/a.md",
      title: "Updated Title",
      body: "New body.",
      timestamp: "2026-11-25T12:00:00.000Z",
      operationId: "op-3",
    },
    { actor: "human:bob" },
  );
  const withActorText = withActor.draft.changes[0]!.text!;
  assert.ok(withActorText.includes("# ibisOffice managed"));
  assert.ok(withActorText.includes("x-ibis-format: document"));
  assert.ok(withActorText.includes("generated: { by: human:bob, at: 2026-11-25T12:00:00.000Z }"));
});

test("editorDraft patches publication frontmatter non-destructively and rejects unsafe URLs", async () => {
  const originalText = [
    "---",
    "# Managed publication",
    "type: article",
    "title: Security Guidelines # keep comment",
    "x-ibis-format: document",
    "publication:",
    "  code: SORANE-SEC-GL",
    "  version: 0.1.0-draft",
    "  status: draft",
    "  tlp: CLEAR",
    "---",
    "",
    "Body prose.",
  ].join("\n");
  const source = {
    proposalId: "00000000-0000-4000-8000-000000000002",
    repositoryId: "demo-repo",
    contentDir: "content",
    createdAt: 1700000000,
    changes: [],
    articles: [{ path: "content/security.md", before: "b".repeat(64), text: originalText }],
  };

  // Updating publication metadata alone (title & body unchanged) succeeds and preserves comments
  const pubOnly = await editorDraft(
    source,
    {
      path: "content/security.md",
      title: "Security Guidelines",
      body: "Body prose.",
      operationId: "op-pub-1",
      publication: {
        code: "SORANE-SEC-GL",
        version: "1.0.0",
        status: "stable",
        tlp: "CLEAR",
        primary_cta: { label: "Read Online", href: "/security/toc.html", format: "WebPub" },
        editions: [
          {
            group: "Full",
            title: "PDF Edition",
            href: "/security/standard.pdf",
            format: "PDF/A-3b",
          },
        ],
      },
    },
    { actor: "human:alice" },
  );
  const patchedText = pubOnly.draft.changes[0]!.text!;
  assert.ok(patchedText.includes("# Managed publication"));
  assert.ok(patchedText.includes("title: Security Guidelines # keep comment"));
  assert.ok(patchedText.includes("x-ibis-format: document"));
  assert.ok(patchedText.includes("version: 1.0.0"));
  assert.ok(patchedText.includes("status: stable"));
  assert.ok(patchedText.includes("/security/toc.html"));

  // Removing publication block cleanly with null
  const removed = await editorDraft(source, {
    path: "content/security.md",
    title: "Security Guidelines",
    body: "Body prose.",
    operationId: "op-pub-2",
    publication: null,
  });
  assert.ok(!removed.draft.changes[0]!.text!.includes("SORANE-SEC-GL"));
  assert.ok(removed.draft.changes[0]!.text!.includes("# Managed publication"));

  // Unsafe javascript: URL in primary_cta is rejected
  await assert.rejects(
    () =>
      editorDraft(source, {
        path: "content/security.md",
        title: "Security Guidelines",
        body: "Body prose.",
        operationId: "op-pub-3",
        publication: {
          code: "SORANE-SEC-GL",
          primary_cta: { label: "Bad", href: "javascript:alert(1)" },
        },
      }),
    /invalid_editor_content/,
  );
});

test("compare preview client script switches iframe URLs (https only) and viewport widths", async () => {
  const frameAttrs = new Map<string, string>();
  const openAttrs = new Map<string, string>();
  const sel = Object.assign(new Target(), {
    dataset: { compareSelect: "companion" },
    value: "https://public.sorane.example/alpha/security/slides/",
  });
  const stage = { dataset: { viewportStage: "desktop" } };
  const btnAttrs = new Map<string, string>();
  const btnMobile = Object.assign(new Target(), {
    dataset: { viewport: "mobile" },
    setAttribute: (k: string, v: string) => btnAttrs.set(`mobile:${k}`, v),
  });
  const btnDesktop = Object.assign(new Target(), {
    dataset: { viewport: "desktop" },
    setAttribute: (k: string, v: string) => btnAttrs.set(`desktop:${k}`, v),
  });
  const compareRoot = {
    querySelectorAll: (s: string) =>
      s === "[data-compare-select]"
        ? [sel]
        : s === "[data-viewport]"
          ? [btnDesktop, btnMobile]
          : [],
    querySelector: (s: string) =>
      s === '[data-compare-frame="companion"]'
        ? { setAttribute: (k: string, v: string) => frameAttrs.set(k, v) }
        : s === '[data-compare-open="companion"]'
          ? { setAttribute: (k: string, v: string) => openAttrs.set(k, v) }
          : s === "[data-viewport-stage]"
            ? stage
            : null,
  };
  const page = Object.assign(new Target(), {
    querySelector: (s: string) => (s === "[data-compare-root]" ? compareRoot : null),
    querySelectorAll: () => [],
  });
  runInNewContext(SCRIPT, { document: page, window: new Target(), location: { assign() {} } });

  await sel.dispatch("change");
  assert.equal(frameAttrs.get("src"), "https://public.sorane.example/alpha/security/slides/");
  assert.equal(openAttrs.get("href"), "https://public.sorane.example/alpha/security/slides/");

  // Non-https values are ignored
  sel.value = "javascript:alert(1)";
  await sel.dispatch("change");
  assert.equal(frameAttrs.get("src"), "https://public.sorane.example/alpha/security/slides/");

  await btnMobile.dispatch("click");
  assert.equal(stage.dataset.viewportStage, "mobile");
  assert.equal(btnAttrs.get("mobile:aria-pressed"), "true");
  assert.equal(btnAttrs.get("desktop:aria-pressed"), "false");
});
