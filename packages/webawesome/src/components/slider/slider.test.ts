import { expect, oneEvent } from '@open-wc/testing';
import { sendKeys } from '@web/test-runner-commands';
import { html } from 'lit';
import sinon from 'sinon';
import { expectEvent } from '../../internal/test/expect-event.js';
import { fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
import { serialize } from '../../utilities/form.js';
import type WaSlider from './slider.js';

function trackPoint(el: WaSlider, fraction: number) {
  const { left, top, width, height } = el.shadowRoot!.querySelector('#track')!.getBoundingClientRect();
  return { x: left + width * fraction, y: top + height / 2 };
}

function dispatchTouch(target: EventTarget, type: string, clientX: number, clientY: number) {
  target.dispatchEvent(
    new PointerEvent(type, { pointerType: 'touch', clientX, clientY, bubbles: true, composed: true }),
  );
}

describe('<wa-slider>', () => {
  runFormControlBaseTests('wa-slider');

  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      describe('accessibility', () => {
        it('should pass accessibility tests', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider label="Volume"></wa-slider>`);
          await expect(el).to.be.accessible();
        });

        it('should have correct aria attributes when disabled', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider disabled></wa-slider>`);
          const input = el.shadowRoot!.querySelector<HTMLElement>("[role='slider']")!;
          expect(el.matches(':disabled')).to.be.true;
          expect(input.getAttribute('aria-disabled')).to.equal('true');
        });
      });

      describe('properties', () => {
        it('should have correct default property values', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider></wa-slider>`);
          expect(el.name).to.not.be.ok;
          expect(el.value).to.equal(0);
          expect(el.label).to.equal('');
          expect(el.hint).to.equal('');
          expect(el.disabled).to.be.false;
          expect(el.checkValidity()).to.be.true;
          expect(el.min).to.equal(0);
          expect(el.max).to.equal(100);
          expect(el.step).to.equal(1);
          expect(el.tooltipPlacement).to.equal('top');
          expect(el.defaultValue).to.equal(0);
        });

        it('should set value by attribute', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          expect(el.value).to.equal(50);
        });

        it('should clamp value to min/max range', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="10" max="90" value="200"></wa-slider>`);
          expect(el.value).to.equal(90);
        });
      });

      describe('events', () => {
        it('should emit change and input when pressing ArrowRight', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);

          await expectEvent(el, ['change', 'input'], async () => {
            el.focus();
            await sendKeys({ press: 'ArrowRight' });
            await el.updateComplete;
          });

          expect(el.value).to.equal(51);
        });

        it('should not emit change or input when changing the value programmatically', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="0"></wa-slider>`);

          el.addEventListener('change', () => expect.fail('change should not be emitted'));
          el.addEventListener('input', () => expect.fail('input should not be emitted'));
          el.value = 50;
          await el.updateComplete;
        });

        it('should not emit change or input when stepUp() is called programmatically', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);

          el.addEventListener('change', () => expect.fail('change should not be emitted'));
          el.addEventListener('input', () => expect.fail('input should not be emitted'));
          el.stepUp();
          await el.updateComplete;
        });

        it('should not emit change or input when stepDown() is called programmatically', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);

          el.addEventListener('change', () => expect.fail('change should not be emitted'));
          el.addEventListener('input', () => expect.fail('input should not be emitted'));
          el.stepDown();
          await el.updateComplete;
        });
      });

      describe('touch', () => {
        it('should not change the value when the browser takes over a touch to scroll', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="20"></wa-slider>`);
          const { x, y } = trackPoint(el, 0.75);

          el.addEventListener('change', () => expect.fail('change should not be emitted'));
          el.addEventListener('input', () => expect.fail('input should not be emitted'));
          dispatchTouch(el.shadowRoot!.querySelector('#slider')!, 'pointerdown', x, y);
          dispatchTouch(document, 'pointermove', x, y - 8);
          dispatchTouch(document, 'pointercancel', x, y - 8);
          await el.updateComplete;

          expect(el.value).to.equal(20);
        });

        it('should set the value when a touch is released without moving', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="20"></wa-slider>`);
          const { x, y } = trackPoint(el, 0.75);

          await expectEvent(el, ['change', 'input'], async () => {
            dispatchTouch(el.shadowRoot!.querySelector('#slider')!, 'pointerdown', x, y);
            dispatchTouch(document, 'pointerup', x, y);
            await el.updateComplete;
          });

          expect(el.value).to.equal(75);
        });

        it('should start dragging once a touch moves along the slider', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="20"></wa-slider>`);
          const start = trackPoint(el, 0.2);
          const end = trackPoint(el, 0.75);

          dispatchTouch(el.shadowRoot!.querySelector('#slider')!, 'pointerdown', start.x, start.y);
          dispatchTouch(document, 'pointermove', start.x + 5, start.y);
          await el.updateComplete;
          expect(el.value).to.equal(20);

          dispatchTouch(document, 'pointermove', end.x, end.y);
          await el.updateComplete;
          expect(el.value).to.equal(75);

          await expectEvent(el, 'change', async () => {
            dispatchTouch(document, 'pointerup', end.x, end.y);
            await el.updateComplete;
          });
        });
      });

      describe('keyboard navigation', () => {
        it('should increase value with ArrowRight', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'ArrowRight' });
          await el.updateComplete;
          expect(el.value).to.equal(51);
        });

        it('should decrease value with ArrowLeft', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'ArrowLeft' });
          await el.updateComplete;
          expect(el.value).to.equal(49);
        });

        it('should increase value with ArrowUp', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'ArrowUp' });
          await el.updateComplete;
          expect(el.value).to.equal(51);
        });

        it('should decrease value with ArrowDown', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'ArrowDown' });
          await el.updateComplete;
          expect(el.value).to.equal(49);
        });

        it('should set value to min with Home', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'Home' });
          await el.updateComplete;
          expect(el.value).to.equal(0);
        });

        it('should set value to max with End', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider value="50"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'End' });
          await el.updateComplete;
          expect(el.value).to.equal(100);
        });
      });

      describe('step', () => {
        it('should increment by step when stepUp() is called', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);
          el.stepUp();
          await el.updateComplete;
          expect(el.value).to.equal(4);
        });

        it('should decrement by step when stepDown() is called', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);
          el.stepDown();
          await el.updateComplete;
          expect(el.value).to.equal(0);
        });

        it('should be valid when the value sits on a fractional step grid', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0" max="1" step="0.1" value="0.3"></wa-slider>`);
          expect(el.validity.stepMismatch).to.be.false;
          expect(el.checkValidity()).to.be.true;
        });

        // https://github.com/shoelace-style/webawesome/issues/2951
        it('should count steps from min, not zero, when clicking the track', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0.4" max="0.7" step="0.3" value="0.4"></wa-slider>`);
          await clickOnElement(el.shadowRoot!.querySelector('[part~="track"]')!, 'right');
          await el.updateComplete;
          expect(el.value).to.equal(0.7);
          expect(el.validity.stepMismatch).to.be.false;
        });

        it('should count steps from min, not zero, when stepUp() is called', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0.5" max="5" step="1" value="0.5"></wa-slider>`);
          el.stepUp();
          await el.updateComplete;
          expect(el.value).to.equal(1.5);
        });

        it('should be valid when a range slider sits on a fractional step grid', async () => {
          const el = await fixture<WaSlider>(
            html`<wa-slider range min="0" max="1" step="0.1" min-value="0.1" max-value="0.7"></wa-slider>`,
          );
          expect(el.validity.stepMismatch).to.be.false;
          expect(el.checkValidity()).to.be.true;
        });
      });

      // Like a native range input, the highest value is the last step at or below max
      describe('when max is not on the step grid', () => {
        for (const key of ['End', 'ArrowRight', 'ArrowUp', 'PageUp']) {
          it(`should stop at the last step with ${key}`, async () => {
            const el = await fixture<WaSlider>(html`<wa-slider min="0" max="10" step="3" value="9"></wa-slider>`);
            el.focus();
            await sendKeys({ press: key });
            await el.updateComplete;
            expect(el.value).to.equal(9);
            expect(el.checkValidity()).to.be.true;
          });
        }

        it('should stop at the last step when stepUp() is called', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0" max="10" step="3" value="9"></wa-slider>`);
          el.stepUp();
          await el.updateComplete;
          expect(el.value).to.equal(9);
        });

        it('should stop at the last step when clicking the end of the track', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0" max="11" step="3" value="0"></wa-slider>`);
          await clickOnElement(el.shadowRoot!.querySelector('[part~="track"]')!, 'right');
          await el.updateComplete;
          expect(el.value).to.equal(9);
          expect(el.checkValidity()).to.be.true;
        });

        it('should clamp an out-of-range value to the last step', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0" max="10" step="3" value="200"></wa-slider>`);
          expect(el.value).to.equal(9);
          expect(el.checkValidity()).to.be.true;
        });

        it('should stop at the last step when the grid is offset from a step of 1', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0.5" max="10" step="1" value="0.5"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'End' });
          await el.updateComplete;
          expect(el.value).to.equal(9.5);
        });

        it('should still reach an on-grid max with a fractional step', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider min="0" max="0.3" step="0.1" value="0"></wa-slider>`);
          el.focus();
          await sendKeys({ press: 'End' });
          await el.updateComplete;
          expect(el.value).to.equal(0.3);

          el.min = 0.5;
          el.max = 2;
          await el.updateComplete;
          await sendKeys({ press: 'End' });
          await el.updateComplete;
          expect(el.value).to.equal(2);
        });

        it('should clamp to the last step when step changes', async () => {
          const form = await fixture<HTMLFormElement>(
            html`<form><wa-slider name="a" min="0" max="10" step="1" value="10"></wa-slider></form>`,
          );
          const slider = form.querySelector('wa-slider')!;
          slider.step = 3;
          await slider.updateComplete;
          expect(slider.value).to.equal(9);
          expect(new FormData(form).get('a')).to.equal('9');
          expect(slider.checkValidity()).to.be.true;
        });

        it('should be valid on load as a range slider without values', async () => {
          const form = await fixture<HTMLFormElement>(
            html`<form><wa-slider range name="a" min="0" max="10" step="3"></wa-slider></form>`,
          );
          const slider = form.querySelector('wa-slider')!;
          expect(slider.maxValue).to.equal(9);
          expect(new FormData(form).getAll('a')).to.deep.equal(['0', '9']);
          expect(form.checkValidity()).to.be.true;
        });

        it('should stop the max thumb at the last step with End', async () => {
          const el = await fixture<WaSlider>(
            html`<wa-slider range min="0" max="10" step="3" min-value="0" max-value="6"></wa-slider>`,
          );
          el.shadowRoot!.querySelector<HTMLElement>('#thumb-max')!.focus();
          await sendKeys({ press: 'End' });
          await el.updateComplete;
          expect(el.maxValue).to.equal(9);
          expect(el.checkValidity()).to.be.true;
        });

        it('should keep both range values within the last step when max shrinks', async () => {
          const el = await fixture<WaSlider>(
            html`<wa-slider range min="0" max="100" step="3" min-value="60" max-value="90"></wa-slider>`,
          );
          el.max = 10;
          await el.updateComplete;
          expect([el.minValue, el.maxValue]).to.deep.equal([9, 9]);
          expect(el.checkValidity()).to.be.true;
        });
      });

      describe('form integration', () => {
        it('should serialize its name and value with FormData', async () => {
          const form = await fixture<HTMLFormElement>(html`<form><wa-slider name="a" value="1"></wa-slider></form>`);
          const formData = new FormData(form);
          expect(formData.get('a')).to.equal('1');
        });

        it('should serialize its name and value with JSON', async () => {
          const form = await fixture<HTMLFormElement>(html`<form><wa-slider name="a" value="1"></wa-slider></form>`);
          const json = serialize(form);
          expect(json.a).to.equal('1');
        });

        it('should be invalid when setCustomValidity() is called with a non-empty value', async () => {
          const slider = await fixture<WaSlider>(html`<wa-slider></wa-slider>`);

          slider.setCustomValidity('Invalid selection');
          await slider.updateComplete;

          expect(slider.checkValidity()).to.be.false;
          expect(slider.customStates.has('invalid')).to.be.true;
          expect(slider.customStates.has('valid')).to.be.false;
          expect(slider.customStates.has('user-invalid')).to.be.false;
          expect(slider.customStates.has('user-valid')).to.be.false;

          await clickOnElement(slider);
          await slider.updateComplete;
          slider.blur();
          await slider.updateComplete;

          expect(slider.customStates.has('user-invalid')).to.be.true;
          expect(slider.customStates.has('user-valid')).to.be.false;
        });

        it('should receive validation attributes ("states") even when novalidate is used on the parent form', async () => {
          const el = await fixture<HTMLFormElement>(html`<form novalidate><wa-slider></wa-slider></form>`);
          const slider = el.querySelector<WaSlider>('wa-slider')!;

          slider.setCustomValidity('Invalid value');
          await slider.updateComplete;

          expect(slider.customStates.has('invalid')).to.be.true;
          expect(slider.customStates.has('valid')).to.be.false;
          expect(slider.customStates.has('user-invalid')).to.be.false;
          expect(slider.customStates.has('user-valid')).to.be.false;
        });

        it('should be present in form data when using the form attribute and located outside of a <form>', async () => {
          const el = await fixture<HTMLFormElement>(html`
            <div>
              <form id="f">
                <wa-button type="submit">Submit</wa-button>
              </form>
              <wa-slider form="f" name="a" value="50"></wa-slider>
            </div>
          `);
          const form = el.querySelector('form')!;
          const formData = new FormData(form);

          expect(formData.get('a')).to.equal('50');
        });

        it('should reset the element to its initial value', async () => {
          const form = await fixture<HTMLFormElement>(html`
            <form>
              <wa-slider name="a" value="99"></wa-slider>
              <wa-button type="reset">Reset</wa-button>
            </form>
          `);
          const button = form.querySelector('wa-button')!;
          const input = form.querySelector('wa-slider')!;
          input.value = 80;

          await input.updateComplete;

          setTimeout(() => button.click());
          await oneEvent(form, 'reset');
          await input.updateComplete;

          expect(input.value).to.equal(99);

          input.defaultValue = 0;

          setTimeout(() => button.click());
          await oneEvent(form, 'reset');
          await input.updateComplete;

          expect(input.value).to.equal(0);
        });

        it('should submit the default value after a reset', async () => {
          const form = await fixture<HTMLFormElement>(html`<form><wa-slider name="a" value="4"></wa-slider></form>`);
          const slider = form.querySelector('wa-slider')!;

          slider.value = 8;
          await slider.updateComplete;
          form.reset();
          await slider.updateComplete;

          expect(slider.value).to.equal(4);
          expect(new FormData(form).get('a')).to.equal('4');
        });

        it('should submit the clamped value when min or max changes', async () => {
          const form = await fixture<HTMLFormElement>(html`<form><wa-slider name="a" value="5"></wa-slider></form>`);
          const slider = form.querySelector('wa-slider')!;

          slider.max = 4;
          await slider.updateComplete;
          expect(new FormData(form).get('a')).to.equal('4');

          slider.max = 10;
          slider.min = 6;
          await slider.updateComplete;
          expect(slider.value).to.equal(6);
          expect(new FormData(form).get('a')).to.equal('6');
        });
      });

      describe('regression tests', () => {
        // https://github.com/shoelace-style/webawesome/issues/1273
        it('should respond to attribute changes if the value has not changed', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);
          expect(el.value).to.equal(2);
          el.setAttribute('value', '4');
          await el.updateComplete;
          expect(el.value).to.equal(4);
        });

        // https://github.com/shoelace-style/webawesome/issues/1273
        it('should not respond to attribute changes if the value has changed', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider step="2" value="2"></wa-slider>`);
          expect(el.value).to.equal(2);
          el.value = 6;
          await el.updateComplete;
          el.setAttribute('value', '4');
          await el.updateComplete;
          expect(el.value).to.equal(6);
          expect(el.defaultValue).to.equal(4);
        });

        // Without pointer capture, releasing a drag outside of the slider makes the browser click the closest element
        // that contains both the press and the release, such as a card around the slider
        it('should capture the pointer when a drag starts', async () => {
          const el = await fixture<WaSlider>(html`<wa-slider></wa-slider>`);
          const setPointerCapture = sinon.spy(Element.prototype, 'setPointerCapture');

          try {
            await clickOnElement(el.shadowRoot!.querySelector('[part~="track"]')!);
            expect(setPointerCapture).to.have.been.called;
            expect(el.shadowRoot!.contains(setPointerCapture.firstCall.thisValue as Element)).to.be.true;
          } finally {
            setPointerCapture.restore();
          }
        });
      });
    });
  }
});
