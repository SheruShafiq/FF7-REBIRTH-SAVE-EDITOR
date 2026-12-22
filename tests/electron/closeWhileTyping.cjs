/**
 * Loaded into the desktop app with `electron -r`, without a debugger: with one
 * attached, Chromium handles a page's refusal to close differently. Types a
 * number, closes the window at once and prints what the app asked.
 */
const { app, dialog } = require("electron");

const report = (value) => {
  process.stdout.write(`RESULT ${JSON.stringify(value)}\n`);
  app.exit(0);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

setTimeout(() => report({ error: "timeout" }), 45_000);

app.once("browser-window-created", (_event, window) => {
  const run = (code) => window.webContents.executeJavaScript(code);
  const until = async (code) => {
    while (!(await run(`Boolean(${code})`))) await wait(100);
  };

  dialog.showMessageBox = async (_window, options) => {
    // Give a wrong close the chance to happen.
    await wait(500);
    report({ message: options.message, windowOpen: !window.isDestroyed() });
    return { checkboxChecked: false, response: 2 };
  };
  window.on("closed", () => report({ message: null, windowOpen: false }));
  window.webContents.once("did-finish-load", async () => {
    await until("document.querySelector('.rb-slot__open')");
    await run("document.querySelector('.rb-slot__open').click()");
    await until("document.querySelector('a[href=\"#/general\"]')");
    await run("document.querySelector('a[href=\"#/general\"]').click()");
    const gilField = "[...document.querySelectorAll('input[aria-labelledby]')].find((field) => document.getElementById(field.getAttribute('aria-labelledby'))?.textContent === 'Gil')";
    await until(gilField);
    await run(`(() => { const field = ${gilField}; field.focus(); field.select(); })()`);
    await window.webContents.insertText("654321");
    window.close();
  });
});
