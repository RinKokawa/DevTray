const { contextBridge, ipcRenderer } = require('electron')
const methods = ['list','save','remove','start','stop','logs','open','folder']
contextBridge.exposeInMainWorld('trayApi', Object.fromEntries(methods.map(method =>
  [method, (...args) => ipcRenderer.invoke(method, ...args)])))
