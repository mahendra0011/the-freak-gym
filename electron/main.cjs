const { app, BrowserWindow, shell } = require("electron");
const path = require("path");

const DEV_URL = process.env.ELECTRON_START_URL || "http://localhost:3000";
// Packaged app (installed on any PC) opens the auth page directly — no landing page.
// /auth routes signed-in users to the CRM (/owner) or member dashboard automatically.
const PROD_URL = process.env.FREAK_GYM_URL || "https://the-freak-gym.onrender.com/auth";
const START_URL = process.env.ELECTRON_START_URL || (app.isPackaged ? PROD_URL : DEV_URL);

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: "THE FREAK GYM · OS",
    backgroundColor: "#05070a",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(START_URL);

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Only web URLs may leave the app for the OS browser — never hand
    // arbitrary schemes (file:, ms-*, custom protocol handlers) to the OS.
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        shell.openExternal(parsed.href);
      }
    } catch {
      // Invalid URL: deny silently.
    }
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
