import { build } from '@webawesome/scripts/build.js';
import { fileURLToPath } from 'node:url';

// Transitional: webawesome-pro imports the build API from this path. Remove this export, and the check below, once it
// imports @webawesome/scripts.
export * from '@webawesome/scripts/build.js';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build();
}
