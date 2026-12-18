import type { ImportManifest } from '../import-manifest.js';
import { setImportManifest, startLoader } from '../utilities/autoloader.js';

/**
 * What every loader entry point runs. Each entry point imports the manifest itself and passes it in: the import has to
 * stay in the entry point's own file, and code that two entry points share is moved into a chunk.
 */
export function start(manifest: ImportManifest) {
  setImportManifest(manifest);
  startLoader();

  // Remove `wa-cloak` when the autoloader finishes OR after two seconds. This prevents the entire screen from flashing
  // when unregistered components get added later on.
  Promise.race([
    new Promise(resolve => document.addEventListener('wa-discovery-complete', resolve)),
    new Promise(resolve => setTimeout(resolve, 2000)),
  ]).then(() => {
    document.querySelectorAll('.wa-cloak').forEach(el => el.classList.remove('wa-cloak'));
  });
}
