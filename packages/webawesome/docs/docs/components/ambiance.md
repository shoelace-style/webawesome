---
title: Ambiance
layout: component
category: Helpers
synonyms:
  - image palette
  - dominant color
  - color extraction
  - adaptive color
use-cases:
  - music player
  - product card
  - profile header
  - image-based theming
---

```html {.example}
<wa-ambiance class="ambiance-overview wa-stack">
  <div class="ambiance-overview-player wa-flank">
    <img
      src="https://images.unsplash.com/photo-1499002238440-d264edd596ec?auto=format&fit=crop&w=400&h=400&q=80"
      alt="Rows of purple lavender under an orange sunset"
      crossorigin="anonymous"
    />
    <div class="wa-stack wa-gap-s">
      <div class="wa-stack wa-gap-2xs">
        <span class="wa-body-s">Now Playing</span>
        <span class="wa-heading-2xl">Golden Hour</span>
        <span class="wa-body-m">Lavender Fields</span>
      </div>
      <wa-progress-bar value="42" label="Playback progress"></wa-progress-bar>
      <div class="wa-split wa-body-xs">
        <span>1:38</span>
        <span>3:54</span>
      </div>
    </div>
  </div>
  <div class="ambiance-overview-swatches">
    <div style="background: var(--ambiance-1)"></div>
    <div style="background: var(--ambiance-2)"></div>
    <div style="background: var(--ambiance-3)"></div>
    <div style="background: var(--ambiance-4)"></div>
    <div style="background: var(--ambiance-5)"></div>
    <div style="background: var(--ambiance-accent)"></div>
  </div>
</wa-ambiance>

<style>
  .ambiance-overview {
    .ambiance-overview-player {
      --flank-size: 10rem;
      gap: var(--wa-space-xl);
      padding: var(--wa-space-xl);
      border: var(--wa-border-width-s) var(--wa-border-style) color-mix(in oklab, var(--ambiance-on-2) 15%, transparent);
      border-radius: var(--wa-border-radius-l);
      background:
        radial-gradient(
          circle at 100% 0% in oklab,
          color-mix(in oklab, var(--ambiance-1) 25%, var(--ambiance-2)),
          transparent 65%
        ),
        radial-gradient(
          circle at 0% 100% in oklab,
          color-mix(in oklab, var(--ambiance-accent) 55%, var(--ambiance-2)),
          transparent 60%
        ),
        var(--ambiance-2);
      color: var(--ambiance-on-2);
      box-shadow: var(--wa-shadow-l);
    }

    img {
      min-inline-size: 0;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-m);
      box-shadow: 0 var(--wa-space-xs) var(--wa-space-2xl) color-mix(in oklab, var(--ambiance-accent) 50%, transparent);
    }

    wa-progress-bar {
      --track-height: var(--wa-space-2xs);
      --track-color: color-mix(in oklab, var(--ambiance-on-2) 20%, transparent);
      --indicator-color: var(--ambiance-accent);
    }

    .ambiance-overview-swatches {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: var(--wa-space-xs);

      div {
        block-size: var(--wa-space-3xl);
        border-radius: var(--wa-border-radius-m);
        box-shadow: inset 0 0 0 var(--wa-border-width-s) var(--wa-color-surface-border);
      }
    }
  }
</style>
```

Colors come from the first `<img>` inside the component, even one nested in other elements. Use the `--ambiance-*` custom properties to style the component and its content.

:::info
<strong>Add `crossorigin="anonymous"` to images from another origin.</strong><br />
Colors are read through a `<canvas>`, so images are subject to [cross-origin restrictions](https://developer.mozilla.org/en-US/docs/Web/HTML/CORS_enabled_image). The image's server must also send an `Access-Control-Allow-Origin` header, or the image won't load at all.
:::

## Examples

### Palette Colors

The `--ambiance-1` through `--ambiance-5` custom properties hold the five most common colors in the image, starting with the most common. For text on each one, use its partner from `--ambiance-on-1` through `--ambiance-on-5`, which is black or white, whichever has more contrast. White counts like any other color, so a photo on a white background has white in its palette. Transparent pixels are ignored, so a logo on a transparent background gives the logo's colors.

When an image has fewer than five colors, the remaining properties repeat the last one.

```html {.example}
<wa-ambiance class="ambiance-palette">
  <img
    src="https://images.unsplash.com/photo-1475113548554-5a36f1f523d6?auto=format&fit=crop&w=600&q=80"
    alt="Wild grass seed heads in a blurred field"
    crossorigin="anonymous"
  />
  <div class="ambiance-palette-swatches">
    <div style="background: var(--ambiance-1); color: var(--ambiance-on-1)">1</div>
    <div style="background: var(--ambiance-2); color: var(--ambiance-on-2)">2</div>
    <div style="background: var(--ambiance-3); color: var(--ambiance-on-3)">3</div>
    <div style="background: var(--ambiance-4); color: var(--ambiance-on-4)">4</div>
    <div style="background: var(--ambiance-5); color: var(--ambiance-on-5)">5</div>
  </div>
</wa-ambiance>

<style>
  .ambiance-palette {
    img {
      display: block;
      inline-size: 100%;
      aspect-ratio: 2 / 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-l) var(--wa-border-radius-l) 0 0;
    }

    .ambiance-palette-swatches {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      overflow: hidden;
      border-radius: 0 0 var(--wa-border-radius-l) var(--wa-border-radius-l);

      div {
        padding: var(--wa-space-m);
        font-weight: var(--wa-font-weight-semibold);
        text-align: center;
      }
    }
  }
</style>
```

### Accent, Lightest & Darkest

The `--ambiance-accent` custom property holds the most vivid color that covers at least 2% of the image, so a small spot of bright color isn't picked. The owl's orange eyes below are too small to be the accent. When several colors are nearly as vivid, the most common one wins. When an image has no vivid colors, such as a black and white photo, the accent is its most common color. `--ambiance-lightest` and `--ambiance-darkest` hold the lightest and darkest colors that cover at least 2% of the image, and each of the three has a matching `--ambiance-on-*` property for text.

These three are chosen from every color the component extracts, so they aren't always in the palette.

```html {.example}
<wa-ambiance class="ambiance-roles">
  <img
    src="https://images.unsplash.com/photo-1544648720-132573cb590d?auto=format&fit=crop&w=400&h=400&q=80"
    alt="An owl with bright orange eyes and striped brown feathers"
    crossorigin="anonymous"
  />
  <div class="wa-stack wa-gap-xs">
    <div style="background: var(--ambiance-accent); color: var(--ambiance-on-accent)">Accent</div>
    <div style="background: var(--ambiance-lightest); color: var(--ambiance-on-lightest)">Lightest</div>
    <div style="background: var(--ambiance-darkest); color: var(--ambiance-on-darkest)">Darkest</div>
  </div>
</wa-ambiance>

<style>
  .ambiance-roles {
    display: grid;
    grid-template-columns: 10rem 1fr;
    gap: var(--wa-space-m);
    align-items: center;

    img {
      inline-size: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-l);
    }

    .wa-stack > div {
      padding: var(--wa-space-s) var(--wa-space-m);
      border-radius: var(--wa-border-radius-m);
      box-shadow: inset 0 0 0 var(--wa-border-width-s) var(--wa-color-surface-border);
      font-weight: var(--wa-font-weight-semibold);
    }
  }
</style>
```

### Tinting Components

Set the `tint` attribute to `brand` to replace the theme's brand color with the image's accent color inside the component. This recolors brand buttons, badges, and callouts, along with focus rings, links, and form controls such as switches, checkboxes, and sliders. The quiet and normal brand colors are mixed from the accent and the theme's surface and text colors, so they follow light and dark mode.

Until the image's colors are available, and when they can't be read, components keep the theme's brand color.

```html {.example}
<div class="wa-grid ambiance-tint">
  <wa-ambiance tint="brand">
    <wa-card>
      <div slot="media" class="wa-frame:landscape">
        <img
          src="https://images.unsplash.com/photo-1590872000386-4348c6393115?auto=format&fit=crop&w=600&q=80"
          alt="An orange poppy against a blue sky"
          crossorigin="anonymous"
        />
      </div>
      <div class="wa-stack">
        <div class="wa-cluster wa-gap-xs">
          <span class="wa-heading-m">Poppy Seeds</span>
          <wa-badge appearance="filled-outlined" pill>New</wa-badge>
        </div>
        <wa-callout>Blooms by summer.</wa-callout>
        <wa-switch checked>Restock alerts</wa-switch>
      </div>
      <div slot="footer" class="wa-stack wa-align-items-start">
        <wa-button variant="brand">Add to Cart</wa-button>
        <a href="https://example.com/">Growing guide</a>
      </div>
    </wa-card>
  </wa-ambiance>

  <wa-ambiance tint="brand">
    <wa-card>
      <div slot="media" class="wa-frame:landscape">
        <img
          src="https://images.unsplash.com/photo-1563601841845-74a0a8ab7c8a?auto=format&fit=crop&w=600&q=80"
          alt="A white daisy against a magenta background"
          crossorigin="anonymous"
        />
      </div>
      <div class="wa-stack">
        <div class="wa-cluster wa-gap-xs">
          <span class="wa-heading-m">Daisy Seeds</span>
          <wa-badge appearance="filled-outlined" pill>New</wa-badge>
        </div>
        <wa-callout>Blooms by summer.</wa-callout>
        <wa-switch checked>Restock alerts</wa-switch>
      </div>
      <div slot="footer" class="wa-stack wa-align-items-start">
        <wa-button variant="brand">Add to Cart</wa-button>
        <a href="https://example.com/">Growing guide</a>
      </div>
    </wa-card>
  </wa-ambiance>
</div>

<style>
  .ambiance-tint {
    --min-column-size: 14rem;

    wa-card {
      block-size: 100%;
    }

    wa-card::part(body) {
      flex-grow: 1;
    }
  }
</style>
```

:::info
<strong>A theme or color scheme class inside the component resets the tint.</strong><br />
Theme and color scheme classes such as `wa-dark` restore the theme's brand colors on elements inside the component, but not on the component itself.
:::

### Deriving Colors

Extracted colors work anywhere a CSS color does, including [relative color syntax](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_colors/Relative_colors) and [`color-mix()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix). Use them to make softer or translucent versions of a color. The `--ambiance-on-*` colors are chosen for the original colors, so check that text stays readable when you change a color's lightness.

```html {.example}
<wa-ambiance class="ambiance-derived">
  <img
    src="https://images.unsplash.com/photo-1520763185298-1b434c919102?auto=format&fit=crop&w=400&h=400&q=80"
    alt="A pink tulip against a pale pink background"
    crossorigin="anonymous"
  />
  <div class="wa-stack wa-gap-2xs">
    <span class="wa-heading-m">Pink Tulip Bulbs</span>
    <span class="wa-body-s">Ships in the fall, ready to plant before the first frost.</span>
  </div>
</wa-ambiance>

<style>
  .ambiance-derived {
    display: flex;
    align-items: center;
    gap: var(--wa-space-m);
    padding: var(--wa-space-m);
    border: var(--wa-border-width-m) var(--wa-border-style) oklch(from var(--ambiance-accent) l c h / 50%);
    border-radius: var(--wa-border-radius-l);
    background: color-mix(in oklab, var(--ambiance-accent) 10%, var(--wa-color-surface-default));
    color: var(--wa-color-text-normal);

    img {
      inline-size: 5rem;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-m);
    }
  }
</style>
```

### Using a Hidden Image

When the image is shown another way, such as a CSS background or a component that renders its own image like [avatar](/docs/components/avatar), add an `<img>` with the same source and the `hidden` attribute. The component reads its colors without showing it. Don't add `loading="lazy"` to a hidden image, since it will never load.

```html {.example}
<wa-ambiance class="ambiance-profile">
  <img
    src="https://images.unsplash.com/photo-1474511320723-9a56873867b5?auto=format&fit=crop&w=256&h=256&q=80"
    alt=""
    crossorigin="anonymous"
    hidden
  />
  <wa-card>
    <div slot="media" class="ambiance-profile-banner"></div>
    <div class="wa-stack wa-gap-xs">
      <wa-avatar
        image="https://images.unsplash.com/photo-1474511320723-9a56873867b5?auto=format&fit=crop&w=256&h=256&q=80"
        label="Avatar of a red fox"
      ></wa-avatar>
      <span class="wa-heading-m">Quick Brown Fox</span>
      <span class="wa-caption-s">Jumping over lazy dogs since 2019</span>
    </div>
  </wa-card>
</wa-ambiance>

<style>
  .ambiance-profile {
    wa-card {
      max-inline-size: 24rem;
    }

    .ambiance-profile-banner {
      block-size: 6rem;
      background: linear-gradient(135deg in oklab, var(--ambiance-darkest), var(--ambiance-3), var(--ambiance-accent));
    }

    wa-avatar {
      --size: 5rem;
      margin-block-start: calc(-1 * (var(--size) / 2 + var(--spacing)));
      border: var(--wa-border-width-l) var(--wa-border-style) var(--wa-color-surface-default);
      border-radius: var(--wa-border-radius-circle);
    }
  }
</style>
```

### Fallback Colors

Before an image loads, and when its colors can't be read, each custom property uses a theme color, listed in the [API reference](#css-custom-properties). To use your own, set them on the component in a stylesheet. The `style` attribute won't work, since the component sets its colors there.

When the image fails to load or its pixels can't be read, the component emits the `wa-error` event and has the `error` custom state, so `wa-ambiance:state(error)` targets it. Once colors are available, it has the `loaded` custom state instead. The image below has no `crossorigin` attribute, so it shows, but its colors can't be read.

```html {.example}
<wa-ambiance class="ambiance-fallback">
  <img
    src="https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=300&h=300&q=80"
    alt="A starry sky over snowy mountains"
  />
  <div class="wa-stack wa-gap-2xs">
    <span class="wa-heading-m">Night Drive</span>
    <span class="ambiance-fallback-error wa-body-s">Showing the fallback colors</span>
  </div>
</wa-ambiance>

<style>
  .ambiance-fallback {
    --ambiance-1: var(--wa-color-brand-fill-loud);
    --ambiance-on-1: var(--wa-color-brand-on-loud);

    display: flex;
    align-items: center;
    gap: var(--wa-space-l);
    padding: var(--wa-space-l);
    border-radius: var(--wa-border-radius-l);
    background: var(--ambiance-1);
    color: var(--ambiance-on-1);

    img {
      inline-size: 6rem;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-m);
    }

    &:not(:state(error)) .ambiance-fallback-error {
      display: none;
    }
  }
</style>
```

### Changing the Image

Colors are extracted again each time the image loads, so changing its `src` or `srcset`, or replacing the image, updates them. The previous colors stay until the new ones are ready. Removing the image restores the fallback colors.

```html {.example}
<wa-ambiance tint="brand" id="ambiance-changing" class="wa-stack">
  <div class="ambiance-changing-preview">
    <img
      src="https://images.unsplash.com/photo-1520763185298-1b434c919102?auto=format&fit=crop&w=400&h=400&q=80"
      alt="A pink tulip against a pale pink background"
      crossorigin="anonymous"
    />
    <div class="wa-stack wa-gap-s">
      <span class="wa-heading-m">Today's Plant</span>
      <wa-progress-bar value="60" label="Watering progress"></wa-progress-bar>
      <div><wa-button variant="brand">Water It</wa-button></div>
    </div>
  </div>

  <wa-divider></wa-divider>

  <wa-radio-group
    label="Plant"
    orientation="horizontal"
    value="https://images.unsplash.com/photo-1520763185298-1b434c919102?auto=format&fit=crop&w=400&h=400&q=80"
  >
    <wa-radio
      appearance="button"
      value="https://images.unsplash.com/photo-1520763185298-1b434c919102?auto=format&fit=crop&w=400&h=400&q=80"
      data-alt="A pink tulip against a pale pink background"
      >Tulip</wa-radio
    >
    <wa-radio
      appearance="button"
      value="https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=400&h=400&q=80"
      data-alt="A sprig of green leaves against a white background"
      >Greenery</wa-radio
    >
    <wa-radio
      appearance="button"
      value="https://images.unsplash.com/photo-1508610048659-a06b669e3321?auto=format&fit=crop&w=400&h=400&q=80"
      data-alt="A bunch of roses dyed in rainbow colors"
      >Roses</wa-radio
    >
  </wa-radio-group>
</wa-ambiance>

<style>
  #ambiance-changing .ambiance-changing-preview {
    display: grid;
    grid-template-columns: clamp(5rem, 25%, 8rem) 1fr;
    gap: var(--wa-space-l);
    align-items: center;
    padding: var(--wa-space-m);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);

    img {
      inline-size: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-m);
    }
  }
</style>

<script>
  const container = document.getElementById('ambiance-changing');
  const img = container.querySelector('img');
  const group = container.querySelector('wa-radio-group');

  group.addEventListener('change', () => {
    const radio = [...group.querySelectorAll('wa-radio')].find(radio => radio.value === group.value);
    img.src = radio.value;
    img.alt = radio.dataset.alt;
  });
</script>
```

### Reading the Palette

The `palette` property holds up to five colors, most common first. Each one has `color` and `on` hex values and a `proportion` from 0 to 1 for how much of the image it covers. It's empty when no colors are available. The `wa-load` event is emitted each time colors are extracted.

Components inside, such as [icon](/docs/components/icon) and [animated image](/docs/components/animated-image), emit their own `wa-load` and `wa-error` events, which bubble through the component. Check `event.target` before reacting.

```html {.example}
<div id="ambiance-javascript" class="wa-flank wa-align-items-center">
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=400&h=400&q=80"
      alt="Oil bubbles on water over swirls of orange, purple, pink, blue, and yellow"
      crossorigin="anonymous"
    />
  </wa-ambiance>
  <ul class="ambiance-javascript-list wa-list-plain wa-stack wa-gap-xs"></ul>
</div>

<style>
  #ambiance-javascript {
    img {
      display: block;
      inline-size: 10rem;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-l);
    }

    .ambiance-javascript-list {
      margin: 0;
      font-family: var(--wa-font-family-code);
      font-size: var(--wa-font-size-s);

      li {
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: var(--wa-space-s);
        max-inline-size: 13rem;
        margin: 0;
      }

      span:first-child {
        display: grid;
        place-items: center;
        inline-size: 1.75rem;
        aspect-ratio: 1;
        border-radius: var(--wa-border-radius-s);
        font-family: var(--wa-font-family-body);
        font-size: var(--wa-font-size-xs);
        font-weight: var(--wa-font-weight-semibold);
      }

      span:last-child {
        color: var(--wa-color-text-quiet);
      }
    }
  }
</style>

<script>
  const container = document.getElementById('ambiance-javascript');
  const ambiance = container.querySelector('wa-ambiance');
  const list = container.querySelector('ul');

  function showPalette() {
    list.replaceChildren(
      ...ambiance.palette.map(({ color, on, proportion }) => {
        const item = document.createElement('li');
        const chip = document.createElement('span');
        chip.textContent = 'Aa';
        chip.style.background = color;
        chip.style.color = on;
        const percent = document.createElement('span');
        percent.textContent = `${(proportion * 100).toFixed(1)}%`;
        item.append(chip, color, percent);
        return item;
      }),
    );
  }

  ambiance.addEventListener('wa-load', event => {
    if (event.target === ambiance) showPalette();
  });

  customElements.whenDefined('wa-ambiance').then(() => {
    if (ambiance.palette.length) showPalette();
  });
</script>
```
