# 更新记录

版本号跟 Git tag 一一对应，`dsh plugin add github:souvc/dsh-privacy#vX.Y.Z` 装的就是这里的一节。

## 0.2.0

### 新增

- 插件页多一个「更新」页签：读 GitHub 上的最新 tag，和本地版本比较，有新版本时一键「更新到 vX.Y.Z」。
  - 走的是 DSH 自己的安装流程（`plugins.tab` 的 `install`），相当于重装本插件；装到一半失败会保留当前版本。
  - 显示当前版本、最新版本、查询失败原因；也可以手动点「重新检查」。
- 宿主半片新增只读接口 `GET /dsh-privacy/check` 与 `GET /dsh-privacy/version`（`auth: 'required'`），GitHub tags 查询带 60 秒缓存，避免刷新时被限流。

### 变更

- 宿主半片从「空实现」变成「只读版本接口」，因此在没有 Web 服务的环境里宿主半片不生效，浏览器半片照常工作。
- `npm test` 用例 20 → 25（新增更新页签：版本比较、安装入口、失败提示、注册信息）。

## 0.1.3

### 文档

- 重写「升级」说明：Git 安装的第三方插件没有内置更新按钮（DSH 只给官方目录和 npm registry 安装的插件自动检查版本），升级就是再装一次 tag，实测原地替换。
- 补充「怎么知道有没有新版」「怎么退回旧版」两节。

## 0.1.2

### 新增

- 插件页的插件名遮挡，和侧栏工作区遮挡**互相独立**：面板里「遮挡范围」两行开关各管一块。
- 插件页遮挡默认关闭（按行整体打码，适合截图，不适合日常阅读）；工作区遮挡默认开启。
- 旧版平铺设置（`enabled` / `all` / `ids`）自动迁移到 `workspaces.*`，升级不丢设置。

### 变更

- 遮挡范围选择器收敛为 `[data-plugin-row]`、`[data-plugin-package]`、详情页标题与包名，官方插件目录（`data-plugin-item`）不参与遮挡。

## 0.1.1

### 新增

- 插件列表里的名称与一行简介（`locale/*.json` 的 `meta.title` / `meta.description`）。
- 详情页长文（`meta.detail` 指向 `guide/DETAIL.md` 与 `guide/DETAIL.zh.md`）。

### 变更

- `package.json` 增加 `./locale/*.json` 与 `./package.json` 导出——没有这两个导出，DSH 读不到本包的显示文案，列表里只会显示包名。

## 0.1.0

### 新增

- 侧栏底部「项目名遮挡」按钮与设置面板：勾选要遮挡的工作区，星号替换显示。
- 三种遮挡方式：跟随长度、固定长度（3–24 个星号）、保留前缀（1–12 个字符）。
- 设置存 cookie `dsh_privacy` + localStorage `dsh-privacy:settings:v1`（桌面端端口每次启动会变，cookie 更稳）。
- 只替换文本节点，跳过输入框、`contenteditable`、脚本样式与插件自身面板；关掉开关逐字还原。
