const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('freeCanvasDesktop', {
  isDesktop: true,
  platform: process.platform,
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (data) => ipcRenderer.invoke('workspace:save', data),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  httpRequest: (req) => ipcRenderer.invoke('backend:httpRequest', req),
  comfyRunWorkflow: (payload) => ipcRenderer.invoke('backend:comfyRunWorkflow', payload),
  saveMediaFile: (payload) => ipcRenderer.invoke('dialog:saveMedia', payload),
  exportProjectFile: (payload) => ipcRenderer.invoke('dialog:exportProject', payload),
  importProjectFile: () => ipcRenderer.invoke('dialog:importProject'),
});
