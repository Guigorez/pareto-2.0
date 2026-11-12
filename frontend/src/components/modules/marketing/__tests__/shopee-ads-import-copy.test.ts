import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ts from "typescript";

const componentSource = readFileSync(
  new URL("../ShopeeAdsImportDialog.tsx", import.meta.url),
  "utf8",
);

function collectJsxText(source: string): string[] {
  const sourceFile = ts.createSourceFile(
    "ShopeeAdsImportDialog.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const jsxText: string[] = [];

  function visit(node: ts.Node) {
    if (ts.isJsxText(node)) jsxText.push(node.getText(sourceFile));
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return jsxText;
}

describe("Shopee Ads import dialog copy", () => {
  it("keeps Portuguese UI text free of literal Unicode escape sequences", () => {
    const jsxText = collectJsxText(componentSource);
    const escapedUiText = jsxText.filter((text) =>
      /\\u[0-9a-fA-F]{4}/.test(text),
    );

    expect(escapedUiText).toEqual([]);
    expect(jsxText.join(" ")).toContain(
      "Linhas sem vínculo de SKU podem aparecer na prévia, mas não serão gravadas. Vincule os IDs a um SKU na aba Catálogo para importá-las.",
    );
    expect(jsxText.join(" ")).not.toMatch(/criará grupos de acompanhamento/i);
  });
});
