const { contextBridge, ipcRenderer } = require('electron');

// Exponer APIs protegidas al proceso renderer
contextBridge.exposeInMainWorld('electronAPI', {
  extractPRs: (config) => ipcRenderer.invoke('extract-prs', config),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  openFile: (filename) => ipcRenderer.invoke('open-file', filename),
  generatePDF: (data) => ipcRenderer.invoke('generate-pdf', data),
  getEnvConfig: () => ipcRenderer.invoke('get-env-config'),
  readFileAsBase64: (filePath) => ipcRenderer.invoke('read-file-as-base64', filePath),
  openExternal: (url) => ipcRenderer.invoke('open-external', url)
});
