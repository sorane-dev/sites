<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:va="https://sorane.dev/schema/viewer-authenticity/v1">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html lang="ja">
      <head>
        <style>
          body { font-family: sans-serif; color: #0f172a; padding: 20px; line-height: 1.6; }
          .sheet { max-width: 760px; margin: 0 auto; border: 2px solid #0f172a; padding: 20px; }
          h1 { font-size: 18px; margin: 0 0 10px; border-bottom: 1px solid #94a3b8; padding-bottom: 8px; }
          h2 { font-size: 14px; margin: 16px 0 8px; color: #1e293b; }
          .summary { background: #f0fdf4; border-left: 4px solid #15803d; padding: 10px 12px; margin: 0 0 14px; font-size: 13px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-bottom: 14px; font-size: 12.5px; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { border: 1px solid #334155; padding: 6px 8px; font-size: 12.5px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1><xsl:value-of select="//va:Header/va:Title"/></h1>
          <div class="summary"><xsl:value-of select="//va:Header/va:Summary"/></div>
          <div class="meta">
            <div>スキーマ: <strong><xsl:value-of select="//va:Header/va:Schema"/></strong></div>
            <div>ハッシュ方式: <strong><xsl:value-of select="//va:Header/va:HashAlgorithm"/></strong></div>
            <div>対象範囲: <strong><xsl:value-of select="//va:Header/va:Scope"/></strong></div>
          </div>
          <h2>4 層防御モデル</h2>
          <table>
            <thead>
              <tr><th>層</th><th>名称</th><th>仕組み</th><th>対象脅威</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//va:Layers/va:Layer">
                <tr>
                  <td><strong><xsl:value-of select="va:Id"/></strong></td>
                  <td><xsl:value-of select="va:Name"/></td>
                  <td><xsl:value-of select="va:Mechanism"/></td>
                  <td><xsl:value-of select="va:ProtectsAgainst"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
          <h2>ビューア種別ごとの実行モデル</h2>
          <table>
            <thead>
              <tr><th>対象ビューア</th><th>方式</th><th>補足</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//va:ExecutionModels/va:Model">
                <tr>
                  <td><strong><xsl:value-of select="va:Target"/></strong></td>
                  <td><xsl:value-of select="va:Strategy"/></td>
                  <td><xsl:value-of select="va:Note"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
