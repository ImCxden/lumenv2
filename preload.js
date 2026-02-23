const { contextBridge, desktopCapturer } = require('electron');

/**
 * Advanced fallback: if getDisplayMedia isn't present/allowed,
 * use Electron's desktopCapturer to deliver a screen MediaStream.
 */
contextBridge.exposeInMainWorld('electronDesktop', {
  getScreenStream: async () => {
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
    // Prefer the primary screen
    const source = sources.find(s => s.id.toLowerCase().includes('screen')) || sources[0];
    if (!source) throw new Error('No screen sources');

    // Use Chromium desktop constraints inside Electron
    // (still returns a real MediaStream you can add to WebRTC)
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: source.id,
          maxWidth: 1920,
          maxHeight: 1080,
          maxFrameRate: 30
        }
      }
    });
  }
});