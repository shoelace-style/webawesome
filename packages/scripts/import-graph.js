/**
 * What each entry point of the CDN build imports, taken from esbuild's metafile. The bundled build writes it, and the
 * docs read it to emit `<link rel="modulepreload">` (see `eleventy/transformers/module-preloads.js`), so the browser
 * requests a component's chunks with the page instead of finding them one import at a time.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';

/**
 * @typedef {Record<string, string[]>} ImportGraph
 * Entry point to every file it statically imports, directly or not. Paths are relative to the CDN directory, with
 * forward slashes: `{ 'components/button/button.js': ['chunks/chunk.ABC.js', ...] }`.
 */

/** Where the graph for a CDN build lives: beside the directory, not in it, because `dist-cdn` is published whole. */
export function getImportGraphPath(cdnDir) {
  return path.join(path.dirname(path.resolve(cdnDir)), '.cache', 'import-graph.json');
}

/**
 * Dynamic imports are left out: they are lazy on purpose (code grammars, for one).
 *
 * @param {import('esbuild').Metafile} metafile
 * @param {string} cdnDir
 * @returns {ImportGraph}
 */
export function createImportGraph(metafile, cdnDir) {
  const toRelative = file => path.relative(cdnDir, path.resolve(file)).split(path.sep).join('/');
  const { outputs } = metafile;
  const graph = {};

  for (const [output, { entryPoint }] of Object.entries(outputs)) {
    if (!entryPoint || !output.endsWith('.js')) continue;

    const found = new Set();
    const queue = [output];
    for (const file of queue) {
      for (const { path: imported, kind, external } of outputs[file]?.imports ?? []) {
        if (kind !== 'import-statement' || external || imported === output || found.has(imported)) continue;
        found.add(imported);
        queue.push(imported);
      }
    }
    graph[toRelative(output)] = [...found].map(toRelative);
  }

  return graph;
}

/** Writes the graph of a finished bundled build. */
export function writeImportGraph(metafile, cdnDir) {
  const file = getImportGraphPath(cdnDir);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(createImportGraph(metafile, cdnDir)));
}

const cache = new Map();

/**
 * Reads a graph, again only when the file changed. Empty when there is none, so docs built without the components
 * render without hints.
 *
 * @param {string} file
 * @returns {ImportGraph}
 */
export function readImportGraph(file) {
  let mtimeMs;
  try {
    ({ mtimeMs } = statSync(file));
  } catch {
    return {};
  }
  const cached = cache.get(file);
  if (cached?.mtimeMs === mtimeMs) return cached.graph;
  const graph = JSON.parse(readFileSync(file, 'utf8'));
  cache.set(file, { mtimeMs, graph });
  return graph;
}
