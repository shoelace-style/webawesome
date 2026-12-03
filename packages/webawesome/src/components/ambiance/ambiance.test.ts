import { expect, waitUntil } from '@open-wc/testing';
import { html } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
import type WaAmbiance from './ambiance.js';

const NAMES = ['1', '2', '3', '4', '5', 'accent', 'lightest', 'darkest'];
const ALL_PROPERTIES = NAMES.flatMap(name => [`--ambiance-${name}`, `--ambiance-on-${name}`]);

const GRAY = '#999999';
const RED = '#c00000';
const WHITE = '#ffffff';
const BLACK = '#000000';
const BLUE = '#1e40af';
const YELLOW = '#ffd600';
const MAGENTA = '#ff00ff';

/** Draws vertical stripes of the given widths in pixels and one-pixel specks on the top row. Returns a PNG data URL. */
function makeImage(stripes: [color: string, width: number][], specks: string[] = []) {
  const canvas = document.createElement('canvas');
  canvas.width = stripes.reduce((sum, [, width]) => sum + width, 0);
  canvas.height = 10;
  const context = canvas.getContext('2d')!;
  let x = 0;
  for (const [color, width] of stripes) {
    context.fillStyle = color;
    context.fillRect(x, 0, width, canvas.height);
    x += width;
  }
  specks.forEach((color, index) => {
    context.fillStyle = color;
    context.fillRect(index, 0, 1, 1);
  });
  return canvas.toDataURL('image/png');
}

// Red is drawn first, but gray covers the most area. 25% red, 60% gray, 10% white, 5% black.
const BLOCKS = makeImage([
  [RED, 5],
  [GRAY, 12],
  [WHITE, 2],
  [BLACK, 1],
]);
const SOLID_BLUE = makeImage([[BLUE, 10]]);
const SOLID_YELLOW = makeImage([[YELLOW, 10]]);
const SOLID_RED = makeImage([[RED, 10]]);

// 60px wide, so each pixel column is under 2% of the image. Magenta is the most vivid but covers too little. Red is
// more vivid than the muted blue that covers far more.
const MUTED_BLUE = '#4060a0';
const ACCENT_TEST = makeImage([
  [MAGENTA, 1],
  [RED, 6],
  [MUTED_BLUE, 40],
  [GRAY, 13],
]);

// Nearly equal chroma (about 0.18 each). The slightly less vivid orange covers three times the area.
const ORANGE = '#f67c00';
const DARK_RED = '#b4220e';
const NEAR_TIE = makeImage([
  [DARK_RED, 10],
  [ORANGE, 30],
  [GRAY, 20],
]);

// 60x10 with one white and one black pixel. Each covers under 1%, so neither can be the lightest or darkest color.
const SPECKS = makeImage(
  [
    [YELLOW, 20],
    [BLUE, 40],
  ],
  [WHITE, BLACK],
);

// A black and white image. The smaller block has a faint tint, like compression noise.
const MID_GRAY = '#808080';
const GRAYSCALE = makeImage([
  [MID_GRAY, 40],
  ['#7f8183', 20],
]);

const TRANSPARENT = makeImage([['transparent', 10]]);
const PARTLY_TRANSPARENT = makeImage([
  ['transparent', 30],
  [BLUE, 10],
]);

const tick = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));

/** Counts events of this type dispatched by the element itself. */
function countEvents(el: HTMLElement, type: string) {
  const counter = { count: 0 };
  el.addEventListener(type, event => {
    if (event.target === el) counter.count++;
  });
  return counter;
}

/** Returns an image that has finished loading (or failing) before it's used. */
async function preloadedImage(src: string) {
  const img = document.createElement('img');
  img.alt = '';
  const settled = new Promise(resolve => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
  img.src = src;
  await settled;
  return img;
}

/** Resolves with the next event of this type dispatched by the element itself, not a descendant. */
function nextEvent(el: HTMLElement, type: string) {
  return new Promise<Event>(resolve => {
    const handler = (event: Event) => {
      if (event.target === el) {
        el.removeEventListener(type, handler);
        resolve(event);
      }
    };
    el.addEventListener(type, handler);
  });
}

async function setSource(el: WaAmbiance, src: string, img = el.querySelector('img')!) {
  const load = nextEvent(el, 'wa-load');
  img.src = src;
  await load;
}

/** Whether two hex colors match within a small tolerance per channel. */
function isClose(actual: string, expected: string) {
  const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.trim().slice(i, i + 2), 16));
  const b = channels(expected);
  return channels(actual).every((value, i) => Math.abs(value - b[i]) <= 3);
}

function expectColor(actual: string, expected: string) {
  expect(isClose(actual, expected), `${actual} should be close to ${expected}`).to.be.true;
}

/** Resolves a color custom property inside an element to a hex color by painting it. */
function resolvedColor(el: Element, name: string) {
  const probe = document.createElement('span');
  probe.style.color = `var(${name})`;
  el.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  const context = document.createElement('canvas').getContext('2d')!;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return '#' + [r, g, b].map(value => value.toString(16).padStart(2, '0')).join('');
}

function contrastRatio(first: string, second: string) {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => {
      const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const inline = (el: HTMLElement, name: string) => el.style.getPropertyValue(name);
const computed = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();

describe('<wa-ambiance>', () => {
  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      it('should be accessible', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="Album cover" /></wa-ambiance>`);
        await setSource(el, BLOCKS);
        await expect(el).to.be.accessible();
      });

      it('should show the defaults before an image loads', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await el.updateComplete;

        for (const name of ALL_PROPERTIES) {
          expect(inline(el, name)).to.equal('');
        }
        expect(el.palette).to.deep.equal([]);
        expect(el.matches(':state(loaded)')).to.be.false;
        expect(el.matches(':state(error)')).to.be.false;
        expect(computed(el, '--ambiance-1')).to.equal(computed(el, '--wa-color-neutral-fill-quiet'));
        expect(computed(el, '--ambiance-accent')).to.equal(computed(el, '--wa-color-brand-fill-loud'));
      });

      it('should extract colors and emit wa-load', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, BLOCKS);

        expect(el.matches(':state(loaded)')).to.be.true;
        for (const name of ALL_PROPERTIES) {
          expect(inline(el, name), name).to.match(/^#[0-9a-f]{6}$/);
        }
        expectColor(inline(el, '--ambiance-1'), GRAY);
        expectColor(inline(el, '--ambiance-2'), RED);
        expectColor(inline(el, '--ambiance-3'), WHITE);
        expectColor(inline(el, '--ambiance-4'), BLACK);
        expect(inline(el, '--ambiance-on-1')).to.equal('#000000');
        expect(inline(el, '--ambiance-on-2')).to.equal('#ffffff');
        expect(inline(el, '--ambiance-on-3')).to.equal('#000000');
        expect(inline(el, '--ambiance-on-4')).to.equal('#ffffff');
      });

      it('should order colors by area', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, BLOCKS);

        const proportions = el.palette.map(color => color.proportion);
        expectColor(el.palette[0].color, GRAY);
        expect(proportions[0]).to.be.closeTo(0.6, 0.01);
        expect(proportions).to.deep.equal([...proportions].sort((a, b) => b - a));
      });

      it('should repeat the last color when the image has fewer than five', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);

        await setSource(el, BLOCKS);
        expect(el.palette.length).to.equal(4);
        expect(inline(el, '--ambiance-5')).to.equal(inline(el, '--ambiance-4'));

        await setSource(el, SOLID_BLUE);
        expect(el.palette.length).to.equal(1);
        expectColor(el.palette[0].color, BLUE);
        expect(el.palette[0].on).to.equal('#ffffff');
        for (const name of ['2', '3', '4', '5']) {
          expect(inline(el, `--ambiance-${name}`)).to.equal(inline(el, '--ambiance-1'));
          expect(inline(el, `--ambiance-on-${name}`)).to.equal('#ffffff');
        }
      });

      it('should pick the accent, lightest, and darkest colors', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, BLOCKS);

        expectColor(inline(el, '--ambiance-accent'), RED);
        expect(inline(el, '--ambiance-on-accent')).to.equal('#ffffff');
        expectColor(inline(el, '--ambiance-lightest'), WHITE);
        expect(inline(el, '--ambiance-on-lightest')).to.equal('#000000');
        expectColor(inline(el, '--ambiance-darkest'), BLACK);
        expect(inline(el, '--ambiance-on-darkest')).to.equal('#ffffff');
      });

      it('should expose the accent, lightest, and darkest colors as properties', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        const names = ['accent', 'lightest', 'darkest'] as const;

        for (const name of names) {
          expect(el[name], name).to.be.null;
        }

        await setSource(el, BLOCKS);
        for (const name of names) {
          expect(el[name]!.color, name).to.equal(inline(el, `--ambiance-${name}`));
          expect(el[name]!.on, name).to.equal(inline(el, `--ambiance-on-${name}`));
        }

        el.querySelector('img')!.remove();
        await waitUntil(() => !el.matches(':state(loaded)'));
        for (const name of names) {
          expect(el[name], name).to.be.null;
        }
      });

      it('should pick the most vivid color that covers at least 2% of the image as the accent', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, ACCENT_TEST);

        expectColor(inline(el, '--ambiance-1'), MUTED_BLUE);
        expectColor(inline(el, '--ambiance-accent'), RED);
      });

      describe('source discovery', () => {
        it('should use an image nested in another element', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance
              ><div>
                <p><img alt="" /></p></div
            ></wa-ambiance>`,
          );
          await setSource(el, SOLID_BLUE);
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });

        it('should use an image inside a picture element', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance
              ><picture><img alt="" /></picture
            ></wa-ambiance>`,
          );
          await setSource(el, SOLID_BLUE);
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });

        it('should use a hidden image', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" hidden /></wa-ambiance>`);
          await setSource(el, SOLID_BLUE);
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });

        it('should only use the first image', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance><img alt="" class="first" /><img alt="" class="second" /></wa-ambiance>`,
          );
          const first = el.querySelector<HTMLImageElement>('.first')!;
          const second = el.querySelector<HTMLImageElement>('.second')!;
          let loads = 0;
          el.addEventListener('wa-load', () => loads++);

          await setSource(el, SOLID_BLUE, first);
          const secondLoaded = new Promise(resolve => second.addEventListener('load', resolve, { once: true }));
          second.src = SOLID_YELLOW;
          await secondLoaded;
          await new Promise(resolve => setTimeout(resolve, 50));

          expect(loads).to.equal(1);
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });

        it('should use the image marked with data-ambiance-source', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance
              ><img alt="" class="first" /><img alt="" class="second" data-ambiance-source
            /></wa-ambiance>`,
          );
          const first = el.querySelector<HTMLImageElement>('.first')!;
          const second = el.querySelector<HTMLImageElement>('.second')!;

          first.src = SOLID_BLUE;
          await setSource(el, SOLID_YELLOW, second);
          expectColor(inline(el, '--ambiance-1'), YELLOW);

          // Moving the marker switches the source.
          const load = nextEvent(el, 'wa-load');
          second.removeAttribute('data-ambiance-source');
          first.setAttribute('data-ambiance-source', '');
          await load;
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });
      });

      it('should re-extract when the source changes without resetting in between', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, SOLID_BLUE);

        const resets: string[] = [];
        const observer = new MutationObserver(records => {
          for (const record of records) {
            if (!record.oldValue?.includes('--ambiance-1')) resets.push(record.oldValue ?? '');
          }
          if (!el.matches(':state(loaded)')) resets.push('not loaded');
        });
        observer.observe(el, { attributes: true, attributeFilter: ['style'], attributeOldValue: true });

        await setSource(el, SOLID_YELLOW);
        observer.disconnect();

        expect(resets).to.deep.equal([]);
        expectColor(inline(el, '--ambiance-1'), YELLOW);
        expect(inline(el, '--ambiance-on-1')).to.equal('#000000');
      });

      it('should end with the last image when the source changes quickly', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        const img = el.querySelector('img')!;
        await setSource(el, SOLID_BLUE);

        // Swap again right after the next image loads, while its extraction is still in flight.
        img.addEventListener('load', () => (img.src = SOLID_RED), { once: true });
        img.src = SOLID_YELLOW;
        await waitUntil(() => isClose(inline(el, '--ambiance-1'), RED));
        await new Promise(resolve => setTimeout(resolve, 50));

        expectColor(inline(el, '--ambiance-1'), RED);
        expectColor(el.palette[0].color, RED);
      });

      it('should emit wa-error and restore the defaults for a broken image', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, BLOCKS);

        const error = nextEvent(el, 'wa-error');
        el.querySelector('img')!.src = 'data:image/png;base64,broken';
        await error;

        expect(el.matches(':state(error)')).to.be.true;
        expect(el.matches(':state(loaded)')).to.be.false;
        expect(el.palette).to.deep.equal([]);
        for (const name of ALL_PROPERTIES) {
          expect(inline(el, name)).to.equal('');
        }
      });

      it('should read later images after a cross-origin image fails', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        const otherHost = location.hostname === 'localhost' ? '127.0.0.1' : 'localhost';

        // Without a crossorigin attribute, an image from another origin can be shown but not read.
        const error = nextEvent(el, 'wa-error');
        el.querySelector('img')!.src =
          `${location.protocol}//${otherHost}:${location.port}/docs/assets/images/walk.gif`;
        await error;

        await setSource(el, SOLID_BLUE);
        expectColor(inline(el, '--ambiance-1'), BLUE);
      });

      it('should restore the defaults without an error when the image is removed', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, BLOCKS);
        let errors = 0;
        el.addEventListener('wa-error', () => errors++);

        el.querySelector('img')!.remove();
        await waitUntil(() => !el.matches(':state(loaded)'));

        expect(errors).to.equal(0);
        expect(el.matches(':state(error)')).to.be.false;
        expect(el.palette).to.deep.equal([]);
        for (const name of ALL_PROPERTIES) {
          expect(inline(el, name)).to.equal('');
        }
      });

      it('should extract from an image that loaded before the component connected', async () => {
        const container = await fixture<HTMLDivElement>(html`<div></div>`);
        const img = document.createElement('img');
        img.alt = '';
        img.src = SOLID_BLUE;
        await img.decode();
        expect(img.complete).to.be.true;

        const el = document.createElement('wa-ambiance');
        el.append(img);
        const load = nextEvent(el, 'wa-load');
        container.append(el);
        await load;

        expect(el.matches(':state(loaded)')).to.be.true;
        expectColor(inline(el, '--ambiance-1'), BLUE);
      });

      it('should ignore color specks when picking the lightest and darkest colors', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, SPECKS);

        expectColor(inline(el, '--ambiance-lightest'), YELLOW);
        expectColor(inline(el, '--ambiance-darkest'), BLUE);
      });

      it('should pick the more common color when two are nearly as vivid', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, NEAR_TIE);

        expectColor(inline(el, '--ambiance-accent'), ORANGE);
      });

      it('should use the most common color as the accent when no color is vivid', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, GRAYSCALE);

        expectColor(inline(el, '--ambiance-1'), MID_GRAY);
        expect(inline(el, '--ambiance-accent')).to.equal(inline(el, '--ambiance-1'));
      });

      it('should wait for a real image when the image is fully transparent', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        const img = el.querySelector('img')!;
        const loads = countEvents(el, 'wa-load');
        const errors = countEvents(el, 'wa-error');

        const loaded = new Promise(resolve => img.addEventListener('load', resolve, { once: true }));
        img.src = TRANSPARENT;
        await loaded;
        await tick(300);

        expect(loads.count).to.equal(0);
        expect(errors.count).to.equal(0);
        expect(el.matches(':state(loaded)')).to.be.false;
        expect(el.matches(':state(error)')).to.be.false;
        for (const name of ALL_PROPERTIES) {
          expect(inline(el, name)).to.equal('');
        }

        await setSource(el, SOLID_BLUE);
        expectColor(inline(el, '--ambiance-1'), BLUE);
      });

      it('should ignore transparent pixels', async () => {
        const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
        await setSource(el, PARTLY_TRANSPARENT);

        expect(el.palette.length).to.equal(1);
        expectColor(el.palette[0].color, BLUE);
        expect(el.palette[0].proportion).to.equal(1);
      });

      describe('source tracking', () => {
        it('should reset when a nested image is removed', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance
              ><div><img alt="" /></div
            ></wa-ambiance>`,
          );
          await setSource(el, SOLID_BLUE);

          el.querySelector('img')!.remove();
          await waitUntil(() => !el.matches(':state(loaded)'));
          expect(inline(el, '--ambiance-1')).to.equal('');
        });

        it('should use the next image when a nested first image is removed', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance
              ><div><img alt="" class="first" /></div>
              <img alt="" class="second"
            /></wa-ambiance>`,
          );
          const second = el.querySelector<HTMLImageElement>('.second')!;
          await setSource(el, SOLID_BLUE, el.querySelector<HTMLImageElement>('.first')!);
          const secondLoaded = new Promise(resolve => second.addEventListener('load', resolve, { once: true }));
          second.src = SOLID_YELLOW;
          await secondLoaded;

          el.querySelector('.first')!.remove();
          await waitUntil(() => isClose(inline(el, '--ambiance-1'), YELLOW));
        });

        it('should reset without an error when the image loses its src', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
          await setSource(el, SOLID_BLUE);
          const errors = countEvents(el, 'wa-error');

          el.querySelector('img')!.removeAttribute('src');
          await waitUntil(() => !el.matches(':state(loaded)'));
          await tick();

          expect(errors.count).to.equal(0);
          expect(el.matches(':state(error)')).to.be.false;
          expect(inline(el, '--ambiance-1')).to.equal('');
        });

        it('should extract a preloaded image appended into a nested element', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><div></div></wa-ambiance>`);
          const img = await preloadedImage(SOLID_BLUE);
          const load = nextEvent(el, 'wa-load');
          el.querySelector('div')!.append(img);
          await load;
          expectColor(inline(el, '--ambiance-1'), BLUE);
        });

        it('should extract an image that loaded while the component was detached', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
          const parent = el.parentElement!;
          const img = el.querySelector('img')!;
          await setSource(el, SOLID_BLUE);

          el.remove();
          const loaded = new Promise(resolve => img.addEventListener('load', resolve, { once: true }));
          img.src = SOLID_YELLOW;
          await loaded;
          parent.append(el);

          await waitUntil(() => isClose(inline(el, '--ambiance-1'), YELLOW));
        });

        it('should emit wa-load once for an image that already loaded', async () => {
          const container = await fixture<HTMLDivElement>(html`<div></div>`);
          await preloadedImage(SOLID_BLUE);

          // A new image with a cached source can be complete right away and still fire load afterward.
          const el = document.createElement('wa-ambiance');
          const img = document.createElement('img');
          img.alt = '';
          img.src = SOLID_BLUE;
          el.append(img);
          const loads = countEvents(el, 'wa-load');

          container.append(el);
          await waitUntil(() => loads.count > 0);
          await tick(300);
          expect(loads.count).to.equal(1);
        });

        it('should read the image again when the same source is set again', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
          const img = el.querySelector('img')!;
          await setSource(el, SOLID_BLUE);

          const loads = countEvents(el, 'wa-load');
          img.src = SOLID_BLUE;
          await waitUntil(() => loads.count > 0);
          await tick(300);
          expect(loads.count).to.equal(1);
        });

        it('should emit wa-error again when a failed source is retried', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /></wa-ambiance>`);
          const img = el.querySelector('img')!;
          const failed = nextEvent(el, 'wa-error');
          img.src = '/does-not-exist.png';
          await failed;

          const errors = countEvents(el, 'wa-error');
          img.src = '/does-not-exist.png';
          await waitUntil(() => errors.count > 0);
          await tick(300);
          expect(errors.count).to.equal(1);
        });

        it('should not read the image again when other content changes', async () => {
          const el = await fixture<WaAmbiance>(html`<wa-ambiance><img alt="" /><span></span></wa-ambiance>`);
          const img = el.querySelector('img')!;
          await setSource(el, SOLID_BLUE);

          // Some browsers read a finished image first and fire its load event afterward.
          await tick();

          let decodes = 0;
          const decode = img.decode.bind(img);
          img.decode = () => {
            decodes++;
            return decode();
          };
          const loads = countEvents(el, 'wa-load');

          el.querySelector('span')!.textContent = '0:42';
          el.append(document.createElement('p'));
          await tick();
          expect(decodes).to.equal(0);
          expect(loads.count).to.equal(0);
        });

        it('should emit wa-error once for an image that already failed', async () => {
          const container = await fixture<HTMLDivElement>(html`<div></div>`);
          await preloadedImage('/does-not-exist.png');

          const el = document.createElement('wa-ambiance');
          const img = document.createElement('img');
          img.alt = '';
          img.src = '/does-not-exist.png';
          el.append(img);
          const errors = countEvents(el, 'wa-error');

          container.append(el);
          await waitUntil(() => errors.count > 0);
          await tick(300);
          expect(errors.count).to.equal(1);
        });

        it('should ignore images that belong to a nested ambiance', async () => {
          const el = await fixture<WaAmbiance>(html`
            <wa-ambiance class="outer">
              <wa-ambiance class="inner"><img alt="" class="inner-image" /></wa-ambiance>
              <img alt="" class="outer-image" />
            </wa-ambiance>
          `);
          const inner = el.querySelector<WaAmbiance>('.inner')!;
          const outerErrors = countEvents(el, 'wa-error');

          await setSource(el, SOLID_YELLOW, el.querySelector<HTMLImageElement>('.outer-image')!);
          await setSource(inner, SOLID_BLUE);
          expectColor(inline(el, '--ambiance-1'), YELLOW);
          expectColor(inline(inner, '--ambiance-1'), BLUE);

          const innerError = nextEvent(inner, 'wa-error');
          inner.querySelector('img')!.src = 'data:image/png;base64,broken';
          await innerError;
          await tick();
          expect(outerErrors.count).to.equal(0);
          expect(el.matches(':state(loaded)')).to.be.true;
        });
      });

      describe('recolor="brand"', () => {
        it('should recolor the brand tokens only while loaded', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance recolor="brand"><img alt="" /><span>Content</span></wa-ambiance>`,
          );
          const child = el.querySelector('span')!;
          const themeValue = computed(el.parentElement!, '--wa-color-brand-fill-loud');
          expect(computed(child, '--wa-color-brand-fill-loud')).to.equal(themeValue);

          await setSource(el, BLOCKS);
          expectColor(resolvedColor(child, '--wa-color-brand-fill-loud'), inline(el, '--ambiance-accent'));
          expect(resolvedColor(child, '--wa-color-brand-on-loud')).to.equal('#ffffff');

          el.removeAttribute('recolor');
          await el.updateComplete;
          expect(computed(child, '--wa-color-brand-fill-loud')).to.equal(themeValue);
        });

        it('should win over a theme class on the host', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance recolor="brand" class="wa-dark"><img alt="" /><span>Content</span></wa-ambiance>`,
          );
          const child = el.querySelector('span')!;
          const themeFill = resolvedColor(child, '--wa-color-brand-fill-loud');
          await setSource(el, BLOCKS);
          expect(resolvedColor(child, '--wa-color-brand-fill-loud')).to.not.equal(themeFill);
        });

        it('should keep the loud fill visible and its text readable in light and dark', async () => {
          const el = await fixture<WaAmbiance>(
            html`<wa-ambiance recolor="brand"><img alt="" /><span>Content</span></wa-ambiance>`,
          );
          const child = el.querySelector('span')!;
          const accents = [
            ['pale blue', '#dfe4f9'],
            ['yellow', '#f9cd35'],
            ['near black', '#101019'],
            ['mid pink', '#c34b78'],
            ['mid teal', '#00967a'],
            ['pure blue', '#0000ff'],
            ['navy', '#1e40af'],
          ];

          for (const scheme of ['wa-light', 'wa-dark']) {
            el.className = scheme;
            for (const [name, accent] of accents) {
              await setSource(el, makeImage([[accent, 10]]));
              const surface = resolvedColor(child, '--wa-color-surface-default');
              const fill = resolvedColor(child, '--wa-color-brand-fill-loud');
              const onFill = resolvedColor(child, '--wa-color-brand-on-loud');
              expect(contrastRatio(fill, surface), `${name} fill, ${scheme}`).to.be.at.least(3);
              expect(contrastRatio(onFill, fill), `${name} text, ${scheme}`).to.be.at.least(4.5);
            }
          }
        });
      });
    });
  }
});
