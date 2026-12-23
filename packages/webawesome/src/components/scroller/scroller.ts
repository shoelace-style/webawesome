import { html, isServer } from 'lit';
import { customElement, eventOptions, property, query, state } from 'lit/decorators.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { LocalizeController } from '../../utilities/localize.js';
import styles from './scroller.styles.js';

/**
 * @summary Scrollers wrap overflowing content in an accessible container with visual cues that help users recognize and
 *  navigate scrollable regions.
 * @documentation https://webawesome.com/docs/components/scroller
 * @status stable
 * @since 3.0
 *
 * @slot - The content to show inside the scroller.
 *
 * @cssproperty [--shadow-color=var(--wa-color-surface-default)] - The base color of the shadow.
 * @cssproperty [--shadow-size=2rem] - The size of the shadow.
 *
 * @cssstate focus-visible - Applied when the scrollable region has keyboard focus.
 *
 * @csspart content - The container that wraps the slotted content.
 * @csspart start-shadow - The scroll shadow shown at the start edge when more content is available, unless `without-shadow` is set.
 * @csspart end-shadow - The scroll shadow shown at the end edge when more content is available, unless `without-shadow` is set.
 */
@customElement('wa-scroller')
export default class WaScroller extends WebAwesomeElement {
  static css = [styles];

  private readonly localize = new LocalizeController(this);
  private resizeObserver: ResizeObserver | null = null;

  @query('#content') content: HTMLElement;

  @state() canScroll = false;

  /** The scroller's orientation. */
  @property({ reflect: true }) orientation: 'horizontal' | 'vertical' = 'horizontal';

  /** Removes the visible scrollbar. */
  @property({ attribute: 'without-scrollbar', type: Boolean, reflect: true }) withoutScrollbar = false;

  /** Removes the shadows. */
  @property({ attribute: 'without-shadow', type: Boolean, reflect: true }) withoutShadow = false;

  connectedCallback() {
    super.connectedCallback();

    // SSR guard: ResizeObserver is not available during server-side rendering
    if (!isServer) {
      this.resizeObserver = new ResizeObserver(() => this.updateScroll());
      this.resizeObserver.observe(this);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();

    // Removing a focused element doesn't fire blur in every browser
    this.customStates.set('focus-visible', false);
  }

  private handleFocusChange() {
    this.customStates.set('focus-visible', this.content.matches(':focus-visible'));
  }

  private handleKeyDown(event: KeyboardEvent) {
    // Keys pressed in slotted content belong to that content
    if (event.target !== this.content) return;

    // A key press can turn mouse focus into keyboard focus
    this.handleFocusChange();

    if (event.key === 'Home') {
      event.preventDefault();
      this.content.scrollTo({
        left: this.orientation === 'horizontal' ? 0 : undefined,
        top: this.orientation === 'vertical' ? 0 : undefined,
      });
    }

    if (event.key === 'End') {
      event.preventDefault();
      this.content.scrollTo({
        left: this.orientation === 'horizontal' ? this.content.scrollWidth : undefined,
        top: this.orientation === 'vertical' ? this.content.scrollHeight : undefined,
      });
    }
  }

  private handleSlotChange() {
    this.updateScroll();
  }

  @eventOptions({ passive: true })
  private updateScroll() {
    const horizontal = this.orientation === 'horizontal';
    const maxScroll = horizontal
      ? this.content.scrollWidth - this.content.clientWidth
      : this.content.scrollHeight - this.content.clientHeight;

    // At fractional zoom, WebKit can report a one-pixel difference even when the content fits.
    this.canScroll = maxScroll > 1;
    if (!this.canScroll) {
      this.style.setProperty('--start-shadow-opacity', '0');
      this.style.setProperty('--end-shadow-opacity', '0');
      return;
    }

    const offset = Math.abs(Math.ceil(horizontal ? this.content.scrollLeft : this.content.scrollTop));
    const fadeDistance = maxScroll * 0.05;
    this.style.setProperty('--start-shadow-opacity', String(Math.min(1, offset / fadeDistance)));
    this.style.setProperty('--end-shadow-opacity', String(Math.min(1, Math.max(0, maxScroll - offset) / fadeDistance)));
  }

  render() {
    return html`
      ${this.withoutShadow
        ? ''
        : html`
            <div id="start-shadow" part="start-shadow" aria-hidden="true"></div>
            <div id="end-shadow" part="end-shadow" aria-hidden="true"></div>
          `}

      <div
        id="content"
        part="content"
        role="region"
        aria-label=${this.localize.term('scrollableRegion')}
        tabindex=${this.canScroll ? '0' : '-1'}
        @focus=${this.handleFocusChange}
        @blur=${this.handleFocusChange}
        @keydown=${this.handleKeyDown}
        @scroll=${this.updateScroll}
      >
        <slot @slotchange=${this.handleSlotChange}></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-scroller': WaScroller;
  }
}
