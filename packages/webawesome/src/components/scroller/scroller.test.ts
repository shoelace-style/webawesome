import { aTimeout, expect, waitUntil } from '@open-wc/testing';
import { sendKeys } from '@web/test-runner-commands';
import { html } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
import type WaScroller from './scroller.js';

describe('<wa-scroller>', () => {
  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      describe('accessibility', () => {
        it('should render a component', async () => {
          const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);

          expect(el).to.exist;
        });

        it('should have a region role on the content container', async () => {
          const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);

          const content = el.shadowRoot!.querySelector('#content')!;
          expect(content).to.have.attribute('role', 'region');
        });

        it('should have an aria-label on the content container', async () => {
          const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);

          const content = el.shadowRoot!.querySelector('#content')!;
          expect(content).to.have.attribute('aria-label');
        });
      });

      describe('properties', () => {
        describe('orientation', () => {
          it('should default to horizontal', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);
            expect(el.orientation).to.equal('horizontal');
          });

          it('should reflect the orientation attribute', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller orientation="vertical"></wa-scroller> `);
            expect(el).to.have.attribute('orientation', 'vertical');
          });
        });

        describe('without-scrollbar', () => {
          it('should default to false', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);
            expect(el.withoutScrollbar).to.be.false;
          });

          it('should reflect the without-scrollbar attribute', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller without-scrollbar></wa-scroller> `);
            expect(el.withoutScrollbar).to.be.true;
            expect(el).to.have.attribute('without-scrollbar');
          });
        });

        describe('without-shadow', () => {
          it('should default to false', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);
            expect(el.withoutShadow).to.be.false;
          });

          it('should reflect the without-shadow attribute', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller without-shadow></wa-scroller> `);
            expect(el.withoutShadow).to.be.true;
            expect(el).to.have.attribute('without-shadow');
          });

          it('should not render shadow elements when without-shadow is set', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller without-shadow></wa-scroller> `);

            expect(el.shadowRoot!.querySelector('#start-shadow')).to.not.exist;
            expect(el.shadowRoot!.querySelector('#end-shadow')).to.not.exist;
          });

          it('should render shadow elements by default', async () => {
            const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);

            expect(el.shadowRoot!.querySelector('#start-shadow')).to.exist;
            expect(el.shadowRoot!.querySelector('#end-shadow')).to.exist;
          });
        });
      });

      describe('slots', () => {
        it('should render slotted content', async () => {
          const el = await fixture<WaScroller>(html`
            <wa-scroller>
              <div>Content</div>
            </wa-scroller>
          `);

          const slot = el.shadowRoot!.querySelector('slot:not([name])')!;
          expect(slot).to.exist;
        });
      });

      describe('scroll behavior', () => {
        for (const orientation of ['horizontal', 'vertical'] as const) {
          it(`should clear ${orientation} shadows when zoom rounds the scroll range to a pixel or less`, async () => {
            const el = await fixture<WaScroller>(html`<wa-scroller orientation=${orientation}></wa-scroller>`);
            const content = el.content;
            const vertical = orientation === 'vertical';
            const size = vertical ? 'Height' : 'Width';
            let range = 100;
            Object.defineProperty(content, `client${size}`, { value: 100 });
            Object.defineProperty(content, `scroll${size}`, { get: () => 100 + range });
            Object.defineProperty(content, vertical ? 'scrollTop' : 'scrollLeft', { get: () => (range > 1 ? 50 : 0) });

            content.dispatchEvent(new Event('scroll'));
            await el.updateComplete;
            expect(el.style.getPropertyValue('--start-shadow-opacity')).to.equal('1');
            expect(el.style.getPropertyValue('--end-shadow-opacity')).to.equal('1');

            for (range of [-1, 0, 1]) {
              content.dispatchEvent(new Event('scroll'));
              await el.updateComplete;
              expect(el.style.getPropertyValue('--start-shadow-opacity')).to.equal('0');
              expect(el.style.getPropertyValue('--end-shadow-opacity')).to.equal('0');
              expect(content.tabIndex).to.equal(-1);
            }
          });
        }

        it('should set tabindex to 0 when content is scrollable', async () => {
          const el = await fixture<WaScroller>(html`
            <wa-scroller style="width: 100px;">
              <div style="width: 500px; white-space: nowrap;">
                This is long content that should cause scrolling to occur within the scroller component
              </div>
            </wa-scroller>
          `);

          await aTimeout(50);
          await el.updateComplete;

          const content = el.shadowRoot!.querySelector('#content')!;
          expect(content).to.have.attribute('tabindex', '0');
        });

        it('should set tabindex to -1 when content is not scrollable', async () => {
          const el = await fixture<WaScroller>(html`
            <wa-scroller style="width: 500px;">
              <div style="width: 50px;">Short</div>
            </wa-scroller>
          `);

          await aTimeout(50);
          await el.updateComplete;

          const content = el.shadowRoot!.querySelector('#content')!;
          expect(content).to.have.attribute('tabindex', '-1');
        });
      });

      describe('focus', () => {
        it('should show a focus ring on the host when the content receives keyboard focus', async () => {
          const el = await fixture<HTMLDivElement>(html`
            <div>
              <button>Start</button>
              <wa-scroller style="width: 100px;"><div style="width: 500px;">Content</div></wa-scroller>
            </div>
          `).then(div => div.querySelector('wa-scroller')!);

          await waitUntil(() => el.content.tabIndex === 0);

          el.parentElement!.querySelector('button')!.focus();
          await sendKeys({ press: 'Tab' });

          expect(el.shadowRoot!.activeElement).to.equal(el.content);
          expect(el.matches(':state(focus-visible)')).to.be.true;
          expect(getComputedStyle(el).outlineStyle).to.not.equal('none');

          el.content.blur();

          expect(el.matches(':state(focus-visible)')).to.be.false;
          expect(getComputedStyle(el).outlineStyle).to.equal('none');
        });
      });

      describe('keyboard', () => {
        it('should not handle Home and End when pressed in slotted content', async () => {
          const el = await fixture<WaScroller>(html`
            <wa-scroller style="width: 100px;"><input style="width: 500px;" value="text" /></wa-scroller>
          `);
          const events: KeyboardEvent[] = [];

          el.addEventListener('keydown', event => events.push(event));
          el.querySelector('input')!.focus();
          await sendKeys({ press: 'End' });
          await sendKeys({ press: 'Home' });

          expect(events).to.have.length(2);
          expect(events.some(event => event.defaultPrevented)).to.be.false;
        });
      });

      describe('CSS parts and states', () => {
        it('should expose the content part', async () => {
          const el = await fixture<WaScroller>(html` <wa-scroller></wa-scroller> `);

          const content = el.shadowRoot!.querySelector('[part="content"]')!;
          expect(content).to.exist;
        });
      });
    });
  }
});
