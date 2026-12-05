/**
 * 宿主半片：/dsh-privacy/check 的行为。
 *
 * 宿主半片只在 DSH 进程里跑，没法在浏览器里验证，所以这里用假的 ctx / req / res 直接调。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apply } from '../index.js'

/** 本地版本，直接读 package.json，改版本号时不用再改测试。 */
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

/** 造一个够用的 cordis 上下文，并把注册下来的路由拿出来。 */
function createHost() {
  const routes = []
  const disposers = []
  const ctx = {
    webServer: {
      register(spec) {
        routes.push(spec)
        return () => {}
      },
    },
    effect(callback, label) {
      assert.equal(typeof label, 'string', 'effect 应该带一个标签，方便排查')
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => {}
    },
    logger: { warn() {} },
  }
  apply(ctx)
  return { route: routes[0], disposers }
}

/** 假响应：收集状态码与响应体。 */
function createResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(payload) {
      this.body = payload
    },
  }
}

/** 调一次路由，返回解析后的响应体。 */
async function call(route, path) {
  const response = createResponse()
  await route.handler({ url: path }, response)
  return { status: response.statusCode, body: JSON.parse(response.body) }
}

/** 让 fetch 返回指定 tag 列表，并记录请求地址。 */
function stubTags(tags, { ok = true, status = 200 } = {}) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return { ok, status, json: async () => tags }
  }
  return calls
}

test('注册的是需要的只读路由', () => {
  const { route } = createHost()
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/dsh-privacy')
  assert.equal(route.auth, 'required')
})

test('按 tag 里的最大版本号报告最新版本（数字比较，不是字符串比较）', async () => {
  const calls = stubTags([{ name: 'v0.1.3' }, { name: 'v0.2.0' }, { name: 'v0.10.0' }, { name: 'latest' }])
  const { route } = createHost()
  const { status, body } = await call(route, '/dsh-privacy/check')

  assert.equal(status, 200)
  assert.equal(body.version, VERSION, '本地版本来自 package.json')
  assert.equal(body.latest, '0.10.0', '0.10.0 比 0.2.x 新')
  assert.equal(body.error, null)
  assert.match(body.url, /github\.com\/souvc\/dsh-privacy/)
  assert.equal(calls.length, 1)
  assert.match(String(calls[0].url), /api\.github\.com\/repos\/souvc\/dsh-privacy\/tags/)
  assert.ok(calls[0].init.signal, '外网请求要带超时')
})

test('GitHub 出错时保留当前版本，只回报错误', async () => {
  stubTags([], { ok: false, status: 403 })
  const { route } = createHost()
  const { status, body } = await call(route, '/dsh-privacy/check')

  assert.equal(status, 200)
  assert.equal(body.version, VERSION)
  assert.equal(body.latest, null)
  assert.match(body.error, /403/)
})

test('一个能用的 tag 都没有时 latest 为 null', async () => {
  stubTags([{ name: 'latest' }, { name: 'nightly' }])
  const { route } = createHost()
  const { body } = await call(route, '/dsh-privacy/check')

  assert.equal(body.latest, null)
  assert.equal(body.error, null)
})

test('60 秒内重复检查只用一次外网请求', async () => {
  const calls = stubTags([{ name: 'v0.2.0' }])
  const { route } = createHost()

  await call(route, '/dsh-privacy/check')
  await call(route, '/dsh-privacy/check')

  assert.equal(calls.length, 1)
})

test('/version 只回本地版本，不碰外网', async () => {
  const calls = stubTags([{ name: 'v9.9.9' }])
  const { route } = createHost()
  const { status, body } = await call(route, '/dsh-privacy/version')

  assert.equal(status, 200)
  assert.deepEqual(body, { version: VERSION })
  assert.equal(calls.length, 0)
})

test('不认识的路径返回 404', async () => {
  stubTags([])
  const { route } = createHost()
  const { status, body } = await call(route, '/dsh-privacy/nope')

  assert.equal(status, 404)
  assert.equal(body.error, '接口不存在')
})

test('/contact-qr.png 直接发随包的二维码图片', async () => {
  const { route } = createHost()
  const response = createResponse()
  await route.handler({ url: '/dsh-privacy/contact-qr.png' }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['content-type'], 'image/png')
  assert.ok(Buffer.isBuffer(response.body), '图片按字节发，不做 JSON 包装')
  assert.equal(response.body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG 魔数')
  assert.ok(response.body.length > 10_000, '发的是完整图片，不是占位')
})
