Turns the names that would give you away in DeepSeek Harness into `*` before a screenshot: workspace names and paths in the sidebar, and plugin names on the extensions page. One click, no data touched, switch it off and the real text comes back word for word.

The two halves are independent: mask only the sidebar, or only the plugin list, without dragging the other along.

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

1. Install: `dsh plugin add github:souvc/dsh-privacy#v0.1.3`
2. Refresh the page (`Ctrl+R`).
3. "Project name masking" appears at the sidebar foot, above Settings. Open the panel.
4. Screenshotting the sidebar? Keep "Workspace names" on. Screenshotting the plugin list? Turn on "Plugin page names" too.
5. Pick a style and the projects, take the screenshot; switch masking off afterwards and the page restores itself.

The project list in the panel shows **real names** so you can pick. Text inside inputs is never masked, so renaming and other editing keep working.

## Updating

Installing again is the update; there is no need to remove the old copy first:

```powershell
dsh plugin add github:souvc/dsh-privacy#v0.1.3
```

Use `dsh plugin add github:souvc/dsh-privacy#main` to follow the latest commit. Refresh the page (`Ctrl+R`) afterwards. DSH checks for new versions automatically only for official plugins and for plugins installed from an npm registry; a Git-installed plugin is updated with that command.

## Mask only what you choose

Workspaces are all masked by default. Turn off "All" to pick just a few; the trigger shows "selected / total", or "off" when both switches are off.

Settings live in the `dsh_privacy` cookie and in localStorage, so they usually survive a desktop restart. If they are ever reset, the default is "all workspaces masked, plugin page untouched", so nothing leaks.

## Known limits

- Only text already in the DOM is handled; new nodes are masked on the next frame.
- Workspace names and paths are replaced globally: the same text in prose or session titles is masked too — which is what you want in a screenshot.
- Names shorter than 3 characters are skipped to avoid mangling unrelated words.
- The plugin page exposes no public name API, so that half hooks the built-in `data-plugin-*` structure and masks whole rows; it is deliberately coarse.
- Inputs, `contenteditable`, and the plugin's own panel are left alone.

## Uninstall

```powershell
dsh plugin remove dsh-privacy
```

Clear leftover settings in the browser:

```js
document.cookie = 'dsh_privacy=; max-age=0; path=/'
localStorage.removeItem('dsh-privacy:settings:v1')
```
