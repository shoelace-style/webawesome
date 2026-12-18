import { replace } from 'esbuild-plugin-replace';
import { globby } from 'globby';
import { join, posix, basename } from 'node:path';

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
    metafile: true,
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

/**
 * This doesn't use CEM components because CEM can be slow and doing this within esbuild is much easier as we can infer components paths via `./src/components/*`
 */
export async function getUnprefixedComponentNames (rootDir) {
  const dirs = (await globby(join(rootDir, 'src/components/*'), {onlyDirectories: true}))
    .map((dirName) => basename(dirName))
  return dirs
}

/** Every entry point. IMPORTANT: entry points MUST be mapped in package.json => exports. */
export async function getEntryPoints(rootDir) {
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
  ];
}
