/**
 * Authentication Automated Test Suite
 * Comprehensive regression coverage for Registration, Login, Auth Middleware, User Isolation, and Security.
 */

process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const http = require('http');
const jwt = require('jsonwebtoken');
const pool = require('../src/config/database');
const app = require('../app');
const { jwt: jwtConfig } = require('../src/config/environment');

function requestJson(url, method, payload = null, token = null, customHeaders = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {
      'x-test-bypass-rate-limit': 'true',
      'x-ekagra-test-suite': 'true',
      ...customHeaders
    };
    let data = null;

    if (payload !== null) {
      data = typeof payload === 'string' ? payload : JSON.stringify(payload);
      if (!headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers
      },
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

async function runAuthenticationTestSuite() {
  console.log('====================================================');
  console.log(' AUTHENTICATION AUTOMATED TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/health', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];
  const createdUserIds = [];

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} - ${details}`);
      failed++;
      failedTests.push({ testNumber, testName, details });
    }
  }

  const uniqueSuffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const validEmailA = `test_auth_a_${uniqueSuffix}@example.com`;
  const validEmailB = `test_auth_b_${uniqueSuffix}@example.com`;
  const validPassword = 'securePassword123';
  const fullNameA = 'Alice Auth';
  const fullNameB = 'Bob Auth';

  let tokenA = null;
  let userA = null;
  let tokenB = null;
  let userB = null;

  try {
    // ----------------------------------------------------
    // REGISTRATION
    // ----------------------------------------------------

    // 1. Valid registration succeeds
    const regResA = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: validEmailA,
      password: validPassword,
      full_name: fullNameA
    });
    recordResult(
      1,
      'Valid registration succeeds with 201 Created',
      regResA.statusCode === 201,
      `Status: ${regResA.statusCode}`
    );

    // 2. Returned response has expected success structure
    const hasSuccessStructure =
      regResA.data?.success === true &&
      regResA.data?.data?.user;
    recordResult(
      2,
      'Returned response has expected success structure without token',
      hasSuccessStructure,
      JSON.stringify(regResA.data)
    );

    userA = regResA.data?.data?.user;
    if (userA?.id) {
        createdUserIds.push(userA.id);
        // Manually verify user A so we can log in and test auth features
        await pool.query('UPDATE users SET is_verified = TRUE WHERE id = ?', [userA.id]);
        const loginForTokenA = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
            email: validEmailA,
            password: validPassword
        });
        tokenA = loginForTokenA.data?.data?.token;
    }

    // 3. Password is not returned in the response
    const passwordAbsent =
      userA &&
      userA.password === undefined &&
      regResA.data?.password === undefined;
    recordResult(
      3,
      'Plaintext password is not returned in registration response',
      passwordAbsent,
      'Password field found in response'
    );

    // 4. Password hash is not exposed
    const hashAbsent = userA && userA.password_hash === undefined;
    recordResult(
      4,
      'Password hash is not exposed in registration response',
      hashAbsent,
      'password_hash found in user payload'
    );

    // 5. Duplicate email is rejected
    const dupRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: validEmailA,
      password: validPassword,
      full_name: 'Duplicate Alice'
    });
    recordResult(
      5,
      'Duplicate email registration is rejected with 409 Conflict',
      dupRes.statusCode === 409 && dupRes.data?.success === false,
      `Status: ${dupRes.statusCode}, Body: ${JSON.stringify(dupRes.data)}`
    );

    // 6. Missing email is rejected
    const noEmailRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      password: validPassword,
      full_name: 'No Email User'
    });
    recordResult(
      6,
      'Missing email is rejected with 400 Bad Request',
      noEmailRes.statusCode === 400 && noEmailRes.data?.success === false,
      `Status: ${noEmailRes.statusCode}`
    );

    // 7. Initial registration without password initiates email-first flow (201 Created)
    const noPassRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: `nopass_${uniqueSuffix}@example.com`,
      full_name: 'No Pass User'
    });
    recordResult(
      7,
      'Initial registration without password initiates email-first flow (201 Created)',
      noPassRes.statusCode === 201 && noPassRes.data?.success === true,
      `Status: ${noPassRes.statusCode}`
    );

    // 8. Missing full name is rejected if required
    const noNameRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: `noname_${uniqueSuffix}@example.com`,
      password: validPassword
    });
    recordResult(
      8,
      'Missing full name is rejected with 400 Bad Request',
      noNameRes.statusCode === 400 && noNameRes.data?.success === false,
      `Status: ${noNameRes.statusCode}`
    );

    // 9. Invalid email format is rejected
    const badEmailRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: 'not-a-valid-email',
      password: validPassword,
      full_name: 'Invalid Email User'
    });
    recordResult(
      9,
      'Invalid email format is rejected with 400 Bad Request',
      badEmailRes.statusCode === 400 && badEmailRes.data?.message?.includes('valid email'),
      `Status: ${badEmailRes.statusCode}, Msg: ${badEmailRes.data?.message}`
    );

    // 10. Short password is rejected according to existing rules (< 6 characters)
    const shortPassRes = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: `shortpass_${uniqueSuffix}@example.com`,
      password: '12345',
      full_name: 'Short Password User'
    });
    recordResult(
      10,
      'Short password (< 6 chars) is rejected with 400 Bad Request',
      shortPassRes.statusCode === 400 && shortPassRes.data?.message?.includes('6 characters'),
      `Status: ${shortPassRes.statusCode}, Msg: ${shortPassRes.data?.message}`
    );

    // Register User B for multi-user tests
    const regResB = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
      email: validEmailB,
      password: validPassword,
      full_name: fullNameB
    });
    userB = regResB.data?.data?.user;
    if (userB?.id) {
        createdUserIds.push(userB.id);
        await pool.query('UPDATE users SET is_verified = TRUE WHERE id = ?', [userB.id]);
        const loginForTokenB = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
            email: validEmailB,
            password: validPassword
        });
        tokenB = loginForTokenB.data?.data?.token;
    }

    // ----------------------------------------------------
    // LOGIN
    // ----------------------------------------------------

    // 11. Valid credentials succeed
    const loginRes = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: validEmailA,
      password: validPassword
    });
    recordResult(
      11,
      'Valid login credentials succeed with 200 OK',
      loginRes.statusCode === 200 && loginRes.data?.success === true,
      `Status: ${loginRes.statusCode}`
    );

    // 12. JWT token is returned
    const returnedToken = loginRes.data?.data?.token;
    const isTokenFormat =
      typeof returnedToken === 'string' && returnedToken.split('.').length === 3;
    recordResult(
      12,
      'Valid JWT token string (3 dot-separated segments) is returned on login',
      isTokenFormat,
      `Token: ${returnedToken}`
    );

    // 13. Invalid password fails
    const badPassRes = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: validEmailA,
      password: 'wrongPasswordXYZ'
    });
    recordResult(
      13,
      'Invalid password fails with 401 Unauthorized',
      badPassRes.statusCode === 401 && badPassRes.data?.success === false,
      `Status: ${badPassRes.statusCode}`
    );

    // 14. Unknown email fails
    const unknownEmailRes = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: `nonexistent_${uniqueSuffix}@example.com`,
      password: validPassword
    });
    recordResult(
      14,
      'Unknown email fails with 401 Unauthorized',
      unknownEmailRes.statusCode === 401 && unknownEmailRes.data?.success === false,
      `Status: ${unknownEmailRes.statusCode}`
    );

    // 15. Response does not reveal whether the email exists
    const messageIdentical =
      badPassRes.data?.message === unknownEmailRes.data?.message &&
      badPassRes.data?.message === 'Invalid email or password';
    recordResult(
      15,
      'Response does not reveal whether the email exists (constant 401 message)',
      messageIdentical,
      `BadPass: "${badPassRes.data?.message}", UnknownEmail: "${unknownEmailRes.data?.message}"`
    );

    // 16. Password hash is never returned in login response
    const loginHashAbsent = loginRes.data?.data?.user?.password_hash === undefined;
    recordResult(
      16,
      'Password hash is never returned in login response',
      loginHashAbsent,
      'password_hash found in login user payload'
    );

    // ----------------------------------------------------
    // AUTH MIDDLEWARE
    // ----------------------------------------------------

    // 17. Missing Authorization header is rejected
    const noAuthHeaderRes = await requestJson('http://localhost:5001/api/auth/me', 'GET');
    recordResult(
      17,
      'Missing Authorization header is rejected with 401 Unauthorized',
      noAuthHeaderRes.statusCode === 401 &&
        noAuthHeaderRes.data?.message?.includes('Authentication required'),
      `Status: ${noAuthHeaderRes.statusCode}`
    );

    // 18. Wrong authorization scheme is rejected
    const basicAuthRes = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      null,
      { Authorization: 'Basic dXNlcjpwYXNz' }
    );
    recordResult(
      18,
      'Wrong authorization scheme (Basic) is rejected with 401 Unauthorized',
      basicAuthRes.statusCode === 401 &&
        basicAuthRes.data?.message?.includes('Bearer'),
      `Status: ${basicAuthRes.statusCode}`
    );

    // 19. Empty Bearer token is rejected
    const emptyBearerRes = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      null,
      { Authorization: 'Bearer    ' }
    );
    recordResult(
      19,
      'Empty Bearer token is rejected with 401 Unauthorized',
      emptyBearerRes.statusCode === 401,
      `Status: ${emptyBearerRes.statusCode}`
    );

    // 20. Malformed JWT is rejected
    const malformedTokenRes = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      'not.a.valid.jwt.payload'
    );
    recordResult(
      20,
      'Malformed JWT is rejected with 401 Unauthorized',
      malformedTokenRes.statusCode === 401 &&
        malformedTokenRes.data?.message?.includes('Malformed'),
      `Status: ${malformedTokenRes.statusCode}, Msg: ${malformedTokenRes.data?.message}`
    );

    // 21. Invalid JWT signature is rejected
    const forgedToken = jwt.sign({ userId: userA.id }, 'completely_wrong_secret_key');
    const forgedRes = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      forgedToken
    );
    recordResult(
      21,
      'JWT with invalid signature is rejected with 401 Unauthorized',
      forgedRes.statusCode === 401,
      `Status: ${forgedRes.statusCode}`
    );

    // 22. Expired JWT is rejected
    const expiredToken = jwt.sign({ userId: userA.id }, jwtConfig.secret, { expiresIn: -10 });
    const expiredRes = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      expiredToken
    );
    recordResult(
      22,
      'Expired JWT is rejected with 401 Unauthorized',
      expiredRes.statusCode === 401 &&
        expiredRes.data?.message?.includes('expired'),
      `Status: ${expiredRes.statusCode}, Msg: ${expiredRes.data?.message}`
    );

    // 23. Valid JWT authenticates successfully
    const meResA = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      tokenA
    );
    recordResult(
      23,
      'Valid JWT authenticates successfully with 200 OK',
      meResA.statusCode === 200 && meResA.data?.success === true,
      `Status: ${meResA.statusCode}`
    );

    // 24. Authenticated user ID is correctly populated
    recordResult(
      24,
      'Authenticated user ID matches token identity',
      meResA.data?.data?.id === userA.id,
      `Expected ${userA.id}, got ${meResA.data?.data?.id}`
    );

    // ----------------------------------------------------
    // USER ISOLATION
    // ----------------------------------------------------

    // 25. Authenticated user cannot access another user's protected data
    const meResB = await requestJson(
      'http://localhost:5001/api/auth/me',
      'GET',
      null,
      tokenB
    );
    const isolatedCorrectly =
      meResA.data?.data?.id === userA.id &&
      meResB.data?.data?.id === userB.id &&
      meResA.data?.data?.id !== meResB.data?.data?.id &&
      meResA.data?.data?.email === validEmailA &&
      meResB.data?.data?.email === validEmailB;
    recordResult(
      25,
      'User isolation: Token A retrieves only User A, Token B retrieves only User B',
      isolatedCorrectly,
      `A: ${meResA.data?.data?.id}, B: ${meResB.data?.data?.id}`
    );

    // ----------------------------------------------------
    // SECURITY
    // ----------------------------------------------------

    // 26. Password hash is never included in user-facing responses
    const meHashAbsent = meResA.data?.data?.password_hash === undefined;
    recordResult(
      26,
      'Password hash is never included in /api/auth/me response',
      meHashAbsent,
      'password_hash exposed in /api/auth/me'
    );

    // 27. JWT secret/configuration is never returned
    const serializedResponses = JSON.stringify([regResA.data, loginRes.data, meResA.data]);
    const noSecretExposed =
      !serializedResponses.includes(jwtConfig.secret) &&
      !serializedResponses.toLowerCase().includes('jwt_secret');
    recordResult(
      27,
      'JWT secret is never exposed in any auth response',
      noSecretExposed,
      'JWT secret found in responses'
    );

    // 28. Authentication errors do not expose stack traces
    const errorResponses = [
      noAuthHeaderRes.data,
      basicAuthRes.data,
      malformedTokenRes.data,
      forgedRes.data,
      expiredRes.data,
      badPassRes.data,
      unknownEmailRes.data
    ];
    const noStackTraces = errorResponses.every(
      (resp) => !JSON.stringify(resp).includes('    at ') && !resp.stack
    );
    recordResult(
      28,
      'Authentication errors do not expose stack traces to client',
      noStackTraces,
      'Stack trace detected in error payload'
    );

    // 29. Authentication errors do not expose SQL/database details
    const noSqlExposed = errorResponses.every(
      (resp) =>
        !JSON.stringify(resp).toLowerCase().includes('sqlstate') &&
        !JSON.stringify(resp).toLowerCase().includes('syntax error') &&
        !JSON.stringify(resp).toLowerCase().includes('select ')
    );
    recordResult(
      29,
      'Authentication errors do not expose SQL or database details',
      noSqlExposed,
      'SQL details detected in error payload'
    );

  } catch (error) {
    console.error('Unexpected exception during Authentication test suite:', error);
    failed++;
  } finally {
    // Clean up created test accounts and cascade dependencies
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id IN (?)', [createdUserIds]);
      }
    } catch (cleanupErr) {
      console.error('Failed to clean up test users:', cleanupErr.message);
    }

    if (serverInstance) {
      serverInstance.close();
    }
    await pool.end();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAuthenticationTestSuite();
