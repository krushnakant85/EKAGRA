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
 * Clear invalid indicators on form fields
 * @param {HTMLFormElement} form
 */
export function resetFormValidation(form) {
  const invalidInputs = form.querySelectorAll('.is-invalid');
  invalidInputs.forEach(input => input.classList.remove('is-invalid'));
}

/**
 * Mark an input element as invalid with optional error text
 * @param {HTMLInputElement} input
 * @param {string} message
 */
export function setInputInvalid(input, message) {
  input.classList.add('is-invalid');
  const errorEl = input.parentElement.querySelector('.form-feedback-error');
  if (errorEl && message) {
    errorEl.textContent = message;
    errorEl.style.display = 'block';
  }
}
