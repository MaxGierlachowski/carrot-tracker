/**
 * Keeps the web app and the native app in step. A feature lands on both, or
 * this fails: every screen needs a page on each side, and every API route the
 * web uses has to be used by the app too (or by shared code in src/lib).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { type ScreenKey, screens } from "@/lib/navigation";

const root = join(import.meta.dirname, "..");

/**
 * Routes only the web calls, each with the reason. Keep this short: an entry
 * here is a feature the app does not have.
 */
const webOnly: Record<string, string> = {};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : files(path);
    return /\.(ts|tsx|astro)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** `/api/...` paths in these files, with `${…}` parts as `:id`. */
function endpoints(paths: string[]): Set<string> {
  const found = new Set<string>();
  for (const file of paths) {
    for (const [match] of readFileSync(file, "utf8").matchAll(/["`]\/api\/[\w/${}.-]*/g)) {
      found.add(
        match
          .slice(1)
          .replace(/\$\{[^}]*\}/g, ":id")
          .replace(/\/+$/, ""),
      );
    }
  }
  return found;
}

const libFiles = files(join(root, "src/lib"));

/**
 * What one platform calls: its own code plus the shared src/lib modules it
 * imports. A helper in src/lib only counts for the side that uses it.
 */
function calledBy(dirs: string[]): Set<string> {
  const own = dirs.flatMap((d) => files(join(root, d)));
  const source = own.map((f) => readFileSync(f, "utf8")).join("\n");
  const used = libFiles.filter((f) => {
    const module = f.slice(join(root, "src/lib").length + 1).replace(/(\/index)?\.tsx?$/, "");
    return source.includes(`"@/lib/${module}"`);
  });
  return endpoints([...own, ...used]);
}

function hasWebPage(path: string): boolean {
  const base = join(root, "src/pages", path);
  return [`${base}.astro`, join(base, "index.astro")].some(existsSync) || dynamicSettings(path);
}

const dynamicSettings = (path: string) =>
  path.startsWith("/dashboard/settings/") &&
  existsSync(join(root, "src/pages/dashboard/settings/[section].astro"));

function hasAppRoute(path: string): boolean {
  const base = join(root, "app/src/app");
  const name = path === "/" ? "/index" : path;
  return [`${name}.tsx`, `${name}/index.tsx`, `/(tabs)${name}.tsx`].some((p) =>
    existsSync(join(base, p)),
  );
}

describe("web and app parity", () => {
  it.each(Object.keys(screens) as ScreenKey[])("%s has a page on the web and in the app", (key) => {
    expect(hasWebPage(screens[key].web), screens[key].web).toBe(true);
    expect(hasAppRoute(screens[key].app), screens[key].app).toBe(true);
  });

  it("the app calls every API route the web calls", () => {
    const web = calledBy(["src/components", "src/hooks", "src/pages/dashboard", "src/layouts"]);
    const covered = calledBy(["app/src"]);
    const missing = [...web].filter((e) => !covered.has(e) && !(e in webOnly)).sort();
    expect(missing, "Build these in the app too, or explain them in webOnly").toEqual([]);
  });

  it("lists no web-only route that the app already calls", () => {
    const covered = calledBy(["app/src"]);
    expect(Object.keys(webOnly).filter((e) => covered.has(e))).toEqual([]);
  });
});
