import { describe, expect, test } from "./_expect.ts";
import { pandocToHtml } from "../packages/core/src/ast/pandoc-to-html.ts";
import {
  PANDOC_API_VERSION,
  type Attr,
  type Doc,
  type Inline,
  type TableCell,
  type TableRow,
} from "../packages/core/src/ast/pandoc-types.ts";

const EMPTY_ATTR: Attr = ["", [], []];

function makeCell(text: string, blockType: "Plain" | "Para" | "CodeBlock" = "Plain"): TableCell {
  const block =
    blockType === "CodeBlock"
      ? ({ t: "CodeBlock", c: [EMPTY_ATTR, text] } as const)
      : ({ t: blockType, c: [{ t: "Str", c: text }] } as const);
  return [EMPTY_ATTR, "AlignDefault", 1, 1, [block]];
}

function makeRow(cells: TableCell[]): TableRow {
  return [EMPTY_ATTR, cells];
}

describe("pandocToHtml comprehensive block, inline, table, and strict sanitize coverage", () => {
  test("renders BlockQuote, OrderedList, BulletList (tight/loose/mixed/empty), DefinitionList, LineBlock, Div, HorizontalRule", () => {
    const doc: Doc = {
      "pandoc-api-version": PANDOC_API_VERSION,
      meta: {},
      blocks: [
        { t: "BlockQuote", c: [{ t: "Para", c: [{ t: "Str", c: "Quoted" }] }] },
        {
          t: "OrderedList",
          c: [
            [3, "Decimal", "Period"],
            [
              [{ t: "Plain", c: [{ t: "Str", c: "three" }] }],
              [{ t: "Para", c: [{ t: "Str", c: "four" }] }],
              [
                { t: "Plain", c: [{ t: "Str", c: "nested" }] },
                { t: "BulletList", c: [[{ t: "Plain", c: [{ t: "Str", c: "leaf" }] }]] },
              ],
              [{ t: "HorizontalRule" }],
              [],
            ],
          ],
        },
        {
          t: "DefinitionList",
          c: [[[{ t: "Str", c: "Term" }], [[{ t: "Para", c: [{ t: "Str", c: "Definition" }] }]]]],
        },
        {
          t: "LineBlock",
          c: [[{ t: "Str", c: "Line 1" }], [{ t: "Str", c: "Line 2" }]],
        },
        {
          t: "Div",
          c: [
            [
              "box-1",
              ["callout"],
              [
                ["data-kind", "info"],
                ["onclick", "evil()"],
              ],
            ],
            [{ t: "Para", c: [{ t: "Str", c: "Inside" }] }],
          ],
        },
        { t: "HorizontalRule" },
      ],
    };

    const html = pandocToHtml(doc, { sanitize: "strict" });
    expect(html).toContain("<blockquote>\n<p>Quoted</p>\n</blockquote>");
    expect(html).toContain('<ol start="3">');
    expect(html).toContain("<li>three</li>");
    expect(html).toContain("<li>\n<p>four</p>\n</li>");
    expect(html).toContain("<li>nested\n<ul>\n<li>leaf</li>\n</ul>\n</li>");
    expect(html).toContain("<li></li>");
    expect(html).toContain("<dl>\n<dt>Term</dt>\n<dd>\n<p>Definition</p>\n</dd>\n</dl>");
    expect(html).toContain("<p>Line 1<br>\nLine 2</p>");
    expect(html).toContain('<div id="box-1" class="callout" data-kind="info">');
    expect(html).not.toContain("onclick");
    expect(html).toContain("<hr>");
  });

  test("renders Table with data-sorane-dataset, thead, tbody (with bodyHeadRows), and tfoot", () => {
    const doc: Doc = {
      "pandoc-api-version": PANDOC_API_VERSION,
      meta: {},
      blocks: [
        {
          t: "Table",
          c: [
            ["table-stats", ["data-sorane-dataset"], []],
            [null, []],
            [["AlignDefault", "ColWidthDefault"]],
            [EMPTY_ATTR, [makeRow([makeCell("Col", "Plain")])]],
            [
              [
                EMPTY_ATTR,
                0,
                [makeRow([makeCell("Subhead", "Para")])],
                [makeRow([makeCell("code()", "CodeBlock")])],
              ],
            ],
            [EMPTY_ATTR, [makeRow([makeCell("Total", "Plain")])]],
          ],
        },
      ],
    };
    const html = pandocToHtml(doc, { sanitize: "strict" });
    expect(html).toContain('<table data-sorane-dataset id="table-stats">');
    expect(html).toContain("<thead>\n<tr><th>Col</th></tr>\n</thead>");
    expect(html).toContain("<tbody>");
    expect(html).toContain("<td>Subhead</td>");
    expect(html).toContain("<td><pre><code>code()\n</code></pre>\n</td>");
    expect(html).toContain("<tfoot>\n<tr><td>Total</td></tr>\n</tfoot>");
  });

  test("renders diagram CodeBlock, RawBlock sanitization (safe/unsafe img & HTML refs), and all Inline variants", () => {
    const altInlines: Inline[] = [
      { t: "Str", c: "Alt" },
      { t: "Space" },
      { t: "SoftBreak" },
      { t: "LineBreak" },
      { t: "Code", c: [EMPTY_ATTR, "x"] },
      { t: "RawInline", c: ["html", "<b>raw</b>"] },
      { t: "Emph", c: [{ t: "Str", c: "e" }] },
      { t: "Quoted", c: ["SingleQuote", [{ t: "Str", c: "q" }]] },
      { t: "Link", c: [EMPTY_ATTR, [{ t: "Str", c: "l" }], ["https://ex.test", ""]] },
      { t: "Span", c: [EMPTY_ATTR, [{ t: "Str", c: "s" }]] },
    ];
    const doc: Doc = {
      "pandoc-api-version": PANDOC_API_VERSION,
      meta: {},
      blocks: [
        {
          t: "CodeBlock",
          c: [["", ["mermaid"], [["data-sorane-alt", "Flow diagram"]]], "graph TD; A-->B"],
        },
        { t: "RawBlock", c: ["tex", "\\section{ignored}"] },
        {
          t: "RawBlock",
          c: ["html", '<img src="/blob/diagram/a.svg" alt="ok" loading="lazy" onclick="x()">'],
        },
        { t: "RawBlock", c: ["html", '<img src="javascript:alert(1)" alt="bad">'] },
        { t: "RawBlock", c: ["html", "<figure><figcaption>Safe</figcaption></figure>"] },
        { t: "RawBlock", c: ["html", "<div><script>alert(1)</script></div>"] },
        { t: "RawBlock", c: ["html", '<p><a href="&#x6a;avascript:alert(1)">x</a></p>'] },
        { t: "RawBlock", c: ["html", '<p><a href="&#106;avascript&colon;alert(1)">x</a></p>'] },
        { t: "RawBlock", c: ["html", "<section>dropped</section>"] },
        {
          t: "Para",
          c: [
            { t: "LineBreak" },
            { t: "Strikeout", c: [{ t: "Str", c: "del" }] },
            { t: "Superscript", c: [{ t: "Str", c: "2" }] },
            { t: "Subscript", c: [{ t: "Str", c: "0" }] },
            { t: "SmallCaps", c: [{ t: "Str", c: "sc" }] },
            { t: "Quoted", c: ["DoubleQuote", [{ t: "Str", c: "dq" }]] },
            { t: "Quoted", c: ["SingleQuote", [{ t: "Str", c: "sq" }]] },
            { t: "Cite", c: [[], [{ t: "Str", c: "[1]" }]] },
            { t: "Math", c: ["InlineMath", "a+b"] },
            { t: "Math", c: ["DisplayMath", "x^2"] },
            { t: "RawInline", c: ["html", "<span>drop</span>"] },
            { t: "RawInline", c: ["tex", "\\alpha"] },
            { t: "Note", c: [{ t: "Plain", c: [{ t: "Str", c: "fn" }] }] },
            { t: "Span", c: [["", [], [["data-sorane-rt", "かな"]]], [{ t: "Str", c: "漢字" }]] },
            { t: "Span", c: [["sp1", ["tag"], [["lang", "en"]]], [{ t: "Str", c: "span" }]] },
            {
              t: "Link",
              c: [
                [
                  "lk1",
                  ["btn"],
                  [
                    ["data-k", "v"],
                    ["onclick", "no"],
                  ],
                ],
                [{ t: "Str", c: "Go" }],
                ["https://example.org/a<b>c", "My Title"],
              ],
            },
            {
              t: "Link",
              c: [EMPTY_ATTR, [{ t: "Str", c: "BadLink" }], ["javascript:alert(1)", ""]],
            },
            {
              t: "Image",
              c: [
                ["", [], [["loading", "lazy"]]],
                altInlines,
                ["https://example.org/i.png", "Pic"],
              ],
            },
          ],
        },
      ],
    };

    const html = pandocToHtml(doc, { sanitize: "strict" });
    expect(html).toContain('<pre data-sorane-alt="Flow diagram"><code class="language-mermaid">');
    expect(html).toContain('<img src="/blob/diagram/a.svg" alt="ok" loading="lazy">');
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<section>");
    expect(html).toContain("<figure><figcaption>Safe</figcaption></figure>");
    expect(html).toContain(
      '<del>del</del><sup>2</sup><sub>0</sub><span class="small-caps">sc</span>',
    );
    expect(html).toContain("“dq”‘sq’[1]");
    expect(html).toContain(
      '<span class="math inline">a+b</span><span class="math display">x^2</span>',
    );
    expect(html).toContain("<sup>fn</sup>");
    expect(html).toContain("<ruby>漢字<rt>かな</rt></ruby>");
    expect(html).toContain('<span id="sp1" class="tag" lang="en">span</span>');
    expect(html).toContain('href="https://example.org/a%3Cb%3Ec"');
    expect(html).toContain('title="My Title"');
    expect(html).toContain("<a>BadLink</a>");
    expect(html).toContain('loading="lazy"');
  });
});
