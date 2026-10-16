import { authService } from '../services/authService.js';
import { isValidEmail } from '../utils/validation.js';
import { showAlert, hideAlert, setButtonLoading, resetButtonLoading } from '../utils/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  // If already authenticated, redirect to dashboard
  if (authService.isAuthenticated()) {
    window.location.href = 'index.html';
    return;
  }

  const alertBox = document.getElementById('alertBox');
  const maskedEmailDisplay = document.getElementById('maskedEmailDisplay');
  const manualEmailGroup = document.getElementById('manualEmailGroup');
  const manualEmailInput = document.getElementById('manualEmailInput');
  const otpForm = document.getElementById('otpForm');
  const verifyOtpBtn = document.getElementById('verifyOtpBtn');
  const resendOtpBtn = document.getElementById('resendOtpBtn');
  const expiryTimerEl = document.getElementById('expiryTimer');
  const timerBadgeEl = document.getElementById('timerBadge');

  const otpInputs = [
    document.getElementById('otp0'),
    document.getElementById('otp1'),
    document.getElementById('otp2'),
    document.getElementById('otp3'),
    document.getElementById('otp4'),
    document.getElementById('otp5')
  ];

  // Extract email from query parameter
  const urlParams = new URLSearchParams(window.location.search);
  let userEmail = (urlParams.get('email') || '').trim();

  /**
   * Masks email address for privacy (e.g., j***e@example.com)
   * @param {string} email
   * @returns {string}
   */
  function maskEmail(email) {
    if (!email || !email.includes('@')) {
      return 'your email';
    }
    const [local, domain] = email.split('@');
    if (local.length <= 2) {
      return `${local[0]}***@${domain}`;
    }
    const maskedLocal = local[0] + '*'.repeat(Math.max(3, local.length - 2)) + local[local.length - 1];
    return `${maskedLocal}@${domain}`;
  }

  // Display masked email or show manual input
  if (userEmail && isValidEmail(userEmail)) {
    maskedEmailDisplay.textContent = maskEmail(userEmail);
    if (manualEmailGroup) manualEmailGroup.style.display = 'none';
  } else {
    maskedEmailDisplay.textContent = 'your registered email';
    if (manualEmailGroup) {
      manualEmailGroup.style.display = 'block';
      if (manualEmailInput) manualEmailInput.focus();
    }
  }

  // -------------------------------------------------------------
  // 10-Minute Expiry Countdown Timer
  // -------------------------------------------------------------
  const TOTAL_EXPIRY_SECONDS = 10 * 60; // 10 minutes
  let expirySecondsLeft = TOTAL_EXPIRY_SECONDS;
  let expiryInterval = null;

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function startExpiryTimer() {
    if (expiryInterval) clearInterval(expiryInterval);
    expirySecondsLeft = TOTAL_EXPIRY_SECONDS;
    if (timerBadgeEl) timerBadgeEl.classList.remove('expired');
    if (expiryTimerEl) expiryTimerEl.textContent = formatTime(expirySecondsLeft);

    expiryInterval = setInterval(() => {
      expirySecondsLeft -= 1;
      if (expirySecondsLeft <= 0) {
        clearInterval(expiryInterval);
        expirySecondsLeft = 0;
        if (expiryTimerEl) expiryTimerEl.textContent = 'Expired';
        if (timerBadgeEl) timerBadgeEl.classList.add('expired');
        showAlert(alertBox, 'Your 6-digit verification code has expired. Please request a new code.', 'error');
      } else {
        if (expiryTimerEl) expiryTimerEl.textContent = formatTime(expirySecondsLeft);
      }
    }, 1000);
  }

  startExpiryTimer();

  // -------------------------------------------------------------
  // 60-Second Resend Cooldown Timer
  // -------------------------------------------------------------
  let resendCooldownSeconds = 0;
  let resendInterval = null;

  function startResendCooldown(seconds = 60) {
    resendCooldownSeconds = seconds;
    if (resendOtpBtn) {
      resendOtpBtn.disabled = true;
      resendOtpBtn.textContent = `Resend in ${resendCooldownSeconds}s`;
    }

    if (resendInterval) clearInterval(resendInterval);
    resendInterval = setInterval(() => {
      resendCooldownSeconds -= 1;
      if (resendCooldownSeconds <= 0) {
        clearInterval(resendInterval);
        if (resendOtpBtn) {
          resendOtpBtn.disabled = false;
          resendOtpBtn.textContent = 'Resend OTP';
        }
      } else {
        if (resendOtpBtn) {
          resendOtpBtn.textContent = `Resend in ${resendCooldownSeconds}s`;
        }
      }
    }, 1000);
  }

  // Start initial 60-second cooldown on load (an OTP was just generated and sent)
  startResendCooldown(60);

  // -------------------------------------------------------------
  // 6-Digit OTP Input & Paste Handling
  // -------------------------------------------------------------
  otpInputs.forEach((input, index) => {
    if (!input) return;

    // Auto-focus first input on load
    if (index === 0 && (!manualEmailInput || manualEmailGroup.style.display === 'none')) {
      setTimeout(() => input.focus(), 150);
    }

    // Input event: single digit entry
    input.addEventListener('input', (e) => {
      const val = input.value.replace(/\D/g, '');
      if (val.length > 0) {
        input.value = val.slice(-1);
        input.classList.add('has-value');
        // Auto advance to next box
        if (index < 5) {
          otpInputs[index + 1].focus();
        }
      } else {
        input.value = '';
        input.classList.remove('has-value');
      }
    });

    // Keydown event: Backspace & Arrow keys navigation
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!input.value && index > 0) {
          e.preventDefault();
          otpInputs[index - 1].value = '';
          otpInputs[index - 1].classList.remove('has-value');
          otpInputs[index - 1].focus();
        } else {
          input.value = '';
          input.classList.remove('has-value');
        }
      } else if (e.key === 'ArrowLeft' && index > 0) {
        e.preventDefault();
        otpInputs[index - 1].focus();
      } else if (e.key === 'ArrowRight' && index < 5) {
        e.preventDefault();
        otpInputs[index + 1].focus();
      }
    });

    // Paste event: distribute 6 digits cleanly across all inputs
    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const clipboardText = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      const digits = clipboardText.replace(/\D/g, '').slice(0, 6);

      if (digits.length > 0) {
        digits.split('').forEach((digit, i) => {
          if (otpInputs[i]) {
            otpInputs[i].value = digit;
            otpInputs[i].classList.add('has-value');
          }
        });

        // Focus the input immediately after the pasted length or the verify button
        if (digits.length === 6) {
          otpInputs[5].focus();
          verifyOtpBtn.focus();
        } else if (otpInputs[digits.length]) {
          otpInputs[digits.length].focus();
        }
      }
    });
  });

  // -------------------------------------------------------------
  // Resend OTP Action
  // -------------------------------------------------------------
  let isResendingOtp = false;

  if (resendOtpBtn) {
    resendOtpBtn.addEventListener('click', async () => {
      if (isResendingOtp || resendCooldownSeconds > 0) return;
      hideAlert(alertBox);

      let targetEmail = userEmail;
      if (!targetEmail && manualEmailInput) {
        targetEmail = manualEmailInput.value.trim();
      }

      if (!targetEmail || !isValidEmail(targetEmail)) {
        showAlert(alertBox, 'Please enter a valid email address to receive a verification code.', 'error');
        if (manualEmailInput) manualEmailInput.focus();
        return;
      }

      try {
        isResendingOtp = true;
        resendOtpBtn.disabled = true;
        const result = await authService.resendOtp(targetEmail);
        showAlert(alertBox, result.message || 'A new verification code has been sent to your email.', 'success');

        // Clear existing inputs
        otpInputs.forEach((inp) => {
          if (inp) {
            inp.value = '';
            inp.classList.remove('has-value');
          }
        });
        if (otpInputs[0]) otpInputs[0].focus();

        // Reset expiry timer & start cooldown
        startExpiryTimer();
        startResendCooldown(60);
      } catch (error) {
        const message = error.message || 'Failed to resend code. Please try again.';
        showAlert(alertBox, message, 'error');

        // If server indicated cooldown wait time, maintain cooldown instead of re-enabling
        const match = message.match(/wait (\d+) seconds/i);
        if (match) {
          const waitSecs = parseInt(match[1], 10);
          startResendCooldown(waitSecs > 0 ? waitSecs : 60);
        } else if (error.status === 429 || message.toLowerCase().includes('wait') || message.toLowerCase().includes('too many') || message.toLowerCase().includes('in progress')) {
          startResendCooldown(60);
        } else {
          resendOtpBtn.disabled = false;
        }
      } finally {
        isResendingOtp = false;
      }
    });
  }

  // -------------------------------------------------------------
  // Verify OTP Form Submission
  // -------------------------------------------------------------
  let isVerifyingOtp = false;

  otpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isVerifyingOtp) return;
    hideAlert(alertBox);

    let targetEmail = userEmail;
    if (!targetEmail && manualEmailInput) {
      targetEmail = manualEmailInput.value.trim();
    }

    if (!targetEmail || !isValidEmail(targetEmail)) {
      showAlert(alertBox, 'Please enter a valid email address.', 'error');
      if (manualEmailInput) {
        manualEmailGroup.style.display = 'block';
        manualEmailInput.focus();
      }
      return;
    }

    const otpCode = otpInputs.map((inp) => inp.value).join('');

    if (otpCode.length !== 6 || !/^\d{6}$/.test(otpCode)) {
      showAlert(alertBox, 'Please enter the complete 6-digit verification code.', 'error');
      // Focus first empty input
      const firstEmpty = otpInputs.find((inp) => !inp.value);
      if (firstEmpty) firstEmpty.focus();
      return;
    }

    setButtonLoading(verifyOtpBtn, 'Verifying code...');
    isVerifyingOtp = true;

    try {
      const response = await authService.verifyOtp(targetEmail, otpCode);

      // Disable inputs on success
      otpInputs.forEach((inp) => {
        if (inp) inp.disabled = true;
      });
      if (resendOtpBtn) resendOtpBtn.disabled = true;

      // Stop timers
      if (expiryInterval) clearInterval(expiryInterval);
      if (resendInterval) clearInterval(resendInterval);

      if (response && response.setupToken) {
        sessionStorage.setItem('ekagra_setup_token', response.setupToken);
        sessionStorage.setItem('ekagra_setup_email', targetEmail);
        showAlert(
          alertBox,
          'Email verified! Redirecting to password setup...',
          'success'
        );
        setTimeout(() => {
          window.location.href = `set-password.html?email=${encodeURIComponent(targetEmail)}`;
        }, 800);
      } else {
        showAlert(
          alertBox,
          response.message || 'Email verified successfully! Redirecting to sign in...',
          'success'
        );
        setTimeout(() => {
          window.location.href = `login.html?verified=true&email=${encodeURIComponent(targetEmail)}`;
        }, 1500);
      }
    } catch (error) {
      isVerifyingOtp = false;
      resetButtonLoading(verifyOtpBtn);
      const message = error.message || 'Verification failed. Please try again.';
      showAlert(alertBox, message, 'error');

      // If invalid code or attempts remaining, highlight first input
      if (message.includes('Invalid verification code')) {
        otpInputs.forEach((inp) => {
          if (inp) {
            inp.value = '';
            inp.classList.remove('has-value');
          }
        });
        if (otpInputs[0]) otpInputs[0].focus();
      }
    }
  });
});
