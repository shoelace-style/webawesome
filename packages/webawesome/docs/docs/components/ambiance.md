---
title: Ambiance
layout: component
category: Helpers
synonyms:
  - image palette
  - dominant color
  - color extraction
  - adaptive color
  - image colors
  - accent color
  - color thief
use-cases:
  - music player
  - product card
  - profile header
  - image-based theming
  - album art
  - image glow
  - hero image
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

The component reads its colors from the first `<img>` inside it, even one nested in other elements. To read a different image, add the `data-ambiance-source` attribute to it. Use the `--ambiance-*` custom properties to style anything inside. For a CSS background or another image source, see [Using a Hidden Image](#using-a-hidden-image).

```html
<wa-ambiance>
  <img src="cover.jpg" alt="Cover" crossorigin="anonymous" />
  <p style="color: var(--ambiance-accent)">Now Playing</p>
</wa-ambiance>
```

[Palette Colors](#palette-colors) lists the colors, and [Recoloring Components](#recoloring-components) shows how the `recolor` attribute changes brand components.

:::info
<strong>Add `crossorigin="anonymous"` to images from another origin.</strong><br />
Without it, the image shows but [cross-origin restrictions](https://developer.mozilla.org/en-US/docs/Web/HTML/CORS_enabled_image) keep its colors from being read. The image's server must also send an `Access-Control-Allow-Origin` header, or the image won't load at all.
:::

## Examples

### Palette Colors

The palette is the image's five most common colors, in the `--ambiance-1` through `--ambiance-5` custom properties. For text on each one, use its on-color from `--ambiance-on-1` through `--ambiance-on-5`: black or white, whichever has more contrast.

The swatches below are numbered 1 to 5, most common first.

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

White counts like any other color, and transparent pixels are ignored. An image with fewer than five colors repeats its last one. The colors don't change with light or dark mode.

### Accent, Lightest & Darkest

These three custom properties hold colors by role, not by how common they are. Each has an on-color in the matching `--ambiance-on-*` custom property.

| Custom property       | Holds                                                     |
| --------------------- | --------------------------------------------------------- |
| `--ambiance-accent`   | The most vivid color that covers at least 2% of the image |
| `--ambiance-lightest` | The lightest color that covers at least 1% of the image   |
| `--ambiance-darkest`  | The darkest color that covers at least 1% of the image    |

The swatches below show each one. The leaves cover less of the image than the white background, but they're the most vivid color, so they're the accent.

```html {.example}
<wa-ambiance class="ambiance-roles">
  <img
    src="https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=400&h=400&q=80"
    alt="A sprig of green leaves against a white background"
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

When several colors are nearly as vivid, the most common one wins. An image with no vivid colors uses its most common color as the accent. These three aren't always in the palette.

### Recoloring Components

Set the `recolor` attribute to `brand`, and the brand-colored components inside take their color from the image instead of your theme. That includes brand buttons, badges, callouts, links, focus rings, and form controls.

```html {.example}
<div class="wa-grid ambiance-recolor">
  <wa-ambiance recolor="brand">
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

  <wa-ambiance recolor="brand">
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
  .ambiance-recolor {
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

The color keeps the accent's hue but adjusts its lightness, so buttons stand out and their text stays readable in light and dark mode. Until colors are read, and if they can't be, components keep the theme's brand color. To override one, set it on an element inside, since CSS on `<wa-ambiance>` itself can't change it, even with `!important`.

:::info
<strong>Theme classes inside undo the recoloring.</strong><br />
An element with a theme or color scheme class, such as `wa-dark`, goes back to the theme's brand colors, along with its content. The same class on `<wa-ambiance>` itself doesn't.
:::

### Deriving Colors

The colors work anywhere a CSS color does, including [relative color syntax](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_colors/Relative_colors) and [`color-mix()`](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix). Use them to make softer or translucent versions of a color.

Each on-color is measured against its original color, so check that text stays readable when you change a color's lightness.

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

### Glow

Put a blurred gradient of the palette behind an image to give it a soft glow.

The image below sits in a wrapper, since an `<img>` can't have pseudo-elements. The wrapper's `::before` pseudo-element holds a blurred conic gradient of the `--ambiance-1` through `--ambiance-5` custom properties.

```html {.example}
<wa-ambiance class="ambiance-glow">
  <div class="ambiance-glow-art">
    <img
      src="https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=400&h=400&q=80"
      alt="Oil bubbles on water over swirls of orange, purple, pink, blue, and yellow"
      crossorigin="anonymous"
    />
  </div>
</wa-ambiance>

<style>
  .ambiance-glow {
    display: grid;
    place-items: center;
    padding: var(--wa-space-3xl);

    .ambiance-glow-art {
      position: relative;
      isolation: isolate;
      inline-size: min(100%, 14rem);

      &::before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: var(--wa-border-radius-l);
        background: conic-gradient(
          in oklab,
          var(--ambiance-1),
          var(--ambiance-2),
          var(--ambiance-3),
          var(--ambiance-4),
          var(--ambiance-5),
          var(--ambiance-1)
        );
        filter: blur(var(--wa-space-xl));
        scale: 1.1;
      }
    }

    img {
      display: block;
      inline-size: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--wa-border-radius-l);
    }
  }
</style>
```

### Colored Surface

To color a whole surface, set the theme's surface and text design tokens to a color and its on-color. Mix the border from the on-color. The quiet brand colors from the `recolor` attribute mix from these tokens too, so they match.

Below, the card uses the `--ambiance-darkest` and `--ambiance-on-darkest` custom properties, and the `recolor` attribute colors the button.

```html {.example}
<wa-ambiance recolor="brand" class="ambiance-surface">
  <wa-card>
    <div slot="media" class="wa-frame:landscape">
      <img
        src="https://images.unsplash.com/photo-1544648720-132573cb590d?auto=format&fit=crop&crop=top&w=600&h=338&q=80"
        alt="An owl in profile with a bright orange eye"
        crossorigin="anonymous"
      />
    </div>
    <div class="wa-stack wa-gap-xs">
      <span class="wa-heading-m">Owl Prowl</span>
      <span>An evening walk through the old woods, listening for who's still awake.</span>
    </div>
    <wa-button slot="footer" variant="brand">Start Route</wa-button>
  </wa-card>
</wa-ambiance>

<style>
  .ambiance-surface {
    --wa-color-surface-default: var(--ambiance-darkest);
    --wa-color-text-normal: var(--ambiance-on-darkest);
    --wa-color-surface-border: color-mix(in oklab, var(--ambiance-on-darkest) 20%, transparent);

    wa-card {
      max-inline-size: 24rem;
    }
  }
</style>
```

### Text Over an Image

To put text over an image, add a gradient between them from the `--ambiance-darkest` custom property to transparent. Color the text with `--ambiance-on-darkest`, and keep it over the solid part of the gradient, since that's what the on-color is measured against.

```html {.example}
<wa-ambiance class="ambiance-overlay">
  <img
    src="https://images.unsplash.com/photo-1499002238440-d264edd596ec?auto=format&fit=crop&w=1200&h=800&q=80"
    alt="Rows of purple lavender under an orange sunset"
    crossorigin="anonymous"
  />
  <div class="ambiance-overlay-caption wa-stack wa-gap-2xs">
    <span class="wa-heading-xl">Lavender Season</span>
    <span>Open at sunrise, June to August</span>
  </div>
</wa-ambiance>

<style>
  .ambiance-overlay {
    display: grid;
    overflow: hidden;
    border-radius: var(--wa-border-radius-l);

    > * {
      grid-area: 1 / 1;
    }

    img {
      inline-size: 100%;
      min-block-size: 16rem;
      aspect-ratio: 3 / 2;
      object-fit: cover;
    }

    .ambiance-overlay-caption {
      align-self: end;
      padding: var(--wa-space-2xl) var(--wa-space-l) var(--wa-space-m);
      background: linear-gradient(to top, var(--ambiance-darkest) calc(100% - var(--wa-space-2xl)), transparent);
      color: var(--ambiance-on-darkest);
    }
  }
</style>
```

### Grid of Images

Each component reads its own image, so one shared rule gives every card in a grid its own colors. Below, each caption uses the `--ambiance-darkest` and `--ambiance-on-darkest` custom properties.

```html {.example}
<div class="ambiance-grid wa-grid">
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1499002238440-d264edd596ec?auto=format&fit=crop&w=400&h=400&q=80"
      alt="Rows of purple lavender under an orange sunset"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Lavender</span>
      <span class="ambiance-grid-meta">Fields at dusk</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1544648720-132573cb590d?auto=format&fit=crop&w=400&h=400&q=80"
      alt="An owl with bright orange eyes and striped brown feathers"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Owl</span>
      <span class="ambiance-grid-meta">Night watch</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1590872000386-4348c6393115?auto=format&fit=crop&w=600&q=80"
      alt="An orange poppy against a blue sky"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Poppy</span>
      <span class="ambiance-grid-meta">Summer bloom</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1563601841845-74a0a8ab7c8a?auto=format&fit=crop&w=600&q=80"
      alt="A white daisy against a magenta background"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Daisy</span>
      <span class="ambiance-grid-meta">Single stem</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=400&h=400&q=80"
      alt="A starry sky over snowy mountains"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Mountains</span>
      <span class="ambiance-grid-meta">Clear skies</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=400&h=400&q=80"
      alt="Oil bubbles on water over swirls of orange, purple, pink, blue, and yellow"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Bubbles</span>
      <span class="ambiance-grid-meta">Oil and water</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=400&h=400&q=80"
      alt="A sprig of green leaves against a white background"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Greenery</span>
      <span class="ambiance-grid-meta">New leaves</span>
    </div>
  </wa-ambiance>
  <wa-ambiance>
    <img
      src="https://images.unsplash.com/photo-1508610048659-a06b669e3321?auto=format&fit=crop&w=400&h=400&q=80"
      alt="A bunch of roses dyed in rainbow colors"
      crossorigin="anonymous"
    />
    <div class="ambiance-grid-caption">
      <span class="ambiance-grid-title">Roses</span>
      <span class="ambiance-grid-meta">Dyed petals</span>
    </div>
  </wa-ambiance>
</div>

<style>
  .ambiance-grid {
    --min-column-size: 8rem;

    wa-ambiance {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
      border-radius: var(--wa-border-radius-l);
    }

    img {
      display: block;
      inline-size: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: 0;
    }

    .ambiance-grid-caption {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      gap: var(--wa-space-3xs);
      padding: var(--wa-space-s) var(--wa-space-m);
      background: var(--ambiance-darkest);
      color: var(--ambiance-on-darkest);
    }

    .ambiance-grid-title {
      font-weight: var(--wa-font-weight-semibold);
    }

    .ambiance-grid-meta {
      font-size: var(--wa-font-size-s);
      color: color-mix(in oklab, var(--ambiance-on-darkest) 75%, var(--ambiance-darkest));
    }
  }
</style>
```

### Choosing the Source Image

When the content has more than one image, add the `data-ambiance-source` attribute to the one the colors should come from. Below, the avatar comes first, but the colors come from the cover image.

```html {.example}
<wa-ambiance class="ambiance-source">
  <wa-card>
    <div class="wa-stack">
      <div class="wa-cluster wa-gap-xs">
        <img
          src="https://images.unsplash.com/photo-1474511320723-9a56873867b5?auto=format&fit=crop&w=256&h=256&q=80"
          alt="Avatar of a red fox"
          crossorigin="anonymous"
          class="ambiance-source-avatar"
        />
        <span>Quick Brown Fox</span>
      </div>
      <img
        src="https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=400&h=400&q=80"
        alt="A starry sky over snowy mountains"
        crossorigin="anonymous"
        data-ambiance-source
      />
    </div>
  </wa-card>
</wa-ambiance>

<style>
  .ambiance-source {
    --wa-color-surface-default: var(--ambiance-darkest);
    --wa-color-text-normal: var(--ambiance-on-darkest);

    wa-card {
      max-inline-size: 24rem;
    }

    .ambiance-source-avatar {
      inline-size: 2rem;
      border-radius: var(--wa-border-radius-circle);
    }
  }
</style>
```

### Using a Hidden Image

If the image is shown another way, such as a CSS background or the [avatar](/docs/components/avatar) component, add an `<img>` with the same source. Give it the `hidden` attribute, and the component reads its colors without showing it.

Give the hidden image an empty `alt`, since the visible image already has a description.

:::warning
<strong>Don't add `loading="lazy"` to a hidden image.</strong><br />
A hidden lazy image never loads, so the component never gets its colors.
:::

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

Before the first image loads, when it fails or can't be read, and when there's no image, the `--ambiance-*` custom properties hold theme colors instead. The palette falls back to a neutral gray and the accent to your brand color ([full list](#css-custom-properties)). To choose your own, set them on the component in a stylesheet.

The image below has no `crossorigin` attribute, so its colors can't be read. Its stylesheet sets `--ambiance-1` to the brand color instead of gray.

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

The component writes its colors to its `style` attribute, so values you set there are overwritten.

### States

Use the component's custom states and events to style or script each case.

| Situation                                           | Custom state | Event      |
| --------------------------------------------------- | ------------ | ---------- |
| Colors were read                                    | `loaded`     | `wa-load`  |
| The image failed to load or couldn't be read        | `error`      | `wa-error` |
| There's no image, or the first one is still loading | Neither      | None       |

Target a state with the `:state()` selector. This rule shows a message only in the `error` custom state, as the [Fallback Colors](#fallback-colors) example does:

```css
.message {
  display: none;
}

wa-ambiance:state(error) .message {
  display: block;
}
```

The events are emitted when each state is set. [Reading the Palette](#reading-the-palette) uses the `wa-load` event.

### Reading the Palette

The `palette` property holds up to five entries, most common first, and is empty when no colors are available. Each entry has three fields:

| Field        | Holds                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| `color`      | The color as a hex value                                                |
| `on`         | Black or white as a hex value, whichever has more contrast with `color` |
| `proportion` | How much of the image the color covers, from 0 to 1                     |

The `accent`, `lightest`, and `darkest` properties each hold one entry with the same fields, or `null` when no colors are available. They match the `--ambiance-accent`, `--ambiance-lightest`, and `--ambiance-darkest` custom properties.

Read these properties in a `wa-load` event handler, since the event is emitted each time colors are read. Components inside, such as [icon](/docs/components/icon) and [animated image](/docs/components/animated-image), emit their own `wa-load` and `wa-error` events that bubble up, so check `event.target`.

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

### Changing the Image

The component reads colors again each time the image loads, so changing its `src` or `srcset` attribute, or swapping the image, updates them. The previous colors stay until the new ones are ready.

Colors switch at once unless their custom properties are registered. To fade between them:

1. Register each custom property you use with `@property`.
2. Transition them on the component.
3. Put the transition inside a `prefers-reduced-motion: no-preference` media query, so colors switch at once for people who turn motion off.

```html {.example}
<wa-ambiance recolor="brand" id="ambiance-changing" class="wa-stack">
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
  @property --ambiance-accent {
    syntax: '<color>';
    inherits: true;
    initial-value: transparent;
  }

  @media (prefers-reduced-motion: no-preference) {
    #ambiance-changing {
      transition: --ambiance-accent var(--wa-transition-slow) var(--wa-transition-easing);
    }
  }

  #ambiance-changing wa-button::part(base) {
    transition: none;
  }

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

The example also turns off the button's own transition, so its text doesn't fade through gray.

### Uploading an Image

To theme content from a picked file, set the image's `src` to an object URL from [`URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static), and revoke the previous one when it changes.

A local file doesn't need the `crossorigin` attribute, since an object URL has the page's origin.

```html {.example}
<div id="ambiance-upload" class="wa-stack">
  <wa-ambiance recolor="brand">
    <wa-card>
      <div slot="media" class="wa-frame:landscape">
        <img
          src="https://images.unsplash.com/photo-1590872000386-4348c6393115?auto=format&fit=crop&w=600&q=80"
          alt="An orange poppy against a blue sky"
          crossorigin="anonymous"
        />
      </div>
      <div class="wa-stack wa-gap-2xs">
        <span class="wa-heading-m">Spring Seed Swap</span>
        <span>Saturday, April 18 at 10 AM</span>
      </div>
      <wa-button slot="footer" variant="brand">RSVP</wa-button>
    </wa-card>
  </wa-ambiance>

  <wa-divider></wa-divider>

  <div class="wa-stack wa-gap-2xs">
    <label for="ambiance-upload-file">Cover image</label>
    <input id="ambiance-upload-file" type="file" accept="image/*" />
  </div>
</div>

<style>
  #ambiance-upload wa-card {
    max-inline-size: 24rem;
  }
</style>

<script>
  const container = document.getElementById('ambiance-upload');
  const cover = container.querySelector('img');
  const input = container.querySelector('input[type="file"]');
  let coverUrl;

  input.addEventListener('change', () => {
    if (input.files.length === 0) return;
    if (coverUrl) URL.revokeObjectURL(coverUrl);
    coverUrl = URL.createObjectURL(input.files[0]);
    cover.src = coverUrl;
    cover.alt = 'Uploaded cover photo';
  });
</script>
```

:::info
<strong>Ask for a description of uploaded images.</strong><br />
The page can't know what a picked photo shows. Collect alt text, and use a generic description until you have it.
:::

### Following a Carousel

To color a [carousel](/docs/components/carousel) by its current slide:

1. Put a hidden image before the carousel. It has to come first, since a looping carousel adds copies of its slides.
2. Give it the first slide's URL, since the `wa-slide-change` event isn't emitted on first render.
3. On `wa-slide-change`, copy the current slide's URL to the hidden image.

```html {.example}
<wa-ambiance recolor="brand" id="ambiance-carousel">
  <img
    src="https://images.unsplash.com/photo-1590872000386-4348c6393115?auto=format&fit=crop&w=600&q=80"
    alt=""
    crossorigin="anonymous"
    hidden
  />
  <wa-carousel loop navigation pagination>
    <wa-carousel-item>
      <img
        src="https://images.unsplash.com/photo-1590872000386-4348c6393115?auto=format&fit=crop&w=600&q=80"
        alt="An orange poppy against a blue sky"
        crossorigin="anonymous"
      />
    </wa-carousel-item>
    <wa-carousel-item>
      <img
        src="https://images.unsplash.com/photo-1544648720-132573cb590d?auto=format&fit=crop&w=400&h=400&q=80"
        alt="An owl with bright orange eyes and striped brown feathers"
        crossorigin="anonymous"
      />
    </wa-carousel-item>
    <wa-carousel-item>
      <img
        src="https://images.unsplash.com/photo-1501004318641-b39e6451bec6?auto=format&fit=crop&w=400&h=400&q=80"
        alt="A sprig of green leaves against a white background"
        crossorigin="anonymous"
      />
    </wa-carousel-item>
    <wa-carousel-item>
      <img
        src="https://images.unsplash.com/photo-1508610048659-a06b669e3321?auto=format&fit=crop&w=400&h=400&q=80"
        alt="A bunch of roses dyed in rainbow colors"
        crossorigin="anonymous"
      />
    </wa-carousel-item>
  </wa-carousel>
</wa-ambiance>

<style>
  @property --ambiance-accent {
    syntax: '<color>';
    inherits: true;
    initial-value: transparent;
  }

  @media (prefers-reduced-motion: no-preference) {
    #ambiance-carousel {
      transition: --ambiance-accent var(--wa-transition-slow) var(--wa-transition-easing);
    }
  }

  #ambiance-carousel {
    wa-carousel-item {
      padding: var(--wa-space-m);
      border-radius: var(--wa-border-radius-l);
      background: color-mix(in oklab, var(--wa-color-brand-fill-loud) 30%, var(--wa-color-surface-default));
    }

    wa-carousel-item img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
      border-radius: var(--wa-border-radius-m);
    }
  }
</style>

<script>
  const container = document.getElementById('ambiance-carousel');
  const source = container.querySelector(':scope > img');
  const carousel = container.querySelector('wa-carousel');

  carousel.addEventListener('wa-slide-change', event => {
    source.src = event.detail.slide.querySelector('img').src;
  });
</script>
```
