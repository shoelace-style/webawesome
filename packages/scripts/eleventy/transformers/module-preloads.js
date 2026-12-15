import { NodeType } from 'node-html-parser';
import { readImportGraph } from '../../import-graph.js';

const LOADER = /^\/dist\/(webawesome\.(?:ssr-)?loader\.js)$/;

/**
 * Adds a `<link rel="modulepreload">` for every `/dist` module a page is known to load: the autoloader, the components
 * on the page, and everything those import. Without them the browser finds the modules one level of imports at a time.
 * Pages without the autoloader are left alone.
 *
 * @param {object} options
 * @param {string} options.importGraphPath - The graph the component build wrote.
 * @param {string[]} [options.entries] - Modules every page loads from its own scripts, relative to `/dist/`.
 */
export function modulePreloadsTransformer({ importGraphPath, entries = ['webawesome.js'] }) {
  return function (doc) {
    const head = doc.querySelector('head');
    const scripts = doc.querySelectorAll('script[type="module"][src]').map(script => script.getAttribute('src'));
    const loaders = scripts.map(src => src.match(LOADER)?.[1]).filter(Boolean);
    if (!head || loaders.length === 0) return;

    const graph = readImportGraph(importGraphPath);
    const roots = [...loaders, ...entries, ...findComponents(doc).map(name => `components/${name}/${name}.js`)];
    const files = new Set(roots.filter(root => graph[root]).flatMap(root => [root, ...graph[root]]));

    const links = [...files]
      .map(file => `/dist/${file}`)
      .filter(url => !scripts.includes(url))
      .map(url => `<link rel="modulepreload" href="${url}">`);
    head.insertAdjacentHTML('beforeend', links.join('\n'));
  };
}

/** The components the autoloader will register, without the `wa-` prefix (see `src/utilities/autoloader.ts`). */
function findComponents(doc) {
  const tags = new Set();
  const visit = element => {
    for (const child of element.childNodes) {
      if (child.nodeType !== NodeType.ELEMENT_NODE) continue;
      // Fragments inserted by other transformers have no tag name, but hold elements.
      const tag = child.rawTagName?.toLowerCase() ?? '';
      // The autoloader does not look inside templates.
      if (tag === 'template') continue;
      tags.add(tag);
      child
        .getAttribute('data-wa-preload')
        ?.split(/\s+/)
        .forEach(name => tags.add(name));
      visit(child);
    }
  };
  visit(doc);
  return [...tags].filter(tag => tag.startsWith('wa-')).map(tag => tag.slice('wa-'.length));
}
