import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** The file the loader entry points import, and the file the build writes next to them. */
const MANIFEST_FILE = 'import-manifest.js';

/** The loader entry points. A page that uses the manifest has already loaded everything these import. */
const LOADER_ENTRIES = ['webawesome.loader.js', 'webawesome.ssr-loader.js'];

/**
 * Lists, for every component entry point, the files it imports, so the autoloader can ask for a component and its
 * chunks in one round of requests instead of two.
 *
 * Chunk names carry a content hash, so the list only exists once esbuild has finished. The loader entry points import
 * `./import-manifest.js`; this plugin leaves that import in the output untouched and writes the file when the build
 * ends. Nothing esbuild wrote is modified.
 *
 * @returns {import('esbuild').Plugin}
 */
export function importManifestPlugin() {
  return {
    name: 'wa-import-manifest',
    setup(build) {
      const options = build.initialOptions;
      options.metafile = true;

      build.onResolve({ filter: /(^|\/)import-manifest\.js$/ }, args => {
        if (args.kind === 'entry-point') return undefined;
        return { path: `./${MANIFEST_FILE}`, external: true };
      });

      build.onEnd(async result => {
        if (!result.metafile || result.errors.length > 0 || !options.outdir) return;

        const cwd = options.absWorkingDir ?? process.cwd();
        const outdir = path.resolve(cwd, options.outdir);
        const manifest = createImportManifest(result.metafile, outdir, cwd);

        if (options.write === false) return;
        await mkdir(outdir, { recursive: true });
        await writeFile(path.join(outdir, MANIFEST_FILE), `export default ${JSON.stringify(manifest)};\n`);
      });
    },
  };
}

/**
 * @param {import('esbuild').Metafile} metafile
 * @param {string} outdir - Absolute path of the build's output directory.
 * @param {string} [cwd] - What the metafile's paths are relative to.
 * @returns {{ files: string[], components: Record<string, number[]> }} `files` are relative to `outdir`; each
 *   component (tag name without `wa-`) holds indexes into it.
 */
export function createImportManifest(metafile, outdir, cwd = process.cwd()) {
  const { outputs } = metafile;
  const relativeToOutdir = output => path.relative(outdir, path.resolve(cwd, output)).split(path.sep).join('/');
  const byRelativePath = new Map(Object.keys(outputs).map(output => [relativeToOutdir(output), output]));

  // The relative `./import-manifest.js` only points at the generated file from the top of the output directory, and
  // only an entry point's own imports load alongside its chunks. Code shared by two entry points moves into a chunk,
  // so the import has to sit in a module that no other entry point imports.
  for (const [relativePath, output] of byRelativePath) {
    const importsManifest = outputs[output].imports.some(
      imported => imported.external && imported.path === `./${MANIFEST_FILE}`,
    );
    if (importsManifest && relativePath.includes('/')) {
      throw new Error(
        `${relativePath} imports ./${MANIFEST_FILE}, which only resolves from the top of the output directory. ` +
          `Import it from a loader entry point that no other entry point imports.`,
      );
    }
  }

  /** Every output file reached through static imports, the entry itself excluded. */
  const staticImports = entry => {
    const seen = new Set();
    const pending = [entry];
    while (pending.length > 0) {
      for (const imported of outputs[pending.pop()]?.imports ?? []) {
        if (imported.kind !== 'import-statement' || imported.external) continue;
        if (!outputs[imported.path] || seen.has(imported.path)) continue;
        seen.add(imported.path);
        pending.push(imported.path);
      }
    }
    return seen;
  };

  // Files every loader has already imported by the time the autoloader runs
  let alreadyLoaded;
  for (const loader of LOADER_ENTRIES) {
    const output = byRelativePath.get(loader);
    if (!output) continue;
    const imports = staticImports(output);
    alreadyLoaded = alreadyLoaded ? new Set([...alreadyLoaded].filter(file => imports.has(file))) : imports;
  }

  const importsByComponent = new Map();
  for (const [relativePath, output] of byRelativePath) {
    const match = relativePath.match(/^components\/([^/]+)\/\1\.js$/);
    if (!match) continue;
    const imports = [...staticImports(output)].filter(file => !alreadyLoaded?.has(file)).map(relativeToOutdir);
    importsByComponent.set(match[1], imports.sort());
  }

  const files = [...new Set([...importsByComponent.values()].flat())].sort();
  const indexes = new Map(files.map((file, index) => [file, index]));
  const components = {};
  for (const name of [...importsByComponent.keys()].sort()) {
    components[name] = importsByComponent.get(name).map(file => indexes.get(file));
  }

  return { files, components };
}
