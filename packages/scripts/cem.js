import { cemInheritancePlugin } from '@wc-toolkit/cem-inheritance';
import { cemValidatorPlugin } from '@wc-toolkit/cem-validator';
import { jsxTypesPlugin } from '@wc-toolkit/jsx-types';
import { getTsProgram, typeParserPlugin } from '@wc-toolkit/type-parser';
import { parse } from 'comment-parser';
import { customElementJetBrainsPlugin } from 'custom-element-jet-brains-integration';
import { customElementSveltePlugin } from 'custom-element-svelte-integration';
import { customElementVsCodePlugin } from 'custom-element-vs-code-integration';
import { customElementVuejsPlugin } from 'custom-element-vuejs-integration';
import fs from 'fs';
import * as path from 'node:path';
import { pascalCase } from 'pascal-case';
import { BASE_PART } from './check-css-parts.js';
import { getCorePackageDir } from './utils.js';

// The manifest always carries the core package's data, and Pro's manifest does too.
const packageDir = getCorePackageDir();
const packageData = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
const { name, description, version, author, homepage, license } = packageData;
const outdir = 'dist-cdn';
const SIZE_SCALE = "'xs' | 's' | 'm' | 'l' | 'xl'";

// The package directory with forward slashes and a trailing slash
const packageRoot = packageDir.replaceAll(path.sep, '/').replace(/\/*$/, '/');

/**
 * Makes an absolute module path relative to the package directory, keeping a leading slash if it has one. Other paths
 * are returned as is.
 */
function fromPackageRoot(modulePath) {
  const slash = modulePath?.startsWith(`/${packageRoot}`) ? '/' : '';
  const absolute = modulePath?.slice(slash.length);

  return absolute?.toLowerCase().startsWith(packageRoot.toLowerCase())
    ? slash + absolute.slice(packageRoot.length)
    : modulePath;
}

function replace(string, terms) {
  terms.forEach(({ from, to }) => {
    string = string?.replace(from, to);
  });

  return string;
}

export default {
  // `src/components/**/*.ts` will ignore src/internal breaking inheritance chains.
  globs: ['src/**/*.ts'],
  exclude: ['**/*.styles.ts', '**/*.test.ts'],
  litelement: true,
  dependencies: true,
  packagejson: false,
  outdir,
  // Give the plugin access to the TypeScript type checker
  overrideModuleCreation({ ts, globs }) {
    const program = getTsProgram(ts, globs, 'tsconfig.json');
    return program.getSourceFiles().filter(sf => globs.find(glob => sf.fileName.includes(glob)));
  },

  plugins: [
    typeParserPlugin(),
    // Append package data
    {
      name: 'wa-package-data',
      packageLinkPhase({ customElementsManifest }) {
        customElementsManifest.package = { name, description, version, author, homepage, license };
      },
    },

    cemInheritancePlugin({
      fileName: 'custom-elements.json',
      outdir,
    }),

    // Parse custom jsDoc tags
    {
      name: 'wa-custom-tags',
      analyzePhase({ ts, node, moduleDoc }) {
        switch (node.kind) {
          case ts.SyntaxKind.ClassDeclaration: {
            const className = node.name.getText();
            const classDoc = moduleDoc?.declarations?.find(declaration => declaration.name === className);
            const customTags = ['dependency', 'documentation', 'since', 'status', 'title', 'ssr'];
            let customComments = '/**';

            node.jsDoc?.forEach(jsDoc => {
              jsDoc?.tags?.forEach(tag => {
                const tagName = tag.tagName.getText();

                if (customTags.includes(tagName)) {
                  customComments += `\n * @${tagName} ${tag.comment}`;
                }
              });
            });

            // This is what allows us to map JSDOC comments to ReactWrappers.
            classDoc['jsDoc'] = node.jsDoc?.map(jsDoc => jsDoc.getFullText()).join('\n');

            const parsed = parse(`${customComments}\n */`);
            parsed[0].tags?.forEach(t => {
              switch (t.tag) {
                // Dependencies
                case 'dependency':
                  if (!Array.isArray(classDoc['dependencies'])) {
                    classDoc['dependencies'] = [];
                  }
                  classDoc['dependencies'].push(t.name);
                  break;

                // Value-only metadata tags
                case 'documentation':
                case 'since':
                case 'status':
                case 'title':
                  classDoc[t.tag] = t.name;
                  break;

                // All other tags
                default:
                  if (!Array.isArray(classDoc[t.tag])) {
                    classDoc[t.tag] = [];
                  }

                  classDoc[t.tag].push({
                    name: t.name,
                    description: t.description,
                    type: t.type || undefined,
                  });
              }
            });
          }
        }
      },
    },

    {
      name: 'wa-react-event-names',
      analyzePhase({ ts, node, moduleDoc }) {
        switch (node.kind) {
          case ts.SyntaxKind.ClassDeclaration: {
            const className = node.name.getText();
            const classDoc = moduleDoc?.declarations?.find(declaration => declaration.name === className);

            if (classDoc?.events) {
              classDoc.events.forEach(event => {
                if (!event.name) return;
                event.reactName = `on${pascalCase(event.name)}`;
                event.eventName = `${pascalCase(event.name)}Event`;
              });
            }
          }
        }
      },
    },
    {
      // Flag legacy duplicate parts in the manifest so editors and other CEM consumers see the
      // deprecation, not just the docs: `base` and the forwarded names built on it (`close-button__base`,
      // `base__popup`) everywhere, and `label` on form controls that also expose the canonical
      // `form-control-label`.
      name: 'wa-deprecate-legacy-parts',
      packageLinkPhase({ customElementsManifest }) {
        customElementsManifest?.modules?.forEach(mod => {
          mod.declarations?.forEach(declaration => {
            // We can only tell both parts exist on the component, not that they're on the same element
            // (the manifest doesn't track that). True for every form control today; revisit if one ever
            // adds a `label` that isn't the form-control label.
            const hasFormControlLabel = declaration.cssParts?.some(part => part.name === 'form-control-label');
            declaration.cssParts?.forEach(part => {
              if (BASE_PART.test(part.name)) {
                part.deprecated =
                  'Use the part named after the component instead. This part will be removed in a future major version.';
              }
              if (part.name === 'label' && hasFormControlLabel) {
                part.deprecated =
                  'Use the `form-control-label` part instead. This part will be removed in a future major version.';
              }
            });
          });
        });
      },
    },
    {
      name: 'wa-translate-module-paths',
      packageLinkPhase({ customElementsManifest }) {
        customElementsManifest?.modules?.forEach(mod => {
          //
          // CEM paths look like this:
          //
          //  src/components/button/button.ts
          //
          // or, on Windows, like this:
          //
          //  C:/path/to/webawesome/src/components/button/button.ts
          //
          // But we want them to look like this:
          //
          //  components/button/button.js
          //
          const terms = [
            { from: /^src\//, to: '' }, // Strip the src/ prefix
            { from: /\.(t|j)sx?$/, to: '.js' }, // Convert .ts to .js
          ];

          mod.path = replace(fromPackageRoot(mod.path), terms);

          for (const ex of mod.exports ?? []) {
            ex.declaration.module = replace(fromPackageRoot(ex.declaration.module), terms);
          }

          for (const dec of mod.declarations ?? []) {
            if (dec.kind === 'class') {
              for (const member of dec.members ?? []) {
                if (member.inheritedFrom) {
                  member.inheritedFrom.module = replace(fromPackageRoot(member.inheritedFrom.module), terms);
                }
              }

              // These two are left as the analyzer wrote them, apart from an absolute path
              if (dec.superclass?.module) {
                dec.superclass.module = fromPackageRoot(dec.superclass.module);
              }
              for (const attribute of dec.attributes ?? []) {
                if (attribute.inheritedFrom?.module) {
                  attribute.inheritedFrom.module = fromPackageRoot(attribute.inheritedFrom.module);
                }
              }
            }
          }
        });
      },
    },
    // Filter out events without names (these come from code analysis detecting
    // dispatchEvent() calls, but lack the event name that comes from @event JSDoc tags)
    {
      name: 'wa-filter-unnamed-events',
      packageLinkPhase({ customElementsManifest }) {
        customElementsManifest?.modules?.forEach(mod => {
          mod.declarations?.forEach(dec => {
            if (dec.kind === 'class' && dec.events) {
              dec.events = dec.events.filter(event => event.name);
            }
          });
        });
      },
    },

    // Generate JSX types (see https://wc-toolkit.com/integrations/jsx/)
    jsxTypesPlugin({
      fileName: 'custom-elements-jsx.d.ts',
      outdir,
      defaultExport: true,
      includeDefaultDOMEvents: true,
      componentTypePath: (name, tag, modulePath) => {
        if (!tag) {
          return `./${modulePath}`;
        }
        const unprefixedTag = tag.replace('wa-', '');
        return `./components/${unprefixedTag}/${unprefixedTag}.js`;
      },
    }),

    //
    // TODO - figure out why this broke when events were updated
    //
    customElementVuejsPlugin({
      outdir: './dist-cdn/types/vue',
      fileName: 'index.d.ts',
      componentTypePath: (_, tag) => `../../components/${tag.replace('wa-', '')}/${tag.replace('wa-', '')}.js`,
    }),
    customElementSveltePlugin({
      outdir: './dist-cdn/types/svelte',
      fileName: 'index.d.ts',
    }),

    // Publish only the current size scale. Runs after the TypeScript outputs above so their types
    // still accept the deprecated long-form values, and before the editor data below.
    {
      name: 'wa-current-size-scale',
      packageLinkPhase({ customElementsManifest }) {
        const deprecated = /'(small|medium|large)'/;
        const sentence =
          /\s*The long-form values `small`, `medium`, and `large` are deprecated; use `s`, `m`, and `l` instead\./;
        customElementsManifest?.modules?.forEach(mod => {
          mod.declarations?.forEach(declaration => {
            [...(declaration.attributes ?? []), ...(declaration.members ?? [])].forEach(item => {
              if (item.name !== 'size') return;
              for (const key of ['type', 'parsedType']) {
                if (deprecated.test(item[key]?.text ?? '')) item[key].text = SIZE_SCALE;
              }
              if (item.description) item.description = item.description.replace(sentence, '');
            });
          });
        });
      },
    },

    // Generate custom VS Code data
    customElementVsCodePlugin({
      outdir,
      cssFileName: null,
      referencesTemplate: (_, tag) => [
        {
          name: 'Documentation',
          url: `https://webawesome.com/docs/components/${tag.replace('wa-', '')}`,
        },
      ],
    }),

    // Generate custom JetBrains data
    customElementJetBrainsPlugin({
      outdir,
      excludeCss: true,
      packageJson: false,
      referencesTemplate: (_, tag) => {
        return {
          name: 'Documentation',
          url: `https://webawesome.com/docs/components/${tag.replace('wa-', '')}`,
        };
      },
    }),
    // cemValidatorPlugin({
    //   cemFileName: "./dist-cdn/custom-elements.json"
    // }),
  ],
};
