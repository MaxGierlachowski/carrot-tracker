// app.json holds the configuration; this adds what depends on the build.
// EXPO_PUBLIC_RELEASE is the release number CI builds (001, 002, ...). It becomes the Android
// versionCode, so every GitHub release installs over the previous one.
module.exports = ({ config }) => {
  const release = Number(process.env.EXPO_PUBLIC_RELEASE);
  const android = { ...config.android };
  if (release > 0) android.versionCode = release;
  return {
    ...config,
    android,
    plugins: [
      ...config.plugins,
      [
        "@mxgi/app-kit/app.plugin.js",
        {
          androidSigning: true,
          // The same as App Privacy in App Store Connect (docs/analytics.md).
          privacy: {
            analytics: true,
            linked: ["EmailAddress", "Name", "OtherFinancialInfo", "CustomerSupport", "UserID"],
          },
        },
      ],
      "./plugins/withLocalCleartext",
    ],
  };
};
