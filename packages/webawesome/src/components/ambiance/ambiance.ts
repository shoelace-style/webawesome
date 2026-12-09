import { createColor, getPaletteSync, type Color } from 'colorthief';
import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { WaErrorEvent } from '../../events/error.js';
import { WaLoadEvent } from '../../events/load.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import styles from './ambiance.styles.js';

/** The long side of the downscaled image that gets sampled, in pixels. */
const SAMPLE_SIZE = 64;

/** Colors covering less of the image than this can't be the accent color. */
const MIN_PROPORTION = 0.02;

/** Colors covering less of the image than this can't be the lightest or darkest color. */
const MIN_EXTREME_PROPORTION = 0.01;

/** Each name maps to a --ambiance-[name] and --ambiance-on-[name] custom property pair. */
const PROPERTY_NAMES = ['1', '2', '3', '4', '5', 'accent', 'lightest', 'darkest'];

/** Below this OKLCH chroma, the most vivid color is noise, so the most common color is the accent instead. */
const MIN_ACCENT_CHROMA = 0.03;

/** Colors at least this fraction of the highest chroma count as a tie, and the most common one wins. */
const ACCENT_TIE_RATIO = 0.9;

/** Colors closer than this in OKLab are one color split by the quantizer, so they merge. */
const MERGE_DISTANCE = 0.04;

/** Pixels less opaque than this are skipped. Matches the default in colorthief. */
const ALPHA_THRESHOLD = 125;

/** Canvases shared by every instance, created on first use. */
let canvas: HTMLCanvasElement | undefined;
let stepCanvas: HTMLCanvasElement | undefined;

/** Draws the image downscaled and returns its pixels. Throws a SecurityError for cross-origin images. */
function readPixels(img: HTMLImageElement) {
  canvas ??= document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const scale = Math.min(1, SAMPLE_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  let source: CanvasImageSource = img;

  // Browsers sample a large downscale differently. Two steps bring their colors closer together.
  if (scale < 0.25) {
    stepCanvas ??= document.createElement('canvas');
    stepCanvas.width = width * 4;
    stepCanvas.height = height * 4;
    stepCanvas.getContext('2d')!.drawImage(img, 0, 0, stepCanvas.width, stepCanvas.height);
    source = stepCanvas;
  }

  // drawImage throws for a broken image.
  canvas.width = width;
  canvas.height = height;
  context.drawImage(source, 0, 0, width, height);

  try {
    return context.getImageData(0, 0, width, height);
  } catch (error) {
    // A cross-origin image taints the canvases for good, so the next read starts with new ones.
    canvas = stepCanvas = undefined;
    throw error;
  }
}

/** Whether the browser will refuse to read the image, so the canvas isn't tainted for nothing. */
function isCrossOriginWithoutCors(img: HTMLImageElement) {
  const { origin, protocol } = new URL(img.currentSrc, location.href);
  return !img.crossOrigin && protocol !== 'data:' && origin !== location.origin;
}

/** Returns the distance between two colors in OKLab. */
function oklabDistance(first: Color, second: Color) {
  const toOklab = (color: Color) => {
    const { l, c, h } = color.oklch();
    const radians = (h * Math.PI) / 180;
    return [l, c * Math.cos(radians), c * Math.sin(radians)];
  };
  const [l1, a1, b1] = toOklab(first);
  const [l2, a2, b2] = toOklab(second);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Merges each color into the most common earlier one within MERGE_DISTANCE, summing their coverage. */
function mergeSimilar(colors: Color[]) {
  const merged: Color[] = [];
  for (const color of colors.sort((a, b) => b.population - a.population)) {
    const index = merged.findIndex(kept => oklabDistance(kept, color) < MERGE_DISTANCE);
    const kept = merged[index];
    if (kept) {
      // Colors are read-only, so a new one carries the summed coverage.
      const { r, g, b } = kept.rgb(kept.gamut);
      const population = kept.population + color.population;
      merged[index] = createColor(r, g, b, population, kept.proportion + color.proportion, kept.gamut);
    } else {
      merged.push(color);
    }
  }
  return merged.sort((a, b) => b.proportion - a.proportion);
}

/** Returns a color as a palette entry. */
function toEntry(color: Color) {
  return { color: color.hex(), on: color.textColor, proportion: color.proportion };
}

/** Whether any pixel is opaque enough to sample. */
function hasOpaquePixels({ data }: ImageData) {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] >= ALPHA_THRESHOLD) return true;
  }
  return false;
}

/**
 * @summary Ambiance pulls a color palette from the image inside it and shares the colors with its content as CSS custom
 *  properties. Use it to color a music player, product card, or profile header to match its image.
 * @documentation https://webawesome.com/docs/components/ambiance
 * @status experimental
 * @since 3.16
 *
 * @ssr - `<wa-ambiance>` reads the image in the browser, so the fallback colors show until it hydrates and the image
 *  loads.
 *
 * @slot - The content to color. The first `<img>` inside, at any depth, with the `data-ambiance-source` attribute is the
 *  color source. Without one, the first `<img>` is.
 *
 * @event wa-load - Emitted each time colors are extracted from the image.
 * @event wa-error - Emitted when the image fails to load or its pixels can't be read.
 *
 * @cssstate loaded - Applied once colors have been extracted from the image.
 * @cssstate error - Applied when the image fails to load or its pixels can't be read.
 *
 * @cssproperty [--ambiance-1=var(--wa-color-neutral-fill-quiet)] - The most common color in the image.
 * @cssproperty [--ambiance-2=var(--wa-color-neutral-fill-quiet)] - The second most common color in the image.
 * @cssproperty [--ambiance-3=var(--wa-color-neutral-fill-quiet)] - The third most common color in the image.
 * @cssproperty [--ambiance-4=var(--wa-color-neutral-fill-quiet)] - The fourth most common color in the image.
 * @cssproperty [--ambiance-5=var(--wa-color-neutral-fill-quiet)] - The fifth most common color in the image.
 * @cssproperty [--ambiance-on-1=var(--wa-color-neutral-on-quiet)] - Black or white, whichever has more contrast with `--ambiance-1`.
 * @cssproperty [--ambiance-on-2=var(--wa-color-neutral-on-quiet)] - Black or white, whichever has more contrast with `--ambiance-2`.
 * @cssproperty [--ambiance-on-3=var(--wa-color-neutral-on-quiet)] - Black or white, whichever has more contrast with `--ambiance-3`.
 * @cssproperty [--ambiance-on-4=var(--wa-color-neutral-on-quiet)] - Black or white, whichever has more contrast with `--ambiance-4`.
 * @cssproperty [--ambiance-on-5=var(--wa-color-neutral-on-quiet)] - Black or white, whichever has more contrast with `--ambiance-5`.
 * @cssproperty [--ambiance-accent=var(--wa-color-brand-fill-loud)] - The most vivid color that covers at least 2% of the image.
 * @cssproperty [--ambiance-on-accent=var(--wa-color-brand-on-loud)] - Black or white, whichever has more contrast with `--ambiance-accent`.
 * @cssproperty [--ambiance-lightest=var(--wa-color-neutral-95)] - The lightest color that covers at least 1% of the image.
 * @cssproperty [--ambiance-on-lightest=var(--wa-color-neutral-05)] - Black or white, whichever has more contrast with `--ambiance-lightest`.
 * @cssproperty [--ambiance-darkest=var(--wa-color-neutral-05)] - The darkest color that covers at least 1% of the image.
 * @cssproperty [--ambiance-on-darkest=var(--wa-color-neutral-95)] - Black or white, whichever has more contrast with `--ambiance-darkest`.
 */
@customElement('wa-ambiance')
export default class WaAmbiance extends WebAwesomeElement {
  static css = styles;

  private runId = 0;
  private source: HTMLImageElement | null = null;
  private finishedSrc: string | undefined;
  private colors: { color: string; on: string; proportion: number }[] = [];
  private named: Record<'accent' | 'lightest' | 'darkest', { color: string; on: string; proportion: number }> | null =
    null;
  private observer: MutationObserver | undefined;

  /**
   * Set to `brand` to recolor brand components, focus rings, links, and form controls inside with the image's accent
   * color. Takes effect once colors are available.
   */
  @property({ reflect: true }) recolor?: 'brand';

  /**
   * Up to five extracted colors, most common first. Each has `color` and `on` hex strings, where `on` is black or
   * white, and a `proportion` from 0 to 1 for how much of the image it covers. Empty until colors are available.
   */
  get palette(): { color: string; on: string; proportion: number }[] {
    return this.colors.map(entry => ({ ...entry }));
  }

  /** The accent color, shaped like a palette entry. Null until colors are available. */
  get accent(): { color: string; on: string; proportion: number } | null {
    return this.named && { ...this.named.accent };
  }

  /** The lightest color, shaped like a palette entry. Null until colors are available. */
  get lightest(): { color: string; on: string; proportion: number } | null {
    return this.named && { ...this.named.lightest };
  }

  /** The darkest color, shaped like a palette entry. Null until colors are available. */
  get darkest(): { color: string; on: string; proportion: number } | null {
    return this.named && { ...this.named.darkest };
  }

  constructor() {
    super();

    if ('addEventListener' in this) {
      // Load and error don't bubble, so listen in the capture phase.
      this.addEventListener('load', this.handleImageLoad, true);
      this.addEventListener('error', this.handleImageError, true);
    }
  }

  connectedCallback() {
    super.connectedCallback();
    if (typeof MutationObserver !== 'undefined') {
      this.observer ??= new MutationObserver(records => {
        // Setting the source again starts a new load, even when the URL is the same.
        const reloaded = records.some(
          record =>
            record.type === 'attributes' &&
            record.attributeName !== 'data-ambiance-source' &&
            record.target === this.source,
        );
        if (reloaded) this.finishedSrc = undefined;
        this.checkSource(reloaded);
      });
      this.observer.observe(this, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src', 'srcset', 'data-ambiance-source'],
      });

      this.checkSource(true);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.observer?.disconnect();
    this.runId++;
  }

  /**
   * Returns the first marked image inside, at any depth, or else the first image. Skips images that belong to a nested
   * ambiance.
   */
  private findSource() {
    const images = [...this.querySelectorAll('img')].filter(img => img.closest('wa-ambiance') === this);
    return images.find(img => img.hasAttribute('data-ambiance-source')) ?? images[0] ?? null;
  }

  /**
   * Finds the current source and reads it if it has finished loading. Otherwise its load event reads it. Unrelated
   * changes to the content are ignored unless forced.
   */
  private checkSource(force = false) {
    const img = this.findSource();
    const changed = img !== this.source;

    if (changed) {
      this.source = img;
      this.finishedSrc = undefined;
    }

    if (!changed && !force) return;

    if (!img) {
      this.runId++;
      this.reset();
    } else if (img.complete) {
      this.extract(img);
    }
  }

  private handleImageLoad = (event: Event) => {
    if (event.target instanceof HTMLImageElement && event.target === this.source) {
      this.extract(event.target);
    }
  };

  private handleImageError = (event: Event) => {
    if (event.target instanceof HTMLImageElement && event.target === this.source) {
      this.runId++;
      this.finish(event.target.currentSrc, () => this.fail());
    }
  };

  /** Runs the callback unless this image source already finished, so each load emits one event. */
  private finish(src: string, callback: () => void) {
    if (src === this.finishedSrc) return;
    this.finishedSrc = src;
    callback();
  }

  private async extract(img: HTMLImageElement) {
    const runId = ++this.runId;

    await img.decode().catch(() => {});

    // Bail if a newer run started, the component left the page, the image was replaced, or a new one is loading.
    if (runId !== this.runId || !this.isConnected || img !== this.source || !img.complete) return;

    this.finish(img.currentSrc, () => {
      // An image without a source isn't a failure, there's just nothing to read.
      if (img.currentSrc) {
        this.read(img);
      } else {
        this.reset();
      }
    });
  }

  private read(img: HTMLImageElement) {
    if (isCrossOriginWithoutCors(img)) {
      this.fail();
      return;
    }

    let colors: Color[] | null = null;
    try {
      const pixels = readPixels(img);

      // Nothing to sample, such as a transparent placeholder. Treat it like an image without a source.
      if (!hasOpaquePixels(pixels)) {
        this.reset();
        return;
      }

      colors = getPaletteSync(pixels, {
        colorCount: 16,
        quality: 1,
        colorSpace: 'oklch',
        ignoreWhite: false,
      });
    } catch {
      // Unreadable pixels, usually a cross-origin image without CORS.
    }

    if (!colors?.length) {
      this.fail();
      return;
    }

    colors = mergeSimilar(colors);
    const candidates = colors.filter(color => color.proportion >= MIN_PROPORTION);
    const maxChroma = Math.max(...candidates.map(color => color.oklch().c));
    const vivid = candidates.find(color => color.oklch().c >= maxChroma * ACCENT_TIE_RATIO)!;
    const accent = vivid.oklch().c >= MIN_ACCENT_CHROMA ? vivid : colors[0];
    const byLightness = colors
      .filter(color => color.proportion >= MIN_EXTREME_PROPORTION)
      .sort((a, b) => a.oklch().l - b.oklch().l);
    const top = colors.slice(0, 5);
    const slots = [0, 1, 2, 3, 4].map(index => top[Math.min(index, top.length - 1)]);
    const lightest = byLightness[byLightness.length - 1];
    const darkest = byLightness[0];

    [...slots, accent, lightest, darkest].forEach((color, index) => {
      this.style.setProperty(`--ambiance-${PROPERTY_NAMES[index]}`, color.hex());
      this.style.setProperty(`--ambiance-on-${PROPERTY_NAMES[index]}`, color.textColor);
    });

    this.colors = top.map(toEntry);
    this.named = { accent: toEntry(accent), lightest: toEntry(lightest), darkest: toEntry(darkest) };
    this.customStates.set('error', false);
    this.customStates.set('loaded', true);
    this.dispatchEvent(new WaLoadEvent());
  }

  /** Removes extracted colors so the defaults return. */
  private reset() {
    for (const name of PROPERTY_NAMES) {
      this.style.removeProperty(`--ambiance-${name}`);
      this.style.removeProperty(`--ambiance-on-${name}`);
    }
    this.colors = [];
    this.named = null;
    this.customStates.set('loaded', false);
    this.customStates.set('error', false);
  }

  private fail() {
    this.reset();
    this.customStates.set('error', true);
    this.dispatchEvent(new WaErrorEvent());
  }

  render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-ambiance': WaAmbiance;
  }
}
