---

type: article
title: はじめに
profile: sorane-okf/0.1
excludeFromList: true
---

## 必要環境

- Node.js 22.18 以上（Node.js 24 LTS 推奨。公開パッケージはビルド済み ESM `.js` + `.d.ts` を同梱）

## クイックスタート

空音は npm で公開されています。`sorane init` でひな形を作成し、`validate` → `build` を実行します。

```bash
npm install @sorane/cli
npx sorane init my-site --preset okf-site
npx sorane validate --cwd my-site --json
npx sorane build --cwd my-site --clean
```

ローカルで下書きを含めて確認する場合は `npx sorane preview --cwd . --watch` を使います。

検索を使う場合は `npm install @sorane/search` を追加します。ヘッダー検索用のローカル DB は `sorane index --force` で作成します。`content/search.md`（`view: search`）を置くと、`sorane build` が現在のコンテンツから検索ページ用データも生成します。サイト規模の既定値は `sorane.yaml` の `preset:`（`blog` / `okf-site` / `gov`）で選べます — [設定（プリセット）](configuration.html#プリセット)。

## サイトを作る

`npx sorane init my-site` で最小構成を作成するか、AI アシスタント向けガイド一式を含む [`template/site/`](https://github.com/sorane-dev/sites/tree/main/template/site) をコピーして使います。

1. `npx sorane init my-site`（または `template/site/` を新しいリポジトリに置く）
2. 記事を `content/` に追加
3. `validate --json` → `build --clean`
4. `dist/` を Cloudflare Pages 等にデプロイ

機能の全体像は [機能](features.html)。AI 向けの詳細は [AI 向け解説](ai-onboarding.html)。設定は [設定（YAML）](configuration.html)。

## 空音本体の開発

monorepo 全体を扱う場合はリポジトリを clone します。

```bash
git clone https://github.com/sorane-dev/sites.git
cd sites
npm ci
npm run build:packages
npm test
npm run build -- --cwd examples/minimal --clean
```
