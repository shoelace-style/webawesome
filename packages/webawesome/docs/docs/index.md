---
title: Installation
description: One CDN line is the fastest start. npm and self-hosted downloads are covered too.
layout: page-outline
---

Welcome to Web Awesome! [Learn more](https://webawesome.com/) about this project and [how to contribute to it](https://webawesome.com/docs/resources/contributing).

You can load Web Awesome via CDN or by installing it locally. If you’re using a framework, make sure to check out the pages for [React](/docs/frameworks/react), [Vue](/docs/frameworks/vue), [Angular](/docs/frameworks/angular), and [Svelte](/docs/frameworks/svelte) for additional information.

---

## Use the CDN (Easiest) {id=cdn}

The CDN is the fastest way to get started with Web Awesome. Just copy and paste the following into the `<head>` of your HTML to get started!

```html
<!-- Required: default theme + autoloader -->
<link rel="stylesheet" href="{% cdnUrl 'styles/themes/default.bundled.css' %}" />
<script type="module" src="{% cdnUrl 'webawesome.loader.js' %}"></script>

<!-- Recommended: utility classes ("CSS Utilities") -->
<link rel="stylesheet" href="{% cdnUrl 'styles/utilities.bundled.css' %}" />

<!-- Optional: CSS reset ("Native Styles") -->
<link rel="stylesheet" href="{% cdnUrl 'styles/native.bundled.css' %}" />
```

Prefer one line? `styles/webawesome.bundled.css` includes the theme, utility classes, and native styles together. To learn how the `.bundled.css` files differ from the regular ones, see [bundled stylesheets](#bundled-stylesheets).

Now you can [use any Web Awesome component](/docs/components)! Try putting a button on the page:

```html
<wa-button variant="brand">Click me!</wa-button>
```

:::pro
**Using Web Awesome Pro?** Visit [your workspaces](/workspaces) for personalized installation docs.
:::

### Sandboxed Environments

Some tools that render HTML in a sandbox, such as Claude.ai artifacts, load files only from hosts on their Content Security Policy allowlist. When `ka-f.webawesome.com` isn't on the list, the page renders unstyled and components never load, with no visible error. Claude.ai allows jsDelivr, so load Web Awesome from there instead.

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@{{ package.version }}/dist-cdn/styles/webawesome.bundled.css"
/>
<script
  type="module"
  src="https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@{{ package.version }}/dist-cdn/webawesome.loader.js"
></script>
<script type="module">
  import { setIconPath } from 'https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@{{ package.version }}/dist-cdn/webawesome.loader.js';
  setIconPath('https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@7/svgs');
</script>
```

Use `dist-cdn` in these URLs, not `dist`, which needs a bundler. Icons load from the Font Awesome CDN by default, which the sandbox also blocks, so [`setIconPath()`](/docs/components/icon#self-hosting) points them at Font Awesome Free on jsDelivr. Pro components, Pro themes, and Pro icon families aren't available this way.

## Install with npm {id=npm}

<!-- pro-npm-lead: rendered by the app -->{% raw %}{% include "server/pro-npm-lead.njk" ignore missing %}{% endraw %}

Start by installing the Web Awesome package:

```bash
npm install @awesome.me/webawesome
```

Then, in your JavaScript files, import the default theme and any components you want to use.

```js
// Web Awesome styles
import '@awesome.me/webawesome/dist/styles/webawesome.css';

// Import the components you want to use
import '@awesome.me/webawesome/dist/components/button/button.js';
import '@awesome.me/webawesome/dist/components/input/input.js';
```

Once a component has been imported, you can use it in your HTML normally. Components are cherry picked to ensure you're getting the smallest possible bundle. You can find each component import in the "Importing" section of its documentation.

<!-- pro-npm: rendered by the app -->{% raw %}{% include "server/pro-npm.njk" ignore missing %}{% endraw %}

## Download & Self-Host {id=download}

<!-- pro-setup-lead: rendered by the app -->{% raw %}{% include "server/pro-setup-lead.njk" ignore missing %}{% endraw %}

You can download Web Awesome from npm and self-host it.

```bash
npm pack @awesome.me/webawesome
```

This will download a `.tgz` archive containing all Web Awesome files. Extract it and host the files on your own server.

<!-- pro-setup: rendered by the app -->{% raw %}{% include "server/pro-setup.njk" ignore missing %}{% endraw %}

---

## Setup for npm & Self-Hosted Installs {id=setup}

### Choosing `/dist` or `/dist-cdn`

If you have Web Awesome installed locally via npm, you'll notice the following directories in the project's root:

```
dist/
dist-cdn/
```

The `dist-cdn` files come with everything bundled together, so you can use them directly without a build tool. The dist files keep dependencies separate, which lets your bundler optimize and share code more efficiently.

Use `dist-cdn` if you're loading directly in the browser or from a CDN. Use `dist` if you're using a bundler like Webpack or Vite.

### Adding Styles

If you're self-hosting Web Awesome, you'll need to set up your pages to reference any necessary styles. You can do so by referencing `webawesome.bundled.css`, or you can pick and choose specific stylesheets you'd like to use.

```html
<!-- Option 1: use all Web Awesome styles -->
<link rel="stylesheet" href="/dist/styles/webawesome.bundled.css" />

<!-- Option 2: pick and choose styles -->

<!-- Required: theme -->
<link rel="stylesheet" href="/dist/styles/themes/default.bundled.css" />

<!-- Recommended: utility classes ("CSS Utilities") -->
<link rel="stylesheet" href="/dist/styles/utilities.bundled.css" />

<!-- Optional: CSS reset ("Native Styles") -->
<link rel="stylesheet" href="/dist/styles/native.bundled.css" />
```

If you choose to use a theme other than the default theme, be sure to add the corresponding class (e.g. `.wa-theme-awesome`) to your `<html>` element so that the class is applied.

### Using Bundled Stylesheets {id=bundled-stylesheets}

Web Awesome's stylesheets pull in shared files with `@import`. A browser only finds those files after it downloads the stylesheet that imports them, so a page loaded without a build tool fetches its styles in several rounds. `webawesome.css` alone turns into 27 requests, nested up to five levels deep.

Every top-level stylesheet, [theme](/docs/themes), and [color palette](/docs/color-palettes) also ships as a `.bundled.css` file with Web Awesome's own imports already inlined, so its styles load in a single request. Themes that use web fonts still load those separately from Bunny Fonts. Bundled files are available in both `dist` and `dist-cdn`, but not in [hosted projects](/workspaces).

```html
<!-- Option 1: use all Web Awesome styles -->
<link rel="stylesheet" href="/dist/styles/webawesome.bundled.css" />

<!-- Option 2: pick and choose styles -->
<link rel="stylesheet" href="/dist/styles/themes/default.bundled.css" />
<link rel="stylesheet" href="/dist/styles/utilities.bundled.css" />
<link rel="stylesheet" href="/dist/styles/native.bundled.css" />

<!-- Optional: a color palette other than the theme's own -->
<link rel="stylesheet" href="/dist/styles/color/palettes/bright.bundled.css" />
```

Each bundled file inlines all the files it imports, so loading several of them repeats shared styles and will result in more bytes as you're duplicating already loaded files. If you want everything, `webawesome.bundled.css` is the smallest way to get it. If you use a bundler like Webpack or Vite, it already inlines imports and the regular files are all you need, and you do not need to use the `.bundled` css files.

:::warning
<strong>Bundled stylesheets are a stopgap and will most likely be removed in Web Awesome 4.</strong><br />
The next major version is expected to fix stylesheet loading at the source. Plan to switch back to the regular file names when you upgrade.
:::

### Setting the Base Path

Some components rely on assets (icons, images, etc.) and Web Awesome needs to know where they're located. For convenience, Web Awesome will try to auto-detect the correct location based on the script you've loaded it from. This assumes assets are colocated with `webawesome.loader.js` and will "just work" for most users.

==If you're using the CDN, you can skip this section.== However, if you're using npm or a downloaded version, you'll need to set the base path. You can do this one of two ways.

```html
<!-- Option 1: the data-webawesome attribute -->
<script src="bundle.js" data-webawesome="/path/to/webawesome/dist"></script>

<!-- Option 2: the setBasePath() method -->
<script type="module">
  import { setBasePath } from '/path/to/webawesome/dist/webawesome.js';
  setBasePath('/path/to/webawesome/dist');
</script>
```

### Getting Asset Paths

Most of the magic behind assets is handled internally by Web Awesome, but if you need to reference the base path for any reason, the same module exports a function called `getBasePath()`. An optional string argument can be passed, allowing you to get the full path to any asset.

```html
<script type="module">
  import { getBasePath, setBasePath } from '/path/to/webawesome/dist/webawesome.js';

  setBasePath('/path/to/assets');

  // ...

  // Get the base path, e.g. /path/to/assets
  const basePath = getBasePath();

  // Get the path to an asset, e.g. /path/to/assets/file.ext
  const assetPath = getBasePath('file.ext');
</script>
```

### Using Font Awesome Pro & Pro+

{{ site.siblings.fontAwesome.name }} users can provide their kit code to unlock Pro and Pro+ icon packs. You can do so by adding the `data-fa-kit-code` attribute to the `<html>` element or the script that loads Web Awesome, or by calling the `setKitCode()` method. The attribute is read once, when the first icon renders, so use `setKitCode()` if the kit code is added to the page later.

```html
<!-- Option 1: the data-fa-kit-code attribute -->
<script src="bundle.js" data-fa-kit-code="abc123"></script>

<!-- Option 2: the setKitCode() method -->
<script type="module">
  import { setKitCode } from '{% cdnUrl 'webawesome.loader.js' %}';
  setKitCode('YOUR_KIT_CODE_HERE');
</script>
```

Now you can use {{ site.siblings.fontAwesome.name }} icons through the [`<wa-icon>`](/docs/components/icon) component!

To use a different family or variant for every icon, add the `data-fa-family` and `data-fa-variant` attributes too. See [Changing the Default Family & Variant](/docs/components/icon#changing-the-default-family-and-variant) for details.

```html
<html data-fa-kit-code="YOUR_KIT_CODE_HERE" data-fa-family="sharp" data-fa-variant="light"></html>
```
