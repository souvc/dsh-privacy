/**
 * 项目名遮挡 · 宿主半片。
 *
 * 只做一件事：给浏览器半片的「更新」页签提供两个只读接口——
 *   当前安装的版本（读本包 package.json）
 *   GitHub 上最新的 tag（查仓库 tags，带 60 秒缓存）
 * 顺带把仓库里的联系二维码发出去，免得浏览器半片去外网抓图。
 * 不注册工具、不改任何配置；接口失败也只是让页签显示「检查失败」，不影响其它功能。
 */

import { readFile } from 'node:fs/promises'

export const name = 'dsh-privacy'

/** 依赖 Web 服务来挂路由；没有 Web 的环境里这个半片不生效，浏览器半片照常工作。 */
export const inject = ['webServer']

/** 浏览器半片按 `${location.origin}/dsh-privacy/` 取数据。 */
const ROUTE_PREFIX = '/dsh-privacy'

/** 发布仓库与 API 地址。 */
const REPO = 'souvc/dsh-privacy'
const TAGS_URL = `https://api.github.com/repos/${REPO}/tags?per_page=100`
const RELEASES_URL = `https://github.com/${REPO}/tags`

/** tags 查询缓存：60 秒内重复检查不打 GitHub，避免刷新时把自己限流。 */
const CACHE_MS = 60_000
/** 单次外网请求超时。 */
const TIMEOUT_MS = 8_000
/** 联系用的二维码，随包发布。 */
const CONTACT_QR = new URL('./assets/contact-qr.png', import.meta.url)

/** 二维码字节，首次请求读盘，之后常驻内存。 */
let contactQr = null

/**
 * 读联系二维码。
 * @returns {Promise<Buffer>} PNG 字节
 */
async function readContactQr() {
  if (contactQr === null) contactQr = await readFile(CONTACT_QR)
  return contactQr
}

/**
 * 发 JSON。
 * @param {import('node:http').ServerResponse} response 响应
 * @param {number} status 状态码
 * @param {unknown} body 响应体
 */
function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.statusCode = status
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.end(payload)
}

/**
 * 从形如 `v0.2.0` / `0.2.0` 的 tag 里取出版本号；不是版本号就返回 undefined。
 * @param {string} tag tag 名
 * @returns {string | undefined} 版本号
 */
function versionOfTag(tag) {
  const match = /^v?(\d+\.\d+\.\d+)$/.exec(tag)
  return match === null ? undefined : match[1]
}

/**
 * 比较两个版本号。
 * @param {string} left 版本 A
 * @param {string} right 版本 B
 * @returns {number} 负数表示 A 更旧
 */
function compareVersions(left, right) {
  const a = left.split('.').map(part => Number.parseInt(part, 10) || 0)
  const b = right.split('.').map(part => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

export function apply(ctx) {
  /** 本包版本只读一次：package.json 在进程生命周期里不会变。 */
  let versionCache = null

  /** 本包版本，每次安装后由 package.json 决定。 */
  async function currentVersion() {
    if (versionCache !== null) return versionCache
    const raw = await readFile(new URL('./package.json', import.meta.url), 'utf8')
    const version = JSON.parse(raw).version
    versionCache = typeof version === 'string' && version !== '' ? version : '0.0.0'
    return versionCache
  }

  let cache = null
  /** 上一次失败也缓存一会儿，避免连续点击把 GitHub 的额度打光。 */
  let failure = null
  const FAILURE_MS = 30_000

  /** 版本号最大的那个 tag，查不到就用 GitHub 的默认分支名兜底。 */
  async function latestVersion() {
    if (cache !== null && Date.now() - cache.at < CACHE_MS) return cache.value

    const response = await fetch(TAGS_URL, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'dsh-privacy',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (!response.ok) throw new Error(`GitHub 返回 HTTP ${response.status}`)

    const tags = await response.json()
    const versions = (Array.isArray(tags) ? tags : [])
      .map(item => (item !== null && typeof item === 'object' && typeof item.name === 'string' ? versionOfTag(item.name) : undefined))
      .filter(version => version !== undefined)
      .sort(compareVersions)

    const value = versions.length === 0 ? null : versions[versions.length - 1]
    cache = { at: Date.now(), value }
    return value
  }

  /** 一次检查：当前版本 + 最新版本。外网失败时保留当前版本，只回报错误。 */
  async function checkUpdate() {
    const version = await currentVersion()
    try {
      if (failure !== null && Date.now() - failure.at < FAILURE_MS) throw new Error(failure.message)
      const latest = await latestVersion()
      failure = null
      return { version, latest, url: RELEASES_URL, error: null }
    } catch (error) {
      const message = String(error?.message ?? error)
      failure = { at: Date.now(), message }
      return { version, latest: null, url: RELEASES_URL, error: message }
    }
  }

  ctx.effect(
    () => ctx.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      auth: 'required',
      handler: async (request, response) => {
        try {
          const url = new URL(request.url ?? '/', 'http://127.0.0.1')
          const route = url.pathname.slice(ROUTE_PREFIX.length)

          if (route === '/check') {
            sendJson(response, 200, await checkUpdate())
            return
          }

          if (route === '/version') {
            sendJson(response, 200, { version: await currentVersion() })
            return
          }

          if (route === '/contact-qr.png') {
            const bytes = await readContactQr()
            response.statusCode = 200
            response.setHeader('content-type', 'image/png')
            response.setHeader('cache-control', 'public, max-age=3600')
            response.end(bytes)
            return
          }

          sendJson(response, 404, { error: '接口不存在' })
        } catch (error) {
          ctx.logger?.warn?.(`[dsh-privacy] 版本检查异常：${error?.message ?? error}`)
          sendJson(response, 500, { error: String(error?.message ?? error) })
        }
      },
    }),
    'dsh-privacy: version routes',
  )
}
