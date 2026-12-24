import type { Validator } from '../webawesome-form-associated-element.js';

/**
 * Flags a partially filled fixed-length value as `tooShort`. The native `minlength` constraint only applies to text the
 * user typed, so it misses a value that was pasted, shortened by a custom key handler, or set by code.
 */
export const PartialValueValidator = (): Validator => {
  // Browsers have no `tooShort` message for a value set by code, so borrow their localized "fill out this field" one
  const message =
    typeof document === 'undefined'
      ? ''
      : Object.assign(document.createElement('input'), { required: true }).validationMessage;

  return {
    checkValidity(element) {
      const { value, effectiveLength } = element as unknown as { value: string; effectiveLength: number };
      const isPartial = value.length > 0 && value.length < effectiveLength;

      return {
        message: isPartial ? message : '',
        isValid: !isPartial,
        invalidKeys: isPartial ? ['tooShort'] : [],
      };
    },
  };
};
