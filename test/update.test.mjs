/**
 * 插件页「更新」页签：版本比较 + 点更新时交给官方安装流程。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { loadPlugin, flush, findRegistration } from './helpers.mjs'

const { window, runtime, face } = loadPlugin()

globalThis.window = window
globalThis.document = window.document
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true })
for (const name of [
  'HTMLElement',
  'Element',
  'Node',
  'SVGElement',
  'Event',
  'MouseEvent',
  'MutationObserver',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
]) {
  globalThis[name] = window[name]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { createRoot } = await import('react-dom/client')
const act = React.act

const registration = findRegistration(runtime, 'dsh-privacy-update')
const Component = registration.component

/** 让 fetch 返回固定结果，返回调用记录。 */
function stubFetch(body, { ok = true, status = 200 } = {}) {
  const calls = []
  window.fetch = (input, init) => {
    calls.push({ input, init })
    return Promise.resolve({ ok, status, json: async () => body })
  }
  return calls
}

async function mount(props) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(React.createElement(Component, props))
  })
  await act(async () => {
    await flush(window)
  })
  return { container, root }
}

test('新版本时显示更新按钮，并把 tag 交给官方安装流程', async () => {
  const calls = stubFetch({ version: '0.1.3', latest: '0.2.0', url: 'https://github.com/souvc/dsh-privacy/tags', error: null })
  const installed = []
  const { container } = await mount({ install: target => installed.push(target) })

  assert.equal(calls.length, 1)
  assert.match(String(calls[0].input), /\/dsh-privacy\/check$/)
  assert.match(container.textContent, /当前版本v0\.1\.3/)
  assert.match(container.textContent, /最新版本v0\.2\.0/)
  assert.match(container.textContent, /可以更新到 v0\.2\.0/)

  const button = [...container.querySelectorAll('button')].find(node => node.textContent === '更新到 v0.2.0')
  assert.ok(button, '应该出现更新按钮')

  await act(async () => {
    button.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  })

  assert.deepEqual(JSON.parse(JSON.stringify(installed)), [
    { spec: 'github:souvc/dsh-privacy#v0.2.0', title: '项目名遮挡', version: '0.2.0' },
  ])
  container.remove()
})

test('版本相同显示已是最新，不出现更新按钮', async () => {
  stubFetch({ version: '0.2.0', latest: '0.2.0', url: 'https://github.com/souvc/dsh-privacy/tags', error: null })
  const { container } = await mount({ install: () => assert.fail('不该调用安装') })

  assert.match(container.textContent, /已经是最新版本/)
  assert.equal([...container.querySelectorAll('button')].some(node => node.textContent.startsWith('更新到')), false)
  container.remove()
})

test('GitHub 查询失败时提示原因，不误报可更新', async () => {
  stubFetch({ version: '0.1.3', latest: null, url: 'https://github.com/souvc/dsh-privacy/tags', error: 'GitHub 返回 HTTP 403' })
  const { container } = await mount({ install: () => assert.fail('不该调用安装') })

  assert.match(container.textContent, /查询 GitHub 失败：GitHub 返回 HTTP 403/)
  assert.match(container.textContent, /没查到/)
  assert.equal([...container.querySelectorAll('button')].some(node => node.textContent.startsWith('更新到')), false)
  container.remove()
})

test('宿主接口不可用时退回内置版本号，并说明原因', async () => {
  window.fetch = () => Promise.reject(new Error('Failed to fetch'))
  const { container } = await mount({ install: () => assert.fail('不该调用安装') })

  assert.match(container.textContent, /当前版本/)
  assert.match(container.textContent, /v\d+\.\d+\.\d+/)
  assert.match(container.textContent, /查询 GitHub 失败：Failed to fetch/)
  assert.match(container.textContent, /没查到/)
  assert.equal([...container.querySelectorAll('button')].some(node => node.textContent.startsWith('更新到')), false)
  container.remove()
})

test('页签注册在 plugins.tab，标签叫「更新」', () => {
  assert.equal(registration.options.name, 'plugins.tab')
  assert.equal(registration.options.label, '更新')
  assert.equal(face.store.getSnapshot().workspaces.enabled, true, '页签不影响侧栏设置')
})

test('client.js 内置版本号和 package.json 一致', () => {
  const root = new URL('..', import.meta.url)
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  const client = readFileSync(new URL('client.js', root), 'utf8')
  const match = /const PLUGIN_VERSION = '([^']+)'/.exec(client)

  assert.ok(match, 'client.js 里应该有 PLUGIN_VERSION 常量')
  assert.equal(match[1], pkg.version, '改版本号时两处要一起改')
})
