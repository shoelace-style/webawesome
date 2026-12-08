/**
 * Renders docs pages when they are asked for instead of when a file changes. Used by the app's dev server.
 *
 * A change only marks pages stale (`invalidate()`), which costs nothing. `ensure()` renders the pages a request needs,
 * if they are stale, in one Eleventy pass. A pass recomputes data and collections for every template, because Eleventy
 * has no way to skip that, but renders and writes only the requested pages. A layout or include edit therefore costs
 * one page render per page actually viewed, and no dependency graph is consulted.
 *
 * This leans on Eleventy 3.0.0 internals (listed in `checkInternals()`). The version is pinned; a mismatch throws at
 * startup instead of misbehaving.
 */
import Eleventy from '@11ty/eleventy';
import { mkdir, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { CustomLogger } from './docs.js';
import { formatError, getDocsDir, getEleventyConfigPath, getSiteDir } from './utils.js';

const SUPPORTED_VERSION = '3.0.0';
const TEMPLATE_EXTENSIONS = new Set(['.njk', '.md', '.html', '.11ty.js']);
const SCRIPT_EXTENSIONS = new Set(['.js', '.cjs', '.mjs']);

/**
 * @typedef {{ inputPath: string, outputPath: string, url: string, data: { isPro?: boolean } }} PageRecord
 * `inputPath` is relative to the pages directory and `outputPath` to the site directory, as in `_site/paths.json`.
 *
 * @typedef {{ path: string, event: 'add' | 'change' | 'unlink' }} Change
 * `path` is absolute or relative to the working directory.
 */

/**
 * @param {object} options
 * @param {string} options.pagesDir - The Eleventy input directory, the one `paths.json` input paths are relative to.
 * @param {string} [options.pathsFile] - Where to write the page list. Defaults to `<site>/paths.json`.
 * @param {boolean} [options.siteIsCurrent] - Whether the site directory holds a full build of the current sources, so
 *   every page starts fresh. Pass false after a failed build: every page then renders on its first request.
 * @param {(error: unknown) => void} [options.onError] - Called when a pass fails.
 */
export async function createDevDocs(options) {
  const pagesDir = path.resolve(options.pagesDir);
  const siteDir = path.resolve(getSiteDir());
  const pathsFile = options.pathsFile ?? path.join(siteDir, 'paths.json');

  // Read by the base config, the pro config, the app config and the search plugin to skip site-wide work.
  process.env.WEBAWESOME_DOCS_ON_DEMAND = 'true';
  process.env.SKIP_SLOW_STEPS = 'true';

  /** Bumped by every change. A page is fresh when it was rendered at the current generation. */
  let generation = 0;
  /** Absolute input path → generation it was last rendered at. */
  const renderedAt = new Map();
  /** Changes not yet applied to the Eleventy instance; applied at the start of the next pass. */
  let pending = [];
  /** Every Nunjucks environment Eleventy has created. Cached templates keep the environment they were made with. */
  const nunjucksEnvironments = new Set();
  /** Absolute paths of JavaScript data files, so their import cache can be cleared on any data change. */
  const scriptDataFiles = new Set();

  /** @type {PageRecord[]} */
  let records = [];
  /** @type {Map<string, PageRecord>} */
  let index = new Map();
  let lastPathsJson = '';
  let lastError = null;

  /** The pass in progress, read by the `eleventy.contentMap` handler. */
  let currentPass = null;

  if (Eleventy.getVersion() !== SUPPORTED_VERSION) {
    throw new Error(
      `docs-dev supports Eleventy ${SUPPORTED_VERSION} only (found ${Eleventy.getVersion()}). It uses internals that ` +
        'move between releases; check each one in checkInternals() before changing the version.',
    );
  }

  /**
   * The Eleventy instance. Null until one initializes. A pass reuses it (`restart()`), except after an error while
   * loading the config, which can leave it half-initialized: the next pass then starts from a new one.
   */
  let eleventy = null;
  let instanceIsUsable = false;

  const createInstance = () =>
    new Eleventy(getDocsDir(), siteDir, {
      quietMode: true,
      configPath: getEleventyConfigPath(),
      source: 'script',
      runMode: 'watch',
      config(eleventyConfig) {
        eleventyConfig.setUseTemplateCache(false);
        eleventyConfig.on('eleventy.engine.njk', ({ environment }) =>
          nunjucksEnvironments.add(new WeakRef(environment)),
        );
        const collect = files => {
          for (const file of files ?? []) {
            if (SCRIPT_EXTENSIONS.has(path.extname(file))) scriptDataFiles.add(path.resolve(file));
          }
        };
        eleventyConfig.on('eleventy.dataFiles', collect);
        eleventyConfig.on('eleventy.globalDataFiles', collect);
        // Runs once URLs are known and before anything renders: the one point where both the page list is current and
        // render decisions can still change.
        eleventyConfig.on('eleventy.contentMap', () => {
          if (currentPass) selectTargets(currentPass);
        });
      },
    });

  /** Replaces the instance with a new, initialized one. */
  async function startInstance() {
    eleventy = createInstance();
    await eleventy.init();
    eleventy.logger.isChalkEnabled = false;
    eleventy.logger.overrideLogger(new CustomLogger());
    // JavaScript data files are imported through a cache shared by every instance; any of them may have changed.
    eleventy.watchTargets.clearImportCacheFor([...scriptDataFiles]);
  }

  const sentinel = path.join(pagesDir, '.wa-docs-dev-pass');

  /** Builds the page list from the template map and picks what this pass renders. */
  function selectTargets(pass) {
    const map = eleventy.writer.templateMap.getMap();
    const nextRecords = [];
    pass.providers = [];
    for (const entry of map) {
      const pages = entry._pages ?? [];
      if (pages.length === 0) continue;
      const inputPath = path.resolve(entry.inputPath);
      // Templates that write nothing (FAQ entries) exist to be read by other pages through `templateContent`, which
      // throws when its template did not render. They are cheap, so they always render.
      if (pages.every(page => page.outputPath === false)) {
        if (renderedAt.get(inputPath) !== pass.gen) entry.template.resetCaches({ render: true });
        entry.template.setRenderableOverride(undefined);
        pass.providers.push(inputPath);
        continue;
      }
      for (const page of pages) {
        if (page.outputPath === false) continue;
        nextRecords.push({
          inputPath: path.relative(pagesDir, inputPath),
          outputPath: path.relative(siteDir, path.resolve(page.outputPath)),
          url: page.url,
          data: page.data?.isPro === undefined ? {} : { isPro: page.data.isPro },
        });
      }
    }
    records = nextRecords;
    index = buildIndex(records);

    const templates = eleventy.writer._templatePathCache;
    pass.targets = [];
    for (const key of pass.keys) {
      const record = findRecord(index, key);
      if (!record) continue;
      const inputPath = path.join(pagesDir, record.inputPath);
      if (renderedAt.get(inputPath) === pass.gen || pass.targets.includes(inputPath)) continue;
      const template = findTemplate(templates, inputPath);
      if (!template) continue;
      template.resetCaches({ render: true });
      template.setRenderableOverride(undefined);
      template.setDryRunViaIncremental(false);
      pass.targets.push(inputPath);
    }
  }

  /** Applies queued changes to the instance. Must run between passes, never during one. */
  async function applyChanges(changes) {
    if (changes.length === 0) return;
    const changedPaths = changes.map(change => path.resolve(change.path));

    // The base config reloads package and component data on these (see its `eleventy.beforeWatch` handler).
    await eleventy.config.events.emit('beforeWatch', changedPaths);
    await eleventy.config.events.emit('eleventy.beforeWatch', changedPaths);

    // JavaScript data files are imported once and cached; any of them may read a changed file.
    const scripts = changedPaths.filter(file => SCRIPT_EXTENSIONS.has(path.extname(file)));
    eleventy.watchTargets.clearImportCacheFor([...scripts, ...scriptDataFiles]);

    // Layouts and includes are compiled and cached per environment.
    for (const ref of nunjucksEnvironments) {
      const environment = ref.deref();
      if (environment) environment.invalidateCache();
      else nunjucksEnvironments.delete(ref);
    }

    // A cached template keeps its file content and front matter. Drop the changed ones so they are read again.
    const templates = eleventy.writer._templatePathCache;
    for (const file of changedPaths) {
      for (const key of templates.keys()) {
        if (path.resolve(key) === file) templates.delete(key);
      }
      renderedAt.delete(file);
    }

    // Added or removed files: Eleventy caches its globs and which paths exist, and never updates either outside its
    // own watcher.
    if (changes.some(change => change.event !== 'change')) {
      eleventy.fileSystemSearch.inputs = {};
      eleventy.fileSystemSearch.outputs = {};
      eleventy.fileSystemSearch.promises = {};
      delete eleventy.eleventyConfig._existsCache;
    }
  }

  async function runPass(keys) {
    const changes = pending;
    pending = [];
    const pass = { keys, gen: generation, targets: [], providers: [] };

    const started = performance.now();
    // Everything that can throw stays inside the try: a config, data file or template error must leave the hub
    // running, so the next change (the fix) gets a pass of its own.
    let loading = true;
    try {
      if (instanceIsUsable) {
        await applyChanges(changes);
        await eleventy.restart();
        await eleventy.init();
      } else {
        // The first pass, or the first after the config failed to load. A new instance reads everything afresh, so
        // the queued changes need no applying.
        await startInstance();
      }
      instanceIsUsable = true;
      loading = false;
      // Data is cached per template and computed data is written onto it, so every template recomputes each pass.
      for (const template of eleventy.writer._templatePathCache.values()) {
        template.resetCaches({ data: true });
      }
      // Disables rendering for every template; selectTargets() turns the wanted ones back on. The incremental file is
      // a path that matches nothing, which selects the incremental code path and keeps passthrough copy from running.
      eleventy.setIgnoreInitial(true);
      eleventy.setIncrementalFile(sentinel);

      currentPass = pass;
      await eleventy.write();
      for (const inputPath of [...pass.targets, ...pass.providers]) renderedAt.set(inputPath, pass.gen);
      // Template members can only be checked once a pass has loaded templates.
      if (!internalsChecked) {
        checkInternals(eleventy);
        internalsChecked = true;
      }
      lastError = null;
    } catch (error) {
      lastError = error;
      if (loading) {
        instanceIsUsable = false;
      } else {
        // A failed pass may have left half-made state on the cached templates; start the next one clean.
        for (const template of eleventy.writer._templatePathCache.values()) {
          template.resetCaches({ data: true, render: true });
        }
      }
      console.error(formatError(error));
      options.onError?.(error);
    } finally {
      currentPass = null;
      eleventy?.logger.logger.reset?.();
    }

    const json = JSON.stringify(records, null, 2);
    if (json !== lastPathsJson) {
      // A failed full build deletes the site directory first.
      await mkdir(path.dirname(pathsFile), { recursive: true });
      await writeFile(pathsFile, json);
      lastPathsJson = json;
    }

    return { ms: Math.round(performance.now() - started), rendered: pass.targets.length };
  }

  let internalsChecked = false;

  // One pass at a time; requests that arrive during a pass share the next one.
  let running = Promise.resolve();
  let queued = null;

  function schedule(keys) {
    if (!queued) {
      const batch = { keys: new Set() };
      batch.promise = running.then(async () => {
        queued = null;
        return runPass([...batch.keys]);
      });
      running = batch.promise.catch(() => {});
      queued = batch;
    }
    for (const key of keys) queued.keys.add(key);
    return queued.promise;
  }

  function isFresh(record) {
    return record && renderedAt.get(path.join(pagesDir, record.inputPath)) === generation;
  }

  // The first pass builds the page list and checks the internals. It renders nothing. After a good build `_site` holds
  // every page, which counts as generation 0. If this pass fails (an error in the sources), there is no page list
  // yet; it is built by the first pass that succeeds, and every page then renders on request.
  await schedule([]);
  if (options.siteIsCurrent !== false && !lastError) {
    for (const record of records) renderedAt.set(path.join(pagesDir, record.inputPath), 0);
  }

  return {
    get generation() {
      return generation;
    },

    get records() {
      return records;
    },

    get lastError() {
      return lastError;
    },

    /** Records changes. Nothing renders until a page is asked for. */
    invalidate(changes) {
      if (changes.length === 0) return;
      pending.push(...changes);
      generation++;
    },

    /**
     * Makes sure the pages for these keys are rendered at the current generation. A key is a URL or an input path, in
     * any form `EleventyPathFinder.findPath()` accepts. Resolves to the record for each key, or null when no page
     * matches.
     *
     * `error` is the formatted error of the failed pass when it left any requested page unrendered: its output on disk
     * is stale, or missing. A page that is already fresh is served normally even while another page is broken. A
     * stale page retries its pass on each request, so the error clears as soon as the sources are fixed.
     *
     * @param {string[]} keys
     * @returns {Promise<{ records: Array<PageRecord | null>, error: string | null, pass: { ms: number, rendered: number } | null }>}
     */
    async ensure(keys) {
      let pass = null;
      const resolved = () => keys.map(key => findRecord(index, key) ?? null);
      const current = resolved();
      const needsPass = record => (record ? !isFresh(record) : pending.length > 0 || lastError !== null);
      if (pending.length > 0 || current.some(needsPass)) {
        pass = await schedule(keys);
      }
      const records = resolved();
      const unrendered = records.some(record => !record || !isFresh(record));
      return { records, error: lastError && unrendered ? formatError(lastError) : null, pass };
    },
  };
}

/** Throws if an Eleventy internal this module relies on is missing. */
function checkInternals(eleventy) {
  const writer = eleventy.writer;
  const anyTemplate = writer?._templatePathCache?.values().next().value;
  const checks = {
    'writer._templatePathCache': writer?._templatePathCache instanceof Map,
    'writer.templateMap.getMap': typeof writer?.templateMap?.getMap === 'function',
    'Template#resetCaches': typeof anyTemplate?.resetCaches === 'function',
    'Template#setRenderableOverride': typeof anyTemplate?.setRenderableOverride === 'function',
    'Template#setDryRunViaIncremental': typeof anyTemplate?.setDryRunViaIncremental === 'function',
    'watchTargets.clearImportCacheFor': typeof eleventy.watchTargets?.clearImportCacheFor === 'function',
    'fileSystemSearch.outputs': typeof eleventy.fileSystemSearch?.outputs === 'object',
    'eleventyConfig.existsCache': Boolean(eleventy.eleventyConfig?.existsCache),
  };
  const missing = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(`docs-dev: Eleventy internals not found: ${missing.join(', ')}`);
  }
}

function findTemplate(templates, inputPath) {
  for (const [key, template] of templates) {
    if (path.resolve(key) === inputPath) return template;
  }
  return null;
}

function buildIndex(records) {
  const index = new Map();
  for (const record of records) {
    index.set(record.url, record);
    index.set(record.inputPath, record);
  }
  return index;
}

/** The lookup order of the app's `EleventyPathFinder.findPath()`. */
function findRecord(index, key) {
  let record = index.get(key) ?? index.get('/' + key) ?? index.get(key.replace(/^\//, ''));
  if (record) return record;
  const base = key.replace(/\/$/, '');
  for (const extension of ['.njk', '.md', '.html', '/index.html', '/']) {
    record = index.get(base + extension);
    if (record) return record;
  }
  return null;
}
