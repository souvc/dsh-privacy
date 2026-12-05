Turns workspace project names and paths in the DeepSeek Harness sidebar into `*` before a screenshot. One click, no data touched, switch it off and the real text comes back word for word.

## Who it is for

People who screenshot DSH to share: the sidebar carries client names, repository names, or unannounced topics. The plugin only replaces text **already rendered on screen**, which is enough for a screenshot and does not get in the way of normal use.

It is not real privacy protection: workspace data, session logs and the registry are unchanged, so DevTools still shows the real names. If you need that level, use a system-level solution.

## Three mask styles

Switchable from the panel at any time, with a live preview underneath:

| Style | `alpha-secret` becomes | Good for |
| --- | --- | --- |
| Follow length | `************` | Same width as the original, the least conspicuous |
| Fixed length | `******` | Uniform length; star count adjustable from 3 to 24 |
| Keep prefix | `alpha*******` | Keeps prefixes like `dsh-` or `open-` so rows stay distinguishable |

## Quick start

1. Install: `dsh plugin add github:souvc/dsh-privacy#v0.1.1`
2. Refresh the page (`Ctrl+R`).
3. "Project name masking" appears at the sidebar foot, above Settings. Open the panel.
4. Pick a style and the projects, take the screenshot; switch masking off afterwards and the page restores itself.

The project list in the panel shows **real names** so you can pick. Text inside inputs is never masked, so renaming and other editing keep working.

## Mask only what you choose

Everything is masked by default. Turn off "All" to pick just a few; the trigger shows "selected / total", or "off" when the master switch is off.

Settings live in the `dsh_privacy` cookie and in localStorage, so they usually survive a desktop restart. If they are ever reset, the default is "mask everything", so nothing leaks.

## Known limits

- Only text already in the DOM is handled; new nodes are masked on the next frame.
- Names and paths are replaced globally: the same text in prose or session titles is masked too — which is what you want in a screenshot.
- Names shorter than 3 characters are skipped to avoid mangling unrelated words.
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
