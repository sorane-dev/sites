# My 空音 site

Static site powered by [空音 (sorane)](https://github.com/sorane-dev/sites). Content lives in `content/`; HTML and machine-readable outputs are generated to `dist/`.

## For humans

Requires Node.js >= 23.6.

```bash
npm install @sorane/cli
npx sorane validate --cwd . --json
npx sorane build --cwd . --clean
```

Preview locally (includes `draft: true` pages):

```bash
npx sorane preview --cwd . --watch
```

Then deploy `dist/` (e.g. Cloudflare Pages). For local development against a cloned [sorane-dev/sites](https://github.com/sorane-dev/sites) checkout instead of npm, set `SORANE_ROOT` and run `node "$SORANE_ROOT/packages/cli/src/main.ts" build --cwd . --clean`.

## For AI assistants

Open **[AGENTS.md](./AGENTS.md)** — works with Cursor, Claude Code, Antigravity, Codex, and other agents that read `AGENTS.md`.

- Cursor also loads `.cursor/rules/sorane.mdc`
- Claude Code loads `CLAUDE.md` (pointer to `AGENTS.md`)
- Antigravity may use `GEMINI.md`; content is still in `AGENTS.md`
- Grok can use `.grok/skills/sorane-content/SKILL.md` (`/sorane-content`)