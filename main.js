const { app, BrowserWindow, session } = require('electron');
const path = require('path');

function createWindow () {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,        // secure, no Node in the page
      nodeIntegration: false
    }
  });

  // Allow media + screen capture while loading from file://
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    if (['media', 'display-capture'].includes(permission)) return cb(true);
    return cb(false);
  });

  // Helpful flags for WebRTC/stats
  app.commandLine.appendSwitch('enable-features',
    'WebRtcHideLocalIpsWithMdns,RTCEventLog');
  app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');

  win.loadFile('main.html'); // your existing HTML entry
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
