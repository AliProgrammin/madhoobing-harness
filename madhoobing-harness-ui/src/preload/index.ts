// The bridge, over Electron IPC. The table itself is shared with the web page; only the
// transport is this file's.
import { contextBridge, ipcRenderer } from 'electron'
import { makeApi, type Call, type On } from '../shared/api.js'

const call: Call = (ch, ...args) => ipcRenderer.invoke(ch, ...args)
const on: On = (channel, fn) => {
  const listener = (_e: unknown, value: any): void => fn(value)
  ipcRenderer.on(channel, listener)
  return (): void => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api = makeApi(call, on, process.platform)

contextBridge.exposeInMainWorld('harness', api)
export type { HarnessApi } from '../shared/api.js'
