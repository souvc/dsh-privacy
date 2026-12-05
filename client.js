/**
 * 项目名遮挡 · 浏览器半片。
 *
 * 目的：截图时把侧栏里工作区的项目名、以及插件页上的插件名显示成 `*`，避免名字外泄。
 * 两块互相独立：可以只遮工作区，也可以只遮插件页，两个开关各管各的。
 * 原则：只改「显示」，不改数据、不接管内置组件；关掉开关立刻恢复原文。
 *
 * 位置：侧栏底部（设置上方）多一个按钮，点开选择要遮挡哪些项目，以及遮挡方式。
 */

window.__ModuleLoader__.load({
  id: 'dsh-privacy',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React

    /** 设置项的存储位置：cookie 按主机名保存，换端口也不会丢。 */
    const STORAGE_KEY = 'dsh-privacy:settings:v1'
    const COOKIE_KEY = 'dsh_privacy'

    /**
     * 本文件的版本号，和 package.json 的 version 保持一致（`npm test` 会校验）。
     * 用途：宿主半片还没加载起来时，「更新」页签至少能显示当前版本。
     */
    const PLUGIN_VERSION = '0.3.1'

    /** 发布仓库：更新页签按 tag 重装，面板里的反馈入口也指这里。 */
    const GITHUB_REPO = 'souvc/dsh-privacy'
    /** 宿主半片挂在 Web 服务的这个前缀下，见 index.js。 */
    const HOST_BASE = `${typeof location === 'undefined' ? '' : location.origin}/dsh-privacy/`

    /**
     * 默认：工作区项目名默认全遮（装好后截图即可用），插件页默认不遮。
     * 遮挡样式（跟随长度/固定长度/保留前缀）两块共用一份。
     */
    const DEFAULTS = Object.freeze({
      mode: 'fixed',
      stars: 6,
      keep: 4,
      workspaces: { enabled: true, all: true, ids: [] },
      plugins: { enabled: false },
    })
    /** 遮挡方式：跟随长度 / 固定长度 / 保留前缀。 */
    const MODES = ['auto', 'fixed', 'prefix']
    const MODE_OPTIONS = Object.freeze([
      { value: 'auto', label: '跟随长度', hint: '星号数与原名等长' },
      { value: 'fixed', label: '固定长度', hint: '固定数量的星号' },
      { value: 'prefix', label: '保留前缀', hint: '前几个字符照常显示' },
    ])
    const STARS_MIN = 3
    const STARS_MAX = 24
    const KEEP_MIN = 1
    const KEEP_MAX = 12
    /** 无论原文多短，替换出来的星号都不少于这个数。 */
    const MASK_FLOOR = 3
    /** 标题太短（1~2 个字符）会大量误伤无关文字，不参与遮挡。 */
    const MIN_TARGET = 3

    /** 不参与遮挡的区域：可编辑控件，以及本插件自己渲染的界面。 */
    const SKIP_SELECTOR =
      'input, textarea, select, option, script, style, noscript, [contenteditable], [data-dsh-privacy-ui]'

    /**
     * 插件页里「名字都在这里」的容器，由内置插件页自己加的稳定标记：
     * `data-plugin-row` 是插件行，`data-plugin-package` 是已安装插件卡片，
     * 详情页则是标题、包名和紧跟包名的简介。
     */
    const PLUGIN_SCOPE_SELECTOR =
      '[data-plugin-row], [data-plugin-package], [data-plugin-detail] h3, [data-plugin-detail] code[data-plugin-name]'

    /**
     * 侧栏导航里的面板行（`<nav aria-label=…>` → `<button aria-label=…>`）。这些行里既有内置面板，
     * 也有第三方插件注册的面板，DOM 上没有属性区分二者，只能按名字白名单放行内置的几个。
     */
    const SIDEBAR_ROW_SELECTOR = 'nav[aria-label] button[aria-label]'

    /**
     * 内置面板的名字（中英两套文案）。命中的行保持原样，其余行在「插件页插件名」打开时打码；
     * 应用切到别的语言时白名单不命中，宁可多遮也不漏。
     */
    const CORE_SIDEBAR_LABELS = new Set([
      '会话', '搜索', '插件', '日程', '更多', '新建会话',
      'Sessions', 'Search', 'Plugins', 'Schedules', 'More', 'New session',
    ])

    const EMPTY_WORKSPACES = Object.freeze({
      items: [],
      archivedSessionIds: [],
      pinnedSessionIds: [],
      state: 'idle',
      phase: 'pending',
      error: null,
    })

    // ------------------------------------------------------------------ 设置

    function clamp(value, minimum, maximum) {
      return Math.min(Math.max(value, minimum), maximum)
    }

    function sanitize(raw) {
      const source = raw !== null && typeof raw === 'object' ? raw : {}
      const stars = Number(source.stars)
      const keep = Number(source.keep)
      const mode = MODES.includes(source.mode) ? source.mode : DEFAULTS.mode
      // 旧版把工作区开关平铺在顶层，读到时按旧结构迁移，设置不会丢。
      const legacy = source.workspaces === undefined && (source.enabled !== undefined || source.all !== undefined || source.ids !== undefined)
      const workspaces = source.workspaces !== null && typeof source.workspaces === 'object'
        ? source.workspaces
        : legacy ? source : {}
      const plugins = source.plugins !== null && typeof source.plugins === 'object' ? source.plugins : {}
      const ids = Array.isArray(workspaces.ids)
        ? workspaces.ids.filter(id => typeof id === 'string' && id !== '')
        : []
      return {
        mode,
        stars: Number.isFinite(stars) ? clamp(Math.round(stars), STARS_MIN, STARS_MAX) : DEFAULTS.stars,
        keep: Number.isFinite(keep) ? clamp(Math.round(keep), KEEP_MIN, KEEP_MAX) : DEFAULTS.keep,
        workspaces: {
          enabled: workspaces.enabled !== false,
          all: workspaces.all !== false,
          ids: [...new Set(ids)],
        },
        plugins: { enabled: plugins.enabled === true },
      }
    }

    function readCookie(name) {
      const entries = String(document.cookie ?? '').split(';')
      for (const entry of entries) {
        const [key, ...rest] = entry.trim().split('=')
        if (key === name) return rest.join('=')
      }
      return null
    }

    function parseSettings(text) {
      if (text === null || text === '') return null
      try {
        return sanitize(JSON.parse(decodeURIComponent(text)))
      } catch {
        return null
      }
    }

    function readSettings() {
      const fromCookie = parseSettings(readCookie(COOKIE_KEY))
      if (fromCookie !== null) return fromCookie
      try {
        return parseSettings(window.localStorage?.getItem(STORAGE_KEY)) ?? sanitize(null)
      } catch {
        return sanitize(null)
      }
    }

    function writeSettings(value) {
      const text = JSON.stringify(value)
      const cookieValue = encodeURIComponent(text)
      // cookie 单值上限约 4KB，超了就不写，避免把设置写坏。
      if (cookieValue.length <= 3000) {
        try {
          document.cookie = `${COOKIE_KEY}=${cookieValue}; path=/; max-age=31536000; SameSite=Lax`
        } catch {
          // 某些环境禁用 cookie，忽略。
        }
      }
      try {
        window.localStorage?.setItem(STORAGE_KEY, text)
      } catch {
        // 存储不可用时设置只在本次会话内有效。
      }
    }

    function createSettingsStore() {
      let value = readSettings()
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        set(next) {
          value = sanitize(next)
          writeSettings(value)
          for (const listener of [...listeners]) listener()
        },
      }
    }

    // ------------------------------------------------------- 工作区列表（只读）

    /** 把 `workspaces.list` 包成 React 能订阅的快照源。 */
    function createWorkspaceFeed() {
      let source = null
      let snapshot = EMPTY_WORKSPACES
      const listeners = new Set()

      const emit = () => {
        try {
          snapshot = source !== null ? source.getSnapshot() : EMPTY_WORKSPACES
        } catch {
          snapshot = EMPTY_WORKSPACES
        }
        for (const listener of [...listeners]) listener()
      }

      return {
        bind(next) {
          if (source === next) return () => {}
          source = next
          emit()
          if (source === null) return () => {}
          const stop = source.subscribe(emit)
          return () => {
            if (typeof stop === 'function') stop()
            if (source === next) source = null
          }
        },
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
      }
    }

    // ------------------------------------------------------------------ 遮挡器

    function escapeRegExp(value) {
      return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    function workspaceTexts(row) {
      const texts = []
      if (typeof row.title === 'string' && row.title.trim() !== '') texts.push(row.title.trim())
      if (typeof row.path === 'string' && row.path.trim() !== '') {
        const path = row.path.trim()
        texts.push(path)
        // Windows 路径在同一行里可能以 / 形式出现。
        if (path.includes('\\')) texts.push(path.replace(/\\/g, '/'))
      }
      return texts
    }

    /**
     * 把一段原文换成显示用的替身。
     *
     * - fixed：固定星号数量，面板里可选 3~24；
     * - auto：星号数量等于原文长度，版面宽度不变；
     * - prefix：保留前 keep 个字符，其余打星号并补齐到原文长度。
     */
    function maskText(text, settings) {
      const source = String(text)
      if (source === '') return source
      if (settings.mode === 'auto') return '*'.repeat(Math.max(MASK_FLOOR, source.length))
      if (settings.mode === 'prefix') {
        const keep = clamp(settings.keep, 0, Math.max(0, source.length - 1))
        const stars = Math.max(MASK_FLOOR, source.length - keep)
        return source.slice(0, keep) + '*'.repeat(stars)
      }
      return '*'.repeat(settings.stars)
    }

    /**
     * 在 DOM 文本层做替换。
     *
     * 只替换文本节点：不改属性、不改 DOM 结构、不改数据，因此对原有功能没有影响，
     * 关掉开关时按 WeakMap 里记录的原文逐字恢复。
     */
    function createMasker(options) {
      const store = options.store
      const readRows = options.readRows
      const doc = document

      const originals = new WeakMap()
      const written = new WeakMap()
      const touched = new Set()

      /** 所有要替换的文本合成一条正则：一个文本节点只扫一遍，比逐个 replace 快得多。 */
      let pattern = null
      /** 上次重算时的影响因子（设置 + 工作区列表），没变就跳过整棵树的遍历。 */
      let signature = null
      let running = false
      let observer = null
      let frame = 0
      let pending = []
      let queued = new Set()

      const requestFrame =
        typeof window.requestAnimationFrame === 'function'
          ? callback => window.requestAnimationFrame(callback)
          : callback => window.setTimeout(callback, 16)
      const cancelFrame =
        typeof window.cancelAnimationFrame === 'function'
          ? handle => window.cancelAnimationFrame(handle)
          : handle => window.clearTimeout(handle)

      function selectedRows() {
        const workspaces = store.getSnapshot().workspaces
        const rows = readRows()
        if (workspaces.all) return rows
        return rows.filter(row => workspaces.ids.includes(row.workspaceId))
      }

      /** 影响遮挡结果的输入：任何一项变了都要重算，否则直接跳过。 */
      function currentSignature() {
        const rows = readRows()
        const settings = store.getSnapshot()
        const parts = [settings.mode, settings.stars, settings.keep, settings.workspaces.enabled, settings.workspaces.all, settings.workspaces.ids.join(','), settings.plugins.enabled]
        for (const row of rows) parts.push(row.workspaceId, row.title, row.path)
        return parts.join('\u0000')
      }

      function rebuildPatterns() {
        const settings = store.getSnapshot()
        if (!settings.workspaces.enabled) {
          pattern = null
          return
        }
        const texts = new Set()
        for (const row of selectedRows()) {
          for (const text of workspaceTexts(row)) {
            if (text.length >= MIN_TARGET) texts.add(text)
          }
        }
        // 长的先替换，避免 「a」先吃掉 「project-a」 的一部分。
        const list = [...texts]
          .sort((left, right) => right.length - left.length)
          .map(text => escapeRegExp(text))
        pattern = list.length === 0 ? null : new RegExp(list.join('|'), 'gi')
      }

      function applyPatterns(base) {
        if (pattern === null) return base
        const settings = store.getSnapshot()
        return base.replace(pattern, matched => maskText(matched, settings))
      }

      function isSkipped(node) {
        const parent = node.parentElement
        if (parent === null) return true
        return parent.closest(SKIP_SELECTOR) !== null
      }

      /** 详情页里紧跟包名的那段简介，它本身没有稳定标记，靠结构判断。 */
      function isDetailDescription(element) {
        if (element.tagName !== 'P') return false
        if (element.closest('[data-plugin-detail]') === null) return false
        const previous = element.previousElementSibling
        return previous !== null && previous.querySelector('code[data-plugin-name]') !== null
      }

      /** 当前文本节点是否落在插件页的「名字区」里。 */
      function isPluginScoped(node) {
        const parent = node.parentElement
        if (parent === null) return false
        if (parent.closest(PLUGIN_SCOPE_SELECTOR) !== null) return true
        return isDetailDescription(parent)
      }

      /** 侧栏面板行的名字；不在面板行里时返回 null。 */
      function sidebarRowLabel(node) {
        const parent = node.parentElement
        if (parent === null) return null
        const button = parent.closest(SIDEBAR_ROW_SELECTOR)
        return button === null ? null : button.getAttribute('aria-label')
      }

      /** 侧栏面板行要不要打码：内置面板白名单放行，其余当成插件面板。 */
      function isPluginSidebarRow(node) {
        const label = sidebarRowLabel(node)
        if (label === null) return false
        return !CORE_SIDEBAR_LABELS.has(label)
      }

      function maskNode(node) {
        const current = node.nodeValue
        if (current === null || current === '') return false
        if (isSkipped(node)) return false

        const original = originals.get(node)
        // 文本被 React 重新写回原文时，以新文本作为新的「原文」。
        const base = original !== undefined && current === written.get(node) ? original : current
        const settings = store.getSnapshot()
        // 两个开关都关、这段文本也没被我们改过：直接放过，省掉 closest/regex 的开销。
        if (!settings.workspaces.enabled && !settings.plugins.enabled && original === undefined) return false
        // 插件页的名字区、侧栏的插件面板行整段打码，其余位置按工作区名字做替换。
        const next = settings.plugins.enabled && (isPluginScoped(node) || isPluginSidebarRow(node))
          ? maskText(base, settings)
          : applyPatterns(base)

        if (next === base) {
          if (original !== undefined) {
            if (node.nodeValue === written.get(node)) node.nodeValue = base
            originals.delete(node)
            written.delete(node)
            touched.delete(node)
          }
          return false
        }

        originals.set(node, base)
        written.set(node, next)
        touched.add(node)
        if (node.nodeValue !== next) node.nodeValue = next
        return true
      }

      function collect(root, out) {
        if (root === null || root === undefined) return out
        if (root.nodeType === 3) {
          if (root.nodeValue !== null && root.nodeValue.trim() !== '') out.push(root)
          return out
        }
        if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return out
        const walker = doc.createTreeWalker(root, window.NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            return node.nodeValue !== null && node.nodeValue.trim() !== ''
              ? window.NodeFilter.FILTER_ACCEPT
              : window.NodeFilter.FILTER_REJECT
          },
        })
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) out.push(node)
        return out
      }

      function maskTree(root) {
        const nodes = collect(root, [])
        for (const node of nodes) maskNode(node)
        for (const node of touched) {
          if (!node.isConnected) {
            originals.delete(node)
            written.delete(node)
            touched.delete(node)
          }
        }
      }

      function enqueue(root) {
        if (root === null || root === undefined) return
        if (root.nodeType === 3) {
          if (queued.has(root)) return
          if (root.nodeValue === null || root.nodeValue.trim() === '') return
          // 我们自己写进去的文本不再处理，否则会自激。
          if (written.get(root) === root.nodeValue) return
          queued.add(root)
          pending.push(root)
          return
        }
        for (const node of collect(root, [])) enqueue(node)
      }

      function flush() {
        frame = 0
        if (!running) return
        const batch = pending
        pending = []
        queued = new Set()
        for (const node of batch) {
          if (node.isConnected) maskNode(node)
        }
      }

      function scheduleFlush() {
        if (frame !== 0) return
        frame = requestFrame(flush)
      }

      function onMutations(records) {
        if (!running) return
        let dirty = false
        for (const record of records) {
          if (record.type === 'characterData') {
            enqueue(record.target)
            dirty = true
            continue
          }
          for (const node of record.addedNodes) {
            enqueue(node)
            dirty = true
          }
        }
        if (dirty && pending.length !== 0) scheduleFlush()
      }

      return {
        start() {
          if (running) return
          const body = doc.body
          if (body === null) return
          running = true
          signature = currentSignature()
          rebuildPatterns()
          maskTree(body)
          observer = new window.MutationObserver(records => onMutations(records))
          observer.observe(body, { childList: true, subtree: true, characterData: true })
        },
        stop() {
          if (!running) return
          running = false
          if (observer !== null) {
            observer.disconnect()
            observer = null
          }
          if (frame !== 0) {
            cancelFrame(frame)
            frame = 0
          }
          pending = []
          queued = new Set()
          for (const node of [...touched]) {
            if (node.nodeValue === written.get(node)) {
              const original = originals.get(node)
              if (original !== undefined) node.nodeValue = original
            }
            originals.delete(node)
            written.delete(node)
            touched.delete(node)
          }
        },
        /** 设置或工作区列表变化后重算，并把已经显示出来的文本就地修正。 */
        refresh() {
          const next = currentSignature()
          if (next === signature) return
          signature = next
          rebuildPatterns()
          if (!running) return
          maskTree(doc.body)
        },
      }
    }

    // ------------------------------------------------------------------ 样式

    const CSS = `
      .dsp-layer { position: relative; flex: none; display: flex; align-items: center; width: 100%; height: 42px; margin: 8px 0 0; }
      .dsp-layer.dsp-rail { width: 36px; height: 36px; margin: 0; }
      .dsp-actions { display: flex; align-items: center; width: 100%; }
      .dsp-action { display: inline-flex; align-items: center; gap: 8px; width: calc(100% + 4px); height: 42px; margin: 0 -2px; padding: 0 10px 0 8px; border: none; border-radius: 12px; background: transparent; color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 14px; line-height: 1; text-align: left; cursor: pointer; overflow: hidden; }
      .dsp-action:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-action[data-on] svg { color: var(--dsw-alias-brand-primary, currentColor); }
      .dsp-rail .dsp-action { justify-content: center; gap: 0; width: 36px; height: 36px; padding: 0; border-radius: 50%; }
      .dsp-label { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .dsp-count { flex: none; margin-left: auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
      .dsp-icon { flex: none; display: block; width: 18px; height: 18px; }
      .dsp-panel { position: fixed; z-index: 30; display: flex; flex-direction: column; width: 336px; max-width: calc(100vw - 24px); max-height: 60vh; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-specific-menu, var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1))); backdrop-filter: var(--dsw-menu-backdrop-filter, none); box-shadow: var(--dsw-elevation-prominent, 0 12px 32px rgba(0, 0, 0, 0.18)); color: var(--dsw-alias-label-primary); overflow: hidden; }
      .dsp-header { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 12px 12px 8px; }
      .dsp-title { font-size: 14px; font-weight: 500; line-height: 20px; }
      .dsp-subtitle { margin-top: 2px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
      .dsp-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); cursor: pointer; }
      .dsp-close:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px 12px; }
      .dsp-switch { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--dsw-alias-border-l4); border-bottom: 1px solid var(--dsw-alias-border-l4); font-size: 13px; line-height: 20px; cursor: pointer; }
      .dsp-switch input { flex: none; margin: 0; }
      .dsp-switch-hint { margin-left: auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; }
      .dsp-switches .dsp-switch + .dsp-switch { border-top: none; }
      .dsp-note { margin: 6px 0 0; padding: 0 2px; color: var(--dsw-alias-label-caption, var(--dsw-alias-label-tertiary)); font-size: 11px; line-height: 16px; }
      .dsp-modes { display: flex; flex-direction: column; gap: 2px; margin: 10px 0 0; }
      .dsp-mode { display: flex; align-items: center; gap: 8px; padding: 6px; border-radius: 8px; font-size: 13px; line-height: 20px; cursor: pointer; }
      .dsp-mode:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-mode input { flex: none; margin: 0; }
      .dsp-mode-label { flex: none; }
      .dsp-mode-hint { margin-left: auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 11px; line-height: 16px; text-align: right; }
      .dsp-field { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0 0; padding: 0 6px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsp-stepper { display: inline-flex; align-items: center; gap: 2px; }
      .dsp-step { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; padding: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; line-height: 1; cursor: pointer; }
      .dsp-step:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-step:disabled { opacity: 0.4; cursor: default; }
      .dsp-step-value { min-width: 24px; text-align: center; color: var(--dsw-alias-label-primary); font-size: 13px; font-variant-numeric: tabular-nums; }
      .dsp-preview { margin: 8px 0 0; padding: 6px 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.08)); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; display: flex; align-items: baseline; gap: 6px; }
      .dsp-preview-label { flex: none; }
      .dsp-preview-text { min-width: 0; color: var(--dsw-alias-label-primary); font-family: var(--dsh-font-mono, monospace); font-size: 12px; overflow-wrap: anywhere; }
      .dsp-list-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 0 6px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
      .dsp-list-actions { display: inline-flex; gap: 4px; }
      .dsp-link { padding: 2px 6px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-brand-primary, inherit); font-family: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }
      .dsp-link:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-list { margin: 0; padding: 0; list-style: none; }
      .dsp-item { display: flex; }
      .dsp-item-label { display: flex; align-items: flex-start; gap: 8px; width: 100%; padding: 6px 4px; border-radius: 8px; cursor: pointer; }
      .dsp-item-label:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12)); }
      .dsp-item-label input { flex: none; margin: 2px 0 0; }
      .dsp-item-text { min-width: 0; display: flex; flex-direction: column; }
      .dsp-item-title { overflow: hidden; font-size: 13px; line-height: 20px; white-space: nowrap; text-overflow: ellipsis; }
      .dsp-item-path { overflow: hidden; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-family: var(--dsh-font-mono, monospace); font-size: 11px; line-height: 16px; white-space: nowrap; text-overflow: ellipsis; }
      .dsp-empty { margin: 12px 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
      .dsp-foot { flex: none; padding: 8px 12px 10px; border-top: 1px solid var(--dsw-alias-border-l4); color: var(--dsw-alias-label-caption, var(--dsw-alias-label-tertiary)); font-size: 11px; line-height: 16px; }
      .dsp-contact { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; margin: 10px 0 2px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l4); }
      .dsp-contact .dsp-list-head { padding: 0; }
      .dsp-qr { width: 168px; height: 168px; border-radius: 8px; background: #fff; object-fit: contain; }
      .dsp-qr-toggle { padding: 3px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1, transparent); color: var(--dsw-alias-brand-primary, inherit); font-family: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }
      .dsp-qr-toggle:hover { border-color: var(--dsw-alias-brand-primary, var(--dsw-alias-border-l2)); }
      .dsp-contact-link { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; text-decoration: none; }
      .dsp-contact-link:hover { color: var(--dsw-alias-brand-primary, inherit); text-decoration: underline; }
      .dsp-upd { display: flex; flex-direction: column; gap: 10px; max-width: 560px; padding: 8px 2px 12px; }
      .dsp-upd-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .dsp-upd-title { font-size: 14px; font-weight: 500; line-height: 20px; color: var(--dsw-alias-label-primary); }
      .dsp-upd-rows { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
      .dsp-upd-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 13px; line-height: 20px; }
      .dsp-upd-key { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
      .dsp-upd-value { color: var(--dsw-alias-label-primary); font-family: var(--dsh-font-mono, monospace); }
      .dsp-upd-state { margin: 2px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsp-upd-state[data-tone='new'] { color: var(--dsw-alias-brand-primary, inherit); }
      .dsp-upd-state[data-tone='error'] { color: var(--dsw-alias-state-error-primary, #d14343); }
      .dsp-upd-actions { display: flex; flex-wrap: wrap; gap: 8px; }
      .dsp-upd-action { display: inline-flex; align-items: center; height: 30px; padding: 0 14px; border: none; border-radius: 8px; background: var(--dsw-alias-brand-primary, #4f46e5); color: #fff; font-family: inherit; font-size: 13px; line-height: 1; cursor: pointer; }
      .dsp-upd-action:hover { filter: brightness(1.06); }
      .dsp-upd-note { margin: 0; color: var(--dsw-alias-label-caption, var(--dsw-alias-label-tertiary)); font-size: 11px; line-height: 16px; }
      .dsp-upd-note a { color: var(--dsw-alias-brand-primary, inherit); }
    `

    // ------------------------------------------------------------- 小图标/小工具

    function IconEyeOff() {
      return h(
        'svg',
        {
          className: 'dsp-icon',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'M2.6 12S6.4 6 12 6s9.4 6 9.4 6-3.8 6-9.4 6-9.4-6-9.4-6Z' }),
        h('circle', { cx: 12, cy: 12, r: 2.6 }),
        h('path', { d: 'm4 20 16-16' }),
      )
    }

    function IconClose() {
      return h(
        'svg',
        {
          className: 'dsp-icon',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'm6 6 12 12M18 6 6 18' }),
      )
    }

    function pathBasename(path) {
      const parts = String(path).split(/[\\/]/).filter(part => part !== '')
      return parts.length === 0 ? path : parts[parts.length - 1]
    }

    /** 数字步进器：面板里调「星号数量」或「保留字符数」。 */
    function MaskStepper(props) {
      const { label, value, min, max, onChange } = props
      return h(
        'div',
        { className: 'dsp-field' },
        h('span', { className: 'dsp-field-label' }, label),
        h(
          'div',
          { className: 'dsp-stepper' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsp-step',
              disabled: value <= min,
              'aria-label': `${label}减一`,
              onClick: () => onChange(clamp(value - 1, min, max)),
            },
            '−',
          ),
          h('span', { className: 'dsp-step-value' }, String(value)),
          h(
            'button',
            {
              type: 'button',
              className: 'dsp-step',
              disabled: value >= max,
              'aria-label': `${label}加一`,
              onClick: () => onChange(clamp(value + 1, min, max)),
            },
            '+',
          ),
        ),
      )
    }

    function useViewport() {
      const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
      useEffect(() => {
        const read = () => setSize({ width: window.innerWidth, height: window.innerHeight })
        window.addEventListener('resize', read)
        window.visualViewport?.addEventListener('resize', read)
        return () => {
          window.removeEventListener('resize', read)
          window.visualViewport?.removeEventListener('resize', read)
        }
      }, [])
      return size
    }

    function useDismiss(rootRef, open, close) {
      useEffect(() => {
        if (!open) return
        const onPointerDown = event => {
          const root = rootRef.current
          if (root === null || root === undefined) return
          const target = event.target
          if (target instanceof window.Node && root.contains(target)) return
          close()
        }
        const onKeyDown = event => {
          if (event.key === 'Escape') close()
        }
        window.document.addEventListener('pointerdown', onPointerDown, true)
        window.document.addEventListener('keydown', onKeyDown, true)
        return () => {
          window.document.removeEventListener('pointerdown', onPointerDown, true)
          window.document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open, rootRef, close])
    }

    // ----------------------------------------------------------- 侧栏底部按钮

    function PrivacyFooterAction(props) {
      const { wide = true, store, feed } = props
      const settings = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const snapshot = useSyncExternalStore(feed.subscribe, feed.getSnapshot)
      const rows = Array.isArray(snapshot.items) ? snapshot.items : []

      const [open, setOpen] = useState(false)
      const [showQr, setShowQr] = useState(false)
      /** 0 = 本机服务，1 = GitHub 直连，2 = 两张都挂了。 */
      const [qrStage, setQrStage] = useState(0)
      const [anchor, setAnchor] = useState(null)
      const rootRef = useRef(null)
      const viewport = useViewport()

      useLayoutEffect(() => {
        if (!open) return
        const rect = rootRef.current?.getBoundingClientRect()
        if (rect === undefined || rect === null) return
        const width = 336
        setAnchor({
          left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
          bottom: window.innerHeight - rect.top + 8,
        })
      }, [open, viewport])

      const closePanel = () => setOpen(false)
      useDismiss(rootRef, open, closePanel)

      const { workspaces, plugins } = settings
      const isSelected = workspaceId => workspaces.all || workspaces.ids.includes(workspaceId)
      const selectedCount = workspaces.all ? rows.length : rows.filter(row => workspaces.ids.includes(row.workspaceId)).length
      const anyOn = workspaces.enabled || plugins.enabled
      const countText = !anyOn ? '关' : workspaces.enabled ? `${selectedCount}/${rows.length}` : '插件'
      const sample = rows.length === 0 ? '' : rows[0].title || pathBasename(rows[0].path)

      const toggleProject = workspaceId => {
        if (workspaces.all) {
          const ids = rows.filter(row => row.workspaceId !== workspaceId).map(row => row.workspaceId)
          store.set({ ...settings, workspaces: { ...workspaces, all: false, ids } })
          return
        }
        const ids = workspaces.ids.includes(workspaceId)
          ? workspaces.ids.filter(id => id !== workspaceId)
          : [...workspaces.ids, workspaceId]
        store.set({ ...settings, workspaces: { ...workspaces, all: ids.length === rows.length && rows.length !== 0, ids } })
      }

      const setAll = on => {
        store.set({ ...settings, workspaces: { ...workspaces, all: on, ids: [] } })
      }

      return h(
        React.Fragment,
        null,
        h('style', { key: 'style' }, CSS),
        h(
          'div',
          {
            ref: rootRef,
            className: wide ? 'dsp-layer' : 'dsp-layer dsp-rail',
            'data-dsh-privacy-ui': '',
          },
          h(
            'div',
            { className: 'dsp-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsp-action',
                'data-on': anyOn ? '' : undefined,
                'aria-expanded': open ? 'true' : 'false',
                'aria-label': !anyOn
                  ? '项目名遮挡：已关闭'
                  : `项目名遮挡：${workspaces.enabled ? `工作区 ${selectedCount}/${rows.length}` : '仅插件'}${plugins.enabled ? '，插件页已遮挡' : ''}`,
                title: anyOn ? '项目名遮挡已开启，点击调整' : '项目名遮挡已关闭，点击开启',
                onClick: () => setOpen(value => !value),
              },
              h(IconEyeOff),
              wide ? h('span', { className: 'dsp-label' }, '项目名遮挡') : null,
              wide ? h('span', { className: 'dsp-count' }, countText) : null,
            ),
          ),
          open
            ? h(
                'div',
                {
                  className: 'dsp-panel',
                  role: 'dialog',
                  'aria-label': '项目名遮挡设置',
                  'data-dsh-privacy-ui': '',
                  style: anchor !== null ? { left: `${anchor.left}px`, bottom: `${anchor.bottom}px` } : { visibility: 'hidden' },
                },
                h(
                  'div',
                  { className: 'dsp-header' },
                  h(
                    'div',
                    null,
                    h('div', { className: 'dsp-title' }, '项目名遮挡'),
                    h('div', { className: 'dsp-subtitle' }, '截图时把工作区名、插件名显示成 *，只改显示'),
                  ),
                  h('button', { type: 'button', className: 'dsp-close', 'aria-label': '关闭', onClick: closePanel }, h(IconClose)),
                ),
                h(
                  'div',
                  { className: 'dsp-body' },
                  h('div', { className: 'dsp-list-head' }, h('span', null, '遮挡范围')),
                  h(
                    'div',
                    { className: 'dsp-switches' },
                    h(
                      'label',
                      { className: 'dsp-switch' },
                      h('input', {
                        type: 'checkbox',
                        checked: workspaces.enabled,
                        onChange: event =>
                          store.set({ ...settings, workspaces: { ...workspaces, enabled: event.target.checked } }),
                      }),
                      h('span', null, '工作区项目名'),
                      h(
                        'span',
                        { className: 'dsp-switch-hint' },
                        workspaces.enabled ? `${selectedCount}/${rows.length}` : '已关闭',
                      ),
                    ),
                    h(
                      'label',
                      { className: 'dsp-switch' },
                      h('input', {
                        type: 'checkbox',
                        checked: plugins.enabled,
                        onChange: event => store.set({ ...settings, plugins: { enabled: event.target.checked } }),
                      }),
                      h('span', null, '插件页插件名'),
                      h('span', { className: 'dsp-switch-hint' }, plugins.enabled ? '已开启' : '已关闭'),
                    ),
                  ),
                  h(
                    'p',
                    { className: 'dsp-note' },
                    '两处开关互不影响。插件页是按行整体打码：插件名、简介、版本号都会变成星号，方便截图，但不适合日常阅读。',
                  ),
                  h(
                    'div',
                    { className: 'dsp-modes', role: 'radiogroup', 'aria-label': '遮挡方式' },
                    MODE_OPTIONS.map(option =>
                      h(
                        'label',
                        {
                          key: option.value,
                          className: settings.mode === option.value ? 'dsp-mode dsp-mode-on' : 'dsp-mode',
                        },
                        h('input', {
                          type: 'radio',
                          name: 'dsp-mode',
                          value: option.value,
                          checked: settings.mode === option.value,
                          onChange: () => store.set({ ...settings, mode: option.value }),
                        }),
                        h('span', { className: 'dsp-mode-label' }, option.label),
                        h('span', { className: 'dsp-mode-hint' }, option.hint),
                      ),
                    ),
                  ),
                  settings.mode === 'fixed'
                    ? h(MaskStepper, {
                        label: '星号数量',
                        value: settings.stars,
                        min: STARS_MIN,
                        max: STARS_MAX,
                        onChange: stars => store.set({ ...settings, stars }),
                      })
                    : null,
                  settings.mode === 'prefix'
                    ? h(MaskStepper, {
                        label: '保留前缀',
                        value: settings.keep,
                        min: KEEP_MIN,
                        max: KEEP_MAX,
                        onChange: keep => store.set({ ...settings, keep }),
                      })
                    : null,
                  sample === ''
                    ? null
                    : h(
                        'div',
                        { className: 'dsp-preview' },
                        h('span', { className: 'dsp-preview-label' }, '预览'),
                        h(
                          'code',
                          { className: 'dsp-preview-text' },
                          anyOn ? maskText(sample, settings) : `${sample}（已关闭）`,
                        ),
                      ),
                  rows.length === 0
                    ? h('p', { className: 'dsp-empty' }, '还没有工作区。打开或新建一个项目后，这里会列出可选的项目。')
                    : h(
                        React.Fragment,
                        null,
                        h(
                          'div',
                          { className: 'dsp-list-head' },
                          h('span', null, `项目（${rows.length}）`),
                          h(
                            'span',
                            { className: 'dsp-list-actions' },
                            h('button', { type: 'button', className: 'dsp-link', onClick: () => setAll(true) }, '全部'),
                            h('button', { type: 'button', className: 'dsp-link', onClick: () => setAll(false) }, '清空'),
                          ),
                        ),
                        h(
                          'ul',
                          { className: 'dsp-list' },
                          rows.map(row =>
                            h(
                              'li',
                              { key: row.workspaceId, className: 'dsp-item' },
                              h(
                                'label',
                                { className: 'dsp-item-label' },
                                h('input', {
                                  type: 'checkbox',
                                  checked: isSelected(row.workspaceId),
                                  onChange: () => toggleProject(row.workspaceId),
                                }),
                                h(
                                  'span',
                                  { className: 'dsp-item-text' },
                                  h('span', { className: 'dsp-item-title' }, row.title || pathBasename(row.path)),
                                  h('span', { className: 'dsp-item-path' }, row.path),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  h(
                    'div',
                    { className: 'dsp-contact' },
                    h('div', { className: 'dsp-list-head' }, h('span', null, '反馈与联系')),
                    showQr && qrStage < 2
                      ? h('img', {
                          className: 'dsp-qr',
                          src: qrStage === 0 ? `${HOST_BASE}contact-qr.png` : `https://raw.githubusercontent.com/${GITHUB_REPO}/main/assets/contact-qr.png`,
                          alt: '微信二维码：扫码加作者好友',
                          width: 168,
                          height: 168,
                          onError: () => setQrStage(stage => stage + 1),
                        })
                      : showQr
                        ? h(
                            'a',
                            {
                              className: 'dsp-contact-link',
                              href: `https://github.com/${GITHUB_REPO}#反馈与联系`,
                              target: '_blank',
                              rel: 'noreferrer',
                            },
                            '二维码没加载出来，点这里去 GitHub 看',
                          )
                      : h(
                          'button',
                          { type: 'button', className: 'dsp-qr-toggle', onClick: () => setShowQr(true) },
                          '显示微信二维码',
                        ),
                    h(
                      'a',
                      {
                        className: 'dsp-contact-link',
                        href: `https://github.com/${GITHUB_REPO}/issues`,
                        target: '_blank',
                        rel: 'noreferrer',
                      },
                      '有问题也可以在 GitHub 提 Issue',
                    ),
                  ),
                ),
                h('div', { className: 'dsp-foot' }, '只影响界面显示与截图，不改动任何名字；关掉对应开关立即恢复原文。'),
              )
            : null,
        ),
      )
    }

    // -------------------------------------------------------------- 更新页签

    /** 宿主半片挂的只读接口，见 index.js。 */
    const UPDATE_ENDPOINT = HOST_BASE

    /**
     * 比较两个版本号。
     * @param {string} left 版本 A
     * @param {string} right 版本 B
     * @returns {number} 负数表示 A 更旧
     */
    function compareVersions(left, right) {
      const a = String(left).replace(/^v/, '').split('.').map(part => Number.parseInt(part, 10) || 0)
      const b = String(right).replace(/^v/, '').split('.').map(part => Number.parseInt(part, 10) || 0)

      for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
        const diff = (a[index] ?? 0) - (b[index] ?? 0)
        if (diff !== 0) return diff
      }

      return 0
    }

    /**
     * 插件页的「更新」页签：查 GitHub 上的最新 tag，和本地版本比，需要时调起官方安装流程。
     * 官方流程就是「重装」：装失败了原来那份还在，所以比手工删了再装更安全。
     * @param {{ install?: (target: { spec: string, title: string, version: string }) => void }} props 页签属性
     */
    function PrivacyUpdateTab(props) {
      const [state, setState] = useState({ phase: 'loading' })

      const check = () => {
        setState({ phase: 'loading' })

        fetch(`${UPDATE_ENDPOINT}check`, { credentials: 'same-origin' })
          .then(async response => {
            let body = null
            try {
              body = await response.json()
            } catch {
              body = null
            }
            if (!response.ok) throw new Error(body?.error ?? `请求失败（HTTP ${response.status}）`)
            return body ?? {}
          })
          .then(body => {
            setState({
              phase: 'done',
              version: typeof body.version === 'string' ? body.version : '',
              latest: typeof body.latest === 'string' ? body.latest : null,
              error: typeof body.error === 'string' ? body.error : null,
            })
          })
          .catch(error => setState({
            phase: 'done',
            version: PLUGIN_VERSION,
            latest: null,
            error: `${error?.message ?? String(error)}（宿主接口还没起来，可能刚装完还没重启 DSH）`,
          }))
      }

      useEffect(() => {
        check()
      }, [])

      const version = state.phase === 'done' ? state.version : ''
      const latest = state.phase === 'done' ? state.latest : null
      const updatable = version !== '' && latest !== null && compareVersions(latest, version) > 0

      const update = () => {
        if (latest === null || typeof props.install !== 'function') return
        props.install({
          spec: `github:${GITHUB_REPO}#v${latest}`,
          title: '项目名遮挡',
          version: String(latest),
        })
      }

      return h(
        'section',
        { className: 'dsp-upd', 'data-dsh-privacy-ui': '' },
        h(
          'div',
          { className: 'dsp-upd-head' },
          h('span', { className: 'dsp-upd-title' }, '版本检查'),
          h(
            'button',
            { type: 'button', className: 'dsp-link', onClick: check, disabled: state.phase === 'loading' },
            state.phase === 'loading' ? '检查中…' : '重新检查',
          ),
        ),
        state.phase === 'loading' ? h('p', { className: 'dsp-upd-note' }, '正在查 GitHub 上的最新版本…') : null,
        state.phase === 'done'
          ? h(
              'div',
              { className: 'dsp-upd-rows' },
              h(
                'div',
                { className: 'dsp-upd-row' },
                h('span', { className: 'dsp-upd-key' }, '当前版本'),
                h('span', { className: 'dsp-upd-value' }, version === '' ? '未知' : `v${version}`),
              ),
              h(
                'div',
                { className: 'dsp-upd-row' },
                h('span', { className: 'dsp-upd-key' }, '最新版本'),
                h('span', { className: 'dsp-upd-value' }, latest === null ? '没查到' : `v${latest}`),
              ),
              h(
                'p',
                { className: 'dsp-upd-state', 'data-tone': updatable ? 'new' : 'normal' },
                state.error !== null
                  ? `查询 GitHub 失败：${state.error}`
                  : updatable
                    ? `可以更新到 v${latest}`
                    : '已经是最新版本。',
              ),
            )
          : null,
        updatable
          ? h(
              'div',
              { className: 'dsp-upd-actions' },
              h('button', { type: 'button', className: 'dsp-upd-action', onClick: update }, `更新到 v${latest}`),
            )
          : null,
        h('p', { className: 'dsp-upd-note' }, '更新走 DSH 的安装流程，相当于重装本插件：装到一半失败会保留当前版本，装完刷新页面（Ctrl+R）生效。'),
        h(
          'p',
          { className: 'dsp-upd-note' },
          '想看每个版本改了什么：',
          h(
            'a',
            { href: `https://github.com/${GITHUB_REPO}/tags`, target: '_blank', rel: 'noreferrer' },
            `github.com/${GITHUB_REPO}/tags`,
          ),
        ),
      )
    }

    // ------------------------------------------------------------------ 挂载

    return {
      inject: ['slots'],
      apply(ctx) {
        const store = createSettingsStore()
        const feed = createWorkspaceFeed()
        const masker = createMasker({ store, readRows: () => feed.getSnapshot().items })

        // 设置变化或工作区列表变化时重算一次；列表首次就绪也会走到这里。
        ctx.effect(() => store.subscribe(() => masker.refresh()), 'dsh-privacy: settings')
        ctx.effect(() => feed.subscribe(() => masker.refresh()), 'dsh-privacy: workspaces')
        ctx.effect(() => {
          masker.start()
          return () => masker.stop()
        }, 'dsh-privacy: mask')

        const bindWorkspaces = scope => {
          const service = scope.get('workspaces') ?? scope.workspaces
          const list = service?.list
          if (list === undefined) return
          scope.effect(() => feed.bind(list), 'dsh-privacy: workspace list')
        }
        if (typeof ctx.inject === 'function') ctx.inject(['workspaces'], bindWorkspaces)
        else bindWorkspaces(ctx)

        ctx.slots.inject('sidebar.footer.action', () =>
          ctx.slots.register(
            {
              name: 'sidebar.footer.action',
              id: 'dsh-privacy-action',
              order: 90,
              label: '项目名遮挡',
              inject: () => ({ store, feed }),
            },
            PrivacyFooterAction,
          ),
        )

        // 插件页的「更新」页签：装了官方插件页才出现，没装也不影响侧栏遮挡。
        ctx.slots.inject('plugins.tab', () =>
          ctx.slots.register(
            { name: 'plugins.tab', id: 'dsh-privacy-update', order: 100, label: '更新' },
            PrivacyUpdateTab,
          ),
        )
      },
    }
  },
})
