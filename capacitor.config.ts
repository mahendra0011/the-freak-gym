const config = {
  appId: "com.thefreakgym.os",
  appName: "The Freak Gym OS",
  webDir: "out",
  server: {
    androidScheme: "https",
    // Live site auth entry — APK opens login directly (no landing page).
    // Logged-in users are routed to /owner (CRM) or /dashboard by /auth itself.
    url: "https://the-freak-gym.onrender.com/auth",
    // For local Android emulator testing, override with your dev machine:
    // url: "http://10.0.2.2:3000",
    // cleartext: true,
  },
  android: {
    backgroundColor: "#05070a",
    allowMixedContent: true,
  },
};

export default config;
