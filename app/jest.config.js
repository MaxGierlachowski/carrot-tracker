module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  // jest-expo's list plus the packages Jest gets as ESM.
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*|react-native-svg|lucide-react-native|uniwind|date-fns|standard-navigation)",
  ],
  moduleNameMapper: {
    "^~/(.*)$": "<rootDir>/src/$1",
    "^@/(.*)$": "<rootDir>/../src/$1",
    // One React: shared files in ../src would otherwise find the web app's copy.
    "^react$": "<rootDir>/node_modules/react",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    // The React Native build of lucide is ESM only; Jest takes the CommonJS one.
    "^lucide-react-native$":
      "<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
  },
  // Files in ../src resolve their packages from this app, as Metro does.
  moduleDirectories: ["node_modules", "<rootDir>/node_modules"],
};
