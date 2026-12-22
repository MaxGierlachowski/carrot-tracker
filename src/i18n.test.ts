/**
 * Every text the web, the server and the app show must exist in German. Finds
 * the texts in the source, so a new one fails here until `de.ts` has it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { de } from "@/lib/i18n/de";

const root = join(import.meta.dirname, "..");
const translators = ["t", "tn", "msg", "tRich"];
/** `fail()` translates what these carry, so routes pass plain English. */
const errors = [
  "HttpError",
  "EnableBankingError",
  "badRequest",
  "conflict",
  "notFound",
  "forbidden",
  "unauthorized",
  "found",
  "fail",
];
/** Properties with a text that is translated when it is answered or shown. */
const messageProperties = ["message", "error", "lastError"];

const files = ["src", "app/src"].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .map((file) => join(folder, file))
    .filter((file) => /\.(tsx?|astro)$/.test(file) && !/\.test\.|server\/mcp|lib\/ai\//.test(file)),
);

const read = (file: string) => readFileSync(join(root, file), "utf8");
const isSentence = (text: string) => /^[A-Z][a-z]+/.test(text) && !text.startsWith("Content-");

/** Every text literal below `node`, without looking into nested calls. */
function literals(node: ts.Node): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node))
    return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return [...literals(node.left), ...literals(node.right)];
  return [];
}

function textsOf(file: string): string[] {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const isServer = /server|pages|shared/.test(file);
  const texts: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const name = node.expression.getText();
      const args = node.arguments ?? [];
      if (translators.includes(name)) {
        texts.push(...args.slice(0, name === "tn" ? 2 : 1).flatMap(literals));
      } else if (errors.includes(name) || file.endsWith("schemas.ts")) {
        texts.push(...args.flatMap(literals).filter(isSentence));
      }
    } else if (
      isServer &&
      ts.isPropertyAssignment(node) &&
      messageProperties.includes(node.name.getText())
    ) {
      texts.push(...literals(node.initializer).filter(isSentence));
    } else if (file.endsWith("server/http.ts") && ts.isParameter(node) && node.initializer) {
      texts.push(...literals(node.initializer));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return texts;
}

/** Astro files are not TypeScript, but they only pass a text literal to `t()`. */
function textsOfAstro(file: string): string[] {
  const calls = read(file).matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g);
  return [...calls].map((call) => JSON.parse(call[1]!) as string);
}

/** `t()` calls that run when the module loads, before the language is known. */
function earlyCalls(file: string): string[] {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const early: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isCallExpression(node) && ["t", "tn", "tRich"].includes(node.expression.getText())) {
      early.push(`${file}: ${node.getText()}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return early;
}

const scripts = files.filter((file) => !file.endsWith(".astro"));
const used = new Set([
  ...scripts.flatMap(textsOf),
  ...files.filter((file) => file.endsWith(".astro")).flatMap(textsOfAstro),
]);
const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort();

describe("German translation", () => {
  it("has every text the web, the server and the app show", () => {
    expect([...used].filter((text) => !(text in de))).toEqual([]);
  });

  it("has no text that is no longer shown", () => {
    expect(Object.keys(de).filter((text) => !used.has(text))).toEqual([]);
  });

  it("keeps the placeholders of each text", () => {
    const broken = Object.entries(de).filter(
      ([english, german]) => placeholders(english).join() !== placeholders(german).join(),
    );
    expect(broken).toEqual([]);
  });

  it("is never read while a module loads", () => {
    expect(scripts.flatMap(earlyCalls)).toEqual([]);
  });
});
