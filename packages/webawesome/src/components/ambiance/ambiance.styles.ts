import { css } from 'lit';

export default css`
  @layer wa-component {
    :host {
      --ambiance-1: var(--wa-color-neutral-fill-quiet);
      --ambiance-2: var(--wa-color-neutral-fill-quiet);
      --ambiance-3: var(--wa-color-neutral-fill-quiet);
      --ambiance-4: var(--wa-color-neutral-fill-quiet);
      --ambiance-5: var(--wa-color-neutral-fill-quiet);
      --ambiance-on-1: var(--wa-color-neutral-on-quiet);
      --ambiance-on-2: var(--wa-color-neutral-on-quiet);
      --ambiance-on-3: var(--wa-color-neutral-on-quiet);
      --ambiance-on-4: var(--wa-color-neutral-on-quiet);
      --ambiance-on-5: var(--wa-color-neutral-on-quiet);
      --ambiance-accent: var(--wa-color-brand-fill-loud);
      --ambiance-on-accent: var(--wa-color-brand-on-loud);
      --ambiance-lightest: var(--wa-color-neutral-95);
      --ambiance-on-lightest: var(--wa-color-neutral-05);
      --ambiance-darkest: var(--wa-color-neutral-05);
      --ambiance-on-darkest: var(--wa-color-neutral-95);

      display: block;
    }

    /* Important so a theme or mode class on the host cannot reset the brand colors. */
    :host([recolor='brand']:state(loaded)) {
      --wa-color-brand-fill-quiet: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 10%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-fill-normal: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 20%,
        var(--wa-color-surface-default)
      ) !important;
      /* Dark surfaces need a lighter range, or saturated blues fall under 3:1 against them. */
      --wa-color-brand-fill-loud: light-dark(
        oklch(from var(--ambiance-accent) clamp(0.5, l, 0.66) c h),
        oklch(from var(--ambiance-accent) clamp(0.6, l, 0.75) c h)
      ) !important;
      --wa-color-brand-border-quiet: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 20%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-border-normal: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 35%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-border-loud: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 60%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-on-quiet: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 40%,
        var(--wa-color-text-normal)
      ) !important;
      --wa-color-brand-on-normal: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 30%,
        var(--wa-color-text-normal)
      ) !important;
      /* Black or white by WCAG luminance. Below 0.18, white has 4.5:1 or better against the fill; above, black does.
         round(up) turns any positive value into 1, so the result is never gray. */
      --wa-color-brand-on-loud: color(
        from
          color(
            from var(--wa-color-brand-fill-loud) srgb-linear
              round(
                up,
                clamp(0, 0.18 - (0.2126 * clamp(0, r, 1) + 0.7152 * clamp(0, g, 1) + 0.0722 * clamp(0, b, 1)), 1),
                1
              )
              0 0
          )
          srgb-linear r r r
      ) !important;

      /* These resolve at the root in the themes, so they need redeclaring here. */
      --wa-color-focus: color-mix(
        in oklab,
        var(--wa-color-brand-fill-loud) 55%,
        var(--wa-color-text-normal)
      ) !important;
      --wa-focus-ring: var(--wa-focus-ring-style) var(--wa-focus-ring-width) var(--wa-color-focus) !important;
      --wa-color-text-link: var(--wa-color-brand-on-quiet) !important;
      --wa-form-control-activated-color: var(--wa-color-brand-fill-loud) !important;
    }
  }
`;
