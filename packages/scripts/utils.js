import childProcess from 'child_process';
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * The core package's directory. This package sits beside it in the monorepo. Use it for things that are always the
 * core package's (its version, its skill sources). Use getRootDir() for the package being built.
 */
export const getCorePackageDir = () => resolve(__dirname, '..', 'webawesome');

// Helpful directories
// These are all functions because process.env can sometimes get evaluated in a weird order, so this lazy evals.
export const getRootDir = () => process.env.ROOT_DIR || getCorePackageDir();
export const getDistDir = () => process.env.DIST_DIR || join(getRootDir(), 'dist');
export const getCdnDir = () => process.env.CDN_DIR || join(getRootDir(), 'dist-cdn');
export const getDocsDir = () => process.env.DOCS_DIR || join(getRootDir(), 'docs');
export const getSiteDir = () => process.env.SITE_DIR || join(getRootDir(), '_site');
export const getEleventyConfigPath = () => process.env.ELEVENTY_CONFIG_PATH || join(getDocsDir(), '.eleventy.js');

/** The core package name, which the docs and skill sources use for imports. */
export const CORE_PACKAGE_NAME = '@awesome.me/webawesome';

/** The name of the package being built. Pro builds point ROOT_DIR at a folder holding Pro's package.json. */
export const getPackageName = () => JSON.parse(readFileSync(join(getRootDir(), 'package.json'), 'utf-8')).name;

/**
 * Points core package references at another package, so output that ships inside Pro imports from Pro. jsDelivr
 * URLs keep the core name because only core is on the public registry.
 */
export function retargetPackage(text, name) {
  if (name === CORE_PACKAGE_NAME) return text;
  return text.replace(/(?<!cdn\.jsdelivr\.net\/npm\/)@awesome\.me\/webawesome(?![\w-])/g, name);
}

/** Runs retargetPackage on each file in place. A no-op in a core build. */
export function retargetPackageFiles(files, name = getPackageName()) {
  if (name === CORE_PACKAGE_NAME) return;
  for (const file of files) writeFileSync(file, retargetPackage(readFileSync(file, 'utf-8'), name), 'utf-8');
}

/** Lists the .md files in a directory and its subdirectories. */
export const listMarkdownFiles = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const p = join(dir, entry.name);
    return entry.isDirectory() ? listMarkdownFiles(p) : entry.name.endsWith('.md') ? [p] : [];
  });

/**
 * Formats an error for display in dev terminals. 11ty wraps template
 * failures in a TemplateContentRenderError whose `originalError` carries
 * the actionable detail (file path, line, column). For the inner error
 * we prefer `.message` over `.stack` because the message already has
 * everything useful and the stack adds many lines of internal frames.
 */
export function formatError(err) {
  const inner = err?.originalError || err?.cause;
  const innerStr = inner?.message || inner?.stack;
  const outer = err?.message;
  return innerStr && outer && !innerStr.includes(outer)
    ? `${outer}\n\n${innerStr}`
    : innerStr || err?.stack || outer || String(err);
}

/**
 * Runs a script and returns a promise that resolves with the content of stdout when the script exits or rejects with
 * the content of stderr when the script exits with an error.
 */
export function runScript(scriptPath, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const child = childProcess.fork(scriptPath, args, { silent: true, ...options });
    let wasInvoked = false;
    let stderr = '';
    let stdout = '';

    child.on('error', err => {
      if (wasInvoked) {
        return;
      }

      wasInvoked = true;

      reject(err);
    });

    // Capture output
    child.stderr.on('data', data => (stderr += data));
    child.stdout.on('data', data => (stdout += data));

    // execute the callback once the process has finished running
    child.on('exit', code => {
      if (wasInvoked) {
        return;
      }

      wasInvoked = true;

      if (code === 0) {
        // The process exited normally
        resolve(stdout.trim());
      } else {
        // An error code was received
        reject(new Error(stderr));
      }

      child.unref();
    });
  });
}
