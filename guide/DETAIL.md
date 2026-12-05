Turns the names that would give you away in DeepSeek Harness into `*` before a screenshot: workspace names and paths in the sidebar, and plugin names on the extensions page. One click, no data touched, switch it off and the real text comes back word for word.

The two halves are independent: mask only the sidebar, or only the plugin list, without dragging the other along.

Screenshots: [snapshots](https://github.com/souvc/dsh-privacy/tree/main/snapshots).

## Who it is for

People who screenshot DSH to share: the sidebar carries client names, repository names, or unannounced topics, and the plugin list spreads out your habits. The plugin only replaces text **already rendered on screen**, which is enough for a screenshot and does not get in the way of normal use.

It is not real privacy protection: workspace data, session logs and the registry are unchanged, so DevTools still shows the real names. If you need that level, use a system-level solution.

## Two switches, no coupling

| Switch | Default | What it masks |
| --- | --- | --- |
| Workspace names | On | Workspace titles and paths in the sidebar, plus the same text wherever it appears |
| Plugin page names | Off | Plugin rows, installed-package cards, and the detail page title and description |

Plugin masking starts off because it masks **whole rows**: name, description and version all become asterisks. Good for a screenshot, not for everyday reading.

## Three mask styles

Switchable from the panel at any time, with a live preview underneath; both switches share the style:

| Style | `alpha-secret` becomes | Good for |
| --- | --- | --- |
| Follow length | `************` | Same width as the original, the least conspicuous |
| Fixed length | `******` | Uniform length; star count adjustable from 3 to 24 |
| Keep prefix | `alpha*******` | Keeps prefixes like `dsh-` or `open-` so rows stay distinguishable |

## Quick start

1. Install: `dsh plugin add github:souvc/dsh-privacy#v0.2.2`
2. Refresh the page (`Ctrl+R`).
3. "Project name masking" appears at the sidebar foot, above Settings. Open the panel.
4. Screenshotting the sidebar? Keep "Workspace names" on. Screenshotting the plugin list? Turn on "Plugin page names" too.
5. Pick a style and the projects, take the screenshot; switch masking off afterwards and the page restores itself.

The project list in the panel shows **real names** so you can pick. Text inside inputs is never masked, so renaming and other editing keep working.

## Updating

The "Update" tab on the plugin page reads the latest GitHub tag and compares it with the installed version. When there is a newer tag it offers "Update to vX.Y.Z", which runs DSH's own install flow (a reinstall of this plugin); refresh with `Ctrl+R` afterwards and the current copy is kept if the install fails.

Manual updates work too — installing again is the update, no need to remove the old copy first:

```powershell
dsh plugin add github:souvc/dsh-privacy#v0.2.2
```

Use `dsh plugin add github:souvc/dsh-privacy#main` to follow the latest commit. DSH's built-in update button only serves official and npm-registry plugins; a Git-installed third-party plugin updates through this tab or the command above.

## Mask only what you choose

Workspaces are all masked by default. Turn off "All" to pick just a few; the trigger shows "selected / total", or "off" when both switches are off.

Settings live in the `dsh_privacy` cookie and in localStorage, so they usually survive a desktop restart. If they are ever reset, the default is "all workspaces masked, plugin page untouched", so nothing leaks.

## Known limits

- Only text already in the DOM is handled; new nodes are masked on the next frame.
- Workspace names and paths are replaced globally: the same text in prose or session titles is masked too — which is what you want in a screenshot.
- Names shorter than 3 characters are skipped to avoid mangling unrelated words.
- The plugin page exposes no public name API, so that half hooks the built-in `data-plugin-*` structure and masks whole rows; it is deliberately coarse.
- Sidebar rows registered by plugins (such as a database inspector or an uptime radar) are masked together with the extensions switch; the built-in Sessions/Search/Plugins/Schedules rows are allowed through by a Chinese/English label allowlist, so another UI language masks a few extra rows — safe by default.
- Inputs, `contenteditable`, and the plugin's own panel are left alone.

## Feedback and contact

Questions, requests, or bug reports: scan the WeChat QR in the [README](https://github.com/souvc/dsh-privacy#反馈与联系), or click "显示微信二维码" at the bottom of the plugin panel. For anything others might hit too, an [issue](https://github.com/souvc/dsh-privacy/issues) is the better place.

## Uninstall

```powershell
dsh plugin remove dsh-privacy
```

Clear leftover settings in the browser:

```js
document.cookie = 'dsh_privacy=; max-age=0; path=/'
localStorage.removeItem('dsh-privacy:settings:v1')
```
