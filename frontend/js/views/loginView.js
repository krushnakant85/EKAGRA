import { authService } from '../services/authService.js';
import { isValidEmail } from '../utils/validation.js';
import { showAlert, hideAlert, setButtonLoading, resetButtonLoading } from '../utils/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  // If already authenticated, redirect to authenticated landing
  if (authService.isAuthenticated()) {
    window.location.href = 'index.html';
    return;
  }

  const loginForm = document.getElementById('loginForm');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const submitButton = document.getElementById('loginBtn');
  const alertContainer = document.getElementById('alertBox');
  const togglePasswordBtn = document.getElementById('togglePassword');

  // Check query parameters for verification or registration success
  const urlParams = new URLSearchParams(window.location.search);
  const isVerified = urlParams.get('verified') === 'true';
  const isRegistered = urlParams.get('registered') === 'true';
  const queryEmail = urlParams.get('email');

  if (queryEmail && emailInput) {
    emailInput.value = queryEmail;
  }

  if (isRegistered) {
    showAlert(alertContainer, 'Account created successfully! Please sign in with your new password.', 'success');
  } else if (isVerified) {
    showAlert(alertContainer, 'Your email has been successfully verified! You can now sign in.', 'success');
  }


  // Password visibility toggle
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
      passwordInput.setAttribute('type', type);
      togglePasswordBtn.setAttribute('aria-label', type === 'password' ? 'Show password' : 'Hide password');
      togglePasswordBtn.innerHTML = type === 'password'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    });
  }

  // Handle Login Submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert(alertContainer);

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    // Client-side validations
    if (!email || !password) {
      showAlert(alertContainer, 'Please enter both your email and password.', 'error');
      return;
    }

    if (!isValidEmail(email)) {
      showAlert(alertContainer, 'Please enter a valid email address.', 'error');
      emailInput.focus();
      return;
    }

    setButtonLoading(submitButton, 'Signing in...');

    try {
      await authService.login({ email, password });
      showAlert(alertContainer, 'Login successful! Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 500);
    } catch (error) {
      resetButtonLoading(submitButton);
      const message = error.message || 'Login failed. Please check your credentials.';
      showAlert(alertContainer, message, 'error');
    }
  });

  // Handle Demo Login Button Click
  const demoLoginBtn = document.getElementById('demoLoginBtn');
  if (demoLoginBtn) {
    demoLoginBtn.addEventListener('click', async () => {
      hideAlert(alertContainer);
      setButtonLoading(demoLoginBtn, 'Preparing demo...');

      try {
        await authService.loginDemo();
        showAlert(alertContainer, 'Welcome to the EKAGRA Demo! Redirecting to dashboard...', 'success');
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 500);
      } catch (error) {
        resetButtonLoading(demoLoginBtn);
        const message = error.message || 'Unable to start demo. Please try again.';
        showAlert(alertContainer, message, 'error');
      }
    });
  }
});
