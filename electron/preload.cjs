const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("freakDesktop", {
  platform: process.platform,
  isElectron: true,
});
