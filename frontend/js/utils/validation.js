/**
 * Client-side Form Validation Helpers
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validate email format
 * @param {string} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  return EMAIL_REGEX.test(String(email).trim().toLowerCase());
}

/**
 * Validate password strength (minimum 6 characters)
 * @param {string} password
 * @returns {boolean}
 */
export function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 6;
}

/**
 * Clear invalid indicators on a specific form input
 * @param {HTMLInputElement} input
 */
export function clearInputValidation(input) {
  if (!input) return;
  input.classList.remove('is-invalid');
  const parent = input.closest('.form-group') || input.parentElement;
  if (parent) {
    parent.classList.remove('has-error');
    const errorEl = parent.querySelector('.form-feedback-error');
    if (errorEl) {
      errorEl.style.display = '';
    }
  }
}

/**
 * Clear invalid indicators on form fields
 * @param {HTMLFormElement} form
 */
export function resetFormValidation(form) {
  if (!form) return;
  const invalidInputs = form.querySelectorAll('.is-invalid');
  invalidInputs.forEach(input => clearInputValidation(input));
  const errorEls = form.querySelectorAll('.form-feedback-error');
  errorEls.forEach(el => {
    el.style.display = '';
  });
  const errorGroups = form.querySelectorAll('.has-error');
  errorGroups.forEach(g => g.classList.remove('has-error'));
}

/**
 * Mark an input element as invalid with optional error text
 * @param {HTMLInputElement} input
 * @param {string} [message]
 */
export function setInputInvalid(input, message) {
  if (!input) return;
  input.classList.add('is-invalid');
  const parent = input.closest('.form-group') || input.parentElement;
  if (parent) {
    parent.classList.add('has-error');
    const errorEl = parent.querySelector('.form-feedback-error');
    if (errorEl) {
      if (message) errorEl.textContent = message;
      errorEl.style.display = 'block';
    }
  }
}
