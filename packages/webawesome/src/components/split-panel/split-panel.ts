import { html, isServer, type PropertyValues } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { WaRepositionEvent } from '../../events/reposition.js';
import { drag } from '../../internal/drag.js';
import { clamp } from '../../internal/math.js';
import { watch } from '../../internal/watch.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { LocalizeController } from '../../utilities/localize.js';
import styles from './split-panel.styles.js';

/**
 * @summary Split panels display two adjacent panels separated by a draggable divider, letting users resize each side to
 *  suit their workflow.
 * @documentation https://webawesome.com/docs/components/split-panel
 * @status stable
 * @since 2.0
 *
 * @event wa-reposition - Emitted when the divider's position changes.
 *
 * @slot start - Content to place in the start panel.
 * @slot end - Content to place in the end panel.
 * @slot divider - The divider. Useful for slotting in a custom icon that renders as a handle.
 *
 * @csspart start - The start panel.
 * @csspart end - The end panel.
 * @csspart panel - Targets both the start and end panels.
 * @csspart divider - The divider that separates the start and end panels.
 *
 * @cssproperty [--divider-width=4px] - The width of the visible divider.
 * @cssproperty [--divider-hit-area=12px] - The invisible region around the divider where dragging can occur. This is
 *  usually wider than the divider to facilitate easier dragging.
 * @cssproperty [--min=0] - The minimum allowed size of the primary panel.
 * @cssproperty [--max=100%] - The maximum allowed size of the primary panel.
 */
@customElement('wa-split-panel')
export default class WaSplitPanel extends WebAwesomeElement {
  static css = styles;

  private cachedPositionInPixels: number;
  private isCollapsed = false;
  private readonly localize = new LocalizeController(this);
  private positionBeforeCollapsing = 0;
  private resizeObserver: ResizeObserver;
  private size: number;
  /** Whether the split panel has been measured with a size greater than 0. */
  private hasBeenMeasured = false;

  @query('.divider') divider: HTMLElement;

  /**
   * The current position of the divider from the primary panel's edge as a percentage 0-100. Defaults to 50% of the
   * container's initial size.
   */
  @property({ type: Number, reflect: true }) position = 50;

  /** The current position of the divider from the primary panel's edge in pixels. */
  @property({ attribute: 'position-in-pixels', type: Number }) positionInPixels: number;

  /** Sets the split panel's orientation. */
  @property({ reflect: true }) orientation: 'horizontal' | 'vertical' = 'horizontal';

  /** Disables resizing. Note that the position may still change as a result of resizing the host element. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  /**
   * If no primary panel is designated, both panels will resize proportionally when the host element is resized. If a
   * primary panel is designated, it will maintain its size and the other panel will grow or shrink as needed when the
   * host element is resized.
   */
  @property() primary?: 'start' | 'end';

  /**
   * One or more space-separated values at which the divider should snap. Values can be in pixels or percentages, e.g.
   * `"100px 50%"`.
   */
  @property() snap?: string;

  /** How close the divider must be to a snap point until snapping occurs. */
  @property({ type: Number, attribute: 'snap-threshold' }) snapThreshold = 12;

  connectedCallback() {
    super.connectedCallback();

    // SSR guard: ResizeObserver is not available during server-side rendering
    if (!isServer) {
      this.resizeObserver = new ResizeObserver(entries => this.handleResize(entries));
      this.updateComplete.then(() => this.resizeObserver.observe(this));

      this.detectSize();

      if (this.hasSize()) {
        this.hasBeenMeasured = true;
        this.cachedPositionInPixels = this.percentageToPixels(this.position);
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.resizeObserver?.unobserve(this);
  }

  private detectSize() {
    const { width, height } = this.getBoundingClientRect();
    const size = this.orientation === 'vertical' ? height : width;

    // Don't overwrite a previously measured size with 0, e.g. when the element is disconnected and reconnected
    // while hidden
    if (size > 0 || !this.hasBeenMeasured) {
      this.size = size;
    }
  }

  private hasSize() {
    return this.size > 0 && Number.isFinite(this.size);
  }

  private percentageToPixels(value: number) {
    return this.size * (value / 100);
  }

  private pixelsToPercentage(value: number) {
    return (value / this.size) * 100;
  }

  private handleDrag(event: PointerEvent) {
    const isRtl = this.didSSR && !this.hasUpdated ? this.dir === 'rtl' : this.localize.dir() === 'rtl';

    if (this.disabled) {
      return;
    }

    // Prevent text selection when dragging
    if (event.cancelable) {
      event.preventDefault();
    }

    drag(this, {
      onMove: (x, y) => {
        let newPositionInPixels = this.orientation === 'vertical' ? y : x;

        // Flip for end panels
        if (this.primary === 'end') {
          newPositionInPixels = this.size - newPositionInPixels;
        }

        // Check snap points
        if (this.snap) {
          const snaps = this.snap.split(' ');

          snaps.forEach(value => {
            let snapPoint: number;

            if (value.endsWith('%')) {
              snapPoint = this.size * (parseFloat(value) / 100);
            } else {
              snapPoint = parseFloat(value);
            }

            if (isRtl && this.orientation === 'horizontal') {
              snapPoint = this.size - snapPoint;
            }

            if (
              newPositionInPixels >= snapPoint - this.snapThreshold &&
              newPositionInPixels <= snapPoint + this.snapThreshold
            ) {
              newPositionInPixels = snapPoint;
            }
          });
        }

        this.position = clamp(this.pixelsToPercentage(newPositionInPixels), 0, 100);
      },
      initialEvent: event,
    });
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (this.disabled) {
      return;
    }

    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].includes(event.key)) {
      let newPosition = this.position;
      const incr = (event.shiftKey ? 10 : 1) * (this.primary === 'end' ? -1 : 1);

      event.preventDefault();

      if (
        (event.key === 'ArrowLeft' && this.orientation === 'horizontal') ||
        (event.key === 'ArrowUp' && this.orientation === 'vertical')
      ) {
        newPosition -= incr;
      }

      if (
        (event.key === 'ArrowRight' && this.orientation === 'horizontal') ||
        (event.key === 'ArrowDown' && this.orientation === 'vertical')
      ) {
        newPosition += incr;
      }

      if (event.key === 'Home') {
        newPosition = this.primary === 'end' ? 100 : 0;
      }

      if (event.key === 'End') {
        newPosition = this.primary === 'end' ? 0 : 100;
      }

      // Collapse/expand the primary panel when enter is pressed
      if (event.key === 'Enter') {
        if (this.isCollapsed) {
          newPosition = this.positionBeforeCollapsing;
          this.isCollapsed = false;
        } else {
          const positionBeforeCollapsing = this.position;

          newPosition = 0;

          // Wait for position to update before setting the collapsed state
          requestAnimationFrame(() => {
            this.isCollapsed = true;
            this.positionBeforeCollapsing = positionBeforeCollapsing;
          });
        }
      }

      this.position = clamp(newPosition, 0, 100);
    }
  }

  private handleResize(entries: ResizeObserverEntry[]) {
    const { width, height } = entries[0].contentRect;
    const size = this.orientation === 'vertical' ? height : width;

    // Ignore resizes to 0, e.g. when the split panel is hidden, since positions can't be calculated without a size
    if (!(size > 0) || !Number.isFinite(size)) {
      return;
    }

    this.size = size;

    // The first time the split panel has a size, apply the initial position now that it can be measured. An explicit
    // position-in-pixels takes precedence over position.
    if (!this.hasBeenMeasured) {
      this.hasBeenMeasured = true;

      if (Number.isFinite(this.positionInPixels)) {
        const newPosition = this.pixelsToPercentage(this.positionInPixels);
        if (this.position !== newPosition) {
          this.position = newPosition;
        } else {
          this.handlePositionChange();
        }
      } else {
        this.handlePositionChange();
      }

      return;
    }

    // There's some weird logic that gets `this.cachedPositionInPixels = NaN` or `this.position === Infinity` when
    // a split-panel goes from `display: none;` to showing.
    if (isNaN(this.cachedPositionInPixels) || this.position === Infinity) {
      this.cachedPositionInPixels = Number(this.getAttribute('position-in-pixels'));
      this.positionInPixels = Number(this.getAttribute('position-in-pixels'));
      this.position = this.pixelsToPercentage(this.positionInPixels);
    }

    // Resize when a primary panel is set
    if (this.primary) {
      const newPosition = this.pixelsToPercentage(this.cachedPositionInPixels);
      if (this.position !== newPosition) {
        this.position = newPosition;
      }
    } else {
      // Without a primary panel, the percentage stays the same but the pixel position changes with the size
      const newPositionInPixels = this.percentageToPixels(this.position);
      if (this.positionInPixels !== newPositionInPixels) {
        this.cachedPositionInPixels = newPositionInPixels;
        this.positionInPixels = newPositionInPixels;
        this.dispatchEvent(new WaRepositionEvent());
      }
    }
  }

  @watch('position')
  handlePositionChange() {
    // Wait until the split panel has a size before calculating pixel positions
    if (!this.hasBeenMeasured) {
      return;
    }

    this.cachedPositionInPixels = this.percentageToPixels(this.position);

    //
    // Only update positionInPixels if it actually changed to avoid a circular watch loop that causes the
    // "ResizeObserver loop completed with undelivered notifications" warnings in Chrome
    //
    // See https://github.com/shoelace-style/webawesome/issues/2018
    //
    const newPositionInPixels = this.percentageToPixels(this.position);
    if (this.positionInPixels !== newPositionInPixels) {
      this.positionInPixels = newPositionInPixels;
    }

    this.isCollapsed = false;
    this.positionBeforeCollapsing = 0;
    this.dispatchEvent(new WaRepositionEvent());
  }

  @watch('positionInPixels')
  handlePositionInPixelsChange() {
    // Wait until the split panel has a size before converting pixels to a percentage
    if (!this.hasBeenMeasured) {
      return;
    }

    // Only update position if it actually changed to avoid a circular watch loop
    const newPosition = this.pixelsToPercentage(this.positionInPixels);
    if (this.position !== newPosition) {
      this.position = newPosition;
    }
  }

  @watch('vertical')
  handleVerticalChange() {
    this.detectSize();
  }

  private updateStyles() {
    const gridTemplate = this.orientation === 'vertical' ? 'gridTemplateRows' : 'gridTemplateColumns';
    const gridTemplateAlt = this.orientation === 'vertical' ? 'gridTemplateColumns' : 'gridTemplateRows';
    const isRtl = this.hasUpdated ? this.localize.dir() === 'rtl' : this.dir === 'rtl';
    const primary = `
      clamp(
        0%,
        clamp(
          var(--min),
          ${this.position}% - var(--divider-width) / 2,
          var(--max)
        ),
        calc(100% - var(--divider-width))
      )
    `;
    const secondary = 'auto';

    if (this.primary === 'end') {
      if (isRtl && this.orientation === 'horizontal') {
        this.setStyle(gridTemplate, `${primary} var(--divider-width) ${secondary}`);
      } else {
        this.setStyle(gridTemplate, `${secondary} var(--divider-width) ${primary}`);
      }
    } else {
      if (isRtl && this.orientation === 'horizontal') {
        this.setStyle(gridTemplate, `${secondary} var(--divider-width) ${primary}`);
      } else {
        this.setStyle(gridTemplate, `${primary} var(--divider-width) ${secondary}`);
      }
    }

    // Unset the alt grid template property
    this.setStyle(gridTemplateAlt, 'unset');
  }

  willUpdate(changedProperties: PropertyValues<this>) {
    if (!this.style) {
      this.updateStyles();
    }

    super.willUpdate(changedProperties);
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
  }

  render() {
    // `this.style` is essentially `isServer`
    if (this.style) {
      this.updateStyles();
    }

    return html`
      <slot name="start" part="panel start" class="start"></slot>

      <div
        part="divider"
        class="divider"
        tabindex=${ifDefined(this.disabled ? undefined : '0')}
        role="separator"
        aria-valuenow=${this.position}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label=${this.localize.term('resize')}
        @keydown=${this.handleKeyDown}
        @pointerdown=${this.handleDrag}
      >
        <slot name="divider"></slot>
      </div>

      <slot name="end" part="panel end" class="end"></slot>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-split-panel': WaSplitPanel;
  }
}
