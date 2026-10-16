import { authService } from '../services/authService.js';
import { isValidPassword } from '../utils/validation.js';
import { showAlert, hideAlert, setButtonLoading, resetButtonLoading } from '../utils/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  // If already authenticated, redirect to dashboard
  if (authService.isAuthenticated()) {
    window.location.href = 'index.html';
    return;
  }

  const setPasswordForm = document.getElementById('setPasswordForm');
  const passwordInput = document.getElementById('password');
  const confirmPasswordInput = document.getElementById('confirmPassword');
  const submitButton = document.getElementById('setPasswordBtn');
  const alertContainer = document.getElementById('alertBox');
  const togglePasswordBtn = document.getElementById('togglePassword');
  const toggleConfirmPasswordBtn = document.getElementById('toggleConfirmPassword');
  const userEmailDisplay = document.getElementById('userEmailDisplay');
  const emailBadgeCard = document.getElementById('emailBadgeCard');

  // Retrieve setup authorization token and email from sessionStorage or query param
  const urlParams = new URLSearchParams(window.location.search);
  const emailFromUrl = (urlParams.get('email') || '').trim();
  const storedEmail = sessionStorage.getItem('ekagra_setup_email') || emailFromUrl;
  const setupToken = sessionStorage.getItem('ekagra_setup_token');

  if (storedEmail) {
    if (userEmailDisplay) userEmailDisplay.textContent = storedEmail;
  } else if (emailBadgeCard) {
    emailBadgeCard.style.display = 'none';
  }

  // Prevent users from skipping OTP verification by visiting URL directly
  if (!setupToken) {
    showAlert(
      alertContainer,
      'Email verification is required before setting a password. Please start registration first.',
      'error'
    );
    if (passwordInput) passwordInput.disabled = true;
    if (confirmPasswordInput) confirmPasswordInput.disabled = true;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Verification Required';
    }
    setTimeout(() => {
      window.location.href = 'register.html';
    }, 2500);
    return;
  }

  // Password visibility toggle helpers
  function setupPasswordToggle(btn, input) {
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
      input.setAttribute('type', type);
      btn.setAttribute('aria-label', type === 'password' ? 'Show password' : 'Hide password');
      btn.innerHTML = type === 'password'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    });
  }

  setupPasswordToggle(togglePasswordBtn, passwordInput);
  setupPasswordToggle(toggleConfirmPasswordBtn, confirmPasswordInput);

  // Form submission handler
  setPasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert(alertContainer);

    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!password) {
      showAlert(alertContainer, 'Please enter a password.', 'error');
      passwordInput.focus();
      return;
    }

    if (!isValidPassword(password)) {
      showAlert(alertContainer, 'Password must be at least 6 characters long.', 'error');
      passwordInput.focus();
      return;
    }

    if (password !== confirmPassword) {
      showAlert(alertContainer, 'Passwords do not match. Please verify both fields.', 'error');
      confirmPasswordInput.focus();
      return;
    }

    setButtonLoading(submitButton, 'Completing registration...');

    try {
      const response = await authService.completeRegistration(setupToken, password);

      // Clean up session storage tokens
      sessionStorage.removeItem('ekagra_setup_token');
      sessionStorage.removeItem('ekagra_setup_email');

      showAlert(
        alertContainer,
        response.message || 'Account created successfully! Redirecting to sign in...',
        'success'
      );

      // Disable inputs on success
      passwordInput.disabled = true;
      confirmPasswordInput.disabled = true;
      resetButtonLoading(submitButton);
      submitButton.disabled = true;

      const targetEmail = storedEmail || '';
      setTimeout(() => {
        window.location.href = `login.html?registered=true&email=${encodeURIComponent(targetEmail)}`;
      }, 1200);
    } catch (error) {
      resetButtonLoading(submitButton);
      const message = error.message || 'Failed to complete registration. Please try again.';
      showAlert(alertContainer, message, 'error');

      // If token expired, clear it and redirect to registration
      if (message.toLowerCase().includes('expired') || message.toLowerCase().includes('authorization')) {
        sessionStorage.removeItem('ekagra_setup_token');
        setTimeout(() => {
          window.location.href = 'register.html';
        }, 2000);
      }
    }
  });
});
