# dsh-privacy

[![test](https://github.com/souvc/dsh-privacy/actions/workflows/test.yml/badge.svg)](https://github.com/souvc/dsh-privacy/actions/workflows/test.yml) [![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> DeepSeek Harness（DSH）的「项目名遮挡」插件：截图前把侧栏里的工作区项目名、路径，以及插件页上的插件名显示成 `*`。
> 两块互相独立：可以只遮工作区，也可以只遮插件页。只改屏幕上的显示，不动任何真实数据；关掉开关立刻逐字恢复。

```powershell
dsh plugin add github:souvc/dsh-privacy#v0.3.0
```

Compatible with: dsh 0.2.x（Web GUI，已在 0.2.3-alpha.3 上验证）

## 截图

侧栏里的工作区名与路径变成星号，会话、拖拽、重命名一切照旧：

![侧栏项目名已遮挡](snapshots/01-index.png)

插件页打开「插件页插件名」后，列表里的插件名、简介、版本号一起变成星号：

| 插件页列表 | 插件详情页 |
|:--:|:--:|
| <img src="snapshots/02-plugins.png" width="480" /> | <img src="snapshots/03-plugins-details.png" width="480" /> |

遮挡面板与打码效果：两块独立开关，跟随长度 / 固定长度 / 保留前缀随时切换，改了立刻在侧栏生效。

<table>
  <tr>
    <td><img src="snapshots/03-project.png" width="380" /></td>
    <td><img src="snapshots/03-project-1.png" width="380" /></td>
  </tr>
  <tr>
    <td><img src="snapshots/03-project-2.png" width="380" /></td>
    <td><img src="snapshots/03-project-3.png" width="380" /></td>
  </tr>
</table>

## 为什么做这个

经常给 DSH 截图分享，侧栏的项目名容易带出客户名、仓库名或还没公开的选题；插件列表也一样，会把你的使用习惯摊开。这个插件只做一件很浅的事：把**页面上已经渲染出来的文字**换成星号。

它不加密、不改工作区注册表、不影响模型和会话，也不接管内置组件——截图够用，随手可关。适合「截图时不想露出项目名」这种场景，不适合当作真正的隐私保护方案。

## 功能

- **三种遮挡方式**，面板里随时切换：

  | 方式 | 示例（项目名 `alpha-secret`） | 适合 |
  | --- | --- | --- |
  | 跟随长度 | `************` | 星号数和原名等长，版面宽度不变，最不突兀 |
  | 固定长度 | `******` | 统一长度；星号数量 3–24 可调 |
  | 保留前缀 | `alpha*******` | 保留前 1–12 个字符，能看出 `dsh-`、`open-` 这类前缀 |

- **两块开关，互不影响**：`工作区项目名` 管侧栏，`插件页插件名` 管扩展页；只截侧栏就不必动插件页，只截插件列表也不会牵连工作区。
- **侧栏面板一起遮**：打开 `插件页插件名` 后，左侧导航里由插件注册的面板行（例如「数据库巡检」「OSS 雷达」）也会一起变成星号；内置的会话/搜索/插件/日程行保持原样。
- **选择范围**：工作区可以遮挡全部项目，或只遮挡勾选的几个；面板里显示真名，方便挑。
- **实时预览**：面板底部按当前方式给出示例效果，不用来回切截图验证。
- **设置持久化**：cookie + localStorage 双写。桌面端每次启动端口会变，只靠 localStorage 可能被重置，cookie 按主机名保留更稳；兜底默认「全部遮挡」，重置了也不会漏。
- **零侵入**：只替换文本节点，跳过输入框、`contenteditable`、脚本样式和插件自己的面板；卸载插件或关掉开关时按记录逐字还原。
- **跟侧栏一起适配**：宽侧栏显示「图标 + 文字 + 计数」，窄侧栏（56px 栏）收成圆形图标。
- **更新页签**：插件页多一个「更新」标签，自动读 GitHub 上的最新 tag 并和本地版本比，需要时一键调起 DSH 的安装流程升级——不用再回命令行敲 tag。
- **反馈入口**：面板底部有「反馈与联系」，点开就是微信二维码；扫码加好友，备注「dsh-privacy」更容易通过。

## 安装

插件没有构建步骤、没有运行时依赖：`client.js` 是手写的浏览器半片；`index.js` 只提供几个只读接口（当前版本、GitHub 最新 tag、随包的二维码图片），都带缓存。

### 方式一：直接给 GitHub 地址（最简单）

不用下载源码、不用 clone，`dsh plugin add` 会把仓库当 pnpm 依赖装进当前 profile：

```powershell
# 锁版本（推荐）
dsh plugin add github:souvc/dsh-privacy#v0.3.0

# 或跟随 main 最新提交
dsh plugin add github:souvc/dsh-privacy#main
```

不带 `#` 的写法（`github:souvc/dsh-privacy`）等价于 `#main`：pnpm 拉的是**默认分支的最新提交**，不是「最新的 tag」，然后把那个 commit 钉进 `pnpm-lock.yaml`。所以想稳定复现就写 tag，想尝鲜就不写或写 `#main`；只有再次执行 `add` 才会重新解析到更新的提交。

也可以在 DSH 的「设置 → 插件 → 添加插件」里填同样的地址。装完刷新页面（`Ctrl+R`），侧栏底部就有「项目名遮挡」。

> 暂未发布到 npm；发布后可以直接 `dsh plugin add dsh-privacy`。换版本见下面的[升级](#升级)。

### 方式二：克隆仓库后从本地目录安装

```powershell
git clone https://github.com/souvc/dsh-privacy.git
# 在 DSH 里让 Agent 执行：
plugin_manager install_bundle target="<克隆下来的绝对路径>"
```

安装完成后刷新页面（`Ctrl+R`）即可在侧栏底部看到入口。

改代码时推荐这种方式：仓库目录本身就是插件目录，改完 `client.js` 刷新页面即可，不用重新安装。

### 方式三：直接给 GitHub 地址（或本机目录）

```powershell
plugin_manager install_bundle target="https://github.com/souvc/dsh-privacy"
plugin_manager install_bundle target="D:/work/dsh-privacy"
```

> 想先验证的话：`npm install && npm test`，36 个用例全绿再安装。

## 升级

**推荐：插件页里点一下。** 打开「设置 → 插件 → 项目名遮挡 → 更新」，页面会自己查 GitHub 上的最新 tag：

- 已是最新：显示 `已经是最新版本`；
- 有新版本：给出版本对比和「更新到 vX.Y.Z」按钮，点它走 DSH 的安装流程，装完刷新页面即可；
- 安装中途失败会保留当前版本，不会把插件弄丢。

这个页签只做「检查 + 调起官方安装」，不求 DSH 内置的更新按钮——第三方 Git 插件本来就没有那个按钮（DSH 只给官方目录和 npm registry 安装的插件自动检查版本）。

想手动升级也行，就是再装一次 tag，**不用先卸载**（`v0.1.1 → v0.1.2` 已实测原地替换，profile 里的依赖规格会一起改掉）：

```powershell
# 升到指定版本
dsh plugin add github:souvc/dsh-privacy#v0.3.0

# 或跟随 main 最新提交
dsh plugin add github:souvc/dsh-privacy#main
```

- **改了什么都写了备注**：每个 tag 的说明见 [Tags](https://github.com/souvc/dsh-privacy/tags) 与 [CHANGELOG.md](CHANGELOG.md)。
- **生效方式**：装完刷新页面（`Ctrl+R`），不用重启 DSH。
- **想退回旧版**：再 `add` 一次旧 tag，例如 `#v0.1.2`。

## 使用

1. 侧栏底部、设置按钮上方，点「项目名遮挡」。
2. 「遮挡范围」里两行开关各管一块：`工作区项目名`（默认开）、`插件页插件名`（默认关）。
3. 下面是遮挡方式和对应数量；再往下是项目列表，勾选要遮挡的项目，「全部 / 清空」可以一键切换。
4. 截图；拍完把对应开关关掉，页面立刻恢复原文。

> 输入框（例如重命名对话框）里的文字不参与遮挡，这是有意的：避免影响编辑。插件面板本身也显示真名，方便你挑选。

## 设置项

设置以 JSON 存在 cookie `dsh_privacy` 与 localStorage `dsh-privacy:settings:v1` 中，清掉这两处即回到默认值。

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `mode` | `fixed` | `auto` 跟随长度 / `fixed` 固定长度 / `prefix` 保留前缀 |
| `stars` | `6` | `fixed` 模式的星号数量（3–24） |
| `keep` | `4` | `prefix` 模式保留的前缀字符数（1–12） |
| `workspaces.enabled` | `true` | 是否遮挡侧栏的工作区项目名与路径 |
| `workspaces.all` | `true` | 工作区是否覆盖全部项目 |
| `workspaces.ids` | `[]` | `workspaces.all` 为 `false` 时，被遮挡项目的 `workspaceId` 列表 |
| `plugins.enabled` | `false` | 是否遮挡插件页里的插件名（按行整体打码） |

旧版平铺的 `enabled` / `all` / `ids` 读到时会自动迁移到 `workspaces.*`，升级不会丢设置。

## 边界与已知限制

- 这是**显示层遮挡**，不是安全功能：工作区数据、会话日志、注册表都没有变；打开开发者工具仍能看到真名。需要真正的隐私保护时请用系统级方案。
- 遮挡是全局文本替换：正文、会话标题里出现的项目名或路径同样会变成星号。这是有意的——截图里任何位置都不该露真名。
- 名字短于 3 个字符的工作区不参与遮挡（会大量误伤无关文字）。
- 路径同时按 `\` 和 `/` 两种写法匹配，Windows 与 POSIX 都能覆盖。
- 只处理已经渲染进 DOM 的文字；新出现的节点由 `MutationObserver` 在下一帧补遮。
- 插件页的遮挡是**按行整体打码**：插件名、简介、版本号都会变成星号，开关和按钮仍可点。这是有意取舍——插件名没有公开的数据接口，只能按内置插件页给出的 `data-plugin-*` 结构遮，宁可多遮一点也不漏。
- 侧栏面板行的「内置」判定靠中英文案白名单（会话/搜索/插件/日程/更多）：界面切成其他语言时白名单不命中，插件面板之外的导航行也会被遮住，属于有意的「宁多勿漏」。
- 「更新」页签要联网访问 `api.github.com`（由宿主半片代查，60 秒缓存）；离线或 GitHub 限流时只会显示「查询失败」，不影响遮挡功能。

## 开发

```
dsh-privacy/
├── index.js            # 宿主半片：/dsh-privacy/check 只读接口（读本地版本 + 查 GitHub tags，60 秒缓存）
├── client.js           # 浏览器半片：设置存储 + 遮挡引擎 + 侧栏面板，无构建步骤
├── cordis.patch.yml    # bundle 插入行
├── icon.svg            # 插件图标
├── assets/
│   └── contact-qr.png  # 联系用的微信二维码（插件面板与 README 共用）
├── locale/             # 插件列表与详情页的显示文案（en / zh）
├── guide/              # 详情页长介绍（meta.detail 指向的 Markdown）
├── test/
│   ├── helpers.mjs     # jsdom 环境 + 最小可用的 cordis 上下文
│   ├── mask.test.mjs   # 遮挡引擎用例（工作区 / 插件页 / 两开关独立）
│   ├── ui.test.mjs     # 侧栏按钮与面板用例
│   ├── update.test.mjs # 更新页签用例（版本比较、安装入口、失败提示）
│   └── host.test.mjs   # 宿主接口用例（版本号比较、缓存、出错兜底）
└── package.json
```

插件列表里显示的名字和一行介绍，来自 `locale/*.json` 的 `meta.title` / `meta.description`；详情页的长文来自 `meta.detail` 指向的 `guide/*.md`。改文案时两个语言文件一起改。

```powershell
npm install     # 仅测试用：jsdom / react / react-dom
npm test        # node --test，当前 36 个用例
```

改完 `client.js` 后刷新页面即可生效（没有运行 `pnpm run dev:web` 时不会热更新）。

## 卸载

```powershell
# GitHub 方式装的就用 CLI 移除
dsh plugin remove dsh-privacy

# 或者在 DSH 里让 Agent 执行
plugin_manager remove_bundle target="dsh-privacy"
```

浏览器里残留的设置可以手动清掉：

```js
document.cookie = 'dsh_privacy=; max-age=0; path=/'
localStorage.removeItem('dsh-privacy:settings:v1')
```

## 反馈与联系

有需求、想法，或者用的时候碰到问题，都欢迎直接找我：

<img src="assets/contact-qr.png" width="240" alt="微信二维码：扫码加作者好友">

扫上面的二维码加我微信（备注一句「dsh-privacy」更容易通过）；不急的话也可以去 [Issues](https://github.com/souvc/dsh-privacy/issues) 留言，这样别人也搜得到。

插件面板里也有同一个入口：侧栏「项目名遮挡」→ 面板底部「反馈与联系」→「显示微信二维码」。

## License

MIT © [souvc](https://github.com/souvc)
