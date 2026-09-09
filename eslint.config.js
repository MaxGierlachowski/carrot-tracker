import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import astro from "eslint-plugin-astro";
import reactHooks from "eslint-plugin-react-hooks";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".astro/**",
      "node_modules/**",
      "pocketbase/pb_data/**",
      "public/**",
      "docs/archive/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,

  {
    plugins: { "simple-import-sort": simpleImportSort },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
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
