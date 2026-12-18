# The opinionated default

When a user just wants something that looks good without making a hundred small decisions, use this
default. It's a complete, on-brand, responsive starting point. Change one thing at a time from here.

This is for **greenfield** work. In an existing project the defaults below are already decided, possibly
differently; discover them first (see [your-design-system.md](your-design-system.md)) and match what you
find rather than resetting the theme.

## The default decisions

| Decision           | Default                            | Why                                                |
| ------------------ | ---------------------------------- | -------------------------------------------------- |
| Theme              | `wa-theme-default`                 | Clean, neutral foundation that suits most products |
| Palette            | `wa-palette-default`               | Balanced, accessible hues                          |
| Color scheme       | `wa-light`                         | Predictable starting point; add a toggle later     |
| Brand color        | Keep default, or `.wa-brand-{hue}` | One class re-brands the whole UI                   |
| Layout (full page) | `<wa-page>`                        | The supported way to scaffold a page               |
| Spacing            | `wa-gap-*` / `--wa-space-*`        | One consistent rhythm                              |
| Components         | Free set                           | A great result with zero cost; Pro extends it      |

## The skeleton

```html
<!doctype html>
<html lang="en" class="wa-theme-default wa-palette-default wa-light">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" href="https://ka-f.webawesome.com/webawesome@<version>/styles/webawesome.bundled.css" />
    <script type="module" src="https://ka-f.webawesome.com/webawesome@<version>/webawesome.loader.js"></script>
    <style>
      wa-page {
        --menu-width: 16rem;
      }
      wa-page[view='mobile'] {
        --menu-width: auto;
      }
    </style>
  </head>
  <body>
    <wa-page>
      <header slot="header" class="wa-split">
        <strong>My App</strong>
        <wa-button variant="brand">Sign up</wa-button>
      </header>
      <nav slot="navigation" class="wa-stack wa-gap-2xs">
        <a href="/" data-drawer="close">Home</a>
        <a href="/settings" data-drawer="close">Settings</a>
      </nav>
      <main class="wa-stack wa-gap-xl">
        <h1>Welcome</h1>
        <p>Start building here.</p>
      </main>
    </wa-page>
  </body>
</html>
```

The two lines in `<head>` load everything the skill uses: `webawesome.bundled.css` (the default theme, utility
classes, native styles, and the `html`/`body` reset for `<wa-page>`) and the loader, which registers
components as they appear. Replace `<version>` with the installed version (this skill's `metadata.version`
in SKILL.md). With npm instead of the CDN, import `@awesome.me/webawesome/dist/styles/webawesome.css` and
each component you use; see `references/installation.md` in the `webawesome` skill.

In a sandbox that loads files only from allowlisted hosts, such as a Claude.ai artifact, the
`ka-f.webawesome.com` lines fail silently and the page renders unstyled. If the sandbox allows jsDelivr, as
Claude.ai does, load the same files from there instead:
`https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@<version>/dist-cdn/styles/webawesome.bundled.css` and
`https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@<version>/dist-cdn/webawesome.loader.js`. Keep the loader's
`<script src>` tag, because the loader finds its base path from it. For icons, add a second module script that
imports `setIconPath` from that loader URL and calls
`setIconPath('https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@7/svgs')`. Pro components, Pro themes, and
Pro icon families aren't available this way.

## Where to go next

- **Re-brand:** add `.wa-brand-green` (or any hue) to `<html>` → [theming.md](theming.md).
- **A different look fast:** swap in a Pro theme like `wa-theme-glossy` → [theming.md](theming.md).
- **Make it look more designed:** spacing rhythm, type, surfaces → [composition.md](composition.md).
- **Build a specific screen:** [patterns.md](patterns.md).
- **Just a section, not a whole page:** [layouts-inpage.md](layouts-inpage.md).
