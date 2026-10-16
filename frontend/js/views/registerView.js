import { authService } from '../services/authService.js';
import { isValidEmail, setInputInvalid, clearInputValidation, resetFormValidation } from '../utils/validation.js?v=3';
import { showAlert, hideAlert, setButtonLoading, resetButtonLoading } from '../utils/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  // If already authenticated, redirect to authenticated landing
  if (authService.isAuthenticated()) {
    window.location.href = 'index.html';
    return;
  }

  const registerForm = document.getElementById('registerForm');
  const fullNameInput = document.getElementById('fullName');
  const emailInput = document.getElementById('email');
  const submitButton = document.getElementById('registerBtn');
  const alertContainer = document.getElementById('alertBox');

  // Clear stale validation errors when the user corrects fields
  if (fullNameInput) {
    fullNameInput.addEventListener('input', () => {
      clearInputValidation(fullNameInput);
      hideAlert(alertContainer);
    });
  }

  if (emailInput) {
    emailInput.addEventListener('input', () => {
      clearInputValidation(emailInput);
      hideAlert(alertContainer);
    });
  }

  // Handle Registration Submit (Step 1: Collect name and email only)
  let isSubmitting = false;

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    hideAlert(alertContainer);
    resetFormValidation(registerForm);

    const fullName = fullNameInput ? fullNameInput.value.trim() : '';
    const email = emailInput ? emailInput.value.trim() : '';

    let hasError = false;

    // Validate Full Name (server-side rule: length >= 2)
    if (!fullName) {
      setInputInvalid(fullNameInput, 'Please enter your full name.');
      hasError = true;
    } else if (fullName.length < 2) {
      setInputInvalid(fullNameInput, 'Please provide a valid full name (at least 2 characters).');
      hasError = true;
    }

    // Validate Email Address
    if (!email) {
      setInputInvalid(emailInput, 'Please enter your email address.');
      hasError = true;
    } else if (!isValidEmail(email)) {
      setInputInvalid(emailInput, 'Please enter a valid email address (e.g. student@university.edu).');
      hasError = true;
    }

    if (hasError) {
      if (!fullName || fullName.length < 2) {
        fullNameInput.focus();
      } else {
        emailInput.focus();
      }
      return;
    }

    // Prevent duplicate submissions
    isSubmitting = true;
    setButtonLoading(submitButton, 'Sending code...');

    try {
      await authService.register({
        full_name: fullName,
        email
      });

      showAlert(
        alertContainer,
        'Verification code sent! Redirecting to email verification...',
        'success'
      );
      registerForm.reset();
      resetButtonLoading(submitButton);

      setTimeout(() => {
        window.location.href = `verify-otp.html?email=${encodeURIComponent(email)}`;
      }, 1000);
    } catch (error) {
      isSubmitting = false;
      resetButtonLoading(submitButton);
      const message = error.message || 'Registration failed. Please check your information.';
      showAlert(alertContainer, message, 'error');
    }
  });
});
