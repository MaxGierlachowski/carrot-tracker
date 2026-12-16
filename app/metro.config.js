const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withUniwindConfig } = require("uniwind/metro");

const config = getDefaultConfig(__dirname);

// The web app's src/lib and src/shared are shared with this app. Metro watches the
// web source, and package imports made from it (react, date-fns, ...) resolve from
// this app, so nothing is bundled twice.
const webSrc = path.resolve(__dirname, "../src");
const appSrc = path.resolve(__dirname, "src");
config.watchFolders = [webSrc];

// `@/` is the shared web source, exactly as in the web app; `~/` is this app's own code.
const aliases = { "@/": webSrc, "~/": appSrc };

const resolveDefault = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = resolveDefault ?? context.resolveRequest;
  const alias = Object.keys(aliases).find((prefix) => moduleName.startsWith(prefix));
  if (alias) {
    const target = path.join(aliases[alias], moduleName.slice(alias.length));
    return resolve(context, target, platform);
  }
  const isPackage = !moduleName.startsWith(".") && !path.isAbsolute(moduleName);
  const fromWeb = context.originModulePath.startsWith(webSrc);
  const ctx =
    isPackage && fromWeb
      ? { ...context, originModulePath: path.join(__dirname, "package.json") }
      : context;
  return resolve(ctx, moduleName, platform);
};

// Uniwind (Tailwind 4 for React Native) has to be the outermost wrapper.
module.exports = withUniwindConfig(config, {
  cssEntryFile: "./src/global.css",
  dtsFile: "./src/uniwind-types.d.ts",
});
