<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="ja">
      <head>
        <meta charset="utf-8"/>
        <title><xsl:value-of select="//NoticeTitle"/></title>
        <style>
          body { font-family: "Bunsen Mincho", "文選明朝", serif; margin: 24px; color: #111; }
          h1 { font-size: 1.4rem; border-bottom: 2px solid #0017c1; padding-bottom: 6px; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { border: 1px solid #888; padding: 8px 10px; text-align: left; }
          th { background: #f3f5f8; width: 28%; }
        </style>
      </head>
      <body>
        <h1><xsl:value-of select="//NoticeTitle"/></h1>
        <table>
          <tr><th>通知番号</th><td><xsl:value-of select="//NoticeNumber"/></td></tr>
          <tr><th>通知年月日</th><td><xsl:value-of select="//IssuedDate"/></td></tr>
          <tr><th>発行機関</th><td><xsl:value-of select="//Municipality"/></td></tr>
          <tr><th>宛名</th><td><xsl:value-of select="//Recipient/Name"/></td></tr>
          <tr><th>支給決定額</th><td><xsl:value-of select="//Payment/Amount"/></td></tr>
        </table>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
