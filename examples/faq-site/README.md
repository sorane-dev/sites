# 手続き案内の例

このフォルダーで、インストール済みの `@sorane/cli` を使って実行します。

```sh
npx sorane validate
npx sorane index
npx sorane build --clean
```

`DesignSystems/service-guide/tokens.yaml` は、soraneDocs の原稿にも `design_system: service-guide` で指定できます。Sitesにはサイト設定の `design_system` で適用します。

`content/faq.md` を更新してインデックスとサイトを再生成すると、同じ回答がHTML、検索、CSV・JSON、OKFCに反映されます。回答へのリンクを保つため、公開済みの見出しアンカーを維持してください。

フォームの送信には[問い合わせ受付の設定](../../docs/native-contact.md)が必要です。
