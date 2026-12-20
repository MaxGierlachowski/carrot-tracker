const { withAppBuildGradle } = require("expo/config-plugins");

// Release builds are signed with a stable key so a newer APK installs over the old one.
// CI passes CARROT_STORE_FILE and CARROT_KEY_PASSWORD from repository secrets; without them
// the debug key is used, which is fine for test builds only.
const UPLOAD = `
        upload {
            storeFile file(System.getenv('CARROT_STORE_FILE') ?: 'debug.keystore')
            storePassword System.getenv('CARROT_KEY_PASSWORD')
            keyAlias 'upload'
            keyPassword System.getenv('CARROT_KEY_PASSWORD')
        }`;

const RELEASE_BLOCK = /(release \{[^}]*?)signingConfig signingConfigs\.debug/;

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    const gradle = mod.modResults.contents;
    if (gradle.includes("CARROT_STORE_FILE")) return mod;
    if (!gradle.includes("    signingConfigs {") || !RELEASE_BLOCK.test(gradle)) {
      throw new Error("withUploadSigning: signing config of the template not found");
    }
    mod.modResults.contents = gradle
      .replace("    signingConfigs {", "    signingConfigs {" + UPLOAD)
      .replace(
        RELEASE_BLOCK,
        "$1signingConfig System.getenv('CARROT_STORE_FILE') ? signingConfigs.upload : signingConfigs.debug",
      );
    return mod;
  });
};
