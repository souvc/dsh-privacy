/**
 * 遮挡引擎测试：文本替换、指定项目、动态节点、恢复原文。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { ROWS, loadPlugin, flush, setWorkspaces, setPlugins } from './helpers.mjs'

test('默认遮挡全部项目名与路径', async () => {
  const { dom, window } = loadPlugin()
  try {
    await flush(window)
    const titles = [...window.document.querySelectorAll('.title')].map(node => node.textContent)
    assert.deepEqual(titles, ['******', '******'])
    const paths = [...window.document.querySelectorAll('.path')].map(node => node.textContent)
    assert.deepEqual(paths, ['******', '******'])
    assert.equal(window.document.querySelector('.chat p').textContent, 'working on ****** right now')
  } finally {
    dom.window.close()
  }
})

test('只勾选指定项目时其余项目保持原文', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    setWorkspaces(face, { all: false, ids: ['ws-alpha'] })
    await flush(window)
    const titles = [...window.document.querySelectorAll('.title')].map(node => node.textContent)
    assert.deepEqual(titles, ['******', 'beta-open'])
    const paths = [...window.document.querySelectorAll('.path')].map(node => node.textContent)
    assert.deepEqual(paths, ['******', 'D:\\work\\beta-open'])
  } finally {
    dom.window.close()
  }
})

test('后插入的节点也会被遮挡', async () => {
  const { dom, window } = loadPlugin()
  try {
    await flush(window)
    const added = window.document.createElement('div')
    added.className = 'title'
    added.textContent = 'beta-open session'
    window.document.querySelector('.chat').appendChild(added)
    await flush(window)
    assert.equal(added.textContent, '****** session')
  } finally {
    dom.window.close()
  }
})

test('可编辑控件里的文字不参与遮挡', async () => {
  const { dom, window } = loadPlugin()
  try {
    await flush(window)
    assert.equal(window.document.querySelector('textarea').value, 'alpha-secret')
  } finally {
    dom.window.close()
  }
})

test('关掉开关后原文逐字恢复，重新开启再遮住', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    setWorkspaces(face, { enabled: false })
    await flush(window)
    const titles = [...window.document.querySelectorAll('.title')].map(node => node.textContent)
    assert.deepEqual(titles, ['alpha-secret', 'beta-open'])
    assert.equal(window.document.querySelector('.chat p').textContent, 'working on alpha-secret right now')

    setWorkspaces(face, { enabled: true })
    await flush(window)
    assert.equal(window.document.querySelector('.chat p').textContent, 'working on ****** right now')
  } finally {
    dom.window.close()
  }
})

test('卸载时恢复原文并停止观察', async () => {
  const { dom, window, runtime } = loadPlugin()
  try {
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, '******')
    runtime.disposeAll()
    assert.equal(window.document.querySelector('.title').textContent, 'alpha-secret')

    const added = window.document.createElement('span')
    added.className = 'title'
    added.textContent = 'alpha-secret'
    window.document.body.appendChild(added)
    await flush(window)
    assert.equal(added.textContent, 'alpha-secret')
  } finally {
    dom.window.close()
  }
})

test('工作区列表后到也能触发遮挡', async () => {
  const { dom, window, workspace } = loadPlugin([])
  try {
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, 'alpha-secret')
    workspace.setRows(ROWS)
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, '******')
  } finally {
    dom.window.close()
  }
})

test('跟随长度模式：星号数与原文等长', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    face.store.set({ ...face.store.getSnapshot(), mode: 'auto' })
    await flush(window)
    const title = window.document.querySelector('.title').textContent
    assert.equal(title, '*'.repeat('alpha-secret'.length))
    const path = window.document.querySelector('.path').textContent
    assert.equal(path.length, 'D:\\work\\alpha-secret'.length)
    assert.match(path, /^\*+$/)
  } finally {
    dom.window.close()
  }
})

test('固定长度模式：星号数量可配置', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    face.store.set({ ...face.store.getSnapshot(), mode: 'fixed', stars: 10 })
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, '**********')
    assert.equal(window.document.querySelector('.path').textContent, '**********')
  } finally {
    dom.window.close()
  }
})

test('保留前缀模式：前几个字符照常显示，其余打星号', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    face.store.set({ ...face.store.getSnapshot(), mode: 'prefix', keep: 5 })
    await flush(window)
    const title = window.document.querySelector('.title').textContent
    assert.equal(title, 'alpha' + '*'.repeat('alpha-secret'.length - 5))
    assert.ok(title.startsWith('alpha'))
    assert.equal(title.length, 'alpha-secret'.length)

    const path = window.document.querySelector('.path').textContent
    assert.equal(path, 'D:\\wo' + '*'.repeat('D:\\work\\alpha-secret'.length - 5))
  } finally {
    dom.window.close()
  }
})

test('切换方式后立刻就地重算，关掉再打开仍是所选方式', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    face.store.set({ ...face.store.getSnapshot(), mode: 'auto' })
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, '*'.repeat('alpha-secret'.length))

    setWorkspaces(face, { enabled: false })
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, 'alpha-secret')

    face.store.set({ ...face.store.getSnapshot(), mode: 'prefix', keep: 4 })
    setWorkspaces(face, { enabled: true })
    await flush(window)
    assert.equal(
      window.document.querySelector('.title').textContent,
      'alph' + '*'.repeat('alpha-secret'.length - 4),
    )
  } finally {
    dom.window.close()
  }
})

test('插件页默认不动，工作区照旧遮挡', async () => {
  const { dom, window } = loadPlugin()
  try {
    await flush(window)
    const rowTitle = window.document.querySelector('.plugin-row-title')
    assert.equal(rowTitle.textContent, 'dsh-privacy')
    assert.equal(window.document.querySelector('.plugin-row-code').textContent, 'dsh-privacy')
    assert.equal(window.document.querySelector('.plugin-title').textContent, 'dsh-dbcheck')
    assert.equal(window.document.querySelector('.title').textContent, '******')
  } finally {
    dom.window.close()
  }
})

test('打开插件页遮挡后，插件名、简介、版本行一起打码', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    setPlugins(face, { enabled: true })
    await flush(window)
    for (const selector of ['.plugin-title', '.plugin-name code', '.plugin-desc', '.plugin-row-title', '.plugin-row-code']) {
      const text = window.document.querySelector(selector).textContent
      assert.equal(text, '*'.repeat(6), `${selector} 应打码`)
    }
    // 官方插件条目不是用户自己的东西，保持原文。
    assert.equal(window.document.querySelector('.plugin-item-title').textContent, '官方插件')
  } finally {
    dom.window.close()
  }
})

test('两个开关互不影响：只遮插件时工作区与正文保持原文', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    setWorkspaces(face, { enabled: false })
    setPlugins(face, { enabled: true })
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, 'alpha-secret')
    assert.equal(window.document.querySelector('.chat p').textContent, 'working on alpha-secret right now')
    assert.equal(window.document.querySelector('.plugin-row-title').textContent, '*'.repeat(6))

    setPlugins(face, { enabled: false })
    setWorkspaces(face, { enabled: true })
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, '******')
    assert.equal(window.document.querySelector('.plugin-row-title').textContent, 'dsh-privacy')
  } finally {
    dom.window.close()
  }
})

test('旧版平铺设置会迁移到工作区开关', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    face.store.set({ enabled: false, all: false, ids: ['ws-alpha'], mode: 'auto', stars: 9 })
    const settings = face.store.getSnapshot()
    assert.equal(settings.workspaces.enabled, false)
    assert.equal(settings.workspaces.all, false)
    assert.deepEqual([...settings.workspaces.ids], ['ws-alpha'])
    assert.equal(settings.plugins.enabled, false)
    assert.equal(settings.mode, 'auto')
    assert.equal(settings.stars, 9)
    await flush(window)
    assert.equal(window.document.querySelector('.title').textContent, 'alpha-secret')
  } finally {
    dom.window.close()
  }
})

test('侧栏导航里的插件面板行跟着「插件页插件名」一起打码', async () => {
  const { dom, window, face } = loadPlugin()
  try {
    await flush(window)
    const rows = () => [...window.document.querySelectorAll('nav[aria-label] button[aria-label]')]
      .map(node => node.textContent)
    assert.deepEqual(rows(), ['插件', '数据库巡检'], '默认不动侧栏导航')

    setPlugins(face, { enabled: true })
    await flush(window)

    assert.deepEqual(rows(), ['插件', '******'], '内置面板放行，插件面板打码')
  } finally {
    dom.window.close()
  }
})
