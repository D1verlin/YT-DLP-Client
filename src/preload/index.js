import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  // Binary management
  checkBinaries: () => ipcRenderer.invoke('binaries:check'),
  getBinaryInfo: (forceRefresh) => ipcRenderer.invoke('binaries:info', forceRefresh),
  updateYtDlp: () => ipcRenderer.invoke('binaries:update'),
  updateGalleryDl: () => ipcRenderer.invoke('binaries:updateGalleryDl'),
  downloadBinaries: () => ipcRenderer.invoke('binaries:download'),
  downloadFfmpeg: () => ipcRenderer.invoke('binaries:downloadFfmpeg'),
  downloadGalleryDl: () => ipcRenderer.invoke('binaries:downloadGalleryDl'),
  setCustomYtDlp: (filePath) => ipcRenderer.invoke('binaries:setCustomYtDlp', filePath),
  setCustomFfmpeg: (filePath) => ipcRenderer.invoke('binaries:setCustomFfmpeg', filePath),
  setCustomGalleryDl: (filePath) => ipcRenderer.invoke('binaries:setCustomGalleryDl', filePath),
  completeSetup: () => ipcRenderer.invoke('setup:complete'),
  isFirstRun: () => ipcRenderer.invoke('setup:isFirstRun'),
  resetFirstRun: () => ipcRenderer.invoke('setup:reset'),
  toggleDevTools: () => ipcRenderer.invoke('devtools:toggle'),
  openDevTools: () => ipcRenderer.invoke('devtools:open'),
  onBinaryProgress: (callback) => {
    const listener = (_, data) => callback(data)
    ipcRenderer.on('binaries:progress', listener)
    return () => ipcRenderer.removeListener('binaries:progress', listener)
  },

  // URL Analysis
  analyzeUrl: (url, forcedEngine) => ipcRenderer.invoke('url:analyze', url, forcedEngine),

  // Downloads
  startDownload: (options) => ipcRenderer.invoke('download:start', options),
  startBatchDownload: (items) => ipcRenderer.invoke('download:batch', items),
  cancelDownload: (id) => ipcRenderer.invoke('download:cancel', id),
  cancelAllDownloads: () => ipcRenderer.invoke('download:cancelAll'),
  retryDownload: (id) => ipcRenderer.invoke('download:retry', id),
  retryAllFailedDownloads: () => ipcRenderer.invoke('download:retryAllFailed'),
  setQueuePaused: (paused) => ipcRenderer.invoke('download:setQueuePaused', paused),
  getQueuePaused: () => ipcRenderer.invoke('download:getQueuePaused'),
  removeDownload: (id, deleteFile = false) => ipcRenderer.invoke('download:remove', id, deleteFile),
  clearCompletedDownloads: () => ipcRenderer.invoke('download:clearCompleted'),
  getTasks: () => ipcRenderer.invoke('tasks:get'),
  syncFiles: () => ipcRenderer.invoke('tasks:syncFiles'),
  onProgress: (callback) => {
    const listener = (_, data) => callback(data)
    ipcRenderer.on('download:progress', listener)
    return () => ipcRenderer.removeListener('download:progress', listener)
  },
  onTaskUpdate: (callback) => {
    const listener = (_, data) => callback(data)
    ipcRenderer.on('task:update', listener)
    return () => ipcRenderer.removeListener('task:update', listener)
  },
  onQueueStateChange: (callback) => {
    const listener = (_, state) => callback(state)
    ipcRenderer.on('queue:state', listener)
    return () => ipcRenderer.removeListener('queue:state', listener)
  },
  onClipboardUrl: (callback) => {
    const listener = (_, url) => callback(url)
    ipcRenderer.on('clipboard:url-detected', listener)
    return () => ipcRenderer.removeListener('clipboard:url-detected', listener)
  },

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  selectFile: (filters) => ipcRenderer.invoke('dialog:selectFile', filters),

  // Window controls
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  onWindowStateChange: (callback) => {
    const listener = (_, isMax) => callback(isMax)
    ipcRenderer.on('window:maximized-change', listener)
    return () => ipcRenderer.removeListener('window:maximized-change', listener)
  },

  // App info
  getVersion: () => ipcRenderer.invoke('app:version'),

  // Shell
  openFile: (filePath) => ipcRenderer.invoke('shell:openPath', filePath),
  openFolder: (folderPath) => ipcRenderer.invoke('shell:openFolder', folderPath),
  showInFolder: (filePath) => ipcRenderer.invoke('shell:showInFolder', filePath),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  onLinkDropped: (callback) => {
    const listener = (_, url) => callback(url)
    ipcRenderer.on('app:link-dropped', listener)
    return () => ipcRenderer.removeListener('app:link-dropped', listener)
  },

  // OTA App Updates
  checkForAppUpdates: (isSilent) => ipcRenderer.invoke('updater:check', isSilent),
  downloadAppUpdate: () => ipcRenderer.invoke('updater:download'),
  installAppUpdate: () => ipcRenderer.invoke('updater:install'),
  getAppUpdateState: () => ipcRenderer.invoke('updater:getState'),
  onAppUpdateStatus: (callback) => {
    const listener = (_, state) => callback(state)
    ipcRenderer.on('updater:status', listener)
    return () => ipcRenderer.removeListener('updater:status', listener)
  },

  // Supported Sites
  getSupportedSites: () => ipcRenderer.invoke('sites:getList'),
  getGalleryDlSites: () => ipcRenderer.invoke('sites:getGalleryDlList'),

  // Account Management & Auth
  getAccounts: () => ipcRenderer.invoke('accounts:list'),
  openAccountLogin: (serviceId) => ipcRenderer.invoke('accounts:openLogin', serviceId),
  connectAccountBrowser: (serviceId, browserName) => ipcRenderer.invoke('accounts:connectBrowser', serviceId, browserName),
  importAccountCookieFile: (serviceId, filePath) => ipcRenderer.invoke('accounts:importCookieFile', serviceId, filePath),
  loginAccountBrowser: (serviceId) => ipcRenderer.invoke('accounts:loginBrowser', serviceId),
  loginAccountOAuth: (serviceId) => ipcRenderer.invoke('accounts:loginOAuth', serviceId),
  saveAccountCredentials: (serviceId, creds) => ipcRenderer.invoke('accounts:saveCredentials', serviceId, creds),
  logoutAccount: (serviceId) => ipcRenderer.invoke('accounts:logout', serviceId),

  // Plugin Manager
  listPlugins: () => ipcRenderer.invoke('plugins:list'),
  getPluginsDir: () => ipcRenderer.invoke('plugins:getDir'),
  addPlugin: (sourcePath) => ipcRenderer.invoke('plugins:add', sourcePath),
  removePlugin: (name) => ipcRenderer.invoke('plugins:remove', name),
  openPluginsDir: () => ipcRenderer.invoke('plugins:openDir'),
  selectPluginFile: (type) => ipcRenderer.invoke('plugins:selectFile', type),

  // Application Logging
  onAppLog: (callback) => {
    const listener = (_, data) => callback(data)
    ipcRenderer.on('app:log', listener)
    return () => ipcRenderer.removeListener('app:log', listener)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
