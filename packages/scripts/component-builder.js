/**
 * Keeps the component builds warm for a dev server. A source edit is copied into the merged source tree and rebuilt
 * with persistent esbuild contexts, which redo only what changed (about 150 ms for the full pro entry set) instead of
 * running the whole build.
 *
 * Reads no environment variables: the pro build helpers and the app's docs build set the same ones to different
 * values, so everything here is passed in.
 */
import esbuild from 'esbuild';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import * as path from 'node:path';
import { createBundleConfigs } from './bundle-config.js';

/**
 * @typedef {{ dir: string }} SourceLayer
 * A source tree copied into `<bundleDir>/src`. Later layers win when two hold the same path.
 *
 * @typedef {object} ChangeResult
 * @property {'js' | 'css' | 'none' | 'error'} kind - What the browser needs: a reload, a stylesheet swap, or nothing.
 * @property {string[]} [stylesheets] - For `css`, the changed paths under the CDN directory (`styles/...`) and the
 *   `.bundled.css` files built from them.
 * @property {string} [error] - For `error`, the build error, already formatted.
 * @property {number} ms - Time spent.
 */

/**
 * @param {object} options
 * @param {string} options.bundleDir - The merged source tree esbuild and the manifest read (`<bundleDir>/src`).
 * @param {SourceLayer[]} options.layers - Source trees, lowest precedence first.
 * @param {string} options.cdnDir - Bundled output; what the browser loads.
 * @param {string} options.distDir - Unbundled output; what SSR imports.
 * @param {string} options.version
 * @param {{ cwd: string, args: string[], output: string } | false} [options.manifest] - How to run `cem analyze`
 *   (from `cwd`), and the manifest it writes.
 */
export async function createComponentBuilder(options) {
  const { bundleDir, layers, cdnDir, distDir, version } = options;
  const bundleSrc = path.join(bundleDir, 'src');

  let contexts = null;
  /** The unbundled output only feeds SSR, so it is rebuilt when SSR asks for it. */
  let unbundledDirty = false;

  async function createContexts() {
    await disposeContexts();
    const { bundled, unbundled } = await createBundleConfigs({
      rootDir: bundleDir,
      cdnDir,
      distDir,
      version,
      versionReplace: false,
    });
    const stylesheetEntries = bundled.entryPoints.filter(isStylesheetEntry);
    contexts = {
      bundled: await esbuild.context({ ...bundled, metafile: true, logLevel: 'silent' }),
      unbundled: await esbuild.context({ ...unbundled, metafile: true, logLevel: 'silent' }),
      // The bundled build's `.bundled.css` entries on their own, so a stylesheet edit rebuilds them without the
      // scripts, and still does while a script has an error. Same config, so the output is the same file.
      stylesheets: stylesheetEntries.length
        ? await esbuild.context({ ...bundled, entryPoints: stylesheetEntries, metafile: true, logLevel: 'silent' })
        : null,
    };
  }

  async function disposeContexts() {
    await contexts?.bundled.dispose();
    await contexts?.unbundled.dispose();
    await contexts?.stylesheets?.dispose();
  }

  /**
   * Rebuilds until no change arrived mid-build. esbuild hands back the in-flight promise when a rebuild is already
   * running, so a change that lands during one would otherwise be missed.
   *
   * @param {'bundled' | 'unbundled' | 'stylesheets'} name
   * @param {string} [chunksOutdir] - Sweep stale chunks from this output. Only for a context that builds every chunk.
   */
  function rebuilder(name, chunksOutdir) {
    let running = null;
    let dirty = false;
    return function rebuild() {
      dirty = true;
      if (!running) {
        running = (async () => {
          try {
            let result;
            while (dirty) {
              dirty = false;
              result = await contexts[name].rebuild();
            }
            if (chunksOutdir) await sweepChunks(chunksOutdir, result.metafile);
            return result;
          } finally {
            running = null;
          }
        })();
      }
      return running;
    };
  }

  const rebuildBundled = rebuilder('bundled', cdnDir);
  const rebuildUnbundled = rebuilder('unbundled', distDir);
  const rebuildStylesheets = rebuilder('stylesheets');

  /**
   * Rebuilds the `.bundled.css` files and resolves to the ones built from any of `sources`, as paths under the CDN
   * directory.
   *
   * @param {string[]} sources - Changed files in the merged source tree.
   */
  async function rebuildStylesheetBundles(sources) {
    if (!contexts.stylesheets) return [];
    const { metafile } = await rebuildStylesheets();
    const changed = new Set(sources.map(source => path.resolve(source)));
    return Object.entries(metafile.outputs)
      .filter(([, output]) => Object.keys(output.inputs).some(input => changed.has(path.resolve(input))))
      .map(([file]) => path.relative(cdnDir, path.resolve(file)).split(path.sep).join('/'));
  }

  /** The layer that owns a source path, and the path relative to it. */
  function locate(file) {
    const absolute = path.resolve(file);
    for (let i = layers.length - 1; i >= 0; i--) {
      const relative = path.relative(layers[i].dir, absolute);
      if (!relative.startsWith('..') && !path.isAbsolute(relative)) return { index: i, relative };
    }
    return null;
  }

  /** The highest layer that has this path, if any. */
  async function winner(relative) {
    for (let i = layers.length - 1; i >= 0; i--) {
      if (await exists(path.join(layers[i].dir, relative))) return i;
    }
    return -1;
  }

  /**
   * Copies one source change into the merged tree. Stylesheets are also copied to the output (the build's
   * generateStyles step); their `.bundled.css` files and everything else wait for a rebuild.
   *
   * @returns {Promise<
   *   { kind: 'none' } | { kind: 'css', stylesheet: string, source: string } | { kind: 'js', relative: string }
   * >}
   */
  async function applyChange({ file }) {
    const located = locate(file);
    if (!located) return { kind: 'none' };
    const { index, relative } = located;
    if (isIgnored(relative)) return { kind: 'none' };

    // Overlay precedence: an edit under a higher layer's copy changes nothing; removing a higher layer's copy
    // uncovers the lower one.
    const owner = await winner(relative);
    if (owner > index) return { kind: 'none' };
    const target = path.join(bundleSrc, relative);
    if (owner === -1) {
      await rm(target, { force: true });
    } else {
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(path.join(layers[owner].dir, relative), target);
    }

    if (relative.startsWith(`styles${path.sep}`) && relative.endsWith('.css')) {
      const stylesheet = relative.slice('styles'.length + 1);
      const output = path.join(cdnDir, 'styles', stylesheet);
      if (owner === -1) {
        await rm(output, { force: true });
        // If it was an entry point, no build produces its bundle any more.
        await rm(output.replace(/\.css$/, '.bundled.css'), { force: true });
      } else {
        await mkdir(path.dirname(output), { recursive: true });
        await copyFile(target, output);
      }
      return {
        kind: 'css',
        stylesheet: path.posix.join('styles', stylesheet.split(path.sep).join('/')),
        source: target,
      };
    }

    return { kind: 'js', relative };
  }

  /**
   * Applies source changes to the merged tree and rebuilds once for all of them. Call one batch at a time.
   *
   * @param {Array<{ event: 'add' | 'change' | 'unlink', file: string }>} changes
   * @returns {Promise<ChangeResult>}
   */
  async function handleChanges(changes) {
    const started = performance.now();
    const done = result => ({ ...result, ms: Math.round(performance.now() - started) });
    const applied = [];
    for (const change of changes) applied.push({ change, ...(await applyChange(change)) });

    const scripts = applied.filter(entry => entry.kind === 'js');
    const styles = applied.filter(entry => entry.kind === 'css');
    if (scripts.length === 0 && styles.length === 0) return done({ kind: 'none' });

    try {
      // A file added or removed may change the entry point set, which a context fixes at creation.
      if ([...scripts, ...styles].some(entry => entry.change.event !== 'change')) await createContexts();
      if (scripts.length === 0) {
        const bundles = await rebuildStylesheetBundles(styles.map(entry => entry.source));
        return done({ kind: 'css', stylesheets: [...new Set([...styles.map(entry => entry.stylesheet), ...bundles])] });
      }
      // The stylesheet entries are part of this build too, so a batch with both needs only this.
      await rebuildBundled();
      unbundledDirty = true;
      if (options.manifest && scripts.some(entry => affectsManifest(entry.relative))) scheduleManifest();
      return done({ kind: 'js' });
    } catch (error) {
      return done({ kind: 'error', error: formatBuildError(error) });
    }
  }

  /** Brings the unbundled output up to date. Resolves to whether anything was rebuilt. */
  async function ensureUnbundled() {
    if (!unbundledDirty) return false;
    unbundledDirty = false;
    await rebuildUnbundled();
    return true;
  }

  //
  // The manifest. `cem analyze` builds a full TypeScript program (several seconds), so it runs after the reload, in
  // the background, and only reports when the manifest actually changed.
  //
  let manifestTimer = null;
  let manifestRun = null;
  let manifestAgain = false;
  let manifestHash = null;
  const manifestListeners = new Set();

  function scheduleManifest() {
    clearTimeout(manifestTimer);
    manifestTimer = setTimeout(runManifest, 750);
  }

  async function runManifest() {
    if (manifestRun) {
      manifestAgain = true;
      return;
    }
    const { cwd, args, output } = options.manifest;
    const started = performance.now();
    manifestRun = new Promise(resolve => {
      const child = spawn(args[0], args.slice(1), { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', chunk => (stderr += chunk));
      child.on('close', code => resolve({ code, stderr }));
      child.on('error', error => resolve({ code: -1, stderr: String(error) }));
    });
    const { code, stderr } = await manifestRun;
    manifestRun = null;
    if (code === 0) {
      const hash = await hashFile(output);
      if (hash && hash !== manifestHash) {
        manifestHash = hash;
        for (const listener of manifestListeners) listener({ ms: Math.round(performance.now() - started) });
      }
    } else {
      console.error(`cem analyze failed (${code})\n${stderr}`);
    }
    if (manifestAgain) {
      manifestAgain = false;
      scheduleManifest();
    }
  }

  await createContexts();
  // Start from what is on disk, so the first manifest run only reports a real change.
  if (options.manifest) manifestHash = await hashFile(options.manifest.output);

  return {
    handleChanges,
    ensureUnbundled,
    /** Warms both contexts: the first rebuild of a fresh context does a full build. */
    async warm() {
      await rebuildBundled();
      await rebuildUnbundled();
    },
    /** Calls `listener` after a manifest run that changed the manifest. */
    onManifest(listener) {
      manifestListeners.add(listener);
      return () => manifestListeners.delete(listener);
    },
    async dispose() {
      clearTimeout(manifestTimer);
      await disposeContexts();
    },
  };
}

/** Removes chunk files the last build did not produce. Hashed chunk names change with their content. */
async function sweepChunks(outdir, metafile) {
  if (!metafile) return;
  const chunksDir = path.join(outdir, 'chunks');
  const keep = new Set(Object.keys(metafile.outputs).map(output => path.resolve(output)));
  let files;
  try {
    files = await readdir(chunksDir);
  } catch {
    return;
  }
  await Promise.all(
    files
      .map(name => path.join(chunksDir, name))
      .filter(file => !keep.has(path.resolve(file)))
      .map(file => rm(file, { force: true })),
  );
}

/** The `{ in, out }` entries that `getEntryPoints()` adds for each `.bundled.css` file. */
function isStylesheetEntry(entry) {
  return typeof entry === 'object' && entry.in.endsWith('.css');
}

/** Tests, the generated SSR entry, and generated React wrappers are not sources a dev edit should rebuild from. */
function isIgnored(relative) {
  const posixPath = relative.split(path.sep).join('/');
  return /\.test\.ts$/.test(posixPath) || posixPath === 'ssr/all.ts' || posixPath.startsWith('react/');
}

/** Styles and tests are excluded from the manifest config, and plain CSS is not TypeScript. */
function affectsManifest(relative) {
  return relative.endsWith('.ts') && !relative.endsWith('.styles.ts') && !relative.endsWith('.test.ts');
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function hashFile(file) {
  try {
    return createHash('sha1')
      .update(await readFile(file))
      .digest('hex');
  } catch {
    return null;
  }
}

function formatBuildError(error) {
  if (Array.isArray(error?.errors) && error.errors.length) {
    return error.errors
      .map(({ text, location }) => (location ? `${location.file}:${location.line}:${location.column} ${text}` : text))
      .join('\n');
  }
  return String(error?.stack ?? error);
}
