const { withAppBuildGradle } = require("expo/config-plugins");

// Release builds are signed with the shared upload key, so a newer build installs over the old
// one and Google Play accepts the bundle. CI decodes the secret ANDROID_KEYSTORE_BASE64 into a
// file and passes its path as ANDROID_KEYSTORE_FILE, next to the secrets ANDROID_KEYSTORE_PASSWORD,
// ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD. The keystore is PKCS12. Without a keystore the
// debug key is used, which is fine for test builds only.
const UPLOAD = `
        upload {
            storeFile file(System.getenv('ANDROID_KEYSTORE_FILE') ?: 'debug.keystore')
            storeType 'pkcs12'
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS') ?: 'upload'
            keyPassword System.getenv('ANDROID_KEY_PASSWORD') ?: System.getenv('ANDROID_KEYSTORE_PASSWORD')
        }`;

const RELEASE_BLOCK = /(release \{[^}]*?)signingConfig signingConfigs\.debug/;

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    const gradle = mod.modResults.contents;
    if (gradle.includes("ANDROID_KEYSTORE_FILE")) return mod;
    if (!gradle.includes("    signingConfigs {") || !RELEASE_BLOCK.test(gradle)) {
      throw new Error("withUploadSigning: signing config of the template not found");
    }
    mod.modResults.contents = gradle
      .replace("    signingConfigs {", "    signingConfigs {" + UPLOAD)
      .replace(
        RELEASE_BLOCK,
        "$1signingConfig System.getenv('ANDROID_KEYSTORE_FILE') ? signingConfigs.upload : signingConfigs.debug",
      );
    return mod;
  });
};
