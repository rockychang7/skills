const { BrowserWindow } = require("electron");

function createMainWindow() {
  return new BrowserWindow({ width: 1100, height: 720, show: true });
}

module.exports = { createMainWindow };
