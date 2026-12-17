// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", "android/*", "ios/*", "src/uniwind-types.d.ts"] },
  {
    rules: {
      // Only the platform-neutral half of the web source is shared. Components,
      // hooks and the server are web-only (DOM, window events, PocketBase secrets).
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react-native-safe-area-context",
              importNames: ["SafeAreaView"],
              message:
                "Use ~/components/SafeAreaView: Uniwind drops className on non-core components.",
            },
          ],
          patterns: [
            {
              regex: "^@/(?!lib/|shared/)",
              message: "Only @/lib and @/shared are shared with the native app.",
            },
          ],
        },
      ],
    },
  },
]);
