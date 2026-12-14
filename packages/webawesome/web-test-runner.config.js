import { litSsrPlugin } from '@lit-labs/testing/web-test-runner-ssr-plugin.js';
import { esbuildPlugin } from '@web/dev-server-esbuild';
import { playwrightLauncher } from '@web/test-runner-playwright';
import { getAllComponents } from '@webawesome/scripts/shared.js';
import { readFileSync } from 'fs';
import { globbySync } from 'globby';
import * as os from 'os';
import * as process from 'process';

// Get a list of all Web Awesome component imports for the test runner
const metadata = JSON.parse(readFileSync('./dist/custom-elements.json'), 'utf8');
const serverComponents = [];
const componentImports = [];
getAllComponents(metadata).forEach(component => {
  if (!component.tagName) {
    return;
  }

  const name = component.tagName.replace(/^wa-/, '');

  serverComponents.push(`/dist/components/${name}/${name}.js`);
  componentImports.push(`/dist-cdn/components/${name}/${name}.js`);
});

// os.availableParallelism only available as of Node 18.14.0 , maybe don't need the fallback?
// I've found the browser is more stable if you give it concurrency up front.
const cores = os.availableParallelism?.() ?? os.cpus.length;
const concurrency = Math.max(Math.floor(cores / 3), 1);

const browsers = [
  playwrightLauncher({ product: 'chromium', concurrency }),
  playwrightLauncher({ product: 'firefox', concurrency }),
];

if (process.env.CI !== 'true') {
  browsers.push(playwrightLauncher({ product: 'webkit', concurrency }));
}

export default {
  rootDir: '.',
  files: 'src/**/*.test.ts', // "default" group
  concurrentBrowsers: 3,
  nodeResolve: true,
  // Per-file budget, not per-run. Each fixture is a round trip to a Node SSR worker, so large test suites such as
  // <wa–data-grid> blow past the 120s default on slower CI runners.
  testsFinishTimeout: 600000,
  testFramework: {
    config: {
      timeout: 3000,
      retries: 0,
      // fails the whole test suite on first failure rather than letting the whole test suite run.
      bail: process.env['FAIL_FAST'] === 'true',
    },
  },
  middleware: [
    // When using relative CSS imports, we need to rewrite the paths so the test runner can find them.
    function rewriteCssUrls(context, next) {
      if (context.url.endsWith('.css')) {
        // Okay, this is all fucked up. WTR doesn't seem to like how we use `@import`.
        if (context.url.startsWith('/base.css')) {
          context.url = '/dist/styles/color/palettes/base.css';
        }

        if (context.url.startsWith('/layers.css')) {
          context.url = '/dist/styles/layers.css';
        }

        if (context.url.startsWith('/variants')) {
          context.url = '/dist/styles/color' + context.url;
        }

        if (context.url.startsWith('/color/variants.css')) {
          context.url = '/dist/styles' + context.url;
        }

        if (context.url.startsWith('/color/palettes')) {
          context.url = '/dist/styles' + context.url;
        }

        // console.log(context)
        // console.log({ context, before, after: context.url })
      }
      return next();
    },
  ],
  plugins: [
    esbuildPlugin({
      ts: true,
      target: 'es2020',
    }),
    litSsrPlugin(),
  ],
  browsers,
  testRunnerHtml: testFramework => `
    <!DOCTYPE html>
    <html lang="en-US">
      <head>
        <link rel="stylesheet" href="/dist/styles/themes/default.css">
        <script>

          window.process = {env: { NODE_ENV: "production" }}
          const g = globalThis;
          g.litIssuedWarnings ??= new Set();
          g.litIssuedWarnings.add(
            'Lit is in dev mode. Not recommended for production! See https://lit.dev/msg/dev-mode for more information.'
          );
          // This is related to SSR. I'm not sure how to fix this other than using the unbundled "/dist", but for some reason, that breaks singleton patterns when using esbuild plugin with Web Test Runner.
          g.litIssuedWarnings.add(
            'Multiple versions of Lit loaded. Loading multiple versions is not recommended. See https://lit.dev/msg/multiple-versions for more information.'
          )

          window.serverComponents = [
            ${serverComponents.map(str => `"${str}"`).join(',\n')}
          ]

          window.clientComponents = [
            ${componentImports.map(str => `"${str}"`).join(',\n')}
          ]

          window.CSR_ONLY = ${process.env['CSR_ONLY'] === 'true'}
          window.SSR_ONLY = ${process.env['SSR_ONLY'] === 'true'}
        </script>

        <script type="module">
          ;(async () => {
            await import("/dist-cdn/utilities/ssr-hydration.js")
            await Promise.allSettled(window.clientComponents.map(str => import(str)));
          })()
        </script>
        <script type="module" src="${testFramework}"></script>
      </head>
      <body>
      </body>
    </html>
  `,
  // Create a named group for every test file to enable running single tests. If a test file is `split-panel.test.ts`
  // then you can run `npm run test -- --group split-panel` to run only that component's tests.
  groups: globbySync('src/**/*.test.ts').map(path => {
    const groupName = path.match(/^.*\/(?<fileName>.*)\.test\.ts/).groups.fileName;
    return {
      name: groupName,
      files: path,
    };
  }),
};
