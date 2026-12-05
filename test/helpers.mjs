/**
 * 测试辅助：在 jsdom 里加载 client.js，并造一个够用的 cordis 客户端上下文。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React from 'react'

export const CLIENT_FILE = fileURLToPath(new URL('../client.js', import.meta.url))
export const CLIENT_SOURCE = readFileSync(CLIENT_FILE, 'utf8')

export const ROWS = [
  { workspaceId: 'ws-alpha', title: 'alpha-secret', path: 'D:\\work\\alpha-secret' },
  { workspaceId: 'ws-beta', title: 'beta-open', path: 'D:\\work\\beta-open' },
]

export const HTML = `<!doctype html><html><body>
  <div class="sidebar">
    <div role="treeitem" data-row-key="workspace:ws-alpha">
      <span class="title">alpha-secret</span>
      <span class="path">D:\\work\\alpha-secret</span>
    </div>
    <div role="treeitem" data-row-key="workspace:ws-beta">
      <span class="title">beta-open</span>
      <span class="path">D:\\work\\beta-open</span>
    </div>
    <textarea>alpha-secret</textarea>
  </div>
  <div class="chat"><p>working on alpha-secret right now</p></div>
  <div data-plugin-detail="dsh-dbcheck">
    <h3 class="plugin-title">dsh-dbcheck</h3>
    <p class="plugin-name"><code data-plugin-name="dsh-dbcheck">dsh-dbcheck</code></p>
    <p class="plugin-desc">巡检数据库的插件 dsh-dbcheck</p>
  </div>
  <ul class="plugin-list">
    <li data-plugin-row="include:privacy">
      <span class="plugin-row-title">dsh-privacy</span>
      <code class="plugin-row-code">dsh-privacy</code>
    </li>
    <li data-plugin-item="official-1"><span class="plugin-item-title">官方插件</span></li>
  </ul>
  <nav aria-label="面板">
    <button aria-label="插件"><span class="nav-label">插件</span></button>
    <button aria-label="数据库巡检"><span class="nav-label">数据库巡检</span></button>
  </nav>
</body></html>`

export function createWorkspaceService() {
  let snapshot = {
    items: [],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    state: 'idle',
    phase: 'ready',
    error: null,
  }
  const listeners = new Set()
  return {
    setRows(rows) {
      snapshot = { ...snapshot, items: rows }
      for (const listener of [...listeners]) listener()
    },
    service: {
      list: {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      },
    },
  }
}

export function createCtx(services) {
  const disposers = []
  const registrations = []
  const ctx = {
    effect(callback) {
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    inject(dependencies, callback) {
      const scope = {
        get: name => services[name],
        get workspaces() {
          return services.workspaces
        },
        effect(fn) {
          const dispose = fn()
          if (typeof dispose === 'function') disposers.push(dispose)
        },
      }
      callback(scope)
    },
    slots: {
      inject(key, callback) {
        registrations.push(callback())
      },
      register(options, component) {
        return { options, component }
      },
    },
  }
  return {
    ctx,
    registrations,
    disposeAll() {
      for (const dispose of disposers.reverse()) dispose()
    },
  }
}

/** 加载插件并应用，返回插槽注册项与供组件用的 props。 */
export function loadPlugin(rows = ROWS) {
  const dom = new JSDOM(HTML, { url: 'http://127.0.0.1:53249/', pretendToBeVisual: true, runScripts: 'outside-only' })
  const { window } = dom
  const workspace = createWorkspaceService()
  workspace.setRows(rows)
  let plugin = null
  window.__ModuleLoader__ = {
    load(entry) {
      plugin = entry.factory(name => {
        if (name === 'react') return React
        throw new Error(`unexpected require: ${name}`)
      })
    },
  }
  window.require = name => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  }
  vm.runInContext(CLIENT_SOURCE, dom.getInternalVMContext(), { filename: CLIENT_FILE })
  const runtime = createCtx({ workspaces: workspace.service })
  plugin.apply(runtime.ctx)

  const registration = runtime.registrations[0]
  const face = registration.options.inject()
  return { dom, window, plugin, workspace, runtime, registration, face }
}

export function flush(window) {
  return new Promise(resolve => window.setTimeout(resolve, 60))
}

/** 按插槽 id 找注册项（同一个插件可以注册好几处）。 */
export function findRegistration(runtime, id) {
  return runtime.registrations.find(entry => entry.options.id === id)
}

/** 只改工作区那一组开关，其余设置保持不动。 */
export function setWorkspaces(face, patch) {
  const settings = face.store.getSnapshot()
  face.store.set({ ...settings, workspaces: { ...settings.workspaces, ...patch } })
}

/** 只改插件页那一组开关。 */
export function setPlugins(face, patch) {
  const settings = face.store.getSnapshot()
  face.store.set({ ...settings, plugins: { ...settings.plugins, ...patch } })
}
