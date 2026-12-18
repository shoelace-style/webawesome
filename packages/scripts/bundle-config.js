import { replace } from 'esbuild-plugin-replace';
import { globby } from 'globby';
import { join, posix, relative } from 'node:path';

/**
 * The two esbuild configs every build uses: `bundled` (dist-cdn, dependencies inlined) and `unbundled` (dist,
 * dependencies left as imports). `build.js` runs them once; the app's dev builder keeps them as contexts.
 *
 * @param {object} options
 * @param {string} options.rootDir - The package (or merged `_bundle_`) whose `src/` holds the entry points.
 * @param {string} options.cdnDir - Output for the bundled build.
 * @param {string} options.distDir - Output for the unbundled build.
 * @param {string} options.version - Replaces `__WEBAWESOME_VERSION__`.
 * @param {string[]} [options.conditions] - Package export conditions.
 * @param {boolean} [options.versionReplace] - The replace plugin reads every module through JS, which slows a rebuild;
 *   dev builds turn it off.
 */
export async function createBundleConfigs({
  rootDir,
  cdnDir,
  distDir,
  version,
  conditions = [],
  versionReplace = true,
}) {
  const currentYear = new Date().getFullYear();
  const bundled = {
    conditions,
    format: 'esm',
    target: 'es2020',
    entryPoints: await getEntryPoints(rootDir),
    outdir: cdnDir,
    chunkNames: 'chunks/[name].[hash]',
    define: {
      'process.env.NODE_ENV': '"production"', // required by Floating UI
    },
    bundle: true,
    splitting: true,
    minify: false,
    banner: {
      js: `/*! Copyright ${currentYear} Fonticons, Inc. - https://webawesome.com/license */`,
    },
    plugins: versionReplace ? [replace({ __WEBAWESOME_VERSION__: version })] : [],
  };

  const unbundled = {
    ...bundled,
    splitting: true,
    treeShaking: true,
    // Don't inline libraries like Lit etc.
    packages: 'external',
    outdir: distDir,
  };

  return { bundled, unbundled };
}

/** Every entry point. IMPORTANT: entry points MUST be mapped in package.json => exports. */
export async function getEntryPoints(rootDir) {
  const srcDir = join(rootDir, 'src');

  // src/styles/themes/awesome.css -> { in: ..., out: 'styles/themes/awesome.bundled' }
  // `out` is relative to outdir with no extension, esbuild adds .css
  const bundledStylesheets = (
    await globby([
      posix.join(rootDir, 'src/styles/*.css'),
      posix.join(rootDir, 'src/styles/themes/*.css'),
      posix.join(rootDir, 'src/styles/color/palettes/*.css'),
      // Shared rules that every palette imports, this file does nothing on its own
      `!${posix.join(rootDir, 'src/styles/color/palettes/base.css')}`,
      `!${posix.join(rootDir, 'src/styles/**/*.bundled.css')}`,
    ])
  ).map(file => ({
    in: file,
    out: relative(srcDir, file).replace(/\.css$/, '.bundled'),
  }));

  return [
    // Utilities
    join(rootDir, 'src/webawesome.ts'),
    // Autoloader + utilities
    join(rootDir, 'src/webawesome.loader.ts'),
    join(rootDir, 'src/webawesome.ssr-loader.ts'),
    // Individual components
    ...(await globby(posix.join(rootDir, 'src/components/**/!(*.(style|test)).ts'))),
    // Translations
    ...(await globby(posix.join(rootDir, 'src/translations/**/!(*.test).ts'))),
    // Utilities
    ...(await globby(posix.join(rootDir, 'src/utilities/**/!(*.test).ts'))),
    // Events
    ...(await globby(posix.join(rootDir, 'src/events/**/!(*.test).ts'))),
    // TODO: Should `src/internal` be included?
    ...(await globby(posix.join(rootDir, 'src/ssr/**/!(*.test).ts'))),
    // React wrappers
    ...(await globby(posix.join(rootDir, 'src/react/**/*.ts'))),
    // Bundled stylesheets
    ...bundledStylesheets,
  ];
}
