/**
 * DOM & UI Helpers
 */

/**
 * Display an alert message inside a container
 * @param {HTMLElement} alertElement - Target alert container
 * @param {string} message - Text message
 * @param {'error' | 'success'} type - Alert type
 */
export function showAlert(alertElement, message, type = 'error') {
  if (!alertElement) return;

  alertElement.className = `alert alert-${type}`;
  const messageEl = alertElement.querySelector('.alert-message');
  if (messageEl) {
    messageEl.textContent = message;
  } else {
    alertElement.textContent = message;
  }
  alertElement.classList.remove('alert-hidden');
  alertElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/**
 * Hide an alert message
 * @param {HTMLElement} alertElement
 */
export function hideAlert(alertElement) {
  if (!alertElement) return;
  alertElement.classList.add('alert-hidden');
}

/**
 * Set a button into a loading state with spinner
 * @param {HTMLButtonElement} button
 * @param {string} loadingText
 */
export function setButtonLoading(button, loadingText = 'Please wait...') {
  if (!button) return;
  button.disabled = true;
  button.dataset.originalText = button.innerHTML;
  button.innerHTML = `
    <span class="btn-spinner" aria-hidden="true"></span>
    <span>${loadingText}</span>
  `;
}

/**
 * Reset a button back from loading state
 * @param {HTMLButtonElement} button
 */
export function resetButtonLoading(button) {
  if (!button) return;
  button.disabled = false;
  if (button.dataset.originalText) {
    button.innerHTML = button.dataset.originalText;
  }
}
