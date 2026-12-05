/**
 * 侧栏按钮与设置面板的渲染测试。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { loadPlugin, flush } from './helpers.mjs'

const { dom, window, registration, face } = loadPlugin()

// react-dom 需要这些全局对象，必须在 import 之前准备好。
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

const DEFAULTS = {
  mode: 'fixed',
  stars: 6,
  keep: 4,
  workspaces: { enabled: true, all: true, ids: [] },
  plugins: { enabled: false },
}
const Component = registration.component

async function mount() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(React.createElement(Component, { wide: true, store: face.store, feed: face.feed }))
  })
  await flush(window)
  return { container, root }
}

async function unmount(mounted) {
  await act(async () => {
    mounted.root.unmount()
  })
  mounted.container.remove()
}

test.after(() => {
  dom.window.close()
})

test('侧栏按钮打开面板、勾选项目写回设置', async () => {
  face.store.set(DEFAULTS)
  const mounted = await mount()
  const { container } = mounted
  try {
    const button = container.querySelector('.dsp-action')
    assert.ok(button, '侧栏按钮应渲染')
    assert.match(button.textContent, /项目名遮挡/)
    assert.match(button.textContent, /2\/2/)
    assert.equal(container.querySelector('.dsp-panel'), null)

    await act(async () => {
      button.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
    const panel = container.querySelector('.dsp-panel')
    assert.ok(panel, '点击后应打开设置面板')

    // 面板里必须显示真实项目名，否则没法挑选。
    const names = [...panel.querySelectorAll('.dsp-item-title')].map(node => node.textContent)
    assert.deepEqual(names, ['alpha-secret', 'beta-open'])

    const boxes = [...panel.querySelectorAll('.dsp-item input')]
    await act(async () => {
      boxes[1].click()
    })
    const settings = face.store.getSnapshot()
    assert.equal(settings.workspaces.all, false)
    assert.deepEqual([...settings.workspaces.ids], ['ws-alpha'])
    assert.match(container.querySelector('.dsp-count').textContent, /1\/2/)

    // 取消勾选后，被取消的项目立刻恢复原文。
    await flush(window)
    const titles = [...window.document.querySelectorAll('.sidebar .title')].map(node => node.textContent)
    assert.deepEqual(titles, ['******', 'beta-open'])
  } finally {
    await unmount(mounted)
  }
})

test('面板里有反馈入口，点了才去取二维码', async () => {
  face.store.set(DEFAULTS)
  const mounted = await mount()
  const { container } = mounted
  try {
    await act(async () => {
      container.querySelector('.dsp-action').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })

    const contact = container.querySelector('.dsp-contact')
    assert.ok(contact, '面板底部应该有反馈与联系')
    assert.match(contact.textContent, /反馈与联系/)
    assert.equal(contact.querySelector('.dsp-qr'), null, '默认不加载二维码图片')

    const trigger = contact.querySelector('.dsp-qr-toggle')
    assert.equal(trigger.textContent, '显示微信二维码')

    await act(async () => {
      trigger.click()
    })

    const image = container.querySelector('.dsp-qr')
    assert.ok(image, '点了之后要显示二维码')
    assert.match(image.getAttribute('src'), /\/dsh-privacy\/contact-qr\.png$/)
    assert.match(contact.textContent, /GitHub 提 Issue/)

    // 宿主接口还没起来时（刚装完没重启），退到 GitHub 的同一张图。
    await act(async () => {
      image.dispatchEvent(new window.Event('error'))
    })
    const fallback = container.querySelector('.dsp-qr')
    assert.match(fallback.getAttribute('src'), /^https:\/\/raw\.githubusercontent\.com\/souvc\/dsh-privacy\/main\/assets\/contact-qr\.png$/)

    // 两张都挂了就只留一个链接，别给个碎图标。
    await act(async () => {
      fallback.dispatchEvent(new window.Event('error'))
    })
    assert.equal(container.querySelector('.dsp-qr'), null)
    assert.match(contact.textContent, /二维码没加载出来/)
  } finally {
    await unmount(mounted)
  }
})

test('面板开关可以整体关闭遮挡', async () => {
  face.store.set(DEFAULTS)
  const mounted = await mount()
  const { container } = mounted
  try {
    await act(async () => {
      container.querySelector('.dsp-action').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
    const toggle = container.querySelector('.dsp-switch input')
    await act(async () => {
      toggle.click()
    })
    assert.equal(face.store.getSnapshot().workspaces.enabled, false)
    assert.match(container.querySelector('.dsp-count').textContent, /关/)
  } finally {
    await unmount(mounted)
  }
})

test('「全部」「清空」按钮切换选择范围', async () => {
  face.store.set({ ...DEFAULTS, workspaces: { enabled: true, all: false, ids: [] } })
  const mounted = await mount()
  const { container } = mounted
  try {
    await act(async () => {
      container.querySelector('.dsp-action').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
    const links = [...container.querySelectorAll('.dsp-link')]
    assert.deepEqual(links.map(node => node.textContent), ['全部', '清空'])
    await act(async () => {
      links[0].click()
    })
    assert.equal(face.store.getSnapshot().workspaces.all, true)
    await act(async () => {
      links[1].click()
    })
    const settings = face.store.getSnapshot()
    assert.equal(settings.workspaces.all, false)
    assert.deepEqual([...settings.workspaces.ids], [])
  } finally {
    await unmount(mounted)
  }
})

test('面板里插件页开关独立生效', async () => {
  face.store.set(DEFAULTS)
  const mounted = await mount()
  const { container } = mounted
  try {
    await act(async () => {
      container.querySelector('.dsp-action').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
    const switches = [...container.querySelectorAll('.dsp-switch input')]
    assert.equal(switches.length, 2, '应有两组独立开关：工作区、插件页')
    assert.equal(switches[0].checked, true)
    assert.equal(switches[1].checked, false)

    await act(async () => {
      switches[1].click()
    })
    assert.equal(face.store.getSnapshot().plugins.enabled, true)
    assert.equal(face.store.getSnapshot().workspaces.enabled, true)
    assert.match(container.querySelector('.dsp-action').getAttribute('aria-label'), /插件页已遮挡/)
    await flush(window)
    assert.equal(window.document.querySelector('.plugin-row-title').textContent, '*'.repeat(6))
  } finally {
    await unmount(mounted)
  }
})

test('面板可以切换遮挡方式并调整数量', async () => {
  face.store.set(DEFAULTS)
  const mounted = await mount()
  const { container } = mounted
  try {
    await act(async () => {
      container.querySelector('.dsp-action').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })

    const radios = [...container.querySelectorAll('.dsp-mode input')]
    assert.deepEqual(radios.map(node => node.value), ['auto', 'fixed', 'prefix'])
    assert.equal(radios[1].checked, true, '默认选中固定长度')

    // 固定长度下可调星号数量。
    const stars = container.querySelectorAll('.dsp-step')
    await act(async () => {
      stars[1].click()
    })
    assert.equal(face.store.getSnapshot().stars, 7)

    // 跟随长度不需要数量输入。
    await act(async () => {
      radios[0].click()
    })
    assert.equal(face.store.getSnapshot().mode, 'auto')
    assert.equal(container.querySelector('.dsp-field'), null)

    // 保留前缀可以调保留几个字符，预览同步刷新。
    await act(async () => {
      radios[2].click()
    })
    assert.equal(face.store.getSnapshot().mode, 'prefix')
    const keepSteps = container.querySelectorAll('.dsp-step')
    await act(async () => {
      keepSteps[1].click()
    })
    assert.equal(face.store.getSnapshot().keep, 5)
    assert.equal(container.querySelector('.dsp-preview-text').textContent, 'alpha' + '*'.repeat(7))
  } finally {
    await unmount(mounted)
  }
})
