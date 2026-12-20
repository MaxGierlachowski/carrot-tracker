import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier";
import astro from "eslint-plugin-astro";
import jsxA11y from "eslint-plugin-jsx-a11y-x";
import reactHooks from "eslint-plugin-react-hooks";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "dist/**",
      ".astro/**",
      "node_modules/**",
      "pocketbase/pb_data/**",
      "public/**",
      "docs/archive/**",
      // The native app lints itself (app/eslint.config.js).
      "app/**",
    ],
  },

  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  astro.configs["jsx-a11y-recommended"],

  {
    plugins: { "simple-import-sort": simpleImportSort },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },

  // Accessibility of JSX in the React islands. Astro templates get the same
  // rules from eslint-plugin-astro's jsx-a11y config above.
  {
    files: ["src/**/*.tsx"],
    ...jsxA11y.configs.recommended,
    rules: {
      ...jsxA11y.configs.recommended.rules,
      // Plain DOM autoFocus is still an error. Components are exempt: here they
      // only move focus into a field the user just opened (rename, search,
      // calendar popover), which is the expected behaviour, not a page-load jump.
      "jsx-a11y-x/no-autofocus": ["error", { ignoreNonDOM: true }],
    },
  },

  // React islands
  {
    files: ["src/components/**/*.tsx", "src/hooks/**/*.ts", "src/hooks/**/*.tsx"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      // Classic hook rules only. v7's React Compiler rules (set-state-in-effect,
      // immutability, preserve-manual-memoization) flag the fetch-in-useEffect
      // pattern used by every island here; turning them on belongs with the
      // planned hooks/data-fetching refactor, not with the tooling setup.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // The server layer is server-only: importing it into a component would
      // leak PocketBase credentials into the client bundle.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server", "@/server/*"],
              message: "Server-only code: call the /api routes instead.",
            },
            { group: ["**/server/*"], message: "Server-only code: call the /api routes instead." },
          ],
        },
      ],
    },
  },

  // Node scripts and config files run outside the browser.
  {
    files: ["scripts/**/*.{ts,js,mjs}", "*.config.{js,mjs,ts}"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", fetch: "readonly" },
    },
    rules: {
      "no-console": "off",
      "no-control-regex": "off",
    },
  },

  // Ambient declarations: a top-level import would turn the file into a module
  // and stop it augmenting the global App namespace, so import() types stay.
  {
    files: ["src/env.d.ts"],
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { disallowTypeAnnotations: false }],
    },
  },

  // shadcn/ui primitives are generated; formatting only.
  {
    files: ["src/components/ui/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "simple-import-sort/imports": "off",
    },
  },

  prettier,
);
