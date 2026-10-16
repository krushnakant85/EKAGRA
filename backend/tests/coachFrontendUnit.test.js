/**
 * EKAGRA AI Coach - Frontend Unit Tests
 * Module 26: DHRUV AI Coach UI
 *
 * Tests:
 * 1. Safe Markdown Renderer Sanitization:
 *    - <img src=x onerror=alert(1)> and script tag payloads (proof of XSS prevention)
 *    - Bold formatting (**text**)
 *    - Inline code (`code`)
 *    - Code blocks (```lang ... ```)
 *    - Markdown tables (| col | col |)
 *    - Unordered and ordered lists (- item, 1. item)
 *    - Safe links vs malicious javascript: links
 * 2. LocalStorage ChatStorageManager & Quota Fallback:
 *    - State persistence and loading
 *    - Bounded chat limit (max 30 chats, max 100 messages)
 *    - QuotaExceededError recovery: pruning older chats and trimming message histories
 */

import assert from 'node:assert';

// Setup Mock DOM Environment for Node.js
class MockNode {
  constructor(nodeType, nodeName) {
    this.nodeType = nodeType; // 1 = Element, 3 = Text
    this.nodeName = nodeName || (nodeType === 3 ? '#text' : 'DIV');
    this.tagName = this.nodeName.toUpperCase();
    this.childNodes = [];
    this._textContent = '';
    this.attributes = {};
    this.className = '';
    this.style = {};
  }

  get firstChild() {
    return this.childNodes[0] || null;
  }

  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }

  appendChild(child) {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceWith(newNode) {
    if (!this.parentNode) return;
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx !== -1) {
      this.parentNode.childNodes[idx] = newNode;
      newNode.parentNode = this.parentNode;
      this.parentNode = null;
    }
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return this.attributes[name] || null;
  }

  get textContent() {
    if (this.nodeType === 3) return this._textContent;
    return this.childNodes.map((c) => c.textContent).join('');
  }

  set textContent(val) {
    this._textContent = String(val);
    this.childNodes = [];
    if (this.nodeType !== 3 && val) {
      const textNode = new MockNode(3, '#text');
      textNode._textContent = String(val);
      textNode.parentNode = this;
      this.childNodes.push(textNode);
    }
  }

  // Helper for tests to inspect tag types in subtree
  findTags(tagName) {
    const target = tagName.toUpperCase();
    const results = [];
    const walk = (node) => {
      if (node.nodeType === 1 && node.tagName === target) {
        results.push(node);
      }
      (node.childNodes || []).forEach(walk);
    };
    walk(this);
    return results;
  }
}

global.document = {
  readyState: 'complete',
  createElement(tag) {
    return new MockNode(1, tag.toUpperCase());
  },
  createElementNS(ns, tag) {
    return new MockNode(1, tag.toUpperCase());
  },
  createTextNode(text) {
    const node = new MockNode(3, '#text');
    node._textContent = String(text);
    return node;
  },
  getElementById() {
    return null;
  },
  querySelector() {
    return null;
  },
  querySelectorAll() {
    return [];
  },
  addEventListener() {}
};

global.window = {
  location: { href: '' }
};

// Mock LocalStorage
class MockLocalStorage {
  constructor() {
    this.store = new Map();
    this.shouldThrowQuota = false;
  }
  getItem(key) {
    return this.store.get(key) || null;
  }
  setItem(key, value) {
    if (this.shouldThrowQuota) {
      const err = new Error('QuotaExceededError: DOMException 22');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

const mockStorage = new MockLocalStorage();
global.localStorage = mockStorage;

// Import our view modules
const { renderMarkdownSafe, ChatStorageManager, CoachViewController } = await import('../../frontend/js/views/coachView.js');
const { coachApi } = await import('../../frontend/js/services/coachApi.js');
const { DEMO_FIXTURE_BLOCKS, DEMO_ZERO_CHART_BLOCK, getDemoResponse } = await import('../../frontend/dev/coachFixtures.js');

console.log('----------------------------------------------------');
console.log('RUNNING AI COACH FRONTEND UNIT TESTS');
console.log('----------------------------------------------------');

let passedTests = 0;
let totalTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${testName}`);
    console.error(err);
  }
}

// -----------------------------------------------------------------------------
// 1. Markdown Sanitization Tests (XSS Prevention)
// -----------------------------------------------------------------------------

runTest('Sanitization: <img onerror> payload produces NO img elements or executable script', () => {
  const container = document.createElement('div');
  const maliciousInput = 'Look at this picture: <img src="x" onerror="window.__pwned = true;">';

  renderMarkdownSafe(container, maliciousInput);

  // Assert that no <img> element was ever created in the DOM
  const imgTags = container.findTags('img');
  assert.strictEqual(imgTags.length, 0, 'No <img> tags must exist in rendered container');

  // Assert that raw text contains the payload inertly as textContent
  assert.ok(container.textContent.includes('<img src="x" onerror="window.__pwned = true;">'));
  assert.strictEqual(global.window.__pwned, undefined, 'Window must not have been pwned');
});

runTest('Sanitization: <script> tag payload is rendered inertly as text', () => {
  const container = document.createElement('div');
  const scriptInput = '<script>alert("hacked")</script>';

  renderMarkdownSafe(container, scriptInput);

  const scriptTags = container.findTags('script');
  assert.strictEqual(scriptTags.length, 0, 'No <script> tags must exist in rendered container');
  assert.strictEqual(container.textContent, '<script>alert("hacked")</script>');
});

runTest('Formatting: **bold text** creates strong element', () => {
  const container = document.createElement('div');
  renderMarkdownSafe(container, 'This is **essential study time** for your exam.');

  const strongTags = container.findTags('strong');
  assert.strictEqual(strongTags.length, 1);
  assert.strictEqual(strongTags[0].textContent, 'essential study time');
  assert.strictEqual(container.textContent, 'This is essential study time for your exam.');
});

runTest('Formatting: `inline code` creates code element', () => {
  const container = document.createElement('div');
  renderMarkdownSafe(container, 'Use `console.log(data)` to inspect responses.');

  const codeTags = container.findTags('code');
  assert.strictEqual(codeTags.length, 1);
  assert.strictEqual(codeTags[0].textContent, 'console.log(data)');
});

runTest('Formatting: Code blocks create pre and code with class', () => {
  const container = document.createElement('div');
  const codeBlockInput = '```javascript\nfunction study() {\n  return 42;\n}\n```';
  renderMarkdownSafe(container, codeBlockInput);

  const preTags = container.findTags('pre');
  const codeTags = container.findTags('code');
  assert.strictEqual(preTags.length, 1);
  assert.strictEqual(codeTags.length, 1);
  assert.strictEqual(codeTags[0].className, 'language-javascript');
  assert.ok(codeTags[0].textContent.includes('function study()'));
});

runTest('Formatting: Tables create table, thead, and tbody with cells', () => {
  const container = document.createElement('div');
  const tableInput = '| Day | Hours |\n| --- | --- |\n| Mon | 2h |\n| Tue | 3h |';
  renderMarkdownSafe(container, tableInput);

  const tables = container.findTags('table');
  const ths = container.findTags('th');
  const tds = container.findTags('td');

  assert.strictEqual(tables.length, 1);
  assert.strictEqual(ths.length, 2);
  assert.strictEqual(tds.length, 4);
  assert.strictEqual(ths[0].textContent, 'Day');
  assert.strictEqual(ths[1].textContent, 'Hours');
  assert.strictEqual(tds[0].textContent, 'Mon');
  assert.strictEqual(tds[1].textContent, '2h');
  assert.strictEqual(tds[2].textContent, 'Tue');
  assert.strictEqual(tds[3].textContent, '3h');
});

runTest('Formatting: Bullet and Numbered lists render ul and ol', () => {
  const container = document.createElement('div');
  const listInput = '- Review Chapter 3\n- Practice Dijkstra algorithm\n- 20 pushups';
  renderMarkdownSafe(container, listInput);

  const uls = container.findTags('ul');
  const lis = container.findTags('li');
  assert.strictEqual(uls.length, 1);
  assert.strictEqual(lis.length, 3);
  assert.strictEqual(lis[0].textContent, 'Review Chapter 3');
});

runTest('Formatting: Safe links allow https, reject javascript: links', () => {
  const container = document.createElement('div');
  const linkInput = 'Check [Documentation](https://ekagra.dev/docs) and [Attack](javascript:alert(1))';
  renderMarkdownSafe(container, linkInput);

  const aTags = container.findTags('a');
  assert.strictEqual(aTags.length, 1, 'Only the safe https link must be created as <a>');
  assert.strictEqual(aTags[0].getAttribute('href'), 'https://ekagra.dev/docs');
  assert.strictEqual(aTags[0].textContent, 'Documentation');

  // The malicious link must be plain text without an <a> tag
  assert.ok(container.textContent.includes('Attack'));
  assert.strictEqual(container.findTags('a').some((a) => a.getAttribute('href')?.startsWith('javascript')), false);
});

// -----------------------------------------------------------------------------
// 2. ChatStorageManager & Quota Fallback Tests
// -----------------------------------------------------------------------------

runTest('ChatStorageManager: saves and loads initial multi-chat state', () => {
  mockStorage.clear();
  const manager = new ChatStorageManager('user_101');
  const state = manager.loadState();

  assert.ok(state.activeChatId);
  assert.strictEqual(state.chats.length, 1);
  assert.strictEqual(state.chats[0].title, 'New conversation');

  state.chats[0].title = 'Calculus Prep';
  state.chats[0].messages.push({ role: 'user', content: 'Explain derivatives' });
  manager.saveState(state);

  const reloaded = manager.loadState();
  assert.strictEqual(reloaded.chats[0].title, 'Calculus Prep');
  assert.strictEqual(reloaded.chats[0].messages.length, 1);
});

runTest('ChatStorageManager: enforces max 30 chats and max 100 messages limits', () => {
  mockStorage.clear();
  const manager = new ChatStorageManager('user_102');
  const state = manager.createInitialState();

  // Create 35 chats
  for (let i = 0; i < 35; i++) {
    state.chats.push({
      id: `chat_${i}`,
      title: `Chat ${i}`,
      createdAt: Date.now() - i * 1000,
      messages: []
    });
  }

  // Add 120 messages to first chat
  for (let m = 0; m < 120; m++) {
    state.chats[0].messages.push({ role: 'user', content: `Message ${m}` });
  }

  manager.saveState(state);

  const reloaded = manager.loadState();
  assert.strictEqual(reloaded.chats.length, 30, 'Chats must be capped at 30');
  assert.strictEqual(reloaded.chats[0].messages.length, 100, 'Messages per chat must be capped at 100');
});

runTest('ChatStorageManager: QuotaExceededError triggers graceful fallback pruning', () => {
  mockStorage.clear();
  const manager = new ChatStorageManager('user_103');
  const state = manager.createInitialState();

  // Populate 20 chats with 50 messages each
  for (let i = 0; i < 20; i++) {
    const msgs = [];
    for (let m = 0; m < 50; m++) {
      msgs.push({ role: 'user', content: `Long simulated message ${m} on study algorithms` });
    }
    state.chats.push({
      id: `chat_${i}`,
      title: `Chat ${i}`,
      createdAt: Date.now() - i * 5000,
      messages: msgs
    });
  }

  // Simulate quota failure on first setItem attempt
  let attempt = 0;
  mockStorage.setItem = function (key, value) {
    attempt++;
    if (attempt === 1) {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.store.set(key, String(value));
  };

  // Calling saveState will catch QuotaExceededError and execute handleQuotaExceeded
  manager.saveState(state);

  const reloaded = manager.loadState();
  assert.ok(reloaded.chats.length <= 10, 'Pruned chats must be 10 or fewer');
  reloaded.chats.forEach((chat) => {
    assert.ok(chat.messages.length <= 30, 'Pruned messages per chat must be 30 or fewer');
  });
});

// -----------------------------------------------------------------------------
// 3. Mini-Chart 0-State & Bars Rendering Tests
// -----------------------------------------------------------------------------

runTest('Mini-Chart: renders active sparkline bars when values are non-zero', () => {
  const controller = new CoachViewController();
  const activeChartBlock = DEMO_FIXTURE_BLOCKS.find((b) => b.type === 'mini-chart');
  assert.ok(activeChartBlock, 'Demo fixture should contain a mini-chart block');

  const rendered = controller.renderRichBlock(activeChartBlock);
  assert.ok(rendered, 'renderRichBlock must return an element for mini-chart');
  assert.strictEqual(rendered.className, 'mini-chart-block');

  const emptyStates = rendered.findTags('div').filter((d) => d.className === 'mini-chart-empty-state');
  assert.strictEqual(emptyStates.length, 0, 'No empty state should be rendered when bars have values');

  const fills = rendered.findTags('div').filter((d) => d.className === 'mini-bar-fill');
  assert.strictEqual(fills.length, 7, 'Must render 7 mini-bar fills for 7 days');
});

runTest('Mini-Chart 0-State: renders "No sessions this week" when all seven values are 0', () => {
  const controller = new CoachViewController();
  const rendered = controller.renderRichBlock(DEMO_ZERO_CHART_BLOCK);

  assert.ok(rendered, 'renderRichBlock must return an element for zero mini-chart');
  const emptyStates = rendered.findTags('div').filter((d) => d.className === 'mini-chart-empty-state');
  assert.strictEqual(emptyStates.length, 1, 'Must render exactly one mini-chart-empty-state');
  assert.strictEqual(emptyStates[0].textContent, 'No sessions this week');

  const fills = rendered.findTags('div').filter((d) => d.className === 'mini-bar-fill');
  assert.strictEqual(fills.length, 0, 'No bar fills should exist when all values are 0');
});

// -----------------------------------------------------------------------------
// 4. Dev Fixtures Isolation & Production API Grounding Tests
// -----------------------------------------------------------------------------

runTest('Fixtures: getDemoResponse uses source="demo" and badge="Demo data", never "Based on your data"', () => {
  const demoResp = getDemoResponse('Explain my week');
  assert.strictEqual(demoResp.source, 'demo');
  assert.strictEqual(demoResp.badge, 'Demo data');
  assert.notStrictEqual(demoResp.badge, 'Based on your data', 'Fixtures must NEVER carry "Based on your data" badge');
  assert.ok(Array.isArray(demoResp.blocks) && demoResp.blocks.length >= 4, 'Demo fixtures must provide rich blocks');
});

runTest('Production coachApi: enrichResponse renders plain text (blocks=[]) when API has no blocks', () => {
  const mockApiPayload = {
    reply: 'Focus on 3 Pomodoros today.',
    source: 'deterministic',
    has_data: true
  };
  const enriched = coachApi.enrichResponse(mockApiPayload, 'Explain study');
  assert.deepStrictEqual(enriched.blocks, [], 'Production enrichment must not inject mock blocks');
  assert.strictEqual(enriched.source, 'data');
  assert.strictEqual(enriched.badge, 'Based on your data');
});

runTest('Production coachApi: enrichResponse omits "Based on your data" badge when has_data is false', () => {
  const emptyPayload = {
    reply: 'Log 3 more days of study to see trends.',
    source: 'data',
    has_data: false
  };
  const enriched = coachApi.enrichResponse(emptyPayload, 'Explain study');
  assert.strictEqual(enriched.source, null, 'Must omit data source when has_data is false');
  assert.strictEqual(enriched.badge, null, 'Must omit data badge when has_data is false');
  assert.deepStrictEqual(enriched.blocks, []);
});

runTest('Production coachApi: greeting reply gets NO badge and NO data source', () => {
  const greetingPayload = {
    reply: 'Hello! I am DHRUV, your EKAGRA AI Coach. Try one of these:',
    source: null,
    badge: null,
    intent: 'greeting',
    suggested_prompts: [
      'Explain my progress this week.',
      'Manage my study time.',
      'Explain my habit consistency.'
    ]
  };
  const enriched = coachApi.enrichResponse(greetingPayload, 'hi');
  assert.strictEqual(enriched.source, null, 'Greeting must have no data source');
  assert.strictEqual(enriched.badge, null, 'Greeting must have no badge');
  assert.deepStrictEqual(enriched.followUps, greetingPayload.suggested_prompts, 'Text chips and follow-up chips must match');
});

runTest('Production coachApi: unknown-intent reply gets NO badge and NO data source', () => {
  const unknownPayload = {
    reply: 'I can help with study, coding, tasks and habits, goals, fitness and nutrition. Try one of these:',
    source: null,
    badge: null,
    intent: 'unknown',
    suggested_prompts: [
      'Explain my progress this week.',
      'Help me understand my workout progress.',
      'Help me choose my top three priorities.'
    ]
  };
  const enriched = coachApi.enrichResponse(unknownPayload, 'What is quantum physics?');
  assert.strictEqual(enriched.source, null, 'Unknown intent must have no data source');
  assert.strictEqual(enriched.badge, null, 'Unknown intent must have no badge');
  assert.deepStrictEqual(enriched.followUps, unknownPayload.suggested_prompts, 'Text chips and follow-up chips must match');
});

runTest('Production coachApi: error messages get NO badge', () => {
  const errorPayload = {
    error: 'Failed to process request',
    source: 'data',
    reply: 'An error occurred'
  };
  const enriched = coachApi.enrichResponse(errorPayload, 'test');
  assert.strictEqual(enriched.badge, null, 'Error replies must get NO badge');
  assert.strictEqual(enriched.source, null);
});

runTest('Production coachApi: source "ai" gets badge "AI-generated"', () => {
  const aiPayload = {
    reply: 'Here is an AI breakdown of your goals.',
    source: 'ai'
  };
  const enriched = coachApi.enrichResponse(aiPayload, 'Help me with goals');
  assert.strictEqual(enriched.source, 'ai');
  assert.strictEqual(enriched.badge, 'AI-generated');
});

console.log('----------------------------------------------------');
console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} passed`);
console.log('----------------------------------------------------');

if (passedTests !== totalTests) {
  process.exit(1);
}
