/**
 * Renders docs pages when they are asked for instead of when a file changes. Used by the app's dev server.
 *
 * A change only marks pages stale (`invalidate()`), which costs nothing. `ensure()` renders the pages a request needs,
 * if they are stale, in one Eleventy pass, on a new Eleventy instance so no cache outlives a change. A pass recomputes data and collections for every template, because Eleventy
 * has no way to skip that, but renders and writes only the requested pages. A layout or include edit therefore costs
 * one page render per page actually viewed, and no dependency graph is consulted.
 *
 * This leans on Eleventy 3.0.0 internals. The version is pinned, and `checkEleventyInternals()` checks each internal at
 * startup, before any page renders. What can only be checked by running (an event firing, entries carrying `_pages`)
 * is checked on every pass. Either failure throws `EleventyInternalsError`, which the caller treats as fatal: it is
 * not a source error, and no save fixes it.
 */
import Eleventy from '@11ty/eleventy';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CustomLogger } from './docs.js';
import { formatError, getDocsDir, getEleventyConfigPath, getSiteDir } from './utils.js';

const SUPPORTED_VERSION = '3.0.0';
const SCRIPT_EXTENSIONS = new Set(['.js', '.cjs', '.mjs']);

/** This Eleventy lacks an internal that on-demand rendering needs. Not recoverable by editing a page. */
export class EleventyInternalsError extends Error {
  constructor(details) {
    super(
      `docs-dev cannot render pages on demand with Eleventy ${Eleventy.getVersion()}: ${details}. ` +
        `It supports ${SUPPORTED_VERSION}; reinstall that version, or port docs-dev.js to this one.`,
    );
    this.name = 'EleventyInternalsError';
  }
}

/**
 * @typedef {{ inputPath: string, outputPath: string, url: string, data: { isPro?: boolean } }} PageRecord
 * `inputPath` is relative to the pages directory and `outputPath` to the site directory, as in `_site/paths.json`.
 *
 * @typedef {{ path: string, event: 'add' | 'change' | 'unlink', source?: string }} Change
 * `path` is absolute or relative to the working directory. `source` is the file that was edited, when `path` is a copy
 * of it; errors name it.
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
  /** Changes since the last pass started. */
  let pending = [];
  /** Absolute paths of changed JavaScript files whose import cache has not been cleared yet. */
  const changedScripts = new Set();
  /** Absolute paths of JavaScript data files, so their import cache can be cleared on any data change. */
  const scriptDataFiles = new Set();

  /** @type {PageRecord[]} */
  let records = [];
  /** @type {Map<string, PageRecord>} */
  let index = new Map();
  let lastPathsJson = '';
  let lastError = null;
  /** `lastError` as shown to the developer, with the files changed since the last good pass. */
  let lastErrorText = null;
  /** Files changed since the last pass that succeeded, as they are named in errors. */
  const changedSinceGood = new Set();

  /** The pass in progress, read by the `eleventy.contentMap` handler. */
  let currentPass = null;

  if (Eleventy.getVersion() !== SUPPORTED_VERSION) {
    throw new EleventyInternalsError('the version is not the supported one');
  }
  await checkEleventyInternals();

  /**
   * The Eleventy instance of the pass in progress. Every pass starts from a new one, so no file content, front matter,
   * compiled template, glob or file-exists answer carries over from an earlier pass, and none of those caches has to be
   * cleared by hand. Only the import cache for JavaScript files is shared between instances; see `startInstance()`.
   */
  let eleventy = null;

  const createInstance = () =>
    new Eleventy(getDocsDir(), siteDir, {
      quietMode: true,
      configPath: getEleventyConfigPath(),
      source: 'script',
      runMode: 'watch',
      config(eleventyConfig) {
        eleventyConfig.setUseTemplateCache(false);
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
    // JavaScript files are imported through a cache shared by every instance, so a new instance would still see the
    // old module. Data files may read any changed file, so all of them reload.
    eleventy.watchTargets.clearImportCacheFor([...changedScripts, ...scriptDataFiles]);
    changedScripts.clear();
  }

  const sentinel = path.join(pagesDir, '.wa-docs-dev-pass');

  /** Builds the page list from the template map and picks what this pass renders. */
  function selectTargets(pass) {
    pass.selected = true;
    const map = eleventy.writer.templateMap.getMap();
    // Each entry's pages are an internal field. Without it every page would silently vanish from the page list.
    if (map.length > 0 && !map.some(entry => Array.isArray(entry._pages))) {
      pass.internalsError = new EleventyInternalsError('template map entries have no `_pages`');
      return;
    }
    const nextRecords = [];
    const templates = new Map();
    pass.providers = [];
    for (const entry of map) {
      const pages = entry._pages ?? [];
      if (pages.length === 0) continue;
      const inputPath = path.resolve(entry.inputPath);
      // Templates that write nothing (FAQ entries) exist to be read by other pages through `templateContent`, which
      // throws when its template did not render. They are cheap, so they always render.
      if (pages.every(page => page.outputPath === false)) {
        entry.template.setRenderableOverride(undefined);
        pass.providers.push(inputPath);
        continue;
      }
      templates.set(inputPath, entry.template);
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

    pass.targets = [];
    for (const key of pass.keys) {
      const record = findRecord(index, key);
      if (!record) continue;
      const inputPath = path.join(pagesDir, record.inputPath);
      if (renderedAt.get(inputPath) === pass.gen || pass.targets.includes(inputPath)) continue;
      const template = templates.get(inputPath);
      if (!template) continue;
      template.setRenderableOverride(undefined);
      template.setDryRunViaIncremental(false);
      pass.targets.push(inputPath);
    }
  }

  /**
   * Some errors do not say which file caused them: Node names no file for a syntax error in an imported module (a
   * JavaScript data file). The files changed since the last good pass are where the cause is, so they are listed.
   */
  function describeFailure(error) {
    const text = formatError(error);
    if (changedSinceGood.size === 0) return text;
    const files = [...changedSinceGood];
    const shown = files.slice(-10).map(file => `  ${file}`);
    if (files.length > 10) shown.unshift(`  …and ${files.length - 10} more`);
    return `${text}\n\nChanged since the last successful render:\n${shown.join('\n')}`;
  }

  async function runPass(keys) {
    pending = [];
    // Files saved during the pass are not in it, so a success clears only these.
    const changedAtStart = [...changedSinceGood];
    const pass = { keys, gen: generation, targets: [], providers: [], selected: false, internalsError: null };

    const started = performance.now();
    // Everything that can throw stays inside the try: a config, data file or template error must leave the hub
    // running, so the next change (the fix) gets a pass of its own. Only a missing Eleventy internal is rethrown.
    let fatal = null;
    try {
      await startInstance();
      // Disables rendering for every template; selectTargets() turns the wanted ones back on. The incremental file is
      // a path that matches nothing, which selects the incremental code path and keeps passthrough copy from running.
      eleventy.setIgnoreInitial(true);
      eleventy.setIncrementalFile(sentinel);

      currentPass = pass;
      await eleventy.write();
      if (pass.internalsError) throw pass.internalsError;
      // Rendering decisions are made in the `eleventy.contentMap` handler. If it never ran, every template was rendered
      // or skipped without them.
      if (!pass.selected) throw new EleventyInternalsError('the `eleventy.contentMap` event did not fire');
      for (const inputPath of [...pass.targets, ...pass.providers]) renderedAt.set(inputPath, pass.gen);
      lastError = null;
      lastErrorText = null;
      for (const file of changedAtStart) changedSinceGood.delete(file);
    } catch (error) {
      // A missing internal usually breaks Eleventy too, so the error that surfaces is Eleventy's, not ours.
      if (pass.internalsError || error instanceof EleventyInternalsError) {
        fatal = pass.internalsError ?? error;
      } else {
        lastError = error;
        lastErrorText = describeFailure(error);
        console.error(lastErrorText);
        options.onError?.(error);
      }
    } finally {
      currentPass = null;
      eleventy?.logger.logger.reset?.();
    }
    if (fatal) throw fatal;

    const json = JSON.stringify(records, null, 2);
    if (json !== lastPathsJson) {
      // A failed full build deletes the site directory first.
      await mkdir(path.dirname(pathsFile), { recursive: true });
      await writeFile(pathsFile, json);
      lastPathsJson = json;
    }

    return { ms: Math.round(performance.now() - started), rendered: pass.targets.length };
  }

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
      for (const change of changes) {
        changedSinceGood.add(path.relative(process.cwd(), path.resolve(change.source ?? change.path)));
        const file = path.resolve(change.path);
        if (SCRIPT_EXTENSIONS.has(path.extname(file))) changedScripts.add(file);
      }
      generation++;
    },

    /** Marks every page stale when something other than a docs source changed what pages render to. */
    invalidateAll() {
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
      return { records, error: lastError && unrendered ? lastErrorText : null, pass };
    },
  };
}

/**
 * Checks every Eleventy internal this module uses, against Eleventy's own classes, before anything renders. Methods are
 * checked on the prototypes. Fields that only exist on instances are checked in the class source, which names them:
 * the alternative, an instance, needs a loaded config and so a working site.
 */
async function checkEleventyInternals() {
  // The package exports only its entry point; its other modules are loaded by file, as the same instances it uses.
  const sourceDir = path.dirname(createRequire(import.meta.url).resolve('@11ty/eleventy'));
  const load = async file => (await import(pathToFileURL(path.join(sourceDir, file)).href)).default;
  const [Template, TemplateMap, EleventyWatchTargets] = await Promise.all(
    ['Template.js', 'TemplateMap.js', 'EleventyWatchTargets.js'].map(load),
  );

  const isMethod = (Class, name) => typeof Class?.prototype?.[name] === 'function';
  const checks = {
    'Eleventy#init, #write': ['init', 'write'].every(name => isMethod(Eleventy, name)),
    'Eleventy#setIgnoreInitial, #setIncrementalFile': ['setIgnoreInitial', 'setIncrementalFile'].every(name =>
      isMethod(Eleventy, name),
    ),
    'Template#setRenderableOverride': isMethod(Template, 'setRenderableOverride'),
    'Template#setDryRunViaIncremental': isMethod(Template, 'setDryRunViaIncremental'),
    'TemplateMap#getMap': isMethod(TemplateMap, 'getMap'),
    // Matches the whole identifier, so a renamed `_pagesV2` does not pass.
    'TemplateMap entries’ `_pages`': /\._pages\s*=(?!=)/.test(String(TemplateMap)),
    'EleventyWatchTargets#clearImportCacheFor': isMethod(EleventyWatchTargets, 'clearImportCacheFor'),
  };
  const missing = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  if (missing.length) {
    throw new EleventyInternalsError(`these internals are missing: ${missing.join('; ')}`);
  }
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
