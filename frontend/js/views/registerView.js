import { authService } from '../services/authService.js';
import { isValidEmail, isValidPassword } from '../utils/validation.js';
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
  const passwordInput = document.getElementById('password');
  const universityInput = document.getElementById('university');
  const majorInput = document.getElementById('major');
  const semesterInput = document.getElementById('semester');
  const submitButton = document.getElementById('registerBtn');
  const alertContainer = document.getElementById('alertBox');
  const togglePasswordBtn = document.getElementById('togglePassword');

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

  // Handle Registration Submit
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert(alertContainer);

    const fullName = fullNameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const university = universityInput.value.trim() || null;
    const major = majorInput.value.trim() || null;
    const semesterVal = semesterInput.value.trim();
    const currentSemester = semesterVal ? parseInt(semesterVal, 10) : null;

    // Client-side validations
    if (!fullName) {
      showAlert(alertContainer, 'Please enter your full name.', 'error');
      fullNameInput.focus();
      return;
    }

    if (!email) {
      showAlert(alertContainer, 'Please enter your email address.', 'error');
      emailInput.focus();
      return;
    }

    if (!isValidEmail(email)) {
      showAlert(alertContainer, 'Please enter a valid email address (e.g. student@university.edu).', 'error');
      emailInput.focus();
      return;
    }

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

    if (currentSemester !== null && (isNaN(currentSemester) || currentSemester < 1 || currentSemester > 12)) {
      showAlert(alertContainer, 'Semester must be a valid number between 1 and 12.', 'error');
      semesterInput.focus();
      return;
    }

    setButtonLoading(submitButton, 'Creating account...');

    try {
      await authService.register({
        full_name: fullName,
        email,
        password,
        university,
        major,
        current_semester: currentSemester
      });

      showAlert(alertContainer, 'Account created successfully! Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 500);
    } catch (error) {
      resetButtonLoading(submitButton);
      const message = error.message || 'Registration failed. Please check your information.';
      showAlert(alertContainer, message, 'error');
    }
  });
});
