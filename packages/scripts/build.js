import browserSync from 'browser-sync';
import chalk from 'chalk';
import { execSync } from 'child_process';
import { deleteAsync } from 'del';
import esbuild from 'esbuild';
import { mkdir, readFile } from 'fs/promises';
import getPort, { portNumbers } from 'get-port';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { dirname, extname, join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import open from 'open';
import ora from 'ora';
import copy from 'recursive-copy';
import { createBundleConfigs, getUnprefixedComponentNames } from './bundle-config.js';
import { generateDocs } from './docs.js';
import { SimulateWebAwesomeApp } from './eleventy/utils/simulate-webawesome-app.js';
import { generateLlmsTxtFile } from './llms.js';
import { formatError, getCdnDir, getDistDir, getDocsDir, getRootDir, getSiteDir } from './utils.js';

// @ts-expect-error used for SSR cookies
import cookieParser from 'cookie-parser';

const __dirname = dirname(fileURLToPath(import.meta.url));
let litRenderString = str => str;

const spinner = ora();

/**
 * @type {Record<string, import("esbuild").BuildContext>}
 */
let buildContexts = {
  bundledContext: {},
  unbundledContext: {},
};

const debugPerf = process.env.DEBUG_PERFORMANCE === '1';
const isDeveloping = process.argv.includes('--develop');

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'development';
}

/**
 * @typedef {Object} BuildOptions
 * @property {Array<string>} [watchedSrcDirectories]
 * @property {Array<string>} [watchedDocsDirectories]
 * @property {(eventName: "change" | "add" | "unlink", filePath: string) => unknown} [beforeWatchEvent]
 * @property {(eventName: "change" | "add" | "unlink", filePath: string) => unknown} [afterWatchEvent]
 * @property {(dir: string) => void} [transformTypes]
 */

/**
 * @param {BuildOptions} [options={}]
 */
export async function build(options = {}) {
  // packageData and version  need to be set within the `build()` function because this file gets imported by the app, which may not have generated its bundled directory yet, so this needs to be "lazily" evaluated.
  const packageData = JSON.parse(await readFile(join(getRootDir(), 'package.json'), 'utf-8'));
  const version = packageData.version;
  console.log(`${chalk.hex('#ef6741')('🦊 Web Awesome')} ${chalk.cyan(`v${version}\n`)}`);
  if (isDeveloping) {
    spinner.info('Development mode');
  }

  if (!options.watchedSrcDirectories) {
    options.watchedSrcDirectories = ['src'];
  }

  if (!options.watchedDocsDirectories) {
    options.watchedDocsDirectories = [getDocsDir()];
  }

  const transformTypes = options.transformTypes || (_dir => {});

  /**
   * Runs the full build.
   */
  async function buildAll() {
    const start = Date.now();

    try {
      const steps = [
        cleanup,
        generateManifest,
        generateAllComponentFile,
        generateReactWrappers,
        generateTypes,
        generateStyles,
        copyCodeGrammars,
      ];

      for (const step of steps) {
        if (debugPerf) {
          const stepStart = Date.now();
          await step();
          const elapsedTime = (Date.now() - stepStart) / 1000 + 's';
          spinner.succeed(`${step.name}: ${elapsedTime}`);
        } else {
          await step();
        }
      }

      // copy everything to unbundled before we generate bundles.
      await copy(getCdnDir(), getDistDir(), { overwrite: true });

      await generateBundle();
      await generateDocs({ spinner });

      // Generate llms.txt (needs CEM, runs before docs)

      if (process.env.SKIP_SLOW_STEPS === 'true') {
        spinner.info('Skipping "llms.txt" generation');
      } else {
        spinner.start('Generating "llms.txt"');
        await generateLlmsTxtFile();
        spinner.succeed();
      }

      const time = (Date.now() - start) / 1000 + 's';
      spinner.succeed(`The build is complete ${chalk.gray(`(finished in ${time})`)}`);

      // update the lit-render-string in case it changed
      // A file URL, because a Windows path like `C:\...` is not something `import()` can load
      const renderString = pathToFileURL(path.join(getDistDir(), 'ssr/render-string.js')).href;
      const mod = await import(`${renderString}?cachebust=${new Date().getTime()}`);
      litRenderString = mod.renderString;
    } catch (err) {
      spinner.fail();
      console.log(chalk.red(`\n${err}`));
    }
  }

  /** Empties the dist directory. */
  async function cleanup() {
    spinner.start('Cleaning up dist');

    await deleteAsync(getDistDir());
    await deleteAsync(getCdnDir());
    await mkdir(getDistDir(), { recursive: true });
    await mkdir(getCdnDir(), { recursive: true });

    spinner.succeed();
  }

  /**
   * Analyzes components and generates the custom elements manifest file.
   */
  function generateManifest() {
    spinner.start('Generating CEM');

    try {
      execSync('cem analyze --config "custom-elements-manifest.js"');
    } catch (error) {
      console.error(`\n\n${error.message}`);

      if (!isDeveloping) {
        process.exit(1);
      }
    }

    spinner.succeed();
    return Promise.resolve();
  }

  /**
   * Generates React wrappers for all components.
   */
  function generateReactWrappers() {
    // Used by webawesome-app to make re-rendering not miserable with extra React file generation.
    if (process.env.SKIP_SLOW_STEPS === 'true') {
      spinner.info('Skipping React Wrapper generation.');
      return Promise.resolve();
    }

    spinner.start('Generating React wrappers');

    try {
      // need to run  make-react from this directories.
      execSync(`node ${join(__dirname, 'make-react.js')} --outdir "${getCdnDir()}"`, { stdio: 'inherit' });
    } catch (error) {
      console.error(`\n\n${error.message}`);

      if (!isDeveloping) {
        process.exit(1);
      }
    }
    spinner.succeed();

    return Promise.resolve();
  }

  function generateAllComponentFile() {
    if (process.env.SKIP_SLOW_STEPS === 'true') {
      spinner.info('Skipping "ssr/all.js" file generation.');
      return Promise.resolve();
    }

    spinner.start('Generating "ssr/all.js" file');

    try {
      // need to run make-all from this directory.
      execSync(`node ${join(__dirname, 'make-all.js')} --outdir "${getCdnDir()}"`, { stdio: 'inherit' });
    } catch (error) {
      console.error(`\n\n${error.message}`);

      if (!isDeveloping) {
        process.exit(1);
      }
    }
    spinner.succeed();

    return Promise.resolve();
  }

  /**
   * Copies theme stylesheets to the dist.
   */
  async function generateStyles() {
    spinner.start('Copying stylesheets');

    await copy(join(getRootDir(), 'src/styles'), join(getCdnDir(), 'styles'), { overwrite: true });

    spinner.succeed();

    return Promise.resolve();
  }

  /**
   * Copies the code highlighter grammars so they load on demand from the base path. Their MIT license goes with them.
   */
  async function copyCodeGrammars() {
    spinner.start('Copying code grammars');

    // Resolved from the package being built, which is the one that depends on microlighter
    const require = createRequire(join(getRootDir(), 'package.json'));
    // The package only exports dist, so step up from a dist file to reach its LICENSE
    const packageDir = dirname(dirname(require.resolve('microlighter/grammar-dependencies.js')));
    const outDir = join(getCdnDir(), 'assets/grammars');
    await copy(join(packageDir, 'dist/grammars'), outDir, { overwrite: true, filter: /\.js$/ });
    await fs.promises.copyFile(join(packageDir, 'LICENSE'), join(outDir, 'LICENSE'));

    spinner.succeed();
  }

  /**
   * Runs TypeScript to generate types.
   */
  async function generateTypes() {
    // Used by webawesome-app to make re-rendering not miserable with extra TS compilations.
    if (process.env.SKIP_SLOW_STEPS === 'true') {
      spinner.info('Skipping TypeScript compiler.');
      return Promise.resolve();
    }

    spinner.start('Running the TypeScript compiler');

    const cwd = process.cwd();
    try {
      if (process.env.ROOT_DIR) {
        process.chdir(process.env.ROOT_DIR);
      }
      const cdnDir = getCdnDir();
      execSync(`tsc --project ./tsconfig.prod.json --outdir "${getCdnDir()}"`, { stdio: 'inherit' });
      transformTypes(cdnDir);
      process.chdir(cwd);
    } catch (error) {
      process.chdir(cwd);
      if (!isDeveloping) {
        process.exit(1);
      }

      return Promise.reject(error.stdout);
    }

    spinner.succeed();

    return Promise.resolve();
  }

  /**
   * Runs esbuild to generate the final dist.
   */
  async function generateBundle() {
    spinner.start('Bundling with esbuild');

    const rootDir = process.env.ROOT_DIR || '.'
    const { bundled: config, unbundled: unbundledConfig } = await createBundleConfigs({
      rootDir,
      cdnDir: getCdnDir(),
      distDir: getDistDir(),
      version,
      conditions: isDeveloping ? ['development'] : [],
    });

    /**
     * @type {Awaited<ReturnType<import("esbuild")["build"]>>[]}
     */
    let builds = []
    try {
      if (isDeveloping) {
        buildContexts.bundledContext = await esbuild.context(config);
        buildContexts.unbundledContext = await esbuild.context(unbundledConfig);

        builds = await Promise.all([
          buildContexts.bundledContext.rebuild(),
          buildContexts.unbundledContext.rebuild(),
        ])
      } else {
        // One-time build for production
        builds = await Promise.all([
          esbuild.build(config),
          esbuild.build(unbundledConfig)
        ])
      }

    } catch (error) {
      spinner.fail();
      console.log(chalk.red(`\n${error}`));
      if (!isDeveloping) {
        process.exit(1);
      }
    }

    spinner.succeed();

    const unprefixedComponentNames = await getUnprefixedComponentNames(rootDir)

    builds.forEach((build, index) => {
      let outDir = ""

      if (index === 0) { outDir = "dist-cdn" }
      if (index === 1) { outDir = "dist" }

      const manifest = {
        components: {},
      }

      const replacementRegex = new RegExp("^" + outDir)
      const stripOutDir = (str) => str.replace(replacementRegex, "")

      for (const componentName of unprefixedComponentNames) {
        const file = join(outDir, "components", componentName, componentName + ".js")
        const output = build.metafile.outputs[file]

        if (!output) { continue }

        // Now we need to walk every import, and find the imports imports (recurse through the tree of imports)
        manifest.components[componentName] = {
          imports: [...findAllImports(build.metafile.outputs, output, stripOutDir)]
        }
      }

      fs.writeFileSync(join(getDistDir(), `build-${index}.json`), JSON.stringify(manifest, null, 2))
    })

    return Promise.resolve()
  }

  function findAllImports (outputs, output, transformPath = () => {}) {
    const stack = output.imports
    const imports = new Set()

    let current = null

    while (current = stack.pop()) {
      /**
       * @type {{
         path: string,
         kind: "import-statement" | "dynamic-import"
       }}
       */
      const currentOutput = outputs[current.path]

      if (!currentOutput) {
        continue
      }

      if (currentOutput?.imports?.length) {
        stack.concat(currentOutput.imports)
      }

      if (current.kind === "import-statement") {
        imports.add(transformPath(current.path))
      }
    }

    return imports
  }

  /**
   * Incrementally rebuilds the source files. Must be called only after `generateBundle()` has been called.
   */
  async function regenerateBundle() {
    try {
      spinner.start('Re-bundling with esbuild');
      await buildContexts.bundledContext.rebuild();
      await buildContexts.unbundledContext.rebuild();
    } catch (error) {
      spinner.fail();
      console.log(chalk.red(`\n${error}`));

      if (!isDeveloping) {
        process.exit(1);
      }
    }

    spinner.succeed();
  }

  // Initial build
  await buildAll();

  if (!isDeveloping) {
    console.log(); // just a newline for readability
  }

  // Launch the dev server
  if (isDeveloping) {
    spinner.start('Launching the dev server');

    const bs = browserSync.create();
    const port = await getPort({ port: portNumbers(4000, 4999) });
    const url = `http://localhost:${port}/`;
    const reload = () => {
      spinner.start('Reloading browser');
      bs.reload();
      spinner.succeed();
    };

    await initLitSsr();

    // Launch browser sync
    bs.init(
      {
        open: false,
        startPath: '/',
        port,
        logLevel: 'silent',
        logPrefix: '[webawesome]',
        logFileChanges: true,
        notify: false,
        single: false,
        ghostMode: false,
        server: {
          baseDir: getSiteDir(),
          routes: {
            '/dist/': './dist-cdn/',
          },
        },
        middleware: [
          cookieParser(),
          function simulateWebawesomeApp(req, res, next) {
            // Accumulator for strings so we can pass them through nunjucks a second time similar to how the webawesome-app

            if (!next) {
              return;
            }

            if (!req.url) {
              next();
              return;
            }

            const extension = extname(req.url);
            if (extension !== '' && extension !== '.html') {
              // Assume its something like .svg / .png / .css etc. that we don't want to transform.
              next();
              return;
            }

            // will be running nunjucks twice.
            const finalString = [];
            const encoding = 'utf-8';

            const _write = res.write;

            res.write = function (chunk, encoding) {
              // Buffer chunks into an array so that we do a single transform.
              finalString.push(chunk.toString());
            };

            const _end = res.end;
            res.end = function (...args) {
              const ssr = req?.query?.ssr || req?.cookies?.webawesome_ssr === 'true';

              let transformedStr = SimulateWebAwesomeApp(finalString.join(''), {
                isDev: process.env.NODE_ENV === 'development',
                NODE_ENV: process.env.NODE_ENV,
                ssr,
                req,
              });

              if (ssr) {
                transformedStr = litRenderString(transformedStr);
              }

              // The static server set Content-Length from the file on disk. The transformed page is a different
              // length: a shorter body left the browser waiting for bytes until the connection timed out (about 6 s
              // per page), and a longer one would be cut off.
              if (!res.headersSent) {
                res.setHeader('Content-Length', Buffer.byteLength(transformedStr, encoding));
              }

              _write.call(res, transformedStr, encoding);
              _end.call(res, ...args);
            };

            next();
          },
        ],
        callbacks: {
          ready: (_err, instance) => {
            // 404 errors
            instance.addMiddleware('*', async (req, res) => {
              if (req.url.toLowerCase().endsWith('.svg')) {
                // Make sure SVGs error out in dev instead of serve the 404 page
                res.writeHead(404);
              } else {
                try {
                  const notFoundTemplate = await readFile(join(getSiteDir(), '404.html'), 'utf-8');
                  res.writeHead(404);
                  res.write(notFoundTemplate || 'Page Not Found');
                } catch {
                  // We're probably disconnected for some reason, so fail gracefully
                }
              }

              res.end();
            });
          },
        },
      },
      () => {
        spinner.succeed();
        console.log(`\nThe dev server is running at ${chalk.cyan(url)}\n`);
        open(url);
      },
    );

    const watchEvents = ['change', 'unlink', 'add'];
    // Rebuild and reload when source files change
    options.watchedSrcDirectories.forEach(dir => {
      const watcher = bs.watch(join(dir, '**', '!(*.test).*'), { ignoreInitial: true });

      watchEvents.forEach(evt => {
        watcher.on(evt, handleWatchEvent(evt));
      });
      function handleWatchEvent(evt) {
        return async filename => {
          const changedFile = relative(getRootDir(), filename);

          if (evt === 'change') {
            spinner.info(`File modified ${chalk.gray(`(${changedFile})`)}`);
          } else if (evt === 'unlink') {
            spinner.info(`File deleted ${chalk.gray(`(${changedFile})`)}`);
          } else if (evt === 'add') {
            spinner.info(`File added ${chalk.gray(`(${changedFile})`)}`);
          }

          try {
            const isTestFile = filename.includes('.test.ts');
            const isCssStylesheet = filename.includes('.css');
            const isComponent =
              filename.includes('components/') && filename.includes('.ts') && !isCssStylesheet && !isTestFile;

            // Re-bundle when relevant files change
            if (isTestFile) {
              return;
            }

            if (typeof options.beforeWatchEvent === 'function') {
              await options.beforeWatchEvent(evt, filename);
            }

            // Copy stylesheets when CSS files change
            if (isCssStylesheet) {
              await generateStyles();
            }

            // Regenerate metadata when components change
            if (isComponent) {
              await generateManifest();
            }

            // copy everything to unbundled before we generate bundles.
            // this may cause watcher events to break. if things are broken with file watching, comment this out.
            await copy(getCdnDir(), getDistDir(), { overwrite: true });
            await regenerateBundle();
            await initLitSsr(); // Reload components SSR definitions.

            // This needs to be outside of "isComponent" check because SSR needs to run on CSS files too.
            await generateDocs({ spinner });

            if (typeof options.afterWatchEvent === 'function') {
              await options.afterWatchEvent(evt, filename);
            }

            reload();
          } catch (err) {
            console.error(chalk.red(formatError(err)));

            if (!isDeveloping) {
              process.exit(1);
            }
          }
        };
      }
    });

    // Rebuild the docs and reload when the docs change
    options.watchedDocsDirectories.forEach(dir => {
      const watcher = bs.watch(join(dir, '**', '*.*'), { ignoreInitial: true });

      watchEvents.forEach(evt => {
        watcher.on(evt, handleWatchEvent(evt));
      });

      function handleWatchEvent(evt) {
        return async filename => {
          const changedFile = relative(getRootDir(), filename);

          let message = '';
          if (evt === 'change') {
            message = chalk.blue(`File modified ${chalk.gray(`(${changedFile})`)}`);
          } else if (evt === 'unlink') {
            message = chalk.red(`File deleted ${chalk.gray(`(${changedFile})`)}`);
          } else if (evt === 'add') {
            message = chalk.green(`File added ${chalk.gray(`(${changedFile})`)}`);
          }

          if (message) {
            if (spinner) {
              spinner.info(message);
            } else {
              console.log(message);
            }
          }

          if (typeof options.beforeWatchEvent === 'function') {
            await options.beforeWatchEvent(evt, filename);
          }
          await generateDocs({ spinner });

          if (typeof options.afterWatchEvent === 'function') {
            await options.afterWatchEvent(evt, filename);
          }
          reload();
        };
      }
    });
  }

  //
  // Cleanup everything when the process terminates
  //
  function terminate() {
    // dispose of contexts.
    Object.values(buildContexts).forEach(context => context?.dispose?.());

    if (spinner) {
      spinner.stop();
    }

    process.exit();
  }

  process.on('SIGINT', terminate);
  process.on('SIGTERM', terminate);
}

async function loadComponents() {
  const baseDir = path.join(getDistDir(), 'components');
  await Promise.allSettled(
    fs.readdirSync(baseDir, { recursive: false, encoding: 'utf8' }).map(dir => {
      const component = path.basename(dir);

      const modulePath = path.join(baseDir, component, component + '.js');

      return import(pathToFileURL(modulePath).href + `?cachebust=${new Date().getTime()}`);
    }),
  );
}

export async function initLitSsr() {
  await loadComponents();
}
