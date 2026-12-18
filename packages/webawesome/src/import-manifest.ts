/**
 * The files each component's entry point imports. The autoloader uses it to request a component and its chunks
 * together, instead of learning about the chunks only after the entry point arrives.
 */
export interface ImportManifest {
  /** File paths relative to the base path. */
  files: string[];
  /** Indexes into `files`, keyed by tag name without the `wa-` prefix. */
  components: { [name: string]: number[] };
}

//
// Chunk names only exist after a build, so this source file is empty. The build writes the real list to
// `import-manifest.js` in each output directory (see `importManifestPlugin` in `@webawesome/scripts`). With an empty
// list the autoloader behaves as it did before the manifest existed.
//
const manifest: ImportManifest = { files: [], components: {} };

export default manifest;
