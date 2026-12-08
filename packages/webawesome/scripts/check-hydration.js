import { check } from '@webawesome/scripts/check-hydration.js';
import { fileURLToPath } from 'node:url';

// Transitional: webawesome-pro imports the checker from this path. Remove this export, and the check below, once it
// imports @webawesome/scripts.
export * from '@webawesome/scripts/check-hydration.js';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await check().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
