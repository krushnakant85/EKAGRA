process.env.NODE_ENV = 'test';

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const crypto = require('crypto');
const emailService = require('../src/services/emailService');

function requestJson(url, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {
      'x-test-bypass-rate-limit': 'true',
      'x-ekagra-test-suite': 'true'
    };
    let data = null;

    if (payload !== null) {
      data = typeof payload === 'string' ? payload : JSON.stringify(payload);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, headers },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: JSON.parse(body) });
          } catch {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function setMockEmailMode(enableMock) {
  try {
    await requestJson('http://localhost:5001/api/test/mock-email-mode', 'POST', { enableMock });
  } catch {}
  emailService.setMockMode(enableMock);
}

async function getLastMockEmail() {
  try {
    const res = await requestJson('http://localhost:5001/api/test/last-email', 'GET');
    if (res.data?.success && res.data.email) return res.data.email;
  } catch {}
  return emailService.getLastSentEmail();
}

async function setMockEmailDeliveryFailure(shouldFail) {
  try {
    await requestJson('http://localhost:5001/api/test/mock-email-failure', 'POST', { shouldFail });
  } catch {}
  emailService.setMockDeliveryFailure(shouldFail);
}

async function clearMockSentEmails() {
  try {
    await requestJson('http://localhost:5001/api/test/clear-mock-emails', 'POST');
  } catch {}
  emailService.clearMockEmails();
}

async function getSmtpCallCount() {
  try {
    const res = await requestJson('http://localhost:5001/api/test/smtp-call-count', 'GET');
    if (res.data?.success && typeof res.data.count === 'number') return res.data.count;
  } catch {}
  return emailService.getRealSmtpCallCount();
}

async function resetSmtpCallCount() {
  try {
    await requestJson('http://localhost:5001/api/test/reset-smtp-call-count', 'POST');
  } catch {}
  emailService.resetRealSmtpCallCount();
}

async function runTest() {
  console.log('====================================================');
  console.log(' EKAGRA EMAIL-FIRST OTP & PASSWORD SETUP TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/health', 'GET');
  } catch {
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const createdUserIds = [];

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} - ${details}`);
      failed++;
    }
  }

  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const testEmail = `verify_flow_${uniqueSuffix}@example.com`;
  const testPassword = 'securePassword123';
  const testFullName = 'Ekagra Student';

  try {
    // -------------------------------------------------------------
    // Test 1: Step 1 collects name and email only (no password)
    // -------------------------------------------------------------
    await setMockEmailMode(true);
    await clearMockSentEmails();
    await setMockEmailDeliveryFailure(false);

    const regRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: testEmail,
      full_name: testFullName
    });

    // Verify user is NOT in users table yet
    const [userRowsBefore] = await pool.query('SELECT * FROM users WHERE email = ?', [testEmail]);
    const noUserInTable = userRowsBefore.length === 0;

    // Verify pending_registrations has record
    const [pendingRows] = await pool.query('SELECT * FROM pending_registrations WHERE email = ? AND status = "pending_otp"', [testEmail]);
    const pendingExists = pendingRows.length > 0;
    const pendingRecord = pendingRows[0];

    const lastEmail = await getLastMockEmail();
    const sentOtp = lastEmail ? lastEmail.otp : null;
    const isSixDigit = /^\d{6}$/.test(String(sentOtp));

    recordResult(
      1,
      'Step 1: Collects name and email only; creates pending registration without active user or password',
      regRes.statusCode === 201 && noUserInTable && pendingExists && isSixDigit,
      `Status: ${regRes.statusCode}, UserInDb: ${!noUserInTable}, Pending: ${pendingExists}, OTP: ${sentOtp ? '[6-digits]' : 'none'}`
    );

    // -------------------------------------------------------------
    // Test 2: Unverified / pending user cannot log in
    // -------------------------------------------------------------
    const loginResBefore = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: testEmail,
      password: testPassword
    });

    recordResult(
      2,
      'Unverified user cannot log in before verification and password setup',
      loginResBefore.statusCode === 401,
      `Status: ${loginResBefore.statusCode}, Msg: ${loginResBefore.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 3: Failed email delivery returns 502 and does not pretend delivery
    // -------------------------------------------------------------
    await setMockEmailDeliveryFailure(true);
    const failEmail = `verify_fail_${uniqueSuffix}@example.com`;
    const failRegRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: failEmail,
      full_name: 'Fail Delivery'
    });

    recordResult(
      3,
      'Failed email delivery returns 502 and does not pretend email was sent',
      failRegRes.statusCode === 502,
      `Reg Status: ${failRegRes.statusCode}, Msg: ${failRegRes.data?.message}`
    );
    await setMockEmailDeliveryFailure(false);

    // -------------------------------------------------------------
    // Test 4: Password setup blocked before verification
    // -------------------------------------------------------------
    const fakeToken = crypto.randomBytes(32).toString('hex');
    const prematureSetupRes = await requestJson('http://localhost:5001/api/auth/complete-registration', 'POST', {
      setupToken: fakeToken,
      password: testPassword
    });

    recordResult(
      4,
      'Password setup blocked before email verification (400 Bad Request)',
      prematureSetupRes.statusCode === 400,
      `Status: ${prematureSetupRes.statusCode}, Msg: ${prematureSetupRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 5: Malformed OTP rejected (non-digits or incorrect length)
    // -------------------------------------------------------------
    const malformedRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: '123ab'
    });

    recordResult(
      5,
      'Malformed OTP fails with 400 Bad Request',
      malformedRes.statusCode === 400,
      `Status: ${malformedRes.statusCode}, Msg: ${malformedRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 6: Incorrect OTP fails and records failed attempt
    // -------------------------------------------------------------
    const wrongOtp = sentOtp === '111111' ? '222222' : '111111';
    const incorrectRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: wrongOtp
    });

    recordResult(
      6,
      'Incorrect OTP fails with 400 and returns remaining attempts feedback',
      incorrectRes.statusCode === 400 && String(incorrectRes.data?.message).includes('attempt'),
      `Status: ${incorrectRes.statusCode}, Msg: ${incorrectRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 7: Enforce maximum 5 incorrect attempts (lockout)
    // -------------------------------------------------------------
    for (let i = 0; i < 4; i++) {
      await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
        email: testEmail,
        otp: wrongOtp
      });
    }

    // Now attempt with the correct OTP - must be blocked because max attempts exceeded
    const afterLockoutRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: sentOtp
    });

    recordResult(
      7,
      'Five incorrect attempts invalidate OTP and block further use',
      afterLockoutRes.statusCode === 400 &&
        (String(afterLockoutRes.data?.message).toLowerCase().includes('invalidated') ||
         String(afterLockoutRes.data?.message).toLowerCase().includes('no active') ||
         String(afterLockoutRes.data?.message).toLowerCase().includes('too many')),
      `Lockout Status: ${afterLockoutRes.statusCode}, Msg: ${afterLockoutRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 8: Resend cooldown works (60 seconds)
    // -------------------------------------------------------------
    const cooldownRes = await requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', {
      email: testEmail
    });

    recordResult(
      8,
      'Resend OTP within 60s cooldown is rejected with 429 Too Many Requests',
      cooldownRes.statusCode === 429 && String(cooldownRes.data?.message).includes('seconds'),
      `Status: ${cooldownRes.statusCode}, Msg: ${cooldownRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 9: Re-issued OTP invalidates previous code
    // -------------------------------------------------------------
    // Backdate last_otp_sent_at by 65 seconds to satisfy cooldown
    await pool.query(
      'UPDATE pending_registrations SET last_otp_sent_at = DATE_SUB(NOW(), INTERVAL 65 SECOND) WHERE id = ?',
      [pendingRecord.id]
    );

    await clearMockSentEmails();
    const resendSuccessRes = await requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', {
      email: testEmail
    });

    const newEmail = await getLastMockEmail();
    const newOtp = newEmail ? newEmail.otp : null;

    // Old OTP must fail
    const oldOtpRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: sentOtp
    });

    recordResult(
      9,
      'Newly re-issued OTP invalidates previous code',
      resendSuccessRes.statusCode === 200 && newOtp !== null && oldOtpRes.statusCode === 400,
      `Resend status: ${resendSuccessRes.statusCode}, Old OTP status: ${oldOtpRes.statusCode}`
    );

    // -------------------------------------------------------------
    // Test 10: Expired OTP fails (10-minute expiry)
    // -------------------------------------------------------------
    await pool.query(
      'UPDATE pending_registrations SET otp_expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?',
      [pendingRecord.id]
    );

    const expiredRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: newOtp
    });

    recordResult(
      10,
      'Expired OTP fails verification with 400 Bad Request',
      expiredRes.statusCode === 400 && String(expiredRes.data?.message).toLowerCase().includes('expired'),
      `Status: ${expiredRes.statusCode}, Msg: ${expiredRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 11: Valid OTP issues single-use password-setup authorization token
    // -------------------------------------------------------------
    // Restore expires_at to 10 minutes in future
    await pool.query(
      'UPDATE pending_registrations SET otp_expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE) WHERE id = ?',
      [pendingRecord.id]
    );

    const validRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: newOtp
    });

    const setupToken = validRes.data?.data?.setupToken;
    const hasSetupToken = typeof setupToken === 'string' && setupToken.length === 64;

    // Check DB state: pending_registrations status should be 'otp_verified'
    const [verifiedPendingRows] = await pool.query(
      'SELECT status, password_setup_token_hash FROM pending_registrations WHERE id = ?',
      [pendingRecord.id]
    );
    const isPendingVerified = verifiedPendingRows.length > 0 && verifiedPendingRows[0].status === 'otp_verified';

    recordResult(
      11,
      'Valid OTP verification issues single-use password setup token without creating user yet',
      validRes.statusCode === 200 && hasSetupToken && isPendingVerified,
      `Status: ${validRes.statusCode}, HasSetupToken: ${hasSetupToken}, PendingStatus: ${verifiedPendingRows[0]?.status}`
    );

    // -------------------------------------------------------------
    // Test 12: Reused OTP fails
    // -------------------------------------------------------------
    const reusedRes = await requestJson('http://localhost:5001/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: newOtp
    });

    recordResult(
      12,
      'Reused OTP fails (already consumed)',
      reusedRes.statusCode === 400,
      `Status: ${reusedRes.statusCode}, Msg: ${reusedRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 13: Expired password setup token fails
    // -------------------------------------------------------------
    await pool.query(
      'UPDATE pending_registrations SET password_setup_expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?',
      [pendingRecord.id]
    );

    const expiredTokenRes = await requestJson('http://localhost:5001/api/auth/complete-registration', 'POST', {
      setupToken,
      password: testPassword
    });

    recordResult(
      13,
      'Expired password setup authorization token is rejected',
      expiredTokenRes.statusCode === 400 && String(expiredTokenRes.data?.message).toLowerCase().includes('expired'),
      `Status: ${expiredTokenRes.statusCode}, Msg: ${expiredTokenRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 14: Step 4 sets password and completes account creation
    // -------------------------------------------------------------
    // Restore password_setup_expires_at to 15 minutes in future
    await pool.query(
      'UPDATE pending_registrations SET status = "otp_verified", password_setup_expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?',
      [pendingRecord.id]
    );

    const completeRes = await requestJson('http://localhost:5001/api/auth/complete-registration', 'POST', {
      setupToken,
      password: testPassword
    });

    const [userRowsAfter] = await pool.query('SELECT id, email, is_verified, email_verified_at FROM users WHERE email = ?', [testEmail]);
    const createdUser = userRowsAfter.length > 0 ? userRowsAfter[0] : null;
    if (createdUser) createdUserIds.push(createdUser.id);

    const isCreatedAndVerified = createdUser && createdUser.is_verified === 1 && createdUser.email_verified_at !== null;

    // Verify preferences were created
    const [prefRows] = await pool.query('SELECT * FROM user_productivity_preferences WHERE user_id = ?', [createdUser?.id || 0]);
    const hasPreferences = prefRows.length > 0;

    recordResult(
      14,
      'Step 4: Password setup completes account creation with verified status and preferences (201 Created)',
      completeRes.statusCode === 201 && isCreatedAndVerified && hasPreferences,
      `Status: ${completeRes.statusCode}, is_verified: ${createdUser?.is_verified}, Preferences: ${hasPreferences}`
    );

    // -------------------------------------------------------------
    // Test 15: Single-use password setup token cannot be reused
    // -------------------------------------------------------------
    const reuseTokenRes = await requestJson('http://localhost:5001/api/auth/complete-registration', 'POST', {
      setupToken,
      password: 'anotherPassword123'
    });

    recordResult(
      15,
      'Password setup token cannot be reused (atomic consumption)',
      reuseTokenRes.statusCode === 400,
      `Status: ${reuseTokenRes.statusCode}, Msg: ${reuseTokenRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 16: Duplicate email registration is blocked
    // -------------------------------------------------------------
    const dupRegRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: testEmail,
      full_name: 'Duplicate Student'
    });

    recordResult(
      16,
      'Duplicate email registration is blocked with 409 Conflict',
      dupRegRes.statusCode === 409,
      `Status: ${dupRegRes.statusCode}, Msg: ${dupRegRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 17: Newly created verified user can sign in successfully
    // -------------------------------------------------------------
    const loginResVerified = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: testEmail,
      password: testPassword
    });

    const hasJwtToken = Boolean(loginResVerified.data?.data?.token);

    recordResult(
      17,
      'Verified user signs in successfully and receives JWT token',
      loginResVerified.statusCode === 200 && hasJwtToken,
      `Status: ${loginResVerified.statusCode}, HasToken: ${hasJwtToken}`
    );

    // -------------------------------------------------------------
    // Test 18: SMTP status endpoint returns status without secrets
    // -------------------------------------------------------------
    const smtpStatusRes = await requestJson('http://localhost:5001/api/auth/smtp-status', 'GET');
    const smtpData = smtpStatusRes.data?.data;
    const hasSmtpFields = smtpData && typeof smtpData.isConfigured === 'boolean' && !smtpData.password && !smtpData.pass;

    recordResult(
      18,
      'SMTP status endpoint reports configuration state without exposing secrets',
      smtpStatusRes.statusCode === 200 && hasSmtpFields,
      `Status: ${smtpStatusRes.statusCode}, isConfigured: ${smtpData?.isConfigured}`
    );

    // -------------------------------------------------------------
    // Test 19: Backwards compatibility - direct register with password
    // -------------------------------------------------------------
    const legacyEmail = `legacy_${uniqueSuffix}@example.com`;
    const legacyRegRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: legacyEmail,
      password: testPassword,
      full_name: 'Legacy User'
    });

    const legacyUserId = legacyRegRes.data?.data?.user?.id;
    if (legacyUserId) createdUserIds.push(legacyUserId);

    recordResult(
      19,
      'Backwards compatibility: direct registration with password is preserved for existing tests',
      legacyRegRes.statusCode === 201 && legacyUserId !== undefined,
      `Status: ${legacyRegRes.statusCode}, UserId: ${legacyUserId}`
    );

    // -------------------------------------------------------------
    // Test 20: Duplicate concurrent registration requests are locked (only 1 succeeds, other returns 429)
    // -------------------------------------------------------------
    await setMockEmailMode(true);
    await clearMockSentEmails();
    const concurrentRegEmail = `concurrent_reg_${uniqueSuffix}@example.com`;

    const regPromises = [
      requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: concurrentRegEmail,
        full_name: 'Concurrent Reg User'
      }),
      requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: concurrentRegEmail,
        full_name: 'Concurrent Reg User'
      })
    ];
    const regResults = await Promise.all(regPromises);
    const regSuccessCount = regResults.filter((r) => r.statusCode === 201).length;
    const regBlockedCount = regResults.filter((r) => r.statusCode === 429).length;

    recordResult(
      20,
      'Concurrent duplicate registration requests are locked (only 1 sends OTP, other blocked with 429)',
      regSuccessCount === 1 && regBlockedCount === 1,
      `Success: ${regSuccessCount}, Blocked: ${regBlockedCount}`
    );

    // -------------------------------------------------------------
    // Test 21: Concurrent duplicate resend requests are locked (only 1 succeeds, other returns 429)
    // -------------------------------------------------------------
    // Satisfy 60s cooldown for concurrentRegEmail
    await pool.query(
      'UPDATE pending_registrations SET last_otp_sent_at = DATE_SUB(NOW(), INTERVAL 70 SECOND) WHERE email = ?',
      [concurrentRegEmail]
    );

    const resendPromises = [
      requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', { email: concurrentRegEmail }),
      requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', { email: concurrentRegEmail })
    ];
    const resendResults = await Promise.all(resendPromises);
    const resendSuccessCount = resendResults.filter((r) => r.statusCode === 200).length;
    const resendBlockedCount = resendResults.filter((r) => r.statusCode === 429).length;

    recordResult(
      21,
      'Concurrent duplicate resend attempts are locked (only 1 sends email, other blocked with 429)',
      resendSuccessCount === 1 && resendBlockedCount === 1,
      `Success: ${resendSuccessCount}, Blocked: ${resendBlockedCount}`
    );

    // -------------------------------------------------------------
    // Test 22: Strict cooldown enforcement on sequential resends
    // -------------------------------------------------------------
    const sequentialResendRes = await requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', { email: concurrentRegEmail });
    recordResult(
      22,
      'Sequential resend request within 60s cooldown is strictly rejected with 429 Too Many Requests',
      sequentialResendRes.statusCode === 429 && String(sequentialResendRes.data?.message).includes('seconds'),
      `Status: ${sequentialResendRes.statusCode}, Msg: ${sequentialResendRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 23: Hourly rate limit enforced across multiple resends (max 5 per hour)
    // -------------------------------------------------------------
    const hourlyEmail = `hourly_test_${uniqueSuffix}@example.com`;
    await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: hourlyEmail,
      full_name: 'Hourly User'
    });

    const [hourlyPendingRows] = await pool.query('SELECT id FROM pending_registrations WHERE email = ?', [hourlyEmail]);
    const hourlyPendingId = hourlyPendingRows[0]?.id;

    // Fast-forward cooldown 4 times for resends 2, 3, 4, 5
    for (let i = 2; i <= 5; i++) {
      await pool.query(
        'UPDATE pending_registrations SET last_otp_sent_at = DATE_SUB(NOW(), INTERVAL 70 SECOND) WHERE id = ?',
        [hourlyPendingId]
      );
      await requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', { email: hourlyEmail });
    }

    // 6th OTP request in same hour must be blocked by hourly limit
    await pool.query(
      'UPDATE pending_registrations SET last_otp_sent_at = DATE_SUB(NOW(), INTERVAL 70 SECOND) WHERE id = ?',
      [hourlyPendingId]
    );
    const sixthResendRes = await requestJson('http://localhost:5001/api/auth/resend-otp', 'POST', { email: hourlyEmail });

    recordResult(
      23,
      'Hourly rate limit strictly blocks 6th OTP send attempt within 1 hour with 429 Too Many Requests',
      sixthResendRes.statusCode === 429 && String(sixthResendRes.data?.message).toLowerCase().includes('too many'),
      `Status: ${sixthResendRes.statusCode}, Msg: ${sixthResendRes.data?.message}`
    );

    // -------------------------------------------------------------
    // Test 24: Regression Guard - Automated OTP tests never invoke real SMTP delivery
    // -------------------------------------------------------------
    await setMockEmailMode(true);
    await clearMockSentEmails();
    await resetSmtpCallCount();

    let localSpySendMailInvoked = false;
    // Set a custom transporter spy in the local process
    emailService.setCustomTransporter({
      sendMail: async () => {
        localSpySendMailInvoked = true;
        throw new Error('REGRESSION: Real SMTP sendMail was invoked during automated test!');
      },
      verify: async () => ({ success: true })
    });

    const regEmail = `regression_no_smtp_${uniqueSuffix}@example.com`;
    const regOtp = '987654';

    // 1. Direct call to emailService.sendVerificationOtp with test email
    const otpResult = await emailService.sendVerificationOtp(regEmail, regOtp);

    // 2. HTTP registration flow through server endpoint
    const regHttpRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: regEmail,
      full_name: 'Regression Student'
    });

    // 3. Inspect mock sink
    const lastMock = await getLastMockEmail();

    // Reset custom transporter
    emailService.setCustomTransporter(null);

    // 4. Assert zero real SMTP calls across both server and local processes
    const serverSmtpCount = await getSmtpCallCount();
    const localSmtpCount = emailService.getRealSmtpCallCount();
    const zeroRealSmtpCalls = serverSmtpCount === 0 && localSmtpCount === 0;

    // 5. Verify getTransporter() in test environment safely returns mock sink transport
    const testTransporter = emailService.getTransporter();
    const mockSendResult = await testTransporter.sendMail({
      to: `transporter_safety_${uniqueSuffix}@example.com`,
      subject: 'Test Transporter Safety',
      text: 'Direct transporter test'
    });
    const transporterSafe = Boolean(mockSendResult?.accepted?.length > 0 && !localSpySendMailInvoked);

    const isDirectOtpMocked = otpResult?.success === true && otpResult?.mocked === true;
    const isHttpRegSuccessful = regHttpRes.statusCode === 201;
    const noLocalSpyCall = !localSpySendMailInvoked;
    const mockSinkRecorded = Boolean(lastMock && lastMock.to === regEmail);

    // 6. Verify manual registration preservation:
    // In development mode with mock mode off, a real student email (e.g. real.student@gmail.com)
    // is NOT mocked, preserving real Gmail SMTP delivery for intentional manual verification testing.
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    emailService.setMockMode(false);
    const realEmailNotMockedInDev = emailService.isMockEnabled('real.student@gmail.com') === false;
    const devSmtpConfigPreserved = emailService.getSmtpStatus().hasHost === true;

    // 7. Verify production environment completely locks out mock mode
    process.env.NODE_ENV = 'production';
    emailService.setMockMode(true);
    const prodBlocksMock =
      emailService.isMockEnabled('test@example.com') === false &&
      emailService.isMockEnabled('real.student@gmail.com') === false;
    process.env.NODE_ENV = originalNodeEnv;

    // Restore mock mode for any subsequent calls
    await setMockEmailMode(true);

    recordResult(
      24,
      'Regression Guard: Automated OTP tests strictly sink locally and never invoke real SMTP delivery',
      isDirectOtpMocked &&
        isHttpRegSuccessful &&
        noLocalSpyCall &&
        mockSinkRecorded &&
        zeroRealSmtpCalls &&
        transporterSafe &&
        realEmailNotMockedInDev &&
        devSmtpConfigPreserved &&
        prodBlocksMock,
      `DirectMock: ${isDirectOtpMocked}, HttpReg: ${isHttpRegSuccessful}, SpyClean: ${noLocalSpyCall}, SinkOk: ${mockSinkRecorded}, ZeroSmtp: ${zeroRealSmtpCalls}, TransporterSafe: ${transporterSafe}, DevPreserved: ${realEmailNotMockedInDev}, ProdSafe: ${prodBlocksMock}`
    );

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    await setMockEmailDeliveryFailure(false);
    if (process.env.NODE_ENV !== 'test') {
      await setMockEmailMode(false);
    }
    if (createdUserIds.length > 0) {
      await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds]);
    }
    // Clean up test pending registrations
    await pool.query('DELETE FROM pending_registrations WHERE email LIKE ?', [`%${uniqueSuffix}%`]);
    if (serverInstance) serverInstance.close();
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

runTest();
