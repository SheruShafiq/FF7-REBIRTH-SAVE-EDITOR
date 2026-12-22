/** Run with Electron itself: leaves settings behind the way version 1.3 did, under a file:// address. */
const { app, BrowserWindow } = require("electron");
const path = require("node:path");

app.setPath("userData", process.env.FF7_TEST_USER_DATA);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false });

  await window.loadFile(path.join(__dirname, "../../index.html"));
  await window.webContents.executeJavaScript("localStorage.setItem('i18nextLng', 'ja'); localStorage.setItem('rebirth-save-editor:sfx-enabled', 'false')");
  await window.webContents.session.flushStorageData();
  app.quit();
});
