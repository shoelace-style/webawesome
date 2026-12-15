import { HtmlBasePlugin } from '@11ty/eleventy';
import litPlugin from '@lit-labs/eleventy-plugin-lit';
import { readFile } from 'fs/promises';
import { nanoid } from 'nanoid';
import { parse as HTMLParse } from 'node-html-parser';
import * as fs from 'node:fs';
import * as path from 'node:path';
import process from 'process';
import { generateAgentSkill } from '../agent-skill.js';
import { bundleAssetStylesheets } from '../asset-stylesheets.js';
import { generateDesignSkill } from '../design-skill.js';
import { getImportGraphPath } from '../import-graph.js';
import { getCdnDir, getCorePackageDir, getDistDir, getSiteDir } from '../utils.js';
import { replaceTextPlugin } from './plugins/replace-text.js';
import { searchPlugin } from './plugins/search.js';
import { anchorHeadingsTransformer, createId } from './transformers/anchor-headings.js';
import { changelogListIconsTransformer } from './transformers/changelog-list-icons.js';
import { codeExamplesTransformer } from './transformers/code-examples.js';
import { copyCodeTransformer } from './transformers/copy-code.js';
import { currentLinkTransformer } from './transformers/current-link.js';
import { dynamicSnippetsTransformer } from './transformers/dynamic-snippets.js';
import { highlightCodeTransformer } from './transformers/highlight-code.js';
import { linkifyComponentsTransformer } from './transformers/linkify-components.js';
import { modulePreloadsTransformer } from './transformers/module-preloads.js';
import { outlineTransformer } from './transformers/outline.js';
import { getComponents } from './utils/manifest.js';
import { markdown } from './utils/markdown.js';
import { SimulateWebAwesomeApp } from './utils/simulate-webawesome-app.js';
const isDev = process.argv.includes('--develop');

const passThroughExtensions = ['js', 'css', 'png', 'svg', 'jpg', 'mp4'];

// Templates get the core package's data, in Pro and app builds too.
async function getPackageData() {
  return JSON.parse(await readFile(path.join(getCorePackageDir(), 'package.json'), 'utf-8'));
}

export default async function (eleventyConfig) {
  const docsDir = path.join(process.env.BASE_DIR || '.', 'docs');
  let packageData = await getPackageData();
  let allComponents = getComponents();

  const distDir = process.env.UNBUNDLED_DIST_DIRECTORY || getDistDir();
  const customElementsManifest = path.join(distDir, 'custom-elements.json');
  const stylesheets = path.join(distDir, 'styles');

  eleventyConfig.addWatchTarget(customElementsManifest);
  eleventyConfig.setWatchThrottleWaitTime(10); // in milliseconds

  eleventyConfig.on('eleventy.beforeWatch', async function (changedFiles) {
    let updatePackageData = false;
    let updateComponentData = false;
    changedFiles.forEach(file => {
      if (file.includes('package.json')) {
        updatePackageData = true;
      }

      if (file.includes('custom-elements.json')) {
        updateComponentData = true;
      }
    });

    if (updatePackageData) {
      packageData = await getPackageData();
    }

    if (updateComponentData) {
      allComponents = getComponents();
    }
  });

  /**
   * If you plan to add or remove any of these extensions, make sure to let either Konnor or Cory know as these
   * passthrough extensions will also need to be updated in the Web Awesome App.
   */
  const passThrough = [
    path.join(docsDir, 'assets'),
    path.join(docsDir, 'assets-pro'),
    ...passThroughExtensions.map(ext => path.join(docsDir, '**/*.' + ext)),
  ];

  /**
   * This is the guard we use for now to make sure our final built files don't need a 2nd pass by the server. This keeps
   * us able to still deploy the bare HTML files on Vercel until the app is ready.
   */
  const serverBuild = process.env.WEBAWESOME_SERVER === 'true';

  //
  // Set all global template data here
  //
  eleventyConfig.addGlobalData('isDev', isDev || process.env.NODE_ENV === 'development');
  eleventyConfig.addGlobalData('package', packageData);
  eleventyConfig.addGlobalData('layout', 'page.njk');
  eleventyConfig.addGlobalData('server', {
    head: '',
    loginOrAvatar: '',
    flashes: '',
  });

  // Site metadata for social sharing (Open Graph, canonical URLs, etc.)
  const siteMetadata = {
    url: 'https://webawesome.com',
    name: 'Web Awesome',
    description: 'Build better with Web Awesome, the open source library of web components from Font Awesome.',
    image: 'https://webawesome.com/assets/images/open-graph/default.png',
    imageWidth: 2400,
    imageHeight: 1260,
  };

  // Title composition/stripping config - single source of truth
  const SITE_NAME = siteMetadata.name;
  const SITE_TITLE_SEPARATORS = ['|'];

  // Helper to escape user-provided strings for safe use inside RegExp sources
  const escapeRegExp = string => (string + '').replace(/[.*+?^${}()|[\\]\\]/g, '\\$&');

  // Precompute a reusable regex to strip a trailing site name suffix from titles, e.g. " | Web Awesome"
  // Supports configured separators and flexible whitespace. This keeps search titles clean and improves Lunr scoring
  const siteNameEscapedForRegex = escapeRegExp(SITE_NAME);
  const separatorsEscaped = SITE_TITLE_SEPARATORS.map(s => escapeRegExp(s)).join('');
  const siteTitleSuffixPattern = new RegExp(`\\s*[${separatorsEscaped}]\\s*${siteNameEscapedForRegex}$`);

  // Helper to remove the site suffix from a page title. Keep this in sync with how page titles
  // are composed (see eleventyComputed.pageTitle) so search indexing stays consistent
  const stripSiteTitleSuffix = title => (title || '').replace(siteTitleSuffixPattern, '');

  // Helper to compose a full page title with site suffix when appropriate
  // Uses the same separator set as the stripping logic for consistency
  const composePageTitle = baseTitle => {
    const title = baseTitle || SITE_NAME;
    const preferredSeparator = SITE_TITLE_SEPARATORS[0] || '|';
    return title !== SITE_NAME ? `${title} ${preferredSeparator} ${SITE_NAME}` : title;
  };

  eleventyConfig.addGlobalData('siteMetadata', siteMetadata);

  // Template filters - {{ content | filter }}
  eleventyConfig.addFilter('inlineMarkdown', content => markdown.renderInline(content || ''));
  eleventyConfig.addFilter('markdown', content => markdown.render(content || ''));
  eleventyConfig.addFilter('stripExtension', string => path.parse(string + '').name);
  eleventyConfig.addFilter('stripPrefix', content => content.replace(/^wa-/, ''));
  eleventyConfig.addFilter('uniqueId', (_value, length = 8) => nanoid(length));
  // Generates the same heading anchor id used by anchorHeadingsTransformer, so links can target headings reliably
  eleventyConfig.addFilter('headingId', content => createId(String(content ?? '')));
  // A silently dropped slug is the worst failure here: the page still builds, just missing the
  // answer someone deliberately listed. Fail the build and name the slug instead.
  eleventyConfig.addFilter('faqBySlugs', (entries, slugs, strict = true) =>
    slugs
      .map(slug => {
        const entry = entries.find(entry => entry.page.fileSlug === slug);
        if (!entry && !strict) return null;
        if (!entry) {
          throw new Error(
            `No FAQ entry with slug "${slug}" — check docs/_faqs/*/${slug}.md exists and carries tag "faq".`,
          );
        }
        return entry;
      })
      .filter(Boolean),
  );

  // Adds a input path relative to the 11ty input path. Essentially filePathStem + extension
  eleventyConfig.addFilter('relativeInputPath', page => {
    return eleventyConfig.directories.getInputPathRelativeToInputDirectory(page.inputPath);
  });

  eleventyConfig.addGlobalData('eleventyComputed', {
    // Page title with smart + default site name formatting
    pageTitle: data => composePageTitle(data.title),
    // Share titles leave out the site name: og:site_name and the card image already show it
    ogTitle: data => data.ogTitle || data.title || SITE_NAME,
    ogDescription: data => data.ogDescription || data.description,
    ogImage: data => data.ogImage || siteMetadata.image,
    // Only emit dimensions when we know them: use the default if the page is using the
    // default image, the explicit override if provided, otherwise null (suppresses emission).
    // data.ogImage technically is always defined above. So instead of checking if data.ogImage == null, do an explicit check for if its equal to siteMetadata.image
    ogImageWidth: data => data.ogImageWidth || (data.ogImage === siteMetadata.image ? siteMetadata.imageWidth : null),
    ogImageHeight: data =>
      data.ogImageHeight || (data.ogImage === siteMetadata.image ? siteMetadata.imageHeight : null),
    ogUrl: data => {
      // Strip template extensions: downstream consumers (e.g. webawesome-app) set
      // `permalink: /foo.njk` for two-pass SSR, so page.url carries an `.njk` resolution
      // artifact rather than the clean public URL — never what og:url or canonical should point at.
      // Also always emit an absolute URL — front-matter overrides like `ogUrl: /signup` should
      // resolve against siteMetadata.url so canonical/og:url consumers don't see relative hrefs.
      const raw = (data.ogUrl || data.page?.url || '').replace(/\.njk$/, '');
      if (!raw) return siteMetadata.url;
      if (/^https?:\/\//.test(raw)) return raw;
      return `${siteMetadata.url}${raw.startsWith('/') ? '' : '/'}${raw}`;
    },
    ogType: data => data.ogType || 'website',
  });

  // Trims whitespace and pipes from the start and end of a string. Useful for CEM types, which can be pipe-delimited.
  // With Prettier 3, this means a leading pipe will exist be present when the line wraps.
  eleventyConfig.addFilter('trimPipes', content => {
    return typeof content === 'string' ? content.replace(/^(\s|\|)/g, '').replace(/(\s|\|)$/g, '') : content;
  });

  // Sitemap collection: public, indexable URLs only.
  // Filters out noindex pages, opted-out pages, and app-only paths (admin, workspaces,
  // logged-in account pages, etc.). The template uses the htmlBaseUrl filter to absolutize.
  const SITEMAP_EXCLUDE_PATTERNS = [
    /^\/admin(\/|$)/,
    /^\/workspaces(\/|$)/,
    /^\/projects(\/|$)/,
    /^\/purchase(\/|$)/,
    /^\/invitations(\/|$)/,
    /^\/patterns(\/|$)/,
    /^\/dev-emails/,
    /\.html$/i,
  ];
  // Per the SEO audit: of the public auth-gateway pages, only /signup belongs in the sitemap.
  // /login, /claim, /account/reset-password, /account/update-password are returning-user or
  // token-driven flows that don't need search indexing.
  // Match on source file path so this holds even when ogUrl rewrites the public URL away
  // from /account/* (e.g. signup.njk → /signup, login.njk → /login).
  const isAccountSourceFile = inputPath => /[/\\]account[/\\]/.test(String(inputPath || ''));
  const SITEMAP_ACCOUNT_FILE_ALLOW = new Set(['signup.njk']);
  eleventyConfig.addCollection('sitemap', collection => {
    return collection
      .getAllSorted()
      .map(item => {
        // Strip .njk for pages that set `permalink: /foo.njk` — those pages emit
        // page.url as the raw template path. Pages without a permalink override use
        // 11ty's computed url like /foo/ and won't contain .njk in the first place.
        const raw = String(item.data.ogUrl || item.url || '').replace(/\.njk$/, '');
        const urlPath = raw.replace(/^https?:\/\/[^/]+/, '');
        return { item, urlPath };
      })
      .filter(({ item, urlPath }) => {
        if (!urlPath) return false;
        if (item.data.noindex) return false;
        if (item.data.eleventyExcludeFromCollections) return false;
        if (SITEMAP_EXCLUDE_PATTERNS.some(re => re.test(urlPath))) return false;
        if (isAccountSourceFile(item.inputPath)) {
          const basename = String(item.inputPath || '')
            .split(/[/\\]/)
            .pop();
          return SITEMAP_ACCOUNT_FILE_ALLOW.has(basename);
        }
        return true;
      })
      .map(({ item, urlPath }) => ({
        path: urlPath,
        lastmod: item.date ? item.date.toISOString().split('T')[0] : null,
      }));
  });

  /**
   * @example
    {% set foo = {foo: "bar"} %}
    {% set bar = {bar: "baz"} %}
    {% set merged = foo | merge(bar) %}
    {{ merged | dump }}
   */
  eleventyConfig.addFilter('merge', function (obj1, obj2) {
    return Object.assign({}, obj1, obj2);
  });

  // Custom filter to sort with a priority item first, e.g.
  // {{ collection | sortWithFirst('fileSlug', 'default') }} => the item with the fileSlug of 'default' will be first
  eleventyConfig.addFilter('sortWithFirst', function (collection, property, firstValue) {
    const items = [...collection]; // Create a copy to avoid mutating original
    return items.sort((a, b) => {
      const aValue = property ? a[property] : a;
      const bValue = property ? b[property] : b;
      if (aValue === firstValue) return -1;
      if (bValue === firstValue) return 1;
      return 0;
    });
  });

  //
  // Add the componentPages collection
  //
  eleventyConfig.addCollection('componentPages', function (collectionApi) {
    const componentPages = collectionApi.getFilteredByGlob(
      path.join(eleventyConfig.directories.input, 'docs/components/**/*.md'),
    );

    return componentPages.map(page => {
      const componentName = path.basename(page.inputPath, '.md');
      const tagName = `wa-${componentName}`;
      const component = allComponents.find(c => c.tagName === tagName);

      // Add component to the page's data
      if (component) {
        page.data.component = component;
      }

      return page;
    });
  });

  eleventyConfig.addCollection('faq', collection => {
    const entries = collection.getFilteredByTag('faq');
    if (entries.length === 0) {
      throw new Error(
        'The "faq" collection is empty. Every page that consumes it would render as blank chrome, so the build stops here — check that docs/_faqs/_faqs.11tydata.js is in place and still tags entries "faq".',
      );
    }

    // /support builds its section ids straight from the topic slugs (see support.njk), and its
    // page chrome owns the rest — an entry slug matching either would silently collide with
    // that id and break deep links into it. Topics come from the data file so the two can't
    // drift; the second list is the chrome ids, which live only in the template.
    const topicSlugs = JSON.parse(
      fs.readFileSync(path.join(eleventyConfig.directories.input, '_data/faqTopics.json'), 'utf-8'),
    ).map(topic => topic.slug);
    const reservedIds = [...topicSlugs, 'get-help', 'github', 'discord', 'email'];
    const seen = new Map(reservedIds.map(id => [id, 'reserved page id on /support']));
    for (const entry of entries) {
      const slug = entry.page.fileSlug;
      // Only cross-directory collisions land here. The bundle merge copies free, then pro, then
      // app over one another, so two entries at the identical path are last-copy-wins and only
      // one of them ever reaches this loop.
      if (seen.has(slug)) {
        throw new Error(`Duplicate FAQ slug "${slug}": ${seen.get(slug)} and ${entry.inputPath}`);
      }
      // An entry with no question renders an accordion item with an empty label — a control
      // nobody can name, read out, or click on purpose.
      if (!entry.data.question) {
        throw new Error(`FAQ entry ${entry.inputPath} is missing required front matter: question`);
      }
      seen.set(slug, entry.inputPath);
    }
    return entries.sort(
      (a, b) => (a.data.order ?? 999) - (b.data.order ?? 999) || a.page.fileSlug.localeCompare(b.page.fileSlug),
    );
  });

  // Shortcodes - {% shortCode arg1, arg2 %}
  eleventyConfig.addShortcode('cdnUrl', location => {
    // We use WA (free) via the public CDN for CodePen examples
    return `https://ka-f.webawesome.com/webawesome@${packageData.version}/` + (location || '').replace(/^\//, '');
  });

  // Turns `{% server "foo" %} into `{{ server.foo | safe }}` when the WEBAWESOME_SERVER variable is set to "true"
  eleventyConfig.addShortcode('server', function (property) {
    if (serverBuild) {
      return `{{ server.${property} | safe }}`;
    }

    return '';
  });

  // Paired shortcodes - {% shortCode %}content{% endShortCode %}
  eleventyConfig.addPairedShortcode('markdown', content => markdown.render(content || ''));

  // Helpers
  eleventyConfig.addNunjucksGlobal('getComponent', tagName => {
    const component = allComponents.find(c => c.tagName === tagName);
    if (!component) {
      throw new Error(
        `Unable to find "<${tagName}>". Make sure the file name is the same as the tag name (without prefix).`,
      );
    }
    return component;
  });

  // Use our own markdown instance
  eleventyConfig.setLibrary('md', markdown);

  // for files with `unpublished: true`, it will make sure they do not make it into the final build at all, but will be usable in development.
  eleventyConfig.addPreprocessor('unpublished', '*', (data, content) => {
    if (data.unpublished && process.env.ELEVENTY_RUN_MODE === 'build') {
      return false;
    }

    return content;
  });

  // Add anchors to headings
  eleventyConfig.addTransform('doc-transforms', function (content) {
    // Several of these transformers key off `this.page.url`, which Eleventy sets to `false` for
    // pages that don't emit output (e.g. `permalink: false`, like the FAQ collection entries).
    // Skip transforming content nothing will ever write to disk.
    if (this.page.outputPath === false) {
      return content;
    }

    let doc = HTMLParse(content, { blockTextElements: { code: true }, comment: true });

    const transformers = [
      anchorHeadingsTransformer({ container: '#content' }),
      outlineTransformer({
        container: '#content',
        target: '#outline-standard',
        selector: 'h2, h3',
        ifEmpty: doc => {
          doc.querySelector('#outline')?.remove();
        },
      }),
      outlineTransformer({
        container: '#content',
        target: '#outline-expandable wa-details',
        selector: 'h2, h3',
        listClass: 'wa-grid wa-gap-xs wa-list-plain',
        linkIcon: 'hashtag',
      }),
      // Add current link classes
      currentLinkTransformer(),
      codeExamplesTransformer(),
      highlightCodeTransformer(),
      dynamicSnippetsTransformer(),
      copyCodeTransformer(),
      changelogListIconsTransformer(),
      linkifyComponentsTransformer(allComponents.map(c => c.tagName).filter(Boolean)),
      // Last, so it sees the components the other transformers add. The app builds its docs against a copy of the CDN
      // build, so it says where the original's graph is.
      modulePreloadsTransformer({
        importGraphPath: process.env.IMPORT_GRAPH_PATH || getImportGraphPath(getCdnDir()),
        entries: eleventyConfig.modulePreloadEntries,
      }),
    ];

    for (const transformer of transformers) {
      transformer.call(this, doc);
    }

    return doc.toString();
  });

  eleventyConfig.addPlugin(
    replaceTextPlugin([
      {
        replace: /\[version\]/gs,
        replaceWith: packageData.version,
      },
      // Replace [pr:1234] with an outlined badge link to the pull request on GitHub
      {
        replace: /\[pr:([0-9]+)\]/gs,
        replaceWith:
          '<a class="ref-link ref-pr" href="https://github.com/shoelace-style/webawesome/pull/$1" target="_blank"><wa-badge variant="neutral" appearance="outlined"><wa-icon slot="start" name="code-pull-request" aria-hidden="true"></wa-icon>#$1</wa-badge></a>',
      },
      // Replace [issue:1234] with an outlined badge link to the issue on GitHub
      {
        replace: /\[issue:([0-9]+)\]/gs,
        replaceWith:
          '<a class="ref-link ref-issue" href="https://github.com/shoelace-style/webawesome/issues/$1" target="_blank"><wa-badge variant="neutral" appearance="outlined"><wa-icon slot="start" name="circle-dot" aria-hidden="true"></wa-icon>#$1</wa-badge></a>',
      },
      // Replace [discuss:1234] with an outlined badge link to the discussion on GitHub
      {
        replace: /\[discuss:([0-9]+)\]/gs,
        replaceWith:
          '<a class="ref-link ref-discuss" href="https://github.com/shoelace-style/webawesome/discussions/$1" target="_blank"><wa-badge variant="neutral" appearance="outlined"><wa-icon slot="start" name="comments" aria-hidden="true"></wa-icon>#$1</wa-badge></a>',
      },
    ]),
  );

  // Provides the htmlBaseUrl filter used by sitemap.xml.njk to absolutize URLs.
  // Bundled with Eleventy 2.0+, no install required. Also future-proofs against
  // a future deployment under a path prefix.
  eleventyConfig.addPlugin(HtmlBasePlugin);

  // Build the search index
  eleventyConfig.addPlugin(
    searchPlugin({
      filename: '',
      selectorsToIgnore: ['code.example'],
      // Use <title> but strip a trailing site name suffix for cleaner search results
      getTitle: doc => {
        const raw = doc.querySelector('title')?.textContent ?? '';
        return stripSiteTitleSuffix(raw);
      },
      getContent: doc => doc.querySelector('#content')?.textContent ?? '',
    }),
  );

  // The app's dev server renders single pages on request (docs-dev.js) and does site-wide work like this at startup
  // instead of after every pass.
  const isOnDemand = process.env.WEBAWESOME_DOCS_ON_DEMAND === 'true';

  eleventyConfig.on('eleventy.after', async () => {
    // SKIP_AGENT_SKILLS: the app's dev server generates the skills in the background once it is up, and keeps them
    // current (src/dev/agent-docs.ts in the app), so its startup build does not wait on them.
    if (process.env.SKIP_SLOW_STEPS === 'true' || process.env.SKIP_AGENT_SKILLS === 'true' || isOnDemand) {
      return;
    }

    const siteDir = getSiteDir();
    await generateAgentSkill({
      siteDir,
    });
    await generateDesignSkill();
  });

  // This needs to happen in "eleventy.after" otherwise incremental builds never update.
  eleventyConfig.on('eleventy.after', async function () {
    // The app's dev server mirrors each changed asset into the site directory itself, and bundles the stylesheets.
    if (isOnDemand) {
      return;
    }

    const baseDir = process.env.BASE_DIR || 'docs';
    let assetsDir = path.join(baseDir, 'assets');
    const siteAssetsDir = path.join(eleventyConfig.directories.output, 'assets');
    fs.cpSync(assetsDir, siteAssetsDir, { recursive: true });
    await bundleAssetStylesheets({ assetDirs: [siteAssetsDir], cdnDir: getCdnDir(), outDir: siteAssetsDir });

    // Passthrough copy for manifest.json (PWA manifest file)
    fs.cpSync(path.join(baseDir, 'manifest.json'), path.join(eleventyConfig.directories.output, 'manifest.json'));
  });

  for (let glob of passThrough) {
    eleventyConfig.addPassthroughCopy(glob);
  }

  // // SSR plugin
  // if (!isDev) {
  //   //
  //   // Problematic components in SSR land:
  //   //  - animation (breaks on navigation + ssr with Turbo)
  //   //  - mutation-observer (why SSR this?)
  //   //  - resize-observer (why SSR this?)
  //   //  - tooltip (why SSR this?)
  //   //

  // We only want to run SSR if we're not running the app shell around 11ty. If we run the SSR plugin here with the app shell also doing SSR, it breaks.
  if (!isDev && !serverBuild && process.env.SSR === 'true') {
    // @ts-expect-error Run connectedCallback in SSR to make it compatible with lit context.

    const omittedModules = [];
    const componentList = [];
    allComponents.forEach(c => {
      if (!c.tagName) {
        return;
      }
      componentList.push(c);
    });
    const componentModules = componentList
      .filter(component => !omittedModules.includes(component.tagName.split(/wa-/)[1]))
      .map(component => {
        const name = component.tagName.split(/wa-/)[1];
        const componentDirectory = process.env.UNBUNDLED_DIST_DIRECTORY || path.join('.', 'dist');
        return path.join(componentDirectory, 'components', name, `${name}.js`);
      });

    eleventyConfig.addPlugin(litPlugin, {
      mode: 'worker',
      componentModules,
    });
  }

  // For a server build, we expect a server to run the second transform.
  // For dev builds, we run the second transform in a middleware.
  if (!isDev && !serverBuild) {
    const ssr = process.env.SSR === 'true';

    if (ssr) {
      globalThis.litSsrCallConnectedCallback = true;
    }

    eleventyConfig.addTransform('simulate-webawesome-app', function (content) {
      // Only run the transform on files nunjucks would transform.
      if (!this.page.inputPath.match(/.(md|html|njk)$/)) {
        return content;
      }

      /** This largely mimics what an app would do and just stubs out what we don't care about. */
      return SimulateWebAwesomeApp(content, { isDev: isDev, ssr });
    });
  }
}

export const config = {
  markdownTemplateEngine: 'njk',
  dir: {
    input: 'docs',
    includes: '_includes',
    layouts: '_layouts',
  },
  templateFormats: ['njk', 'md'],
};
