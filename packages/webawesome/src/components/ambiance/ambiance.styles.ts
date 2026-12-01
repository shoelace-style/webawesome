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

    /* Important so a theme or mode class on the host cannot reset the tint. */
    :host([tint='brand']:state(loaded)) {
      --wa-color-brand-fill-quiet: color-mix(
        in oklab,
        var(--ambiance-accent) 10%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-fill-normal: color-mix(
        in oklab,
        var(--ambiance-accent) 20%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-fill-loud: var(--ambiance-accent) !important;
      --wa-color-brand-border-quiet: color-mix(
        in oklab,
        var(--ambiance-accent) 20%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-border-normal: color-mix(
        in oklab,
        var(--ambiance-accent) 35%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-border-loud: color-mix(
        in oklab,
        var(--ambiance-accent) 60%,
        var(--wa-color-surface-default)
      ) !important;
      --wa-color-brand-on-quiet: color-mix(
        in oklab,
        var(--ambiance-accent) 40%,
        var(--wa-color-text-normal)
      ) !important;
      --wa-color-brand-on-normal: color-mix(
        in oklab,
        var(--ambiance-accent) 30%,
        var(--wa-color-text-normal)
      ) !important;
      --wa-color-brand-on-loud: var(--ambiance-on-accent) !important;

      /* These resolve at the root in the themes, so they need redeclaring here. */
      --wa-color-focus: color-mix(in oklab, var(--ambiance-accent) 55%, var(--wa-color-text-normal)) !important;
      --wa-focus-ring: var(--wa-focus-ring-style) var(--wa-focus-ring-width) var(--wa-color-focus) !important;
      --wa-color-text-link: var(--wa-color-brand-on-quiet) !important;
      --wa-form-control-activated-color: var(--wa-color-brand-fill-loud) !important;
    }
  }
`;
