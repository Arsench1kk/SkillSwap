import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { demoPolishCopy } from "../../app/demo-polish-copy";
import { placeholders } from "./coverage";

/**
 * Issue #90: visible copy on the demo, auth and shell surfaces comes from the
 * typed catalogs, so EN/RU/KK stay complete. This guard reads the TSX source
 * and fails on JSX text or a literal accessible label that bypasses `t()`.
 * Units and fixed technical labels are listed explicitly below.
 */
const root = join(__dirname, "../..");

const surfaces = [
  "app/demo",
  "app/login",
  "app/signup",
  "app/forgot-password",
  "app/reset-password",
  "components/pearl",
];
const files = [
  ...surfaces.flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.includes(".test."))
      .map((file) => join(dir, file)),
  ),
  "components/auth-concept.tsx",
  "components/auth-entry.tsx",
  "components/language-switcher.tsx",
];

/** Not translated: the SkillCoin unit and the fixed Kazakhstan offset. */
const allowed = new Set(["SC", "· UTC+5"]);

const labelAttributes = new Set([
  "alt",
  "aria-description",
  "aria-label",
  "label",
  "placeholder",
  "title",
]);
const words = /\p{L}{2,}/u;

function literalCopy(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(root, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  const report = (node: ts.Node, text: string) => {
    if (allowed.has(text) || !words.test(text)) return;
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${file}:${line + 1} ${JSON.stringify(text)}`);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) report(node, node.text.trim());
    if (
      ts.isJsxAttribute(node) &&
      labelAttributes.has(node.name.getText(source))
    ) {
      const value = node.initializer;
      const literal =
        value && ts.isStringLiteral(value)
          ? value
          : value &&
              ts.isJsxExpression(value) &&
              value.expression &&
              ts.isStringLiteralLike(value.expression)
            ? value.expression
            : undefined;
      if (literal) report(node, literal.text.trim());
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("catalog-only copy on demo, auth and shell surfaces", () => {
  it("scans every surface file", () => {
    expect(files.length).toBeGreaterThan(30);
    expect(files).toContain("app/demo/pearl-shell.tsx");
  });

  it("has no visible literal text outside the catalogs", () => {
    expect(files.flatMap(literalCopy)).toEqual([]);
  });
});

describe("landing and onboarding copy (demo-polish-copy)", () => {
  const english = demoPolishCopy.en;
  const keys = Object.keys(english).sort();

  it.each(["ru", "kk"] as const)(
    "%s has every key, non-empty, with the English placeholders",
    (locale) => {
      const catalog: Record<string, string> = demoPolishCopy[locale];
      expect(Object.keys(catalog).sort()).toEqual(keys);
      for (const key of keys) {
        const source = english[key as keyof typeof english];
        expect(catalog[key]?.trim(), key).toBeTruthy();
        expect(placeholders(catalog[key]), key).toEqual(placeholders(source));
      }
    },
  );
});
