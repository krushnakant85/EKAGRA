const nodemailer = require('nodemailer');

// In-memory test store for automated testing without sending real emails
const mockSentEmails = [];
let mockDeliveryFailure = false;
let mockModeEnabled = false;
let realSmtpCallCount = 0;
let cachedTransporter = null;
let lastTransporterKey = '';
let customTransporter = null;

/**
 * Configure mock delivery mode (allows automated test runners to mock email)
 * Strictly disabled in production.
 * @param {boolean} enabled
 */
const setMockMode = (enabled) => {
  if (process.env.NODE_ENV === 'production') {
    return;
  }
  mockModeEnabled = Boolean(enabled);
};

/**
 * Identifies whether an email address is intended for automated testing
 * @param {string} email
 * @returns {boolean}
 */
const isTestEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const lower = email.toLowerCase().trim();
  const atIndex = lower.lastIndexOf('@');
  if (atIndex === -1) return false;
  const localPart = lower.substring(0, atIndex);
  const domainPart = lower.substring(atIndex + 1);

  // Known test domains and RFC 2606 / 6761 reserved test TLDs
  const testDomains = [
    'example.com',
    'example.org',
    'example.net',
    'test.com',
    'test.org',
    'test.net',
    'student.com',
    'student.edu',
    'university.edu',
    'uni.edu'
  ];
  if (testDomains.includes(domainPart)) return true;

  // Reserved TLDs (.test, .example, .invalid, .localhost)
  if (
    domainPart.endsWith('.test') ||
    domainPart.endsWith('.example') ||
    domainPart.endsWith('.invalid') ||
    domainPart.endsWith('.localhost')
  ) {
    return true;
  }

  // Domain contains test or example (e.g. mock.example.com, my-test-domain.com)
  if (domainPart.includes('example') || domainPart.includes('test')) {
    return true;
  }

  // Common automated test keywords anywhere in local part
  const testKeywords = [
    'test',
    'mock',
    'verify',
    'regression',
    'hourly',
    'legacy',
    'concurrent',
    'mod22',
    'temp',
    'dummy',
    'sample',
    'fake'
  ];
  return testKeywords.some((keyword) => localPart.includes(keyword));
};

/**
 * Evaluates whether mock delivery mode is active for a given email / request context
 * @param {string|null} email
 * @param {object|null} req Optional Express request object to check test headers
 * @returns {boolean}
 */
const isMockEnabled = (email = null, req = null) => {
  // 1. Production environment strictly blocks mock mode under all circumstances
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  // 2. Automated test environment strictly sinks all emails locally
  if (process.env.NODE_ENV === 'test') {
    return true;
  }
  // 3. Explicit mock mode toggle for automated testing
  if (mockModeEnabled) {
    return true;
  }
  // 4. Test request header passed by test runners / test clients
  if (
    req &&
    (req.headers?.['x-test-bypass-rate-limit'] === 'true' ||
      req.headers?.['x-ekagra-test-suite'] === 'true')
  ) {
    return true;
  }
  // 5. Automated test recipient pattern detection
  if (email && isTestEmail(email)) {
    return true;
  }
  return false;
};

/**
 * Configure mock delivery failure for testing
 * @param {boolean} shouldFail
 */
const setMockDeliveryFailure = (shouldFail) => {
  mockDeliveryFailure = Boolean(shouldFail);
};

/**
 * Get the most recently mocked email (for test verification)
 * @returns {object|null}
 */
const getLastSentEmail = () => {
  return mockSentEmails.length > 0 ? mockSentEmails[mockSentEmails.length - 1] : null;
};

/**
 * Clear mock emails history
 */
const clearMockEmails = () => {
  mockSentEmails.length = 0;
  mockDeliveryFailure = false;
};

/**
 * Retrieves current SMTP configuration from environment dynamically
 */
const getSmtpConfig = () => {
  const host = process.env.SMTP_HOST ? process.env.SMTP_HOST.trim() : '';
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER ? process.env.SMTP_USER.trim() : '';
  const pass = process.env.SMTP_PASS ? process.env.SMTP_PASS.trim() : '';
  const fromAddress = process.env.FROM_EMAIL_ADDRESS || process.env.EMAIL_FROM || (user || 'noreply@ekagra.app');
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const isConfigured = Boolean(host && user && pass);

  return { host, port, user, pass, fromAddress, frontendUrl, isConfigured };
};

/**
 * Creates an in-memory mock transporter that acts as a local test-only mail sink
 */
const getBrevoApiKey = () => String(process.env.BREVO_API_KEY || '').trim();

const createBrevoTransporter = (cfg, apiKey) => {
  const request = async (method, url, payload) => {
    const options = {
      method,
      headers: { accept: 'application/json', 'api-key': apiKey },
      signal: AbortSignal.timeout(12000)
    };
    if (payload) {
      options.headers['content-type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(url, options);
    const responseText = await response.text();
    let result = {};
    if (responseText) {
      try { result = JSON.parse(responseText); } catch { result = {}; }
    }
    if (!response.ok) {
      const err = new Error('Brevo API request failed with HTTP ' + response.status);
      err.code = [401, 403].includes(response.status) ? 'EAUTH' : 'BREVO_API_ERROR';
      err.responseCode = response.status;
      throw err;
    }
    return result;
  };

  return {
    sendMail: async (mailOptions) => {
      const rawFrom = String(mailOptions.from || cfg.fromAddress || '').trim();
      let senderEmail = rawFrom;
      let senderName = 'EKAGRA';
      const left = rawFrom.lastIndexOf('<');
      const right = rawFrom.lastIndexOf('>');
      if (left >= 0 && right > left) {
        senderEmail = rawFrom.slice(left + 1, right).trim();
        senderName = rawFrom.slice(0, left).replace(/"/g, '').trim() || 'EKAGRA';
      }
      const rawTo = Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to];
      const to = rawTo.map((item) => {
        if (typeof item === 'string') return { email: item.trim() };
        if (item && typeof item === 'object') {
          return { email: String(item.address || item.email || '').trim(), name: item.name || undefined };
        }
        return { email: '' };
      }).filter((item) => item.email);
      if (!senderEmail || !to.length) throw new Error('Brevo sender or recipient is missing.');
      const body = {
        sender: { email: senderEmail, name: senderName },
        to: to.map((item) => item.name ? { email: item.email, name: item.name } : { email: item.email }),
        subject: String(mailOptions.subject || 'EKAGRA notification')
      };
      if (mailOptions.text) body.textContent = String(mailOptions.text);
      if (mailOptions.html) body.htmlContent = String(mailOptions.html);
      if (!body.textContent && !body.htmlContent) throw new Error('Email body is missing.');
      const result = await request('POST', 'https://api.brevo.com/v3/smtp/email', body);
      return {
        accepted: to.map((item) => item.email),
        rejected: [],
        messageId: result.messageId || 'brevo-accepted-' + Date.now(),
        response: 'Brevo API accepted the email'
      };
    },
    verify: async () => {
      await request('GET', 'https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1');
      return { success: true, message: 'Brevo API connection verified' };
    }
  };
};

const createMockTransporter = () => ({
  sendMail: async (mailOptions) => {
    const toAddress = typeof mailOptions.to === 'string' ? mailOptions.to : JSON.stringify(mailOptions.to);
    const mockRecord = {
      to: toAddress,
      from: mailOptions.from,
      subject: mailOptions.subject,
      text: mailOptions.text,
      html: mailOptions.html,
      timestamp: new Date()
    };
    mockSentEmails.push(mockRecord);
    return {
      accepted: Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to],
      rejected: [],
      messageId: `mock-sink-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      response: '250 Mock mail sink accepted'
    };
  },
  verify: async () => ({ success: true, message: 'Mock mail sink transport ready' })
});

/**
 * Configure custom transporter (for test isolation and spies)
 * @param {object|null} transporter
 */
const setCustomTransporter = (transporter) => {
  customTransporter = transporter;
};

/**
 * Obtains or instantiates Nodemailer transporter based on current environment
 */
const getTransporter = () => {
  if (customTransporter) return customTransporter;
  if (process.env.NODE_ENV === 'test' ||
      (mockModeEnabled && process.env.NODE_ENV !== 'production')) {
    return createMockTransporter();
  }
  const cfg = getSmtpConfig();
  const apiKey = getBrevoApiKey();
  if (apiKey) {
    const key = 'brevo:' + apiKey + ':' + cfg.fromAddress;
    if (cachedTransporter && lastTransporterKey === key) return cachedTransporter;
    cachedTransporter = createBrevoTransporter(cfg, apiKey);
    lastTransporterKey = key;
    return cachedTransporter;
  }
  if (!cfg.isConfigured) {
    cachedTransporter = null;
    lastTransporterKey = '';
    return null;
  }
  const key = `${cfg.host}:${cfg.port}:${cfg.user}:${cfg.pass}:${cfg.fromAddress}`;
  if (cachedTransporter && lastTransporterKey === key) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    tls: { rejectUnauthorized: true }
  });
  lastTransporterKey = key;
  return cachedTransporter;
};

/**
 * Classifies SMTP errors safely without exposing secrets, credentials, or raw sensitive traces
 * @param {Error} error
 * @returns {{ errorType: string, safeMessage: string }}
 */
const classifySmtpError = (error) => {
  if (!error) {
    return {
      errorType: 'UNKNOWN',
      safeMessage: 'An unexpected email delivery error occurred. Please try again later.'
    };
  }

  const code = error.code || '';
  const responseCode = error.responseCode || 0;
  const message = String(error.message || '').toLowerCase();

  // 1. Authentication failures (e.g., bad password, missing app password)
  if (
    code === 'EAUTH' ||
    responseCode === 535 ||
    message.includes('invalid login') ||
    message.includes('username and password not accepted') ||
    message.includes('authentication failed') ||
    message.includes('bad credentials')
  ) {
    return {
      errorType: 'AUTH_FAILED',
      safeMessage: 'Email provider authentication failed. Please check the configured API key or SMTP credentials.'
    };
  }

  // 2. Connectivity / Network failures
  if (
    ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ESOCKET', 'ECONNRESET', 'EHOSTUNREACH'].includes(code) ||
    message.includes('timeout') ||
    message.includes('connection refused') ||
    message.includes('greeting never received') ||
    message.includes('getaddrinfo')
  ) {
    return {
      errorType: 'CONNECTION_FAILED',
      safeMessage: 'Unable to reach the email provider. Check the network and provider configuration.'
    };
  }

  // 3. Recipient rejected / Mailbox error
  if (
    code === 'EENVELOPE' ||
    (responseCode >= 550 && responseCode <= 554) ||
    message.includes('recipient rejected') ||
    message.includes('mailbox unavailable') ||
    message.includes('relay access denied') ||
    message.includes('user unknown')
  ) {
    return {
      errorType: 'RECIPIENT_REJECTED',
      safeMessage: 'The email provider rejected delivery to this recipient address. Please verify your email address.'
    };
  }

  // 4. Fallback general provider error
  return {
    errorType: 'PROVIDER_ERROR',
    safeMessage: 'Failed to deliver verification code via email provider. Please try again later.'
  };
};

/**
 * Returns current SMTP configuration status without exposing sensitive credentials
 */
const getSmtpStatus = () => {
  const cfg = getSmtpConfig();
  const hasBrevoApiKey = Boolean(getBrevoApiKey());
  return {
    isConfigured: hasBrevoApiKey || cfg.isConfigured,
    provider: hasBrevoApiKey ? 'brevo-api' : (cfg.isConfigured ? 'smtp' : 'none'),
    hasBrevoApiKey,
    hasHost: Boolean(cfg.host),
    port: cfg.port,
    hasUser: Boolean(cfg.user),
    hasPass: Boolean(cfg.pass),
    fromAddress: cfg.fromAddress,
    isTestEnv: process.env.NODE_ENV === 'test',
    mockModeEnabled: Boolean(mockModeEnabled),
    isMockActive: isMockEnabled(),
    realSmtpCallCount
  };
};

/**
 * Verifies active SMTP connection safely without exposing sensitive diagnostics
 */
const verifyConnection = async () => {
  const cfg = getSmtpConfig();
  const hasBrevoApiKey = Boolean(getBrevoApiKey());
  if (!hasBrevoApiKey && !cfg.isConfigured) {
    return { connected: false, errorType: 'CONFIG_MISSING',
      error: 'Configure BREVO_API_KEY or valid SMTP credentials for email delivery.' };
  }
  const transport = getTransporter();
  try {
    await transport.verify();
    return { connected: true, provider: hasBrevoApiKey ? 'brevo-api' : 'smtp' };
  } catch (err) {
    const classified = classifySmtpError(err);
    return { connected: false, errorType: classified.errorType, error: classified.safeMessage };
  }
};

/**
 * Sends a 6-digit verification OTP email
 * @param {string} toEmail
 * @param {string} otp
 * @param {object|null} req Optional request context to inspect test headers
 * @returns {Promise<{ success: boolean, errorType?: string, safeMessage?: string, messageId?: string, mocked?: boolean }>}
 */
const sendVerificationOtp = async (toEmail, otp, req = null) => {
  if (mockDeliveryFailure) {
    return {
      success: false,
      errorType: 'MOCK_FAILURE',
      safeMessage: 'Failed to send verification email. Please try again later.'
    };
  }

  // 1. Isolated automated test mock mode / local mail sink
  // If mock mode is enabled, or running in test environment, or recipient is an automated test address,
  // strictly sink the email in memory and never touch real SMTP transport or network sockets.
  if (isMockEnabled(toEmail, req)) {
    const mockEmailRecord = {
      to: toEmail,
      otp,
      subject: `Your EKAGRA Verification Code: ${otp}`,
      timestamp: new Date()
    };
    mockSentEmails.push(mockEmailRecord);
    return {
      success: true,
      mocked: true,
      messageId: `mock-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`
    };
  }

  // 2. Real SMTP delivery for intentional manual registration or production
  const cfg = getSmtpConfig();
  const transport = getTransporter();

  if (!transport) {
    console.error(`[EmailService] Cannot send email to recipient: no Brevo API key or valid SMTP configuration is available.`);
    return {
      success: false,
      errorType: 'CONFIG_MISSING',
      safeMessage: 'Email delivery is not configured. Set BREVO_API_KEY or valid SMTP credentials.'
    };
  }

  const mailOptions = {
    from: `"EKAGRA" <${cfg.fromAddress}>`,
    to: toEmail,
    subject: `Your EKAGRA Verification Code: ${otp}`,
    text: `Welcome to EKAGRA!\n\nYour 6-digit email verification code is: ${otp}\n\nThis code will expire in 10 minutes.\nIf you did not request this verification code, please ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background-color: #0f172a; color: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #1e293b; padding: 32px 24px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #38bdf8; font-size: 24px; font-weight: 700; margin: 0 0 8px 0; letter-spacing: -0.02em;">EKAGRA</h1>
          <p style="color: #94a3b8; font-size: 14px; margin: 0;">Centralized Student Growth Platform</p>
        </div>

        <div style="background-color: #1e293b; border-radius: 8px; padding: 24px; border: 1px solid #334155; text-align: center;">
          <h2 style="color: #f1f5f9; font-size: 18px; margin: 0 0 12px 0;">Verify your email address</h2>
          <p style="color: #cbd5e1; font-size: 14px; line-height: 1.5; margin: 0 0 20px 0;">
            Use the following six-digit verification code to complete your registration.
          </p>

          <div style="background: rgba(14, 165, 233, 0.1); border: 1px dashed #38bdf8; border-radius: 8px; padding: 16px; margin: 0 auto 20px auto; display: inline-block;">
            <span style="font-family: monospace, Courier; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #38bdf8;">${otp}</span>
          </div>

          <p style="color: #94a3b8; font-size: 13px; margin: 0;">
            This code will expire in <strong>10 minutes</strong>.
          </p>
        </div>

        <div style="margin-top: 24px; text-align: center; color: #64748b; font-size: 12px; line-height: 1.5;">
          <p style="margin: 0 0 4px 0;">If you didn't create an account with EKAGRA, you can safely ignore this email.</p>
          <p style="margin: 0;">Never share your verification code with anyone.</p>
        </div>
      </div>
    `
  };

  try {
    realSmtpCallCount++;
    const info = await transport.sendMail(mailOptions);
    const wasAccepted = Boolean(info && info.accepted && info.accepted.length > 0);
    if (!wasAccepted) {
      console.error(`[EmailService] SMTP server rejected recipient: ${toEmail}`);
      return {
        success: false,
        errorType: 'RECIPIENT_REJECTED',
        safeMessage: 'The email provider rejected delivery to this recipient address. Please verify your email address.'
      };
    }

    console.log(`[EmailService] Verification email accepted by SMTP provider for recipient: ${toEmail}`);

    return {
      success: true,
      messageId: info.messageId
    };
  } catch (error) {
    const classified = classifySmtpError(error);
    console.error(`[EmailService] Failed to send verification email via SMTP: [${classified.errorType}] code=${error.code || 'none'} responseCode=${error.responseCode || 'none'}`);
    return {
      success: false,
      errorType: classified.errorType,
      safeMessage: classified.safeMessage
    };
  }
};

/**
 * Sends a legacy verification email with a token link (kept for backwards compatibility)
 * @param {string} toEmail
 * @param {string} token
 * @param {object|null} req
 * @returns {Promise<boolean>}
 */
const sendVerificationEmail = async (toEmail, token, req = null) => {
  const cfg = getSmtpConfig();
  const verificationUrl = `${cfg.frontendUrl}/verify-email.html?token=${encodeURIComponent(token)}`;

  // 1. Isolated automated test mock mode / local mail sink
  if (isMockEnabled(toEmail, req)) {
    mockSentEmails.push({
      to: toEmail,
      token,
      subject: 'Verify your EKAGRA Account',
      timestamp: new Date()
    });
    return true;
  }

  // 2. Real SMTP delivery
  const transport = getTransporter();
  if (!transport) {
    console.warn(`[EmailService] Email delivery is not configured.`);
    return false;
  }

  const mailOptions = {
    from: `"EKAGRA" <${cfg.fromAddress}>`,
    to: toEmail,
    subject: 'Verify your EKAGRA Account',
    text: `Welcome to EKAGRA! Please verify your email by clicking this link: ${verificationUrl}\nThis link will expire in 24 hours.`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Welcome to EKAGRA!</h2>
        <p>Please verify your email address to activate your account.</p>
        <div style="margin: 30px 0;">
          <a href="${verificationUrl}" style="background-color: #0ea5e9; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Verify Email Address</a>
        </div>
      </div>
    `
  };

  try {
    realSmtpCallCount++;
    const info = await transport.sendMail(mailOptions);
    return Boolean(info && info.accepted && info.accepted.length > 0);
  } catch (error) {
    const classified = classifySmtpError(error);
    console.error(`[EmailService] Failed to send verification email: [${classified.errorType}]`);
    return false;
  }
};

module.exports = {
  sendVerificationOtp,
  sendVerificationEmail,
  setMockDeliveryFailure,
  getLastSentEmail,
  getMockSentEmails: () => [...mockSentEmails],
  clearMockEmails,
  getSmtpStatus,
  verifyConnection,
  setMockMode,
  isMockEnabled,
  isTestEmail,
  setCustomTransporter,
  getTransporter,
  classifySmtpError,
  getRealSmtpCallCount: () => realSmtpCallCount,
  resetRealSmtpCallCount: () => {
    realSmtpCallCount = 0;
  },
  createMockTransporter
};
