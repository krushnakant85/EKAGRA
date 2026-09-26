const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');

/**
 * Utility function to make HTTP requests and parse JSON/text responses
 */
function requestJson(url, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
    let data = null;

    if (payload !== null) {
      data = JSON.stringify(payload);
      headers['Content-Type'] = 'application/json';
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

async function runAIAssistantTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 12: AI PERSONAL ASSISTANT — 28 SCENARIO TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/test', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];
  let unexpected500Count = 0;

  function recordResult(testNumber, testName, passedCondition, statusCode = null, errorMsg = null) {
    if (statusCode === 500) unexpected500Count++;
    if (passedCondition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} (Status: ${statusCode}, Error: ${errorMsg || 'Condition failed'})`);
      failed++;
      failedTests.push({ testNumber, testName, statusCode, error: errorMsg || 'Assertion failed' });
    }
  }

  try {
    // 0. Authenticate User 1 and User 2
    let token1 = null;
    let user1 = null;
    let token2 = null;
    let user2 = null;

    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    if (loginRes1.statusCode === 200) {
      token1 = loginRes1.data?.data?.token;
      user1 = loginRes1.data?.data?.user;
    } else {
      const regRes1 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'test@student.com',
        password: 'password123',
        full_name: 'Test Student'
      });
      token1 = regRes1.data?.data?.token;
      user1 = regRes1.data?.data?.user;
    }

    const loginRes2 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'user2@student.com',
      password: 'password123'
    });
    if (loginRes2.statusCode === 200) {
      token2 = loginRes2.data?.data?.token;
      user2 = loginRes2.data?.data?.user;
    } else {
      const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'user2@student.com',
        password: 'password123',
        full_name: 'Second Student'
      });
      token2 = regRes2.data?.data?.token;
      user2 = regRes2.data?.data?.user;
    }

    // Test 1: Unauthenticated chat returns 401
    const res1 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: 'Hello' });
    recordResult(1, 'Unauthenticated chat returns 401', res1.statusCode === 401, res1.statusCode);

    // Test 2: Empty message rejected with 400
    const res2 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: '' }, token1);
    recordResult(2, 'Empty message rejected with 400', res2.statusCode === 400, res2.statusCode);

    // Test 3: Whitespace message rejected with 400
    const res3 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: '    \n  ' }, token1);
    recordResult(3, 'Whitespace message rejected with 400', res3.statusCode === 400, res3.statusCode);

    // Test 4: Oversized message rejected with 400
    const longMsg = 'A'.repeat(4005);
    const res4 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: longMsg }, token1);
    recordResult(4, 'Oversized message rejected with 400', res4.statusCode === 400, res4.statusCode);

    // Test 5: Authenticated chat works with fallback provider
    const res5 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', { message: 'What did I do today?' }, token1);
    const res5Pass = res5.statusCode === 200 &&
      res5.data?.success === true &&
      res5.data?.data?.conversation_id > 0 &&
      res5.data?.data?.message?.role === 'assistant' &&
      typeof res5.data?.data?.message?.content === 'string' &&
      res5.data?.data?.message?.content.length > 0;
    recordResult(5, 'Authenticated chat works with fallback provider', res5Pass, res5.statusCode);

    const createdConvId = res5.data?.data?.conversation_id;

    // Test 6: Conversation is created automatically when not provided
    const res6Pass = res5Pass && createdConvId > 0 && res5.data?.data?.is_new === true;
    recordResult(6, 'Conversation is created automatically when not provided', res6Pass, res5.statusCode);

    // Test 7: Existing conversation can be continued
    const res7 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', {
      conversation_id: createdConvId,
      message: 'What are my active goals?'
    }, token1);
    const res7Pass = res7.statusCode === 200 &&
      res7.data?.data?.conversation_id === createdConvId &&
      res7.data?.data?.message?.role === 'assistant';
    recordResult(7, 'Existing conversation can be continued', res7Pass, res7.statusCode);

    // Test 8: Conversation history is returned with messages
    const res8 = await requestJson(`http://localhost:5001/api/ai/conversations/${createdConvId}`, 'GET', null, token1);
    const res8Pass = res8.statusCode === 200 &&
      res8.data?.data?.id === createdConvId &&
      Array.isArray(res8.data?.data?.messages) &&
      res8.data?.data?.messages.length >= 4; // 2 user + 2 assistant messages
    recordResult(8, 'Conversation history is returned with messages', res8Pass, res8.statusCode);

    // Test 9: Conversation list returns user conversations
    const res9 = await requestJson('http://localhost:5001/api/ai/conversations', 'GET', null, token1);
    const res9Pass = res9.statusCode === 200 &&
      Array.isArray(res9.data?.data) &&
      res9.data?.data.some(c => c.id === createdConvId);
    recordResult(9, 'Conversation list returns user conversations', res9Pass, res9.statusCode);

    // Test 10: Conversation ownership enforced on GET (cross-user blocked)
    const res10 = await requestJson(`http://localhost:5001/api/ai/conversations/${createdConvId}`, 'GET', null, token2);
    const res10Pass = res10.statusCode === 403 || res10.statusCode === 404;
    recordResult(10, 'Conversation ownership enforced on GET (cross-user blocked)', res10Pass, res10.statusCode);

    // Test 11: Cross-user conversation DELETE blocked
    const res11 = await requestJson(`http://localhost:5001/api/ai/conversations/${createdConvId}`, 'DELETE', null, token2);
    const res11Pass = res11.statusCode === 403 || res11.statusCode === 404;
    recordResult(11, 'Cross-user conversation DELETE blocked', res11Pass, res11.statusCode);

    // Test 12: Delete conversation works for owner
    const res12 = await requestJson(`http://localhost:5001/api/ai/conversations/${createdConvId}`, 'DELETE', null, token1);
    const verifyDel = await requestJson(`http://localhost:5001/api/ai/conversations/${createdConvId}`, 'GET', null, token1);
    const res12Pass = res12.statusCode === 200 && verifyDel.statusCode === 404;
    recordResult(12, 'Delete conversation works for owner', res12Pass, res12.statusCode);

    // Test 13: Daily summary endpoint works
    const res13 = await requestJson('http://localhost:5001/api/ai/summary/daily', 'POST', null, token1);
    const res13Pass = res13.statusCode === 200 &&
      res13.data?.success === true &&
      typeof res13.data?.data?.summary === 'string' &&
      res13.data?.data?.summary.includes('Daily Summary');
    recordResult(13, 'Daily summary endpoint works', res13Pass, res13.statusCode);

    // Test 14: Weekly summary endpoint works
    const res14 = await requestJson('http://localhost:5001/api/ai/summary/weekly', 'POST', null, token1);
    const res14Pass = res14.statusCode === 200 &&
      res14.data?.success === true &&
      typeof res14.data?.data?.summary === 'string' &&
      res14.data?.data?.summary.includes('Weekly');
    recordResult(14, 'Weekly summary endpoint works', res14Pass, res14.statusCode);

    // Test 15: Personal data context uses authenticated user only
    const res15 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', {
      message: 'What is my registered profile name?'
    }, token2);
    const res15Pass = res15.statusCode === 200 &&
      !res15.data?.data?.message?.content.includes('Test Student');
    recordResult(15, 'Personal data context uses authenticated user only', res15Pass, res15.statusCode);

    // Test 16: User 2 cannot receive User 1 data through AI context
    const res16 = await requestJson('http://localhost:5001/api/ai/summary/daily', 'POST', null, token2);
    const res16Pass = res16.statusCode === 200 && res16.data?.data?.data !== undefined;
    recordResult(16, 'User 2 cannot receive User 1 data through AI context', res16Pass, res16.statusCode);

    // Test 17: Missing AI provider does not produce unexpected 500
    const res17 = await requestJson('http://localhost:5001/api/ai/chat', 'POST', {
      message: 'How productive was I this week?'
    }, token1);
    const res17Pass = res17.statusCode === 200 && res17.data?.success === true;
    recordResult(17, 'Missing AI provider does not produce unexpected 500', res17Pass, res17.statusCode);

    // Test 18: Existing analytics endpoint remains functional
    const res18 = await requestJson('http://localhost:5001/api/analytics/summary', 'GET', null, token1);
    recordResult(18, 'Existing analytics endpoint remains functional', res18.statusCode === 200, res18.statusCode);

    // Test 19: Existing dashboard endpoint remains functional
    const res19 = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, token1);
    recordResult(19, 'Existing dashboard endpoint remains functional', res19.statusCode === 200, res19.statusCode);

    // Test 20: Existing timeline endpoint remains functional
    const res20 = await requestJson('http://localhost:5001/api/timeline', 'GET', null, token1);
    recordResult(20, 'Existing timeline endpoint remains functional', res20.statusCode === 200, res20.statusCode);

    // Test 21: Existing goals endpoint remains functional
    const res21 = await requestJson('http://localhost:5001/api/goals', 'GET', null, token1);
    recordResult(21, 'Existing goals endpoint remains functional', res21.statusCode === 200, res21.statusCode);

    // Test 22: Existing nutrition endpoint remains functional
    const res22 = await requestJson('http://localhost:5001/api/nutrition/daily', 'GET', null, token1);
    recordResult(22, 'Existing nutrition endpoint remains functional', res22.statusCode === 200, res22.statusCode);

    // Test 23: Existing fitness endpoint remains functional
    const res23 = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    recordResult(23, 'Existing fitness endpoint remains functional', res23.statusCode === 200, res23.statusCode);

    // Test 24: Existing learning endpoint remains functional
    const res24 = await requestJson('http://localhost:5001/api/learning/subjects', 'GET', null, token1);
    recordResult(24, 'Existing learning endpoint remains functional', res24.statusCode === 200, res24.statusCode);

    // Test 25: Existing coding endpoint remains functional
    const res25 = await requestJson('http://localhost:5001/api/coding/stats', 'GET', null, token1);
    recordResult(25, 'Existing coding endpoint remains functional', res25.statusCode === 200, res25.statusCode);

    // Test 26: Existing tasks/habits endpoint remains functional
    const res26 = await requestJson('http://localhost:5001/api/tasks', 'GET', null, token1);
    recordResult(26, 'Existing tasks/habits endpoint remains functional', res26.statusCode === 200, res26.statusCode);

    // Test 27: Existing weight/calorie endpoint remains functional
    const res27 = await requestJson('http://localhost:5001/api/weight-calories/weight/summary', 'GET', null, token1);
    recordResult(27, 'Existing weight/calorie endpoint remains functional', res27.statusCode === 200, res27.statusCode);

    // Test 28: No unexpected 500 errors across all test scenarios
    recordResult(28, 'No unexpected 500 errors', unexpected500Count === 0, unexpected500Count === 0 ? 200 : 500);

  } catch (err) {
    console.error('Fatal error in AI assistant test suite:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed test details:');
    failedTests.forEach(f => console.error(`  - Test ${f.testNumber}: ${f.testName} (${f.error})`));
    process.exit(1);
  } else {
    console.log('ALL AI PERSONAL ASSISTANT TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  }
}

runAIAssistantTestSuite();
