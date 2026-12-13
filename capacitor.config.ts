const config = {
  appId: "com.thefreakgym.os",
  appName: "The Freak Gym OS",
  webDir: "out",
  server: {
    androidScheme: "https",
    // For local Android emulator testing, point to your dev machine:
    // url: "http://10.0.2.2:3000",
    // cleartext: true,
  },
  android: {
    backgroundColor: "#05070a",
    allowMixedContent: true,
  },
};

export default config;
