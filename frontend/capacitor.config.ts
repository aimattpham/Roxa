// Capacitor configuration for packaging Roxa into native iOS (.ipa) and Android (.apk/.aab) apps.
// Run `npx cap init && npx cap add ios && npx cap add android` once ready for App Store / Play Store builds.
const config = {
  appId: "com.roxa.app",
  appName: "Roxa",
  webDir: "out",
  server: {
    androidScheme: "https",
    cleartext: true,
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#06060A",
  },
  android: {
    backgroundColor: "#06060A",
  },
};

export default config;
