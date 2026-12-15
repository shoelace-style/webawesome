/**
 * Bundles the site's own stylesheets (`/assets/styles/*.css`), the counterpart of the `.bundled.css` entry points
 * `bundle-config.js` adds for the library's stylesheets. A stylesheet that has an `@import` gets a `<name>.bundled.css`
 * beside it with the imports inlined, so a page that links the bundle loads it in one request.
 *
 * Stylesheets import each other by URL, and more than one directory is served at `/assets` (the app's `public/assets`
 * sits over the built site's), so imports are resolved the way the server resolves the request, not by file path.
 */
import esbuild from 'esbuild';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import * as path from 'node:path';

const BUNDLED_SUFFIX = '.bundled.css';

/**
 * @param {object} options
 * @param {string[]} options.assetDirs - The directories served at `/assets`, highest precedence first.
 * @param {string} options.cdnDir - The directory served at `/dist`.
 * @param {string} options.outDir - The `assets` directory the bundles are written into (as `styles/<name>.bundled.css`).
 * @returns {Promise<Array<{ url: string, inputs: string[] }>>} Each bundle's URL and the absolute paths of the files
 *   inlined into it.
 */
export async function bundleAssetStylesheets({ assetDirs, cdnDir, outDir }) {
  const roots = [
    ...assetDirs.map(dir => ({ url: '/assets/', dir: path.resolve(dir) })),
    { url: '/dist/', dir: path.resolve(cdnDir) },
  ];

  /** The file the server would send for a URL. */
  const fileFor = url => {
    for (const root of roots) {
      if (!url.startsWith(root.url)) continue;
      const file = path.join(root.dir, url.slice(root.url.length));
      if (existsSync(file)) return file;
    }
    return null;
  };

  /** The URL a file is served at. */
  const urlFor = file => {
    for (const root of roots) {
      const relative = path.relative(root.dir, file);
      if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
        return root.url + relative.split(path.sep).join('/');
      }
    }
    return null;
  };

  const entryPoints = await findEntryPoints(assetDirs);
  if (entryPoints.length === 0) return [];

  const result = await esbuild.build({
    entryPoints,
    outdir: outDir,
    bundle: true,
    metafile: true,
    logLevel: 'silent',
    plugins: [
      {
        name: 'site-urls',
        setup(build) {
          build.onResolve({ filter: /.*/ }, args => {
            if (args.kind === 'entry-point') return undefined;
            // Another origin (web fonts) or a data URL: nothing to inline.
            if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(args.path)) return { path: args.path, external: true };

            const importerUrl = urlFor(args.importer);
            const url =
              args.path.startsWith('/') || !importerUrl
                ? args.path
                : new URL(args.path, `file://${importerUrl}`).pathname;

            // `url()` in a declaration (fonts, images) stays a request, made absolute because the bundle may not sit
            // beside the file that wrote it.
            if (args.kind !== 'import-rule') return { path: url, external: true };

            const file = fileFor(url);
            if (file) return { path: file };
            return { errors: [{ text: `Could not find the stylesheet "${args.path}" (${url}) imported here.` }] };
          });
        },
      },
    ],
  });

  return Object.entries(result.metafile.outputs)
    .filter(([output]) => output.endsWith(BUNDLED_SUFFIX))
    .map(([output, { inputs }]) => ({
      url: `/assets/${path.relative(outDir, output).split(path.sep).join('/')}`,
      inputs: Object.keys(inputs).map(input => path.resolve(input)),
    }));
}

/** `styles/*.css` with an `@import`, from the highest-precedence directory that has each name. */
async function findEntryPoints(assetDirs) {
  const seen = new Set();
  const entryPoints = [];
  for (const dir of assetDirs) {
    const stylesDir = path.join(dir, 'styles');
    const names = await readdir(stylesDir).catch(() => []);
    for (const name of names.sort()) {
      if (!name.endsWith('.css') || name.endsWith(BUNDLED_SUFFIX) || seen.has(name)) continue;
      seen.add(name);
      const file = path.join(stylesDir, name);
      const source = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
      if (!/@import\s/.test(source)) continue;
      // `out` has no extension: esbuild adds `.css`.
      entryPoints.push({ in: file, out: `styles/${name.slice(0, -'.css'.length)}.bundled` });
    }
  }
  return entryPoints;
}
