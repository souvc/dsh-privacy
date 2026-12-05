/**
 * 项目名遮挡 · 宿主半片。
 *
 * 这个插件只在浏览器里工作：插件入口必须存在（cordis 要求有 apply），所以这里保留
 * 一个空实现，不注册任何工具、服务或路由，对模型和原有功能都没有影响。
 */

export const name = 'dsh-privacy'

export function apply() {
  // 浏览器半片见 client.js。
}
