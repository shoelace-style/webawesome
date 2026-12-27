import { aTimeout, expect, waitUntil } from '@open-wc/testing';
import { resetMouse, sendKeys } from '@web/test-runner-commands';
import { html } from 'lit';
import sinon from 'sinon';
import { expectEvent } from '../../internal/test/expect-event.js';
import { fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
import { serialize } from '../../utilities/form.js';
import type WaOption from '../option/option.js';
import type WaTooltip from '../tooltip/tooltip.js';
import type WaSelect from './select.js';

describe('<wa-select>', () => {
  runFormControlBaseTests('wa-select');

  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      describe('accessibility', () => {
        it('should pass accessibility tests when closed', async () => {
          await customElements.whenDefined('wa-option');
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select one">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          await expect(el).to.be.accessible();
        });

        it('should pass accessibility tests when open', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select one">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);

          await el.show();
          await expect(el).to.be.accessible();
        });
      });

      describe('properties', () => {
        it('should be disabled with the disabled attribute', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select disabled>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          expect(el.displayInput.disabled).to.be.true;
        });

        it('should show a placeholder when no options are selected', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select placeholder="Select one">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const displayInput = el.shadowRoot!.querySelector<HTMLInputElement>('[part~="display-input"]')!;

          expect(getComputedStyle(displayInput).opacity).to.not.equal('0');
          expect(displayInput.placeholder).to.equal('Select one');
        });

        it('should show a placeholder when no options are selected and multiple is set', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select placeholder="Select a few" multiple>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const displayInput = el.shadowRoot!.querySelector<HTMLInputElement>('[part~="display-input"]')!;

          expect(getComputedStyle(displayInput).opacity).to.not.equal('0');
          expect(displayInput.placeholder).to.equal('Select a few');
        });

        it('should not select an option with the mouse when disabled while open', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1" style="--hide-duration: 1s">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
            </wa-select>
          `);
          const option = el.querySelector('wa-option[value="option-2"]')!;
          const handleChange = sinon.spy();
          el.addEventListener('change', handleChange);

          await el.show();
          el.disabled = true;
          await el.updateComplete;

          // The option is still visible while the listbox animates closed
          await clickOnElement(option);
          await el.updateComplete;

          expect(el.value).to.equal('option-1');
          expect(handleChange).not.to.have.been.called;
        });

        it('should not select an option with the keyboard when disabled while open', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
            </wa-select>
          `);
          const handleChange = sinon.spy();
          el.addEventListener('change', handleChange);

          await el.show();
          el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));

          // Press Enter before the disabled update closes the listbox
          el.disabled = true;
          el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          await el.updateComplete;

          expect(el.value).to.equal('option-1');
          expect(handleChange).not.to.have.been.called;
        });

        it('should not allow selection when the option is disabled', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2" disabled>Option 2</wa-option>
            </wa-select>
          `);
          const disabledOption = el.querySelector('wa-option[disabled]')!;

          await el.show();
          await clickOnElement(disabledOption);
          await el.updateComplete;

          expect(el.value).to.equal('option-1');
        });

        it('should have rounded tags when using the pill attribute', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select multiple pill>
              <wa-option value="option-1" selected>Option 1</wa-option>
              <wa-option value="option-2" selected>Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const tag = el.shadowRoot!.querySelector('[part~="tag"]')!;

          expect(tag.hasAttribute('pill')).to.be.true;
        });

        for (const [name, getTag] of Object.entries({
          string: (option: WaOption) => `<wa-badge>${option.label}</wa-badge>`,
          template: (option: WaOption) => html`<wa-badge>${option.label}</wa-badge>`,
          element: (option: WaOption) => {
            const badge = document.createElement('wa-badge');
            badge.textContent = option.label;
            return badge;
          },
        })) {
          it(`should give custom ${name} tags the selected-items area`, async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select label="Contact" multiple placeholder="Select a few">
                <wa-option value="email" selected>Email</wa-option>
                <wa-option value="phone" selected>Phone</wa-option>
              </wa-select>
            `);
            el.getTag = getTag;
            await el.updateComplete;

            expect(getComputedStyle(el.displayInput).opacity).to.equal('0');
            expect(el.shadowRoot!.querySelectorAll('wa-badge').length).to.equal(2);
            await expect(el).to.be.accessible();

            el.value = [];
            await el.updateComplete;
            await waitUntil(
              () => getComputedStyle(el.displayInput).opacity !== '0',
              'selection count remained hidden after clearing the tags',
            );
            expect(getComputedStyle(el.displayInput).opacity).to.not.equal('0');
            expect(el.displayInput.value).to.equal('');
          });
        }

        it('should show the selection count when custom tags are empty', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select multiple>
              <wa-option value="email" selected>Email</wa-option>
            </wa-select>
          `);
          el.getTag = () => '';
          await el.updateComplete;

          expect(getComputedStyle(el.displayInput).opacity).to.not.equal('0');
          expect(el.displayInput.value).to.not.equal('');
        });

        it('should pass pill and size to the overflow tag', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select multiple pill size="l" max-options-visible="1">
              <wa-option value="option-1" selected>Option 1</wa-option>
              <wa-option value="option-2" selected>Option 2</wa-option>
              <wa-option value="option-3" selected>Option 3</wa-option>
            </wa-select>
          `);
          const tags = el.shadowRoot!.querySelectorAll('[part~="tag"]');
          const overflowTag = tags[tags.length - 1];

          expect(tags.length).to.equal(2);
          expect(overflowTag.textContent?.trim()).to.equal('+2');
          expect(overflowTag.hasAttribute('pill')).to.be.true;
          expect(overflowTag.getAttribute('size')).to.equal('l');
        });

        it('should update the display label when an option changes', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const displayInput = el.shadowRoot!.querySelector<HTMLSelectElement>('.display-input')!;
          const option = el.querySelector('wa-option')!;

          expect(displayInput.value).to.equal('Option 1');

          option.textContent = 'updated';
          await aTimeout(250);
          await el.updateComplete;

          expect(displayInput.value).to.equal('updated');
        });

        it('should allow interaction after being disabled and re-enabled', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select one">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const popup = el.shadowRoot!.querySelector('wa-popup');

          // First disable the select
          el.disabled = true;
          await el.updateComplete;

          // Wait 500ms
          await aTimeout(500);

          // Re-enable the select
          el.disabled = false;
          await el.updateComplete;

          // Click on the select to open the dropdown
          await clickOnElement(el, 'center', 0, 8);
          await el.updateComplete;
          await aTimeout(500);

          // Get the popup element and check its active state
          expect(popup?.active).to.be.true;
        });

        describe('with selected attribute', () => {
          it('should select options using the selected attribute for single select', async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select>
                <wa-option value="option-1">Option 1</wa-option>
                <wa-option value="option-2" selected>Option 2</wa-option>
                <wa-option value="option-3">Option 3</wa-option>
              </wa-select>
            `);

            expect(el.value).to.equal('option-2');
            expect(el.displayInput.value).to.equal('Option 2');
          });

          it('should select multiple options using the selected attribute', async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select multiple>
                <wa-option value="option-1" selected>Option 1</wa-option>
                <wa-option value="option-2">Option 2</wa-option>
                <wa-option value="option-3" selected>Option 3</wa-option>
              </wa-select>
            `);

            expect(el.value).to.have.members(['option-1', 'option-3']);
            expect(el.value).to.have.length(2);
          });

          it('should handle options with spaces in values', async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select>
                <wa-option value="option with spaces">Option with spaces</wa-option>
                <wa-option value="another option" selected>Another option</wa-option>
              </wa-select>
            `);

            expect(el.value).to.equal('another option');
            expect(el.displayInput.value).to.equal('Another option');
          });

          it('should handle multiple options with spaces in values', async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select multiple>
                <wa-option value="option with spaces" selected>Option with spaces</wa-option>
                <wa-option value="another option">Another option</wa-option>
                <wa-option value="third option" selected>Third option</wa-option>
              </wa-select>
            `);

            expect(el.value).to.have.members(['option with spaces', 'third option']);
            expect(el.value).to.have.length(2);
          });

          it('should serialize options with spaces correctly in FormData', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select name="test" multiple>
                  <wa-option value="option with spaces" selected>Option with spaces</wa-option>
                  <wa-option value="another option" selected>Another option</wa-option>
                </wa-select>
              </form>
            `);

            const formData = new FormData(form);
            const values = formData.getAll('test');
            expect(values).to.have.members(['option with spaces', 'another option']);
          });

          it('should select options using the selected attribute with with-clear', async () => {
            // Regression: Issue #1922 - selected attribute was ignored when with-clear was present
            const el = await fixture<WaSelect>(html`
              <wa-select with-clear>
                <wa-option value="option-1">Option 1</wa-option>
                <wa-option value="option-2" selected>Option 2</wa-option>
                <wa-option value="option-3">Option 3</wa-option>
              </wa-select>
            `);

            expect(el.value).to.equal('option-2');
            expect(el.displayInput.value).to.equal('Option 2');
          });

          it('should select options with selected attribute, with-clear, and placeholder', async () => {
            // Regression: Bug #1922 exact combination
            const el = await fixture<WaSelect>(html`
              <wa-select placeholder="Placeholder" with-clear>
                <wa-option value="option-1" selected>Option 1</wa-option>
                <wa-option value="option-2">Option 2</wa-option>
                <wa-option value="option-3">Option 3</wa-option>
              </wa-select>
            `);

            expect(el.value).to.equal('option-1');
            expect(el.displayInput.value).to.equal('Option 1');
          });

          it('should select multiple options with selected attribute and with-clear', async () => {
            const el = await fixture<WaSelect>(html`
              <wa-select multiple with-clear>
                <wa-option value="option-1" selected>Option 1</wa-option>
                <wa-option value="option-2" selected>Option 2</wa-option>
                <wa-option value="option-3">Option 3</wa-option>
              </wa-select>
            `);

            expect(el.value).to.have.members(['option-1', 'option-2']);
            expect(el.value).to.have.length(2);
          });
        });
      });

      describe('events', () => {
        it('should emit change and input when the value is changed with the mouse', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);

          expect(el.value).to.equal('option-1');
          expect(el.defaultValue).to.equal('option-1');
          expect(el.displayInput.value).to.equal('Option 1');

          const secondOption = el.querySelectorAll<WaOption>('wa-option')[1];

          await el.show();

          await expectEvent(el, ['change', 'input'], async () => {
            await clickOnElement(secondOption);
            await el.updateComplete;
          });

          expect(el.value).to.equal('option-2');
        });

        it('should emit change and input when the value is changed with the keyboard', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const changeHandler = sinon.spy();
          const inputHandler = sinon.spy();

          el.addEventListener('change', changeHandler);
          el.addEventListener('input', inputHandler);

          el.focus();
          await el.updateComplete;
          await sendKeys({ press: ' ' }); // open the dropdown
          await aTimeout(500); // wait for the dropdown to open
          await sendKeys({ press: 'ArrowDown' }); // move selection to the second option
          await el.updateComplete;
          await sendKeys({ press: 'ArrowDown' }); // move selection to the third option
          await el.updateComplete;
          el.focus(); // For some reason, the browser loses focus before we press enter. Refocus the select.
          await sendKeys({ press: 'Enter' }); // commit the selection
          await el.updateComplete;

          expect(changeHandler).to.have.been.calledOnce;
          expect(inputHandler).to.have.been.calledOnce;
          expect(el.value).to.equal('option-3');
        });

        it('should not emit change or input when the value is changed programmatically', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);

          el.addEventListener('change', () => expect.fail('change should not be emitted'));
          el.addEventListener('input', () => expect.fail('input should not be emitted'));
          el.value = 'option-2';

          await el.updateComplete;
        });

        it('should emit change and input with the correct validation message when the value changes', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select required>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const option2 = el.querySelectorAll('wa-option')[1];
          const handler = sinon.spy((_event: InputEvent | Event) => {});

          el.addEventListener('change', handler);
          el.addEventListener('input', handler);

          await aTimeout(1);
          await clickOnElement(el);
          await aTimeout(500);
          await el.updateComplete;
          await aTimeout(100);
          await clickOnElement(option2);
          await el.updateComplete;
          await aTimeout(500);

          expect(handler).to.be.calledTwice;
          expect(el.value).to.equal(option2.value);
        });

        it('should have the correct event.target.value at the time the change event fires', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const secondOption = el.querySelectorAll<WaOption>('wa-option')[1];
          let valueAtChangeTime: string | string[] | null = null;
          let valueAtInputTime: string | string[] | null = null;

          el.addEventListener('change', (event: Event) => {
            valueAtChangeTime = (event.target as WaSelect).value;
          });
          el.addEventListener('input', (event: Event) => {
            valueAtInputTime = (event.target as WaSelect).value;
          });

          await el.show();
          await clickOnElement(secondOption);
          await el.updateComplete;

          expect(valueAtChangeTime).to.equal('option-2');
          expect(valueAtInputTime).to.equal('option-2');
        });

        it('should have the correct event.target.value when selecting from no initial value', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const secondOption = el.querySelectorAll<WaOption>('wa-option')[1];
          let valueAtChangeTime: string | string[] | null = null;

          el.addEventListener('change', (event: Event) => {
            valueAtChangeTime = (event.target as WaSelect).value;
          });

          await el.show();
          await clickOnElement(secondOption);
          await el.updateComplete;

          expect(el.value).to.equal('option-2');
          expect(valueAtChangeTime).to.equal('option-2');
        });

        it('should emit exactly one change and one input event per click interaction', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const changeHandler = sinon.spy();
          const inputHandler = sinon.spy();

          el.addEventListener('change', changeHandler);
          el.addEventListener('input', inputHandler);

          // First selection
          await el.show();
          await clickOnElement(el.querySelectorAll<WaOption>('wa-option')[1]);
          await el.updateComplete;
          await aTimeout(100);

          expect(changeHandler).to.have.been.calledOnce;
          expect(inputHandler).to.have.been.calledOnce;

          // Second selection — wait for the dropdown to fully close then reopen
          await aTimeout(500);
          await el.show();
          await aTimeout(500);
          await clickOnElement(el.querySelectorAll<WaOption>('wa-option')[2]);
          await el.updateComplete;
          await aTimeout(100);

          expect(changeHandler).to.have.been.calledTwice;
          expect(inputHandler).to.have.been.calledTwice;
          expect(el.value).to.equal('option-3');
        });

        it('should focus the select when clicking on the label', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select One">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const label = el.shadowRoot!.querySelector('[part~="form-control-label"]')!;
          const focusHandler = sinon.spy();

          el.addEventListener('focus', focusHandler);
          (label as HTMLLabelElement).click();
          await waitUntil(() => focusHandler.calledOnce);

          expect(focusHandler).to.have.been.calledOnce;
        });

        it('should emit focus and blur when receiving and losing focus', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const focusHandler = sinon.spy();
          const blurHandler = sinon.spy();

          el.addEventListener('focus', focusHandler);
          el.addEventListener('blur', blurHandler);

          el.focus();
          await el.updateComplete;
          el.blur();
          await el.updateComplete;

          expect(focusHandler).to.have.been.calledOnce;
          expect(blurHandler).to.have.been.calledOnce;
        });

        it('should emit wa-clear when the clear button is clicked', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1" with-clear>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const clearButton = el.shadowRoot!.querySelector('[part~="clear-button"]')!;

          await el.show();

          await expectEvent(el, 'wa-clear', async () => {
            await clickOnElement(clearButton);
            await el.updateComplete;
          });
        });

        it('should emit change and input when a tag is removed', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select multiple>
              <wa-option value="option-1" selected>Option 1</wa-option>
              <wa-option value="option-2" selected>Option 2</wa-option>
              <wa-option value="option-3" selected>Option 3</wa-option>
            </wa-select>
          `);
          const tag = el.shadowRoot!.querySelector('[part~="tag"]')!;
          const removeButton = tag.shadowRoot!.querySelector('[part~="remove-button"]')!;

          await expectEvent(el, ['change', 'input'], async () => {
            // The offsets are a funky hack for Firefox.
            await clickOnElement(removeButton, 'center', 1, 1);
            await el.updateComplete;
            await aTimeout(1);
          });
        });

        it('should emit wa-show, wa-after-show, wa-hide, and wa-after-hide events when the listbox opens and closes', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const showHandler = sinon.spy();
          const afterShowHandler = sinon.spy();
          const hideHandler = sinon.spy();
          const afterHideHandler = sinon.spy();

          el.addEventListener('wa-show', showHandler);
          el.addEventListener('wa-after-show', afterShowHandler);
          el.addEventListener('wa-hide', hideHandler);
          el.addEventListener('wa-after-hide', afterHideHandler);

          await el.show();
          expect(showHandler).to.have.been.calledOnce;
          expect(afterShowHandler).to.have.been.calledOnce;

          await el.hide();
          expect(hideHandler).to.have.been.calledOnce;
          expect(afterHideHandler).to.have.been.calledOnce;
        });

        // Regression: https://github.com/shoelace-style/shoelace/issues/2117
        // This can happen in on Microsoft Edge auto-filling an associated input element in the same form
        it('should not throw on incomplete events', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select required>
              <wa-option value="option-1">Option 1</wa-option>
            </wa-select>
          `);

          const event = new KeyboardEvent('keydown');
          Object.defineProperty(event, 'target', { writable: false, value: el });
          Object.defineProperty(event, 'key', { writable: false, value: undefined });

          /**
           * If Edge does autofill, it creates a broken KeyboardEvent
           * which is missing the key value.
           * Using the normal dispatch mechanism does not allow to do this
           * Thus passing the event directly to the private method for testing
           *
           * @ts-expect-error - private property */
          el.handleDocumentKeyDown(event);
        });
      });

      describe('keyboard navigation', () => {
        it('should open the listbox when any letter key is pressed with wa-select on focus', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const displayInput = el.shadowRoot!.querySelector<HTMLSelectElement>('.display-input')!;

          el.focus();
          await sendKeys({ press: 'r' });
          await el.updateComplete;

          expect(displayInput.getAttribute('aria-expanded')).to.equal('true');
        });

        it('should not open the listbox when ctrl + R is pressed with wa-select on focus', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const displayInput = el.shadowRoot!.querySelector<HTMLSelectElement>('.display-input')!;

          el.focus();
          await sendKeys({ down: 'Control' });
          await sendKeys({ press: 'r' });
          await sendKeys({ up: 'Control' });
          await el.updateComplete;
          expect(displayInput.getAttribute('aria-expanded')).to.equal('false');
        });

        it('should scroll a type-to-select match into view', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select>
              <wa-option value="argentina">Argentina</wa-option>
              <wa-option value="belgium">Belgium</wa-option>
              <wa-option value="canada">Canada</wa-option>
              <wa-option value="denmark">Denmark</wa-option>
              <wa-option value="egypt">Egypt</wa-option>
              <wa-option value="france">France</wa-option>
              <wa-option value="ghana">Ghana</wa-option>
            </wa-select>
          `);
          const listbox = el.shadowRoot!.querySelector<HTMLElement>('.listbox')!;
          const ghana = el.querySelector<WaOption>('wa-option[value="ghana"]')!;
          const scrollTo = sinon.stub(listbox, 'scrollTo');

          sinon.stub(listbox, 'getBoundingClientRect').returns({
            top: 0,
            left: 0,
            right: 200,
            bottom: 100,
            width: 200,
            height: 100,
            x: 0,
            y: 0,
            toJSON: () => {},
          });
          sinon.stub(ghana, 'getBoundingClientRect').returns({
            top: 140,
            left: 0,
            right: 200,
            bottom: 160,
            width: 200,
            height: 20,
            x: 0,
            y: 140,
            toJSON: () => {},
          });
          Object.defineProperty(listbox, 'offsetHeight', { configurable: true, value: 100 });
          Object.defineProperty(ghana, 'clientHeight', { configurable: true, value: 20 });

          el.focus();
          await sendKeys({ press: 'g' });
          await sendKeys({ press: 'h' });
          await sendKeys({ press: 'a' });
          await sendKeys({ press: 'n' });
          await sendKeys({ press: 'a' });
          await el.updateComplete;

          expect(el.currentOption).to.equal(ghana);
          expect(scrollTo).to.have.been.calledWith({ top: 60, behavior: 'auto' });
        });
      });

      describe('form integration', () => {
        describe('when using constraint validation', () => {
          it('should be valid by default', async () => {
            const el = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const select = el.querySelector<WaSelect>('wa-select')!;
            expect(select.checkValidity()).to.be.true;
          });

          it('should be invalid when required and empty', async () => {
            const el = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select required>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const select = el.querySelector<WaSelect>('wa-select')!;
            expect(select.checkValidity()).to.be.false;
          });

          it('should focus on the displayInput when constraint validation occurs', async () => {
            const el = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select required>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const select = el.querySelector<WaSelect>('wa-select')!;
            el.requestSubmit();
            expect(select.shadowRoot!.activeElement).to.equal(select.displayInput);
          });

          // https://github.com/shoelace-style/webawesome/issues/2504
          it('should scroll into view when reportValidity() is called', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <div style="height: 3000px;"></div>
                <wa-select required>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                </wa-select>
              </form>
            `);
            const select = form.querySelector<WaSelect>('wa-select')!;

            try {
              window.scrollTo(0, 0);
              expect(select.reportValidity()).to.be.false;
              await waitUntil(() => window.scrollY > 0);
            } finally {
              window.scrollTo(0, 0);
            }
          });
        });

        describe('when submitting a form', () => {
          it('should serialize its name and value with FormData', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select name="a" value="option-1">
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const formData = new FormData(form);
            expect(formData.get('a')).to.equal('option-1');
          });

          it('should serialize its name and value in FormData when multiple options are selected', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select name="a" multiple>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2" selected>Option 2</wa-option>
                  <wa-option value="option-3" selected>Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const formData = new FormData(form);
            expect(formData.getAll('a')).to.include('option-2');
            expect(formData.getAll('a')).to.include('option-3');
          });

          it('should serialize its name and value in JSON', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select name="a" value="option-1">
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </form>
            `);
            const json = serialize(form);
            expect(json.a).to.equal('option-1');
          });

          it('should serialize its name and value in JSON when multiple options are selected', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select name="a" multiple>
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2" selected>Option 2</wa-option>
                  <wa-option value="option-3" selected>Option 3</wa-option>
                </wa-select>
              </form>
            `);

            const json = serialize(form);
            expect(JSON.stringify(json)).to.equal(JSON.stringify({ a: ['option-2', 'option-3'] }));
          });

          it('should be present in form data when using the form attribute and located outside of a <form>', async () => {
            const el = await fixture<HTMLFormElement>(html`
              <div>
                <form id="f">
                  <wa-button type="submit">Submit</wa-button>
                </form>
                <wa-select form="f" name="a" value="option-1">
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
              </div>
            `);
            const form = el.querySelector('form')!;
            const formData = new FormData(form);

            expect(formData.get('a')).to.equal('option-1');
          });
        });

        describe('when resetting a form', () => {
          it('should reset the element to its initial value', async () => {
            const form = await fixture<HTMLFormElement>(html`
              <form>
                <wa-select value="option-1">
                  <wa-option value="option-1">Option 1</wa-option>
                  <wa-option value="option-2">Option 2</wa-option>
                  <wa-option value="option-3">Option 3</wa-option>
                </wa-select>
                <wa-button type="reset">Reset</wa-button>
              </form>
            `);

            const resetButton = form.querySelector('wa-button')!;
            const select = form.querySelector('wa-select')!;

            select.value = 'option-3';
            await select.updateComplete;
            expect(select.value).to.equal('option-3');

            const resetSpy = sinon.spy();
            form.addEventListener('reset', () => {
              resetSpy();
            });
            // clickOnElement causes some weird behavior where the `reset` event never fires.
            resetButton.click();
            await select.updateComplete;

            expect(resetSpy).to.have.been.calledOnce;
            expect(select.value).to.equal('option-1');
          });
        });
      });

      describe('CSS parts and states', () => {
        it('should receive the correct validation attributes ("states") when valid', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select one" required value="option-1">
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const secondOption = el.querySelectorAll('wa-option')[1];

          expect(el.checkValidity()).to.be.true;
          expect(el.customStates.has('required')).to.be.true;
          expect(el.customStates.has('optional')).to.be.false;
          expect(el.customStates.has('invalid')).to.be.false;
          expect(el.customStates.has('valid')).to.be.true;
          expect(el.customStates.has('user-invalid')).to.be.false;
          expect(el.customStates.has('user-valid')).to.be.false;

          await el.show();
          await clickOnElement(secondOption);
          await el.updateComplete;
          el.blur();
          await el.updateComplete;

          expect(el.checkValidity()).to.be.true;
          expect(el.customStates.has('user-invalid')).to.be.false;
          expect(el.customStates.has('user-valid')).to.be.true;
        });

        it('should receive the correct validation attributes ("states") when invalid', async () => {
          const el = await fixture<WaSelect>(html`
            <wa-select label="Select one" required>
              <wa-option value="option-1">Option 1</wa-option>
              <wa-option value="option-2">Option 2</wa-option>
              <wa-option value="option-3">Option 3</wa-option>
            </wa-select>
          `);
          const secondOption = el.querySelectorAll('wa-option')[1];

          expect(el.customStates.has('required')).to.be.true;
          expect(el.customStates.has('optional')).to.be.false;
          expect(el.customStates.has('invalid')).to.be.true;
          expect(el.customStates.has('valid')).to.be.false;
          expect(el.customStates.has('user-invalid')).to.be.false;
          expect(el.customStates.has('user-valid')).to.be.false;

          await el.show();
          await clickOnElement(secondOption);
          el.value = '';
          await el.updateComplete;
          el.blur();
          await el.updateComplete;

          expect(el.customStates.has('user-invalid')).to.be.true;
          expect(el.customStates.has('user-valid')).to.be.false;
        });

        it('should receive validation attributes ("states") even when novalidate is used on the parent form', async () => {
          const el = await fixture<HTMLFormElement>(html`
            <form novalidate>
              <wa-select required>
                <wa-option value="option-1">Option 1</wa-option>
                <wa-option value="option-2">Option 2</wa-option>
                <wa-option value="option-3">Option 3</wa-option>
              </wa-select>
            </form>
          `);
          const select = el.querySelector<WaSelect>('wa-select')!;

          expect(select.customStates.has('required')).to.be.true;
          expect(select.customStates.has('optional')).to.be.false;
          expect(select.customStates.has('invalid')).to.be.true;
          expect(select.customStates.has('valid')).to.be.false;
          expect(select.customStates.has('user-invalid')).to.be.false;
          expect(select.customStates.has('user-valid')).to.be.false;
        });
      });

      describe('with lazily loaded options', () => {
        describe('with no existing options', () => {
          it('should wait to select the option when the option exists for single select', async () => {
            const form = await fixture<HTMLFormElement>(
              html`<form><wa-select name="select" value="option-1"></wa-select></form>`,
            );
            const el = form.querySelector<WaSelect>('wa-select')!;

            expect(el.defaultValue).to.equal('option-1');
            expect(el.value).to.equal(null);
            expect(new FormData(form).get('select')).equal(null);

            const option = document.createElement('wa-option');
            option.value = 'option-1';
            option.innerText = 'Option 1';
            el.append(option);

            await aTimeout(10);
            await el.updateComplete;
            expect(el.optionValues ? [...el.optionValues] : []).to.have.members(['option-1']);
            expect(el.value).to.equal('option-1');
            expect(new FormData(form).get('select')).equal('option-1');
          });

          it('should wait to select the option when the option exists for multiple select', async () => {
            const form = await fixture<HTMLFormElement>(
              html`<form><wa-select name="select" value="option-1" multiple></wa-select></form>`,
            );

            const el = form.querySelector<WaSelect>('wa-select')!;
            expect(Array.isArray(el.value)).to.equal(true);
            expect(el.value!.length).to.equal(0);
            expect(getComputedStyle(el.displayInput).opacity).to.not.equal('0');

            const option = document.createElement('wa-option');
            option.value = 'option-1';
            option.innerText = 'Option 1';
            el.append(option);

            await aTimeout(10);
            await el.updateComplete;
            expect(el.value!.length).to.equal(1);
            expect(el.value).to.have.members(['option-1']);
            expect(new FormData(form).getAll('select')).have.members(['option-1']);
            expect(getComputedStyle(el.displayInput).opacity).to.equal('0');
          });
        });

        describe('with existing options', () => {
          it('should not select the option if options already exist for single select', async () => {
            const form = await fixture<HTMLFormElement>(
              html` <form>
                <wa-select name="select" value="foo">
                  <wa-option value="bar">Bar</wa-option>
                  <wa-option value="baz">Baz</wa-option>
                </wa-select>
              </form>`,
            );

            const el = form.querySelector<WaSelect>('wa-select')!;
            expect(el.value).to.equal(null);
            expect(new FormData(form).get('select')).to.equal(null);

            const option = document.createElement('wa-option');
            option.value = 'foo';
            option.innerText = 'Foo';
            el.append(option);

            await aTimeout(10);
            await el.updateComplete;
            expect(el.value).to.equal('foo');
            expect(new FormData(form).get('select')).to.equal('foo');
          });

          it('should not select the option if options already exist for multiple select', async () => {
            const form = await fixture<HTMLFormElement>(
              html` <form>
                <wa-select name="select" multiple>
                  <wa-option value="bar">Bar</wa-option>
                  <wa-option value="baz">Baz</wa-option>
                  <wa-option value="foo" selected>Foo</wa-option>
                </wa-select>
              </form>`,
            );

            const el = form.querySelector<WaSelect>('wa-select')!;
            expect(el.value).to.be.an('array');
            expect(el.value!.length).to.equal(1);
            expect(el.value).to.have.members(['foo']);
            expect(new FormData(form).getAll('select')).to.have.members(['foo']);
          });

          it('should only select the existing options if options already exist for multiple select', async () => {
            const form = await fixture<HTMLFormElement>(
              html` <form>
                <wa-select name="select" multiple>
                  <wa-option value="bar" selected>Bar</wa-option>
                  <wa-option value="baz" selected>Baz</wa-option>
                </wa-select>
              </form>`,
            );

            const el = form.querySelector<WaSelect>('wa-select')!;
            expect(el.optionValues ? [...el.optionValues] : []).to.have.members(['bar', 'baz']);
            expect(el.optionValues?.size).to.equal(2);
            expect(el.value).to.have.members(['bar', 'baz']);
            expect(el.value!.length).to.equal(2);
            expect(new FormData(form).getAll('select')).to.have.members(['bar', 'baz']);

            const option = document.createElement('wa-option');
            option.value = 'foo';
            option.innerText = 'Foo';
            option.selected = true;
            el.append(option);

            await aTimeout(10);
            await el.updateComplete;
            expect(el.value).to.have.members(['bar', 'baz', 'foo']);
            expect(new FormData(form).getAll('select')).to.have.members(['bar', 'baz', 'foo']);
          });
        });

        describe('with setting the value via JS', () => {
          it('should preserve value even if not returned', async () => {
            const form = await fixture<HTMLFormElement>(
              html` <form>
                <wa-select name="select">
                  <wa-option value="bar">Bar</wa-option>
                  <wa-option value="baz">Baz</wa-option>
                </wa-select>
              </form>`,
            );

            const el = form.querySelector<WaSelect>('wa-select')!;
            expect(el.value).to.equal(null);

            el.defaultValue = 'foo';
            await aTimeout(10);
            await el.updateComplete;
            expect(el.value).to.equal(null);

            const option = document.createElement('wa-option');
            option.value = 'foo';
            option.innerText = 'Foo';
            el.append(option);

            await aTimeout(10);
            await el.updateComplete;
            expect(el.value).to.equal('foo');
          });
        });
      });

      // Regression: https://github.com/shoelace-style/webawesome/issues/1131
      // new test, failing only in CI
      it.skip('should work properly with empty values on select', async () => {
        const el = await fixture<WaSelect>(html`
          <wa-select label="Select one">
            <wa-option value="">Blank Option</wa-option>
            <wa-option value="option-2">Option 2</wa-option>
            <wa-option value="option-3">Option 3</wa-option>
          </wa-select>
        `);

        await resetMouse();

        await el.show();
        const options = el.querySelectorAll('wa-option');
        await aTimeout(100);
        await clickOnElement(options[0]);
        await resetMouse();
        await el.updateComplete;
        expect(el.value).to.equal('');

        await aTimeout(100);
        await clickOnElement(options[1]);
        await resetMouse();
        await el.updateComplete;
        await aTimeout(100);
        expect(el.value).to.equal('option-2');

        await clickOnElement(options[0]);
        await resetMouse();
        await el.updateComplete;
        await aTimeout(100);
        expect(el.value).to.equal('');
        await resetMouse();
      });
    });
  }

  describe('dismissible stack', () => {
    it('should only close the tooltip when pressing Escape with a select open underneath', async () => {
      const fixture = fixtures[0];
      const el = await fixture<HTMLDivElement>(html`
        <div>
          <wa-select id="test-select">
            <wa-option value="1">Option 1</wa-option>
            <wa-option value="2">Option 2</wa-option>
          </wa-select>
          <wa-tooltip id="test-tooltip" for="test-select" trigger="click">Tooltip content</wa-tooltip>
        </div>
      `);

      const select = el.querySelector<WaSelect>('#test-select')!;
      const tooltip = el.querySelector<WaTooltip>('#test-tooltip')!;

      // Open the select by focusing and pressing space
      select.focus();
      await sendKeys({ press: ' ' });
      await waitUntil(() => select.open);
      await aTimeout(200);

      // Open the tooltip programmatically so focus stays on the select
      tooltip.open = true;
      await waitUntil(() => tooltip.open);
      await aTimeout(200);

      await sendKeys({ press: 'Escape' });

      await waitUntil(() => tooltip.open === false);
      expect(tooltip.open).to.be.false;
      expect(select.open).to.be.true;
    });
  });

  describe('value set via property before options exist', () => {
    it('should display the selected value for single select when value property is set before options are added', async () => {
      const fixture = fixtures[0];
      const el = await fixture<WaSelect>(html`<wa-select label="Test"></wa-select>`);

      // Set value via property before options exist
      el.value = 'option-2';

      // Now add options after the value has been set
      const option1 = document.createElement('wa-option');
      option1.value = 'option-1';
      option1.textContent = 'Option 1';
      const option2 = document.createElement('wa-option');
      option2.value = 'option-2';
      option2.textContent = 'Option 2';
      const option3 = document.createElement('wa-option');
      option3.value = 'option-3';
      option3.textContent = 'Option 3';
      el.append(option1, option2, option3);

      await aTimeout(10);
      await el.updateComplete;

      expect(el.value).to.equal('option-2');
      expect(el.displayInput.value).to.equal('Option 2');
    });

    it('should display the selected values for multiple select when value property is set before options are added', async () => {
      const fixture = fixtures[0];
      const el = await fixture<WaSelect>(html`<wa-select label="Test" multiple></wa-select>`);

      // Set value via property as an array before options exist
      el.value = ['option-1', 'option-2'];

      // Now add options after the value has been set
      const option1 = document.createElement('wa-option');
      option1.value = 'option-1';
      option1.textContent = 'Option 1';
      const option2 = document.createElement('wa-option');
      option2.value = 'option-2';
      option2.textContent = 'Option 2';
      const option3 = document.createElement('wa-option');
      option3.value = 'option-3';
      option3.textContent = 'Option 3';
      el.append(option1, option2, option3);

      await aTimeout(10);
      await el.updateComplete;

      expect(el.value).to.be.an('array');
      expect(el.value).to.have.members(['option-1', 'option-2']);
      expect(el.selectedOptions.length).to.equal(2);
    });

    it('should display the selected value when value attribute is set with options present', async () => {
      const fixture = fixtures[0];
      const el = await fixture<WaSelect>(html`
        <wa-select value="option-2">
          <wa-option value="option-1">Option 1</wa-option>
          <wa-option value="option-2">Option 2</wa-option>
          <wa-option value="option-3">Option 3</wa-option>
        </wa-select>
      `);

      await el.updateComplete;

      expect(el.value).to.equal('option-2');
      expect(el.displayInput.value).to.equal('Option 2');
    });
  });

  describe('trailing affordance alignment', () => {
    // <wa-select> and <wa-input> are the canonical trailing axis the other form controls line
    // up against (date/time/combobox guards compare against <wa-select>). This anchors the two
    // references together so the axis itself can't silently drift.
    function iconCenterFromRight(host: HTMLElement, partSelector: string): number {
      const part = host.shadowRoot!.querySelector(partSelector);
      let icon: Element | null | undefined = part?.querySelector('wa-icon');
      if (!icon && part instanceof HTMLSlotElement) icon = part.assignedElements()[0];
      const target = icon ?? part!;
      const iconRect = target.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      return hostRect.right - (iconRect.left + iconRect.right) / 2;
    }

    it('shares the trailing axis with <wa-input>', async () => {
      const fixture = fixtures[0];
      const container = await fixture(html`
        <div>
          <wa-select with-clear value="a"><wa-option value="a">A</wa-option></wa-select>
          <wa-input with-clear value="text"><wa-icon slot="end" name="circle-info"></wa-icon></wa-input>
        </div>
      `);
      const select = container.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>('wa-select')!;
      const input = container.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>('wa-input')!;
      await Promise.all([customElements.whenDefined('wa-select'), customElements.whenDefined('wa-input')]);
      await select.updateComplete;
      await input.updateComplete;
      await aTimeout(50);

      // input's trailing-most icon is the end-slot decoration; select's is the chevron.
      const trailingDelta = Math.abs(
        iconCenterFromRight(input, '[part~="end"]') - iconCenterFromRight(select, '[part~="expand-icon"]'),
      );
      const clearDelta = Math.abs(
        iconCenterFromRight(input, '[part~="clear-button"]') - iconCenterFromRight(select, '[part~="clear-button"]'),
      );

      // The clear buttons share a right edge, but <wa-input>'s is a square focus-ring target
      // (aspect-ratio: 1 against its 1.5em height), so it pads the icon by 2px on each side and
      // its center sits 2px inboard of the select's. That offset is intentional; anything beyond
      // it means the shared trailing edge itself has drifted.
      expect(trailingDelta, 'input end-slot icon is off the select trailing axis').to.be.lessThan(2);
      expect(clearDelta, 'input clear button is off the select clear axis').to.be.at.most(2);
    });
  });
});
