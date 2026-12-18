import manifest from './import-manifest.js';
import { start } from './internal/start-loader.js';

export * from './webawesome.js';

start(manifest);
