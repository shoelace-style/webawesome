// This hydration library needs to happen first, and it needs to be part of our build to modify the LitElement prototype.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js';
import manifest from './import-manifest.js';
import { start } from './internal/start-loader.js';

export * from './webawesome.js';

start(manifest);
