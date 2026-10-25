import { API_BASE_URL } from './config.js';

/**
 * =============================================================================
 * EKAGRA - Cold-Start UX Manager
 * =============================================================================
 * Handles free-tier server spin-down / cold-start latency.
 * If a request on login, registration, or first API call takes > 3s:
 * - Shows: "Waking up the server, this can take up to a minute..." with a spinner
 * - Retries GET /api/health every 3s up to 90s
 * - Shows an error message and a "Retry" button if 90s timeout is reached
 * =============================================================================
 */

const COLD_START_TRIGGER_DELAY_MS = 3000; // 3 seconds
const HEALTH_POLL_INTERVAL_MS = 3000;    // 3 seconds
const MAX_WAIT_TIME_MS = 90000;          // 90 seconds (30 attempts)

let triggerTimeoutId = null;
let healthIntervalId = null;
let currentElapsedMs = 0;
let overlayElement = null;
let retryCallback = null;
let isWatching = false;

function getHealthEndpointUrl() {
  const base = String(API_BASE_URL || '').replace(/\/+$/, '');
  return `${base}/health`;
}

function createOrGetOverlay() {
  if (overlayElement && document.body.contains(overlayElement)) {
    return overlayElement;
  }

  // Remove stale element if any
  const existing = document.getElementById('coldStartOverlay');
  if (existing) {
    existing.remove();
  }

  const overlay = document.createElement('div');
  overlay.id = 'coldStartOverlay';
  overlay.className = 'cold-start-overlay animate-fade-in';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');

  overlay.innerHTML = `
    <div class="cold-start-card">
      <div class="cold-start-body">
        <div class="cold-start-spinner-wrapper" id="coldStartSpinner">
          <div class="spinner spinner-sm"></div>
        </div>
        <div class="cold-start-content">
          <div class="cold-start-title" id="coldStartTitle">
            Waking up the server, this can take up to a minute...
          </div>
          <div class="cold-start-status" id="coldStartSubtext">
            Free-tier hosting spins down when inactive. Reconnecting now...
          </div>
        </div>
      </div>
      <div class="cold-start-actions" id="coldStartActions" style="display: none;">
        <button type="button" class="btn btn-primary btn-sm" id="coldStartRetryBtn">
          Retry
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlayElement = overlay;

  const retryBtn = overlay.querySelector('#coldStartRetryBtn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      handleUserRetry();
    });
  }

  return overlay;
}

function showWakingUpUI() {
  const overlay = createOrGetOverlay();
  overlay.classList.remove('cold-start-hidden');
  overlay.classList.add('cold-start-visible');

  const spinner = overlay.querySelector('#coldStartSpinner');
  const title = overlay.querySelector('#coldStartTitle');
  const subtext = overlay.querySelector('#coldStartSubtext');
  const actions = overlay.querySelector('#coldStartActions');

  if (spinner) spinner.style.display = 'flex';
  if (title) title.textContent = 'Waking up the server, this can take up to a minute...';
  if (subtext) subtext.textContent = 'Free-tier hosting spins down when inactive. Reconnecting now...';
  if (actions) actions.style.display = 'none';
}

function showTimeoutErrorUI() {
  const overlay = createOrGetOverlay();
  const spinner = overlay.querySelector('#coldStartSpinner');
  const title = overlay.querySelector('#coldStartTitle');
  const subtext = overlay.querySelector('#coldStartSubtext');
  const actions = overlay.querySelector('#coldStartActions');

  if (spinner) spinner.style.display = 'none';
  if (title) title.textContent = 'Server wake-up timed out';
  if (subtext) subtext.textContent = 'The server is taking longer than usual to wake up. Please check your connection and retry.';
  if (actions) actions.style.display = 'flex';
}

function hideColdStartUI() {
  if (overlayElement) {
    overlayElement.classList.remove('cold-start-visible');
    overlayElement.classList.add('cold-start-hidden');
    setTimeout(() => {
      if (overlayElement && overlayElement.parentNode) {
        overlayElement.remove();
        overlayElement = null;
      }
    }, 300);
  }
}

async function checkServerHealth() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    const response = await fetch(getHealthEndpointUrl(), {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      // Server is healthy and awake!
      onServerAwake();
      return true;
    }
  } catch (_) {
    // Server still sleeping or cold
  }
  return false;
}

function onServerAwake() {
  clearInterval(healthIntervalId);
  healthIntervalId = null;
  currentElapsedMs = 0;
  isWatching = false;

  try {
    sessionStorage.setItem('slos_first_api_completed', 'true');
  } catch (_) {}

  hideColdStartUI();

  if (typeof retryCallback === 'function') {
    const cb = retryCallback;
    retryCallback = null;
    cb();
  }
}

function startHealthPolling() {
  if (healthIntervalId) return;

  currentElapsedMs = 0;
  // Immediate first ping
  checkServerHealth();

  healthIntervalId = setInterval(async () => {
    currentElapsedMs += HEALTH_POLL_INTERVAL_MS;

    const isAwake = await checkServerHealth();
    if (isAwake) {
      return;
    }

    if (currentElapsedMs >= MAX_WAIT_TIME_MS) {
      clearInterval(healthIntervalId);
      healthIntervalId = null;
      showTimeoutErrorUI();
    }
  }, HEALTH_POLL_INTERVAL_MS);
}

function handleUserRetry() {
  showWakingUpUI();
  startHealthPolling();
}

/**
 * Start watching an API call for cold-start delay (>3s)
 * @param {Function} [onRetry] - Optional callback to invoke once server responds
 */
export function startColdStartWatch(onRetry = null) {
  if (isWatching) return;
  isWatching = true;
  retryCallback = onRetry;

  if (triggerTimeoutId) {
    clearTimeout(triggerTimeoutId);
  }

  triggerTimeoutId = setTimeout(() => {
    showWakingUpUI();
    startHealthPolling();
  }, COLD_START_TRIGGER_DELAY_MS);
}

/**
 * Stop watching because the primary request finished in time or succeeded
 */
export function stopColdStartWatch() {
  if (triggerTimeoutId) {
    clearTimeout(triggerTimeoutId);
    triggerTimeoutId = null;
  }

  if (healthIntervalId) {
    clearInterval(healthIntervalId);
    healthIntervalId = null;
  }

  currentElapsedMs = 0;
  isWatching = false;
  retryCallback = null;

  try {
    sessionStorage.setItem('slos_first_api_completed', 'true');
  } catch (_) {}

  hideColdStartUI();
}

export function isColdStartEligible(endpoint = '') {
  if (typeof window === 'undefined') return false;

  const path = (window.location && window.location.pathname) || '';
  const isLoginPage = path.endsWith('login.html') || path.endsWith('login');
  const isRegisterPage = path.endsWith('register.html') || path.endsWith('register');
  const isAuthEndpoint =
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/register') ||
    endpoint.includes('/auth/demo');

  let isFirstApi = false;
  try {
    isFirstApi = !sessionStorage.getItem('slos_first_api_completed');
  } catch (_) {
    isFirstApi = true;
  }

  return isLoginPage || isRegisterPage || isAuthEndpoint || isFirstApi;
}
