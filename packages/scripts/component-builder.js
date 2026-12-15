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
import { writeImportGraph } from './import-graph.js';

/**
 * @typedef {{ dir: string }} SourceLayer
 * A source tree copied into `<bundleDir>/src`. Later layers win when two hold the same path.
 *
 * @typedef {object} ChangeResult
 * @property {'js' | 'css' | 'none' | 'error'} kind - What the browser needs: a reload, a stylesheet swap, or nothing.
 * @property {string[]} [stylesheets] - For `css`, the changed paths under the CDN directory (`styles/...`), and the
 *   `.bundled.css` files that inline them.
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
    await contexts?.bundled.dispose();
    await contexts?.unbundled.dispose();
    const { bundled, unbundled } = await createBundleConfigs({
      rootDir: bundleDir,
      cdnDir,
      distDir,
      version,
      versionReplace: false,
    });
    contexts = {
      bundled: await esbuild.context({ ...bundled, logLevel: 'silent' }),
      unbundled: await esbuild.context({ ...unbundled, logLevel: 'silent' }),
    };
  }

  /**
   * Rebuilds until no change arrived mid-build. esbuild hands back the in-flight promise when a rebuild is already
   * running, so a change that lands during one would otherwise be missed.
   */
  function rebuilder(name, outdir) {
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
            await sweepChunks(outdir, result.metafile);
            if (name === 'bundled') writeImportGraph(result.metafile, outdir);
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
   * generateStyles step); the `.bundled.css` files that inline them, and everything else, wait for a rebuild.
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

  /** The `.bundled.css` outputs, as paths under the CDN directory, that inline any of these merged-tree sources. */
  function bundledStylesheetsFor(metafile, sources) {
    const wanted = new Set(sources.map(source => path.resolve(source)));
    return Object.entries(metafile.outputs)
      .filter(([output]) => output.endsWith('.bundled.css'))
      .filter(([, { inputs }]) => Object.keys(inputs).some(input => wanted.has(path.resolve(input))))
      .map(([output]) => path.relative(cdnDir, output).split(path.sep).join('/'));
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
      const { metafile } = await rebuildBundled();
      if (scripts.length === 0) {
        // Pages load the `.bundled.css` files, so the swap has to name those as well as the file that changed.
        const bundled = bundledStylesheetsFor(
          metafile,
          styles.map(entry => entry.source),
        );
        return done({ kind: 'css', stylesheets: [...styles.map(entry => entry.stylesheet), ...bundled] });
      }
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
      await contexts?.bundled.dispose();
      await contexts?.unbundled.dispose();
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
