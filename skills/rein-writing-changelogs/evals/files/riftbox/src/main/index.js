const { app } = require("electron");
const { createMainWindow } = require("./windows/main");
const { watchChampSelect } = require("./automation/champ-select");

app.whenReady().then(() => {
  createMainWindow();
  watchChampSelect();
});
