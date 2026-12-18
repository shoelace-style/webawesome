import type { ImportManifest } from '../import-manifest.js';
import { getBasePath } from './base-path.js';

let importManifest: ImportManifest | undefined;
const preloadedFiles = new Set<string>();

/**
 * Tells the autoloader which files each component imports. The loader entry points call this with the list the build
 * generates. The list is only a hint: without it, or in a browser without `modulepreload`, components still load.
 */
export function setImportManifest(manifest: ImportManifest) {
  importManifest = manifest;
}

/**
 * Asks the browser to fetch a component's chunks now. Otherwise it only finds out about them once the component's
 * entry point has arrived, which costs a round trip. The files are fetched, not run: the `import()` that follows still
 * decides what runs and in which order.
 */
function preloadImports(tagWithoutPrefix: string) {
  const indexes = importManifest?.components[tagWithoutPrefix];

  if (!indexes || !document.createElement('link').relList?.supports?.('modulepreload')) {
    return;
  }

  for (const index of indexes) {
    const file = importManifest!.files[index];

    if (!file || preloadedFiles.has(file)) {
      continue;
    }

    preloadedFiles.add(file);

    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.href = getBasePath(file);
    // The module stays in the browser's module map, so the element has no use once the fetch settles
    link.addEventListener('load', () => link.remove());
    link.addEventListener('error', () => link.remove());
    document.head.append(link);
  }
}

const observer = new MutationObserver(mutations => {
  for (const { addedNodes } of mutations) {
    for (const node of addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        discover(node as Element);
      }
    }
  }
});

/** Starts the autoloader. */
export function startLoader() {
  // Initial discovery
  discover(document);

  // Listen for new undefined elements
  observer.observe(document.documentElement, { subtree: true, childList: true });
}

/** Stops the autoloader */
export function stopLoader() {
  observer.disconnect();
}

/**
 * Checks a node for undefined elements and attempts to register them.
 */
export async function discover(root: Document | Element | ShadowRoot) {
  const rootTagName = root instanceof Element ? root.tagName.toLowerCase() : '';
  const rootIsWebAwesomeComponent = rootTagName?.startsWith('wa-');
  const tags = [...root.querySelectorAll(':not(:defined)')]
    .map(el => el.tagName.toLowerCase())
    .filter(tag => tag.startsWith('wa-'));

  // If the root element is an undefined Web Awesome component, add it to the list
  if (rootIsWebAwesomeComponent && !customElements.get(rootTagName)) {
    tags.push(rootTagName);
  }

  // Collect tags from data-wa-preload attributes
  const preloadSelectors = root.querySelectorAll('[data-wa-preload]');
  const preloadRoots =
    root instanceof Element && root.hasAttribute('data-wa-preload') ? [root, ...preloadSelectors] : preloadSelectors;
  for (const el of preloadRoots) {
    tags.push(
      ...(el as Element)
        .getAttribute('data-wa-preload')!
        .split(/\s+/)
        .filter(tag => tag.startsWith('wa-')),
    );
  }

  // Make the list unique
  const tagsToRegister = [...new Set(tags)];

  const imports = await Promise.allSettled(tagsToRegister.map(tagName => register(tagName)));

  // When an import fails, show a warning
  for (const imp of imports) {
    if (imp.status === 'rejected') {
      console.warn(imp.reason); // eslint-disable-line no-console
    }
  }

  // Wait a cycle to allow the first Lit update to run
  await new Promise(requestAnimationFrame);

  // Dispatch an event when discovery is complete.
  root.dispatchEvent(
    new CustomEvent('wa-discovery-complete', {
      bubbles: false,
      cancelable: false,
      composed: true,
    }),
  );
}

/**
 * Registers an element by tag name.
 */
function register(tagName: string): Promise<void> {
  // If the element is already defined, there's nothing more to do
  if (customElements.get(tagName)) {
    return Promise.resolve();
  }

  const tagWithoutPrefix = tagName.replace(/^wa-/i, '');
  const path = getBasePath(`components/${tagWithoutPrefix}/${tagWithoutPrefix}.js`);

  preloadImports(tagWithoutPrefix);

  // Register it
  return new Promise((resolve, reject) => {
    import(path).then(() => resolve()).catch(() => reject(new Error(`Unable to autoload <${tagName}> from ${path}`)));
  });
}

let _timeout = 2000;

/**
 * Acts as a middleware for Turbo's `turbo:before-render` event to ensure components are auto-loaded before showing the
 * next page, eliminating page-to-page FOUCE in a Turbo environment.
 */
export function preventTurboFouce(timeout = 2000) {
  _timeout = timeout;
  document.addEventListener('turbo:before-render', handleRender);
}

async function handleRender(event: CustomEvent) {
  const newBody = event.detail.newBody;

  event.preventDefault();

  try {
    // Wait until all elements are registered or two seconds, whichever comes first
    await Promise.race([discover(newBody), new Promise(resolve => setTimeout(resolve, _timeout))]);
  } finally {
    event.detail.resume();
  }
}
