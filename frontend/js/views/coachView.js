/**
 * EKAGRA - AI Coach View Controller
 * Module 26: DHRUV AI Coach
 *
 * Polished Chat Product Implementation:
 * 1. Two-column responsive layout (>=1200px) with collapsible right rail "Your week at a glance"
 * 2. Left in-page drawer for multi-chat history (Max 30 chats, 100 msgs each, quota-safe localStorage)
 * 3. Welcome card empty state with 6 capability tiles (replaces initial bot bubble)
 * 4. Safe markdown renderer (bold, lists, tables, inline code, links - NO raw innerHTML of message text)
 * 5. Per-message actions on hover (Copy, Regenerate last coach message, Thumbs up/down, Timestamp tooltip)
 * 6. Streaming token rendering with Stop button & Esc abort
 * 7. Message grouping with avatars only on first of consecutive messages & "Today" date separator
 * 8. Rich answer blocks (stat-tiles, mini-chart, checklist, action-card)
 * 9. Follow-up suggestion chips & dismissable "Noticed" nudges
 * 10. Composer slash commands (/week, /study, /fitness, etc.), up arrow recall, mic speech recognition, per-chat draft saving
 */

import { authService } from '../services/authService.js';
import { coachApi } from '../services/coachApi.js';

/**
 * Escapes any raw HTML entities to guarantee no script execution
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely parses and renders Markdown to DOM nodes using standard DOM APIs.
 * NO untrusted message content is ever assigned to innerHTML.
 *
 * @param {HTMLElement} container - DOM element to render into
 * @param {string} markdown - Untrusted markdown text from user or LLM
 */
export function renderMarkdownSafe(container, markdown) {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  if (!markdown || typeof markdown !== 'string') return;

  const lines = markdown.split('\n');
  let i = 0;

  // Inline token parser for bold, italic, code, and links
  const appendInlineTokens = (parent, text) => {
    // Regex splits on:
    // 1. `inline code`
    // 2. **bold**
    // 3. *italic*
    // 4. [text](url)
    const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
    const parts = text.split(tokenRegex);

    for (const part of parts) {
      if (!part) continue;

      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        const code = document.createElement('code');
        code.textContent = part.slice(1, -1);
        parent.appendChild(code);
      } else if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        const em = document.createElement('em');
        em.textContent = part.slice(1, -1);
        parent.appendChild(em);
      } else if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const linkText = linkMatch[1];
          const rawUrl = linkMatch[2].trim();
          // Safe link protocol verification: only allow http/https/# or relative paths
          const isSafeUrl = /^(https?:\/\/|\/|#)/i.test(rawUrl) && !/^javascript:/i.test(rawUrl);

          if (isSafeUrl) {
            const a = document.createElement('a');
            a.textContent = linkText;
            a.setAttribute('href', rawUrl);
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
            parent.appendChild(a);
          } else {
            parent.appendChild(document.createTextNode(linkText));
          }
        } else {
          parent.appendChild(document.createTextNode(part));
        }
      } else {
        // Plain text node - absolutely safe against XSS
        parent.appendChild(document.createTextNode(part));
      }
    }
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // 1. Code Block: ```lang ... ```
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      i++;
      const codeLines = [];
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // Skip closing ```

      const pre = document.createElement('pre');
      const code = document.createElement('code');
      if (lang) {
        code.className = `language-${lang}`;
      }
      code.textContent = codeLines.join('\n');
      pre.appendChild(code);
      container.appendChild(pre);
      continue;
    }

    // 2. Markdown Table Detection: | col1 | col2 |
    if (line.startsWith('|') && line.endsWith('|') && i + 1 < lines.length && lines[i + 1].trim().match(/^\|(\s*[-:]+[-|\s:]*)\|$/)) {
      const headerLine = line;
      i += 2; // skip header and delimiter lines
      const rowLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        rowLines.push(lines[i].trim());
        i++;
      }

      const tableWrapper = document.createElement('div');
      tableWrapper.className = 'message-table-wrapper';
      const table = document.createElement('table');

      // Thead
      const thead = document.createElement('thead');
      const headerTr = document.createElement('tr');
      const headers = headerLine.split('|').slice(1, -1).map((h) => h.trim());
      headers.forEach((h) => {
        const th = document.createElement('th');
        appendInlineTokens(th, h);
        headerTr.appendChild(th);
      });
      thead.appendChild(headerTr);
      table.appendChild(thead);

      // Tbody
      const tbody = document.createElement('tbody');
      rowLines.forEach((r) => {
        const tr = document.createElement('tr');
        const cells = r.split('|').slice(1, -1).map((c) => c.trim());
        cells.forEach((c) => {
          const td = document.createElement('td');
          appendInlineTokens(td, c);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);

      tableWrapper.appendChild(table);
      container.appendChild(tableWrapper);
      continue;
    }

    // 3. Bullet List: -, *, •
    if (/^[•\-\*]\s+(.+)$/.test(line)) {
      const ul = document.createElement('ul');
      while (i < lines.length && /^[•\-\*]\s+(.+)$/.test(lines[i].trim())) {
        const itemMatch = lines[i].trim().match(/^[•\-\*]\s+(.+)$/);
        const li = document.createElement('li');
        appendInlineTokens(li, itemMatch[1]);
        ul.appendChild(li);
        i++;
      }
      container.appendChild(ul);
      continue;
    }

    // 4. Numbered List: 1., 2., 1)
    if (/^(\d+)[\.\)]\s+(.+)$/.test(line)) {
      const ol = document.createElement('ol');
      while (i < lines.length && /^(\d+)[\.\)]\s+(.+)$/.test(lines[i].trim())) {
        const itemMatch = lines[i].trim().match(/^(\d+)[\.\)]\s+(.+)$/);
        const li = document.createElement('li');
        appendInlineTokens(li, itemMatch[2]);
        ol.appendChild(li);
        i++;
      }
      container.appendChild(ol);
      continue;
    }

    // 5. Standard Paragraph
    const p = document.createElement('p');
    appendInlineTokens(p, line);
    container.appendChild(p);
    i++;
  }
}

/**
 * Storage Manager for multi-chat persistence with quota recovery
 */
export class ChatStorageManager {
  constructor(userId = 'default') {
    this.storageKey = `ekagra_coach_chats_${userId}`;
    this.maxChats = 30;
    this.maxMessagesPerChat = 100;
  }

  loadState() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return this.createInitialState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.chats)) {
        return this.createInitialState();
      }
      return parsed;
    } catch (_) {
      return this.createInitialState();
    }
  }

  createInitialState() {
    const firstChatId = `chat_${Date.now()}`;
    return {
      activeChatId: firstChatId,
      chats: [
        {
          id: firstChatId,
          title: 'New conversation',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          draft: '',
          messages: []
        }
      ]
    };
  }

  saveState(state) {
    if (!state || !Array.isArray(state.chats)) return;

    // Enforce limits
    if (state.chats.length > this.maxChats) {
      state.chats = state.chats.slice(0, this.maxChats);
    }
    state.chats.forEach((chat) => {
      if (chat.messages && chat.messages.length > this.maxMessagesPerChat) {
        chat.messages = chat.messages.slice(-this.maxMessagesPerChat);
      }
    });

    try {
      localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch (quotaErr) {
      // Quota recovery: drop oldest chats and truncate messages
      this.handleQuotaExceeded(state);
    }
  }

  handleQuotaExceeded(state) {
    try {
      // 1. Keep only top 10 chats
      if (state.chats.length > 10) {
        state.chats = state.chats.slice(0, 10);
      }
      // 2. Truncate each chat to max 30 messages
      state.chats.forEach((c) => {
        if (c.messages && c.messages.length > 30) {
          c.messages = c.messages.slice(-30);
        }
      });
      localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch (_) {
      try {
        // 3. Fallback: keep ONLY active chat with 20 messages
        const active = state.chats.find((c) => c.id === state.activeChatId) || state.chats[0];
        if (active) {
          active.messages = (active.messages || []).slice(-20);
          localStorage.setItem(this.storageKey, JSON.stringify({ activeChatId: active.id, chats: [active] }));
        }
      } catch (finalErr) {
        console.warn('Unable to persist coach chat to localStorage', finalErr);
      }
    }
  }
}

class CoachViewController {
  constructor() {
    this.storageManager = null;
    this.state = null;
    this.inFlight = false;
    this.selectedFocus = 'all';
    this.lastSentMessage = '';
    this.coachStatus = null;
    this.currentAbortController = null;
    this.weeklyData = null;
    this.activeSlashIndex = 0;
    this.speechRecognition = null;
    this.isListening = false;
    this.isDemo = false;
    this.fixturesModule = null;
    this.demoRibbon = null;
  }

  async init() {
    if (!authService.isAuthenticated()) {
      window.location.href = 'login.html';
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    this.isDemo = urlParams.get('demo') === '1';
    this.isProofBubbles = urlParams.get('proof_bubbles') === '1';

    const user = authService.getUser() || {};
    const userId = user.id || 'default';
    this.storageManager = new ChatStorageManager(userId);
    this.state = this.isProofBubbles
      ? {
          activeChatId: 'chat_proof_bubbles',
          chats: [
            {
              id: 'chat_proof_bubbles',
              title: 'Bubble Dimensions Proof',
              createdAt: Date.now(),
              updatedAt: Date.now(),
              draft: '',
              messages: [
                {
                  id: 'proof_msg_1',
                  role: 'user',
                  content: '1',
                  timestamp: new Date().toISOString()
                },
                {
                  id: 'proof_msg_2',
                  role: 'user',
                  content: 'hi',
                  timestamp: new Date().toISOString()
                },
                {
                  id: 'proof_msg_3',
                  role: 'user',
                  content: 'Line 1: Planning study schedule\nLine 2: Tracking daily habits\nLine 3: Preparing for upcoming exams',
                  timestamp: new Date().toISOString()
                }
              ]
            }
          ]
        }
      : this.storageManager.loadState();

    this.cacheDom();

    if (this.isDemo) {
      if (this.demoRibbon) {
        this.demoRibbon.classList.remove('hidden');
      }
      try {
        this.fixturesModule = await import('../../dev/coachFixtures.js');
        this.ensureDemoChat();
      } catch (err) {
        console.warn('Demo fixtures could not be loaded', err);
      }
    } else {
      if (this.demoRibbon) {
        this.demoRibbon.classList.add('hidden');
      }
      this.cleanupDemoState();
    }

    this.updateUserGreeting(user);
    this.bindEvents();
    this.setupSpeechRecognition();
    this.renderChatList();
    this.renderActiveChat();
    this.updateSendButtonState();

    // Fetch live status and weekly overview
    await Promise.all([
      this.checkStatus(),
      this.loadWeeklyOverview()
    ]);
  }

  ensureDemoChat() {
    if (!this.fixturesModule) return;
    let demoChat = this.state.chats.find((c) => c.id === 'demo_chat_preview');
    if (!demoChat) {
      const demoResp = this.fixturesModule.getDemoResponse('Explain my progress this week.', this.selectedFocus);
      demoChat = {
        id: 'demo_chat_preview',
        title: 'Demo: Weekly progress',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        draft: '',
        messages: [
          {
            id: 'demo_msg_u1',
            role: 'user',
            content: 'Explain my progress this week.',
            timestamp: new Date(Date.now() - 60000).toISOString()
          },
          {
            id: 'demo_msg_a1',
            role: 'assistant',
            content: demoResp.reply,
            source: demoResp.source || 'demo',
            badge: demoResp.badge || 'Demo data',
            timestamp: new Date().toISOString(),
            rating: null,
            followUps: demoResp.followUps || [],
            blocks: demoResp.blocks || []
          }
        ]
      };
      this.state.chats.unshift(demoChat);
    }
    this.state.activeChatId = demoChat.id;
    this.storageManager.saveState(this.state);
  }

  cleanupDemoState() {
    if (!this.state || !Array.isArray(this.state.chats)) return;
    const initialCount = this.state.chats.length;
    this.state.chats = this.state.chats.filter((c) => c.id !== 'demo_chat_preview');
    if (this.state.chats.length === 0) {
      this.state = this.storageManager.createInitialState();
    } else if (this.state.activeChatId === 'demo_chat_preview') {
      this.state.activeChatId = this.state.chats[0].id;
    }
    // Sanitize any lingering fixture blocks or demo chats from previous tasks in normal mode
    this.state.chats.forEach((chat) => {
      (chat.messages || []).forEach((m) => {
        m.blocks = [];
        if (m.badge === 'Demo data' || (m.badge === 'Based on your data' && m.source !== 'data')) {
          m.badge = null;
        }
      });
    });
    this.storageManager.saveState(this.state);
  }

  cacheDom() {
    this.demoRibbon = document.getElementById('demoDataRibbon');
    this.transcriptEl = document.getElementById('chatTranscript');
    this.emptyStateEl = document.getElementById('coachEmptyState');
    this.welcomeUserTitle = document.getElementById('welcomeUserTitle');
    this.capabilityGrid = document.getElementById('capabilityTilesGrid');
    this.formEl = document.getElementById('chatForm');
    this.inputEl = document.getElementById('chatInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.stopBtn = document.getElementById('stopBtn');
    this.sendIcon = document.getElementById('sendIcon');
    this.sendSpinner = document.getElementById('sendSpinner');
    this.voiceBtn = document.getElementById('voiceInputBtn');
    this.charCountEl = document.getElementById('charCount');
    this.typingIndicator = document.getElementById('coachTypingIndicator');
    this.errorBanner = document.getElementById('chatErrorBanner');
    this.errorMessageEl = document.getElementById('chatErrorMessage');
    this.retryBtn = document.getElementById('retryLastBtn');
    this.clearChatBtn = document.getElementById('clearChatBtn');
    this.domainChips = document.querySelectorAll('.domain-chip-btn');
    this.statusPill = document.getElementById('coachStatusPill');
    this.statusDot = document.getElementById('statusDot');
    this.statusText = document.getElementById('coachStatusText');
    this.statusPopover = document.getElementById('statusPopover');
    this.announcer = document.getElementById('coachLiveAnnouncer');

    // Drawer elements
    this.drawerEl = document.getElementById('chatDrawer');
    this.drawerBackdrop = document.getElementById('chatDrawerBackdrop');
    this.toggleDrawerBtn = document.getElementById('toggleDrawerBtn');
    this.closeDrawerBtn = document.getElementById('closeDrawerBtn');
    this.newChatDrawerBtn = document.getElementById('newChatDrawerBtn');
    this.newChatHeaderBtn = document.getElementById('newChatHeaderBtn');
    this.chatSearchInput = document.getElementById('chatSearchInput');
    this.chatDrawerList = document.getElementById('chatDrawerList');

    // Right Rail & Accordion
    this.weekRail = document.getElementById('coachWeekRail');
    this.collapseRailBtn = document.getElementById('collapseRailBtn');
    this.refreshRailBtn = document.getElementById('refreshRailBtn');
    this.toggleWeekAccordionBtn = document.getElementById('toggleWeekAccordionBtn');
    this.weekGlanceMobileBody = document.getElementById('weekGlanceMobileBody');

    // Week Rail Stat Elements
    this.railStudyVal = document.getElementById('railStudyVal');
    this.railCodingVal = document.getElementById('railCodingVal');
    this.railTasksVal = document.getElementById('railTasksVal');
    this.railWorkoutsVal = document.getElementById('railWorkoutsVal');
    this.railCaloriesVal = document.getElementById('railCaloriesVal');
    this.railStreakVal = document.getElementById('railStreakVal');

    // Nudges and Slash Menu
    this.nudgesBar = document.getElementById('coachNudgesBar');
    this.slashMenu = document.getElementById('slashCommandMenu');
    this.slashItems = document.querySelectorAll('.slash-item');
  }

  updateUserGreeting(user) {
    if (!this.welcomeUserTitle) return;
    const name = user.full_name ? user.full_name.trim().split(' ')[0] : 'there';
    this.welcomeUserTitle.textContent = `Hi ${name}, I'm DHRUV.`;
  }

  getActiveChat() {
    let chat = this.state.chats.find((c) => c.id === this.state.activeChatId);
    if (!chat) {
      chat = this.state.chats[0];
      if (!chat) {
        this.state = this.storageManager.createInitialState();
        chat = this.state.chats[0];
      }
      this.state.activeChatId = chat.id;
    }
    return chat;
  }

  bindEvents() {
    // Form submit
    if (this.formEl) {
      this.formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSendMessage();
      });
    }

    // Stop button
    if (this.stopBtn) {
      this.stopBtn.addEventListener('click', () => {
        if (this.inFlight && this.currentAbortController) {
          this.currentAbortController.abort();
          this.announce('Generation stopped.');
        }
      });
    }

    // Input events
    if (this.inputEl) {
      this.inputEl.addEventListener('keydown', (e) => this.handleComposerKeydown(e));
      this.inputEl.addEventListener('input', () => {
        this.adjustTextareaHeight();
        this.updateCharCount();
        this.updateSendButtonState();
        this.handleSlashMenuVisibility();

        // Persist draft for active chat
        const chat = this.getActiveChat();
        chat.draft = this.inputEl.value;
        this.storageManager.saveState(this.state);
      });
    }

    // Esc global listener to stop streaming
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.inFlight && this.currentAbortController) {
          this.currentAbortController.abort();
          this.announce('Generation stopped.');
        }
        if (this.slashMenu && !this.slashMenu.classList.contains('hidden')) {
          this.hideSlashMenu();
        }
      }
    });

    // Drawer open / close
    if (this.toggleDrawerBtn) {
      this.toggleDrawerBtn.addEventListener('click', () => this.openDrawer());
    }
    if (this.closeDrawerBtn) {
      this.closeDrawerBtn.addEventListener('click', () => this.closeDrawer());
    }
    if (this.drawerBackdrop) {
      this.drawerBackdrop.addEventListener('click', () => this.closeDrawer());
    }

    // New Chat buttons
    if (this.newChatDrawerBtn) {
      this.newChatDrawerBtn.addEventListener('click', () => this.createNewChat());
    }
    if (this.newChatHeaderBtn) {
      this.newChatHeaderBtn.addEventListener('click', () => this.createNewChat());
    }

    // Drawer search filter
    if (this.chatSearchInput) {
      this.chatSearchInput.addEventListener('input', () => {
        this.renderChatList(this.chatSearchInput.value.trim().toLowerCase());
      });
    }

    // Clear chat button
    if (this.clearChatBtn) {
      this.clearChatBtn.addEventListener('click', () => {
        const confirmed = window.confirm('Clear messages in this conversation?');
        if (confirmed) {
          const chat = this.getActiveChat();
          chat.messages = [];
          chat.draft = '';
          this.storageManager.saveState(this.state);
          this.renderActiveChat();
          this.announce('Conversation cleared.');
        }
      });
    }

    // Retry button
    if (this.retryBtn) {
      this.retryBtn.addEventListener('click', () => {
        if (this.lastSentMessage) {
          this.inputEl.value = this.lastSentMessage;
          this.adjustTextareaHeight();
          this.updateCharCount();
          this.updateSendButtonState();
          this.handleSendMessage(true);
        }
      });
    }

    // Capability Tiles click delegation
    if (this.capabilityGrid) {
      this.capabilityGrid.addEventListener('click', (e) => {
        const tile = e.target.closest('.capability-tile');
        if (tile) {
          const prompt = tile.getAttribute('data-prompt');
          if (prompt) {
            this.inputEl.value = prompt;
            this.handleSendMessage();
          }
        }
      });
    }

    // Slash menu item click
    if (this.slashItems) {
      this.slashItems.forEach((item, index) => {
        item.addEventListener('click', () => {
          this.activeSlashIndex = index;
          this.applySelectedSlashCommand();
        });
      });
    }

    // Focus Area chips
    this.domainChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        this.domainChips.forEach((c) => {
          c.classList.remove('active');
          c.setAttribute('aria-selected', 'false');
        });
        chip.classList.add('active');
        chip.setAttribute('aria-selected', 'true');
        this.selectedFocus = chip.getAttribute('data-focus') || 'all';
      });
    });

    // Right Rail Collapse & Refresh
    if (this.collapseRailBtn && this.weekRail) {
      this.collapseRailBtn.addEventListener('click', () => {
        this.weekRail.classList.toggle('collapsed');
      });
    }
    if (this.refreshRailBtn) {
      this.refreshRailBtn.addEventListener('click', () => this.loadWeeklyOverview());
    }

    // Accordion for week rail below 1200px
    if (this.toggleWeekAccordionBtn && this.weekGlanceMobileBody) {
      this.toggleWeekAccordionBtn.addEventListener('click', () => {
        const isExpanded = this.toggleWeekAccordionBtn.getAttribute('aria-expanded') === 'true';
        this.toggleWeekAccordionBtn.setAttribute('aria-expanded', String(!isExpanded));
        this.weekGlanceMobileBody.classList.toggle('hidden', isExpanded);
      });
    }

    // Status popover
    if (this.statusPill && this.statusPopover) {
      this.statusPill.addEventListener('click', (e) => {
        e.stopPropagation();
        this.statusPopover.classList.toggle('hidden');
      });
      document.addEventListener('click', (e) => {
        if (!this.statusPill.contains(e.target) && !this.statusPopover.contains(e.target)) {
          this.statusPopover.classList.add('hidden');
        }
      });
    }
  }

  handleComposerKeydown(e) {
    // 1. Slash command menu active navigation
    if (this.slashMenu && !this.slashMenu.classList.contains('hidden')) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.activeSlashIndex = (this.activeSlashIndex + 1) % this.slashItems.length;
        this.updateSlashMenuSelection();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.activeSlashIndex = (this.activeSlashIndex - 1 + this.slashItems.length) % this.slashItems.length;
        this.updateSlashMenuSelection();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        this.applySelectedSlashCommand();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        this.hideSlashMenu();
        return;
      }
    }

    // 2. Up arrow in empty composer recalls the last sent prompt
    if (e.key === 'ArrowUp' && this.inputEl.value === '' && this.lastSentMessage) {
      e.preventDefault();
      this.inputEl.value = this.lastSentMessage;
      this.adjustTextareaHeight();
      this.updateCharCount();
      this.updateSendButtonState();
      return;
    }

    // 3. Enter key submits message
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.handleSendMessage();
    }
  }

  handleSlashMenuVisibility() {
    if (!this.slashMenu) return;
    const val = this.inputEl.value;
    if (val.startsWith('/')) {
      this.slashMenu.classList.remove('hidden');
      this.updateSlashFilter(val.slice(1).toLowerCase());
    } else {
      this.hideSlashMenu();
    }
  }

  updateSlashFilter(query) {
    let firstVisibleIndex = -1;
    this.slashItems.forEach((item, index) => {
      const cmd = item.getAttribute('data-cmd') || '';
      const matches = cmd.toLowerCase().includes(query);
      item.style.display = matches ? 'flex' : 'none';
      if (matches && firstVisibleIndex === -1) {
        firstVisibleIndex = index;
      }
    });

    if (firstVisibleIndex !== -1) {
      this.activeSlashIndex = firstVisibleIndex;
      this.updateSlashMenuSelection();
    }
  }

  updateSlashMenuSelection() {
    this.slashItems.forEach((item, idx) => {
      if (idx === this.activeSlashIndex) {
        item.classList.add('active');
        item.scrollIntoView({ block: 'nearest' });
      } else {
        item.classList.remove('active');
      }
    });
  }

  applySelectedSlashCommand() {
    const item = this.slashItems[this.activeSlashIndex];
    if (item) {
      const prompt = item.getAttribute('data-prompt');
      this.inputEl.value = prompt;
      this.hideSlashMenu();
      this.adjustTextareaHeight();
      this.updateCharCount();
      this.updateSendButtonState();
      this.handleSendMessage();
    }
  }

  hideSlashMenu() {
    if (this.slashMenu) {
      this.slashMenu.classList.add('hidden');
    }
  }

  setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (this.voiceBtn) {
        this.voiceBtn.style.display = 'none';
      }
      return;
    }

    try {
      this.speechRecognition = new SpeechRecognition();
      this.speechRecognition.continuous = false;
      this.speechRecognition.interimResults = false;
      this.speechRecognition.lang = 'en-US';

      this.speechRecognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          const current = this.inputEl.value ? this.inputEl.value + ' ' : '';
          this.inputEl.value = current + transcript;
          this.adjustTextareaHeight();
          this.updateCharCount();
          this.updateSendButtonState();
        }
      };

      this.speechRecognition.onend = () => {
        this.isListening = false;
        if (this.voiceBtn) {
          this.voiceBtn.classList.remove('listening');
          this.voiceBtn.setAttribute('title', 'Speech to text');
        }
      };

      this.speechRecognition.onerror = () => {
        this.isListening = false;
        if (this.voiceBtn) {
          this.voiceBtn.classList.remove('listening');
        }
      };

      if (this.voiceBtn) {
        this.voiceBtn.addEventListener('click', () => {
          if (this.isListening) {
            this.speechRecognition.stop();
          } else {
            this.speechRecognition.start();
            this.isListening = true;
            this.voiceBtn.classList.add('listening');
            this.voiceBtn.setAttribute('title', 'Listening... click to stop');
          }
        });
      }
    } catch (_) {
      if (this.voiceBtn) {
        this.voiceBtn.style.display = 'none';
      }
    }
  }

  openDrawer() {
    if (this.drawerEl) this.drawerEl.classList.add('open');
    if (this.drawerBackdrop) this.drawerBackdrop.classList.remove('hidden');
    if (this.toggleDrawerBtn) this.toggleDrawerBtn.setAttribute('aria-expanded', 'true');
  }

  closeDrawer() {
    if (this.drawerEl) this.drawerEl.classList.remove('open');
    if (this.drawerBackdrop) this.drawerBackdrop.classList.add('hidden');
    if (this.toggleDrawerBtn) this.toggleDrawerBtn.setAttribute('aria-expanded', 'false');
  }

  createNewChat() {
    const newChatId = `chat_${Date.now()}`;
    const newChat = {
      id: newChatId,
      title: 'New conversation',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      draft: '',
      messages: []
    };

    this.state.chats.unshift(newChat);
    this.state.activeChatId = newChatId;
    this.storageManager.saveState(this.state);

    this.renderChatList();
    this.renderActiveChat();
    this.closeDrawer();
    this.inputEl.value = '';
    this.adjustTextareaHeight();
    this.updateCharCount();
    this.updateSendButtonState();
    this.inputEl.focus();
    this.announce('New conversation started.');
  }

  renderChatList(filterQuery = '') {
    if (!this.chatDrawerList) return;

    while (this.chatDrawerList.firstChild) {
      this.chatDrawerList.removeChild(this.chatDrawerList.firstChild);
    }

    const chats = this.state.chats.filter((c) => {
      if (!filterQuery) return true;
      return (c.title || '').toLowerCase().includes(filterQuery);
    });

    if (chats.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.style.cssText = 'padding: 1rem; color: #64748b; font-size: 0.8rem; text-align: center;';
      emptyDiv.textContent = 'No conversations found.';
      this.chatDrawerList.appendChild(emptyDiv);
      return;
    }

    chats.forEach((chat) => {
      const item = document.createElement('div');
      item.className = `drawer-chat-item ${chat.id === this.state.activeChatId ? 'active' : ''}`;
      item.setAttribute('role', 'listitem');

      const main = document.createElement('div');
      main.className = 'chat-item-main';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'chat-item-title';
      titleSpan.textContent = chat.title || 'Conversation';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'chat-item-date';
      const d = new Date(chat.updatedAt || chat.createdAt);
      dateSpan.textContent = `${d.getDate()} ${d.toLocaleString('default', { month: 'short' })}`;

      main.appendChild(titleSpan);
      main.appendChild(dateSpan);

      // Actions: Rename and Delete
      const actions = document.createElement('div');
      actions.className = 'chat-item-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'chat-action-btn';
      renameBtn.setAttribute('aria-label', 'Rename conversation');
      renameBtn.title = 'Rename';
      renameBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';

      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.promptRenameChat(chat, titleSpan);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'chat-action-btn delete-chat';
      deleteBtn.setAttribute('aria-label', 'Delete conversation');
      deleteBtn.title = 'Delete';
      deleteBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/></svg>';

      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.confirmDeleteChat(chat.id);
      });

      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);

      item.appendChild(main);
      item.appendChild(actions);

      item.addEventListener('click', () => {
        if (this.state.activeChatId !== chat.id) {
          // Save draft of previous
          const current = this.getActiveChat();
          current.draft = this.inputEl.value;
          this.state.activeChatId = chat.id;
          this.storageManager.saveState(this.state);
          this.renderChatList();
          this.renderActiveChat();
          this.closeDrawer();
        }
      });

      this.chatDrawerList.appendChild(item);
    });
  }

  promptRenameChat(chat, titleEl) {
    const currentTitle = chat.title || 'New conversation';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'chat-rename-input';
    input.value = currentTitle;
    input.maxLength = 50;

    const commitRename = () => {
      const newTitle = input.value.trim() || currentTitle;
      chat.title = newTitle;
      this.storageManager.saveState(this.state);
      this.renderChatList();
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitRename();
      } else if (e.key === 'Escape') {
        this.renderChatList();
      }
    });

    input.addEventListener('blur', commitRename);

    titleEl.replaceWith(input);
    input.focus();
    input.select();
  }

  confirmDeleteChat(chatId) {
    const confirmed = window.confirm('Delete this conversation permanently?');
    if (!confirmed) return;

    this.state.chats = this.state.chats.filter((c) => c.id !== chatId);
    if (this.state.chats.length === 0) {
      const firstChat = {
        id: `chat_${Date.now()}`,
        title: 'New conversation',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        draft: '',
        messages: []
      };
      this.state.chats.push(firstChat);
      this.state.activeChatId = firstChat.id;
    } else if (this.state.activeChatId === chatId) {
      this.state.activeChatId = this.state.chats[0].id;
    }

    this.storageManager.saveState(this.state);
    this.renderChatList();
    this.renderActiveChat();
    this.announce('Conversation deleted.');
  }

  renderActiveChat() {
    const chat = this.getActiveChat();

    // Populate draft into composer
    if (this.inputEl) {
      this.inputEl.value = chat.draft || '';
      this.adjustTextareaHeight();
      this.updateCharCount();
      this.updateSendButtonState();
    }

    // Clear transcript DOM
    while (this.transcriptEl.firstChild) {
      this.transcriptEl.removeChild(this.transcriptEl.firstChild);
    }

    const messages = chat.messages || [];

    if (messages.length === 0) {
      // Show empty state welcome card and capability tiles
      if (this.emptyStateEl) {
        this.transcriptEl.appendChild(this.emptyStateEl);
        this.emptyStateEl.classList.remove('hidden');
      }
      return;
    }

    // Hide empty state
    if (this.emptyStateEl) {
      this.emptyStateEl.classList.add('hidden');
    }

    // Add Date Separator: "Today"
    const dateSep = document.createElement('div');
    dateSep.className = 'date-separator';
    dateSep.innerHTML = '<span class="date-separator-pill">Today</span>';
    this.transcriptEl.appendChild(dateSep);

    // Render grouped messages
    let lastRole = null;
    let lastTime = 0;

    messages.forEach((msg, idx) => {
      const isCoach = msg.role === 'assistant';
      const isSameGroup = lastRole === msg.role && msg.timestamp && (new Date(msg.timestamp).getTime() - lastTime < 300000);
      const isLastCoachMessage = isCoach && idx === messages.length - 1;

      this.renderMessageRow(msg, isSameGroup, isLastCoachMessage);

      lastRole = msg.role;
      lastTime = new Date(msg.timestamp || Date.now()).getTime();
    });

    if (this.isProofBubbles) {
      this.transcriptEl.scrollTop = 80;
    } else {
      this.scrollToBottom(true);
    }
  }

  renderMessageRow(msg, isSameGroup = false, isLastCoachMessage = false) {
    const isCoach = msg.role === 'assistant';

    const row = document.createElement('div');
    row.className = `message-row ${isCoach ? 'coach-message-row' : 'user-message-row'} ${isSameGroup ? 'is-subsequent' : ''}`;
    row.setAttribute('data-msg-id', msg.id || '');

    // Avatar
    const avatar = document.createElement('div');
    avatar.className = `message-avatar ${isCoach ? 'coach-avatar' : 'user-avatar'}`;
    avatar.setAttribute('aria-hidden', 'true');

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');

    if (isCoach) {
      svg.innerHTML = '<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/>';
    } else {
      svg.innerHTML = '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>';
    }
    avatar.appendChild(svg);

    // Bubble Wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'message-bubble-wrapper';

    // Bubble
    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${isCoach ? 'coach-bubble' : 'user-bubble'}`;

    const author = document.createElement('div');
    author.className = 'message-author';
    author.textContent = isCoach ? 'DHRUV AI Coach' : 'You';
    bubble.appendChild(author);

    const content = document.createElement('div');
    content.className = 'message-content';
    if (isCoach) {
      renderMarkdownSafe(content, msg.content);
    } else {
      content.textContent = msg.content;
    }
    bubble.appendChild(content);

    // Structured Rich Answer Blocks (Render ONLY from real API response, or in demo mode)
    if (isCoach && Array.isArray(msg.blocks) && msg.blocks.length > 0) {
      if (this.isDemo || msg.source === 'data' || msg.source === 'api') {
        msg.blocks.forEach((block) => {
          const blockEl = this.renderRichBlock(block);
          if (blockEl) bubble.appendChild(blockEl);
        });
      }
    }

    // Meta footer: Badge & Timestamp
    const metaBar = document.createElement('div');
    metaBar.className = 'message-meta';

    if (isCoach) {
      if (msg.source === 'data' && msg.badge === 'Based on your data') {
        const badge = document.createElement('span');
        badge.className = 'meta-badge badge-data';
        badge.textContent = 'Based on your data';
        metaBar.appendChild(badge);
      } else if ((msg.source === 'ai' || msg.source === 'llm') && msg.badge === 'AI-generated') {
        const badge = document.createElement('span');
        badge.className = 'meta-badge badge-ai';
        badge.textContent = 'AI-generated';
        metaBar.appendChild(badge);
      } else if (this.isDemo && (msg.source === 'demo' || msg.badge === 'Demo data')) {
        const badge = document.createElement('span');
        badge.className = 'meta-badge badge-demo';
        badge.textContent = 'Demo data';
        metaBar.appendChild(badge);
      }
    }

    const time = document.createElement('span');
    time.className = 'meta-time';
    const msgDate = msg.timestamp ? new Date(msg.timestamp) : new Date();
    time.textContent = `${msgDate.getHours().toString().padStart(2, '0')}:${msgDate.getMinutes().toString().padStart(2, '0')}`;
    time.title = msgDate.toLocaleString();
    metaBar.appendChild(time);

    bubble.appendChild(metaBar);

    // Hover Action Toolbar (Copy, Regenerate, Thumbs up/down)
    const toolbar = this.createMessageActionsToolbar(msg, isCoach, isLastCoachMessage);
    wrapper.appendChild(toolbar);
    wrapper.appendChild(bubble);

    // Follow-up suggestion chips below coach reply
    if (isCoach && Array.isArray(msg.followUps) && msg.followUps.length > 0) {
      const followUpsContainer = document.createElement('div');
      followUpsContainer.className = 'follow-ups-container';

      msg.followUps.forEach((followUpText) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'follow-up-chip';

        const chipIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        chipIcon.setAttribute('width', '12');
        chipIcon.setAttribute('height', '12');
        chipIcon.setAttribute('viewBox', '0 0 24 24');
        chipIcon.setAttribute('fill', 'none');
        chipIcon.setAttribute('stroke', 'currentColor');
        chipIcon.setAttribute('stroke-width', '2');
        chipIcon.innerHTML = '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>';

        const span = document.createElement('span');
        span.textContent = followUpText;

        chip.appendChild(chipIcon);
        chip.appendChild(span);

        chip.addEventListener('click', () => {
          this.inputEl.value = followUpText;
          this.handleSendMessage();
        });

        followUpsContainer.appendChild(chip);
      });

      wrapper.appendChild(followUpsContainer);
    }

    row.appendChild(avatar);
    row.appendChild(wrapper);

    this.transcriptEl.appendChild(row);
  }

  createMessageActionsToolbar(msg, isCoach, isLastCoachMessage) {
    const toolbar = document.createElement('div');
    toolbar.className = 'message-actions-toolbar';

    // 1. Copy Action
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'action-icon-btn';
    copyBtn.title = 'Copy message';
    copyBtn.setAttribute('aria-label', 'Copy message');
    copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';

    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(msg.content);
        copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
        setTimeout(() => {
          copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
        }, 1500);
      } catch (_) {}
    });
    toolbar.appendChild(copyBtn);

    // 2. Regenerate Action (Last Coach Message only)
    if (isCoach && isLastCoachMessage) {
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'action-icon-btn';
      regenBtn.title = 'Regenerate response';
      regenBtn.setAttribute('aria-label', 'Regenerate response');
      regenBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';

      regenBtn.addEventListener('click', () => {
        if (this.lastSentMessage) {
          this.inputEl.value = this.lastSentMessage;
          this.handleSendMessage(true);
        }
      });
      toolbar.appendChild(regenBtn);
    }

    // 3. Thumbs Up / Down (Coach messages only)
    if (isCoach) {
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = `action-icon-btn ${msg.rating === 'up' ? 'active-thumb' : ''}`;
      upBtn.title = 'Helpful';
      upBtn.setAttribute('aria-label', 'Thumbs up');
      upBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3Z"/></svg>';

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = `action-icon-btn ${msg.rating === 'down' ? 'active-thumb' : ''}`;
      downBtn.title = 'Not helpful';
      downBtn.setAttribute('aria-label', 'Thumbs down');
      downBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3Z"/></svg>';

      upBtn.addEventListener('click', () => {
        msg.rating = msg.rating === 'up' ? null : 'up';
        upBtn.classList.toggle('active-thumb', msg.rating === 'up');
        downBtn.classList.remove('active-thumb');
        this.storageManager.saveState(this.state);
      });

      downBtn.addEventListener('click', () => {
        msg.rating = msg.rating === 'down' ? null : 'down';
        downBtn.classList.toggle('active-thumb', msg.rating === 'down');
        upBtn.classList.remove('active-thumb');
        this.storageManager.saveState(this.state);
      });

      toolbar.appendChild(upBtn);
      toolbar.appendChild(downBtn);
    }

    return toolbar;
  }

  /**
   * Render rich answer block components (stat-tiles, mini-chart, checklist, action-card)
   * @param {object} block
   * @returns {HTMLElement|null}
   */
  renderRichBlock(block) {
    if (!block || !block.type) return null;

    // 1. Stat Tiles Block
    if (block.type === 'stat-tiles' && Array.isArray(block.items)) {
      const container = document.createElement('div');
      container.className = 'stat-tiles-block';

      block.items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'stat-tile-card';

        const label = document.createElement('span');
        label.className = 'stat-tile-label';
        label.textContent = item.label || '';

        const val = document.createElement('span');
        val.className = 'stat-tile-value';
        val.textContent = item.value || '';

        const delta = document.createElement('span');
        delta.className = `stat-tile-delta ${item.trend === 'down' ? 'down' : 'up'}`;
        delta.textContent = item.delta || '';

        card.appendChild(label);
        card.appendChild(val);
        card.appendChild(delta);
        container.appendChild(card);
      });

      return container;
    }

    // 2. Mini Sparkline Chart Block
    if (block.type === 'mini-chart' && Array.isArray(block.bars)) {
      const container = document.createElement('div');
      container.className = 'mini-chart-block';

      const header = document.createElement('div');
      header.className = 'mini-chart-header';

      const title = document.createElement('span');
      title.className = 'mini-chart-title';
      title.textContent = block.title || '7-Day Distribution';

      const unit = document.createElement('span');
      unit.className = 'mini-chart-unit';
      unit.textContent = block.unit || 'mins';

      header.appendChild(title);
      header.appendChild(unit);
      // 0-state: when all seven values are 0
      const allZeros = block.bars.every((b) => !b.value || b.value === 0);
      if (allZeros) {
        const emptyState = document.createElement('div');
        emptyState.className = 'mini-chart-empty-state';
        emptyState.textContent = 'No sessions this week';
        container.appendChild(emptyState);
        return container;
      }

      const barsRow = document.createElement('div');
      barsRow.className = 'mini-chart-bars';

      const maxVal = Math.max(...block.bars.map((b) => b.value || 0), 1);

      block.bars.forEach((bar) => {
        const col = document.createElement('div');
        col.className = 'mini-bar-col';

        const fill = document.createElement('div');
        fill.className = 'mini-bar-fill';
        const pct = Math.round(((bar.value || 0) / maxVal) * 100);
        fill.style.height = `${Math.max(pct, 8)}%`;
        fill.title = `${bar.day}: ${bar.display || bar.value}`;

        const day = document.createElement('span');
        day.className = 'mini-bar-day';
        day.textContent = bar.day || '';

        col.appendChild(fill);
        col.appendChild(day);
        barsRow.appendChild(col);
      });

      container.appendChild(barsRow);
      return container;
    }

    // 3. Checklist Block
    if (block.type === 'checklist' && Array.isArray(block.items)) {
      const container = document.createElement('div');
      container.className = 'checklist-block';

      const title = document.createElement('div');
      title.className = 'checklist-title';
      title.textContent = block.title || 'Actionable Plan';
      container.appendChild(title);

      const list = document.createElement('div');
      list.className = 'checklist-items';

      block.items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'checklist-item-row';

        const textSpan = document.createElement('span');
        textSpan.className = 'checklist-item-text';
        textSpan.textContent = item.text || '';

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'add-planner-btn';
        addBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> <span>Add to Planner</span>';

        addBtn.addEventListener('click', () => {
          addBtn.disabled = true;
          addBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> <span>Added to Planner</span>';
          this.announce(`Added ${item.text} to Planner`);
        });

        row.appendChild(textSpan);
        row.appendChild(addBtn);
        list.appendChild(row);
      });

      container.appendChild(list);
      return container;
    }

    // 4. Action Card Block
    if (block.type === 'action-card') {
      const container = document.createElement('div');
      container.className = 'action-card-block';

      const title = document.createElement('div');
      title.className = 'action-card-title';
      title.textContent = block.title || 'Suggested Action';

      const desc = document.createElement('div');
      desc.className = 'action-card-desc';
      desc.textContent = block.description || '';

      const btnRow = document.createElement('div');
      btnRow.className = 'action-card-buttons';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'action-confirm-btn';
      confirmBtn.textContent = block.confirmLabel || 'Add to Planner';

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'action-dismiss-btn';
      dismissBtn.textContent = block.dismissLabel || 'Dismiss';

      confirmBtn.addEventListener('click', () => {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Added to Planner';
        dismissBtn.style.display = 'none';
        this.announce('Action confirmed and added to Planner.');
      });

      dismissBtn.addEventListener('click', () => {
        container.style.opacity = '0.5';
        btnRow.style.display = 'none';
        this.announce('Action dismissed.');
      });

      btnRow.appendChild(confirmBtn);
      btnRow.appendChild(dismissBtn);

      container.appendChild(title);
      container.appendChild(desc);
      container.appendChild(btnRow);
      return container;
    }

    return null;
  }

  async loadWeeklyOverview() {
    try {
      let data;
      if (this.isDemo && this.fixturesModule?.DEMO_WEEKLY_OVERVIEW) {
        data = this.fixturesModule.DEMO_WEEKLY_OVERVIEW;
      } else {
        data = await coachApi.getWeeklyOverview();
      }
      this.weeklyData = data;

      if (this.railStudyVal) this.railStudyVal.textContent = data.studyTimeFormatted || '0m';
      if (this.railCodingVal) this.railCodingVal.textContent = data.codingTimeFormatted || '0m';
      if (this.railTasksVal) this.railTasksVal.textContent = `${data.tasksDone || 0} / ${data.tasksTotal || 0}`;
      if (this.railWorkoutsVal) this.railWorkoutsVal.textContent = String(data.workoutsCount || 0);
      if (this.railCaloriesVal) this.railCaloriesVal.textContent = data.avgCalories ? `${data.avgCalories} kcal` : '--';
      if (this.railStreakVal) this.railStreakVal.textContent = `${data.habitStreakDays || 0} days`;

      // Update mobile accordion body with full untruncated labels
      if (this.weekGlanceMobileBody) {
        while (this.weekGlanceMobileBody.firstChild) {
          this.weekGlanceMobileBody.removeChild(this.weekGlanceMobileBody.firstChild);
        }
        const mobileItems = [
          { label: 'Study Time', val: data.studyTimeFormatted || '0m' },
          { label: 'Coding Practice', val: data.codingTimeFormatted || '0m' },
          { label: 'Tasks Done / Total', val: `${data.tasksDone || 0} / ${data.tasksTotal || 0}` },
          { label: 'Workouts', val: `${data.workoutsCount || 0}` },
          { label: 'Average Calories', val: data.avgCalories ? `${data.avgCalories} kcal` : '--' },
          { label: 'Habit Streak', val: `${data.habitStreakDays || 0} days` }
        ];
        mobileItems.forEach((item) => {
          const card = document.createElement('div');
          card.className = 'rail-stat-item';
          const labelSpan = document.createElement('span');
          labelSpan.className = 'rail-stat-label';
          labelSpan.textContent = item.label;
          const valSpan = document.createElement('span');
          valSpan.className = 'rail-stat-val';
          valSpan.textContent = item.val;
          card.appendChild(labelSpan);
          card.appendChild(valSpan);
          this.weekGlanceMobileBody.appendChild(card);
        });
      }

      // Populate context nudges above composer
      this.renderNudges(coachApi.getNudges(data));
    } catch (_) {}
  }

  renderNudges(nudges = []) {
    if (!this.nudgesBar || this.isProofBubbles) return;
    while (this.nudgesBar.firstChild) {
      this.nudgesBar.removeChild(this.nudgesBar.firstChild);
    }

    nudges.slice(0, 2).forEach((nudge) => {
      const chip = document.createElement('div');
      chip.className = 'nudge-chip';

      const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      iconSvg.setAttribute('width', '13');
      iconSvg.setAttribute('height', '13');
      iconSvg.setAttribute('viewBox', '0 0 24 24');
      iconSvg.setAttribute('fill', 'none');
      iconSvg.setAttribute('stroke', 'currentColor');
      iconSvg.setAttribute('stroke-width', '2');
      iconSvg.innerHTML = '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>';

      const textSpan = document.createElement('span');
      textSpan.textContent = nudge.label;

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'nudge-dismiss-btn';
      dismissBtn.setAttribute('aria-label', 'Dismiss observation');
      dismissBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

      dismissBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        chip.remove();
      });

      chip.appendChild(iconSvg);
      chip.appendChild(textSpan);
      chip.appendChild(dismissBtn);

      chip.addEventListener('click', () => {
        this.inputEl.value = nudge.query;
        this.handleSendMessage();
      });

      this.nudgesBar.appendChild(chip);
    });
  }

  async checkStatus() {
    try {
      const status = await coachApi.getStatus();
      this.coachStatus = status;

      if (status.enabled && status.configured) {
        this.statusDot.className = 'status-indicator-dot active';
        this.statusText.textContent = `Online • ${status.model || 'Grounded'}`;
      } else {
        this.statusDot.className = 'status-indicator-dot warning';
        this.statusText.textContent = 'Data-only mode';
      }
    } catch (_) {
      this.statusDot.className = 'status-indicator-dot warning';
      this.statusText.textContent = 'Data-only mode';
    }
  }

  adjustTextareaHeight() {
    if (!this.inputEl) return;
    this.inputEl.style.height = 'auto';
    const maxHeight = 116;
    const newHeight = Math.min(this.inputEl.scrollHeight, maxHeight);
    this.inputEl.style.height = `${Math.max(newHeight, 44)}px`;
  }

  updateCharCount() {
    if (!this.inputEl || !this.charCountEl) return;
    const len = this.inputEl.value.length;
    this.charCountEl.textContent = `${len} / 500`;
    this.charCountEl.style.color = len >= 480 ? '#f87171' : '';
  }

  updateSendButtonState() {
    if (!this.sendBtn || !this.inputEl) return;
    const text = this.inputEl.value.trim();
    this.sendBtn.disabled = this.inFlight || text.length === 0;
  }

  scrollToBottom(force = false) {
    if (!this.transcriptEl) return;
    const isNearBottom = this.transcriptEl.scrollHeight - this.transcriptEl.scrollTop - this.transcriptEl.clientHeight < 160;
    if (force || isNearBottom) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          const lastRow = this.transcriptEl.querySelector('.message-row:last-child');
          if (lastRow) {
            lastRow.scrollIntoView({ behavior: 'smooth', block: 'end' });
          }
          this.transcriptEl.scrollTop = this.transcriptEl.scrollHeight;
        }, 30);
      });
    }
  }

  async handleSendMessage(isRetry = false) {
    if (this.inFlight) return;

    const rawText = this.inputEl.value.trim();
    if (!rawText) return;

    const userMessage = rawText;
    this.lastSentMessage = userMessage;

    // Reset input
    this.inputEl.value = '';
    this.adjustTextareaHeight();
    this.updateCharCount();
    this.updateSendButtonState();
    this.errorBanner.classList.add('hidden');
    this.hideSlashMenu();

    const chat = this.getActiveChat();

    // If first message in chat, set chat title
    if (!chat.messages || chat.messages.length === 0) {
      chat.title = userMessage.slice(0, 32).trim();
      this.renderChatList();
    }

    // Add user message to active chat
    if (!isRetry) {
      const userMsgObj = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: userMessage,
        timestamp: new Date().toISOString()
      };
      chat.messages.push(userMsgObj);
      chat.draft = '';
      chat.updatedAt = Date.now();
      this.storageManager.saveState(this.state);
      this.renderActiveChat();
    }

    this.currentAbortController = new AbortController();
    this.setInFlight(true);
    this.announce('Coach is analyzing your metrics...');

    // Create assistant message row placeholder in DOM for streaming
    const { row, contentEl, updateFinal } = this.createAssistantStreamingRow();
    let accumulatedText = '';

    // Handle demo mode responses locally via dev fixtures
    if (this.isDemo && this.fixturesModule) {
      try {
        let demoQuery = userMessage;
        if (['1', '2', '3', '1.', '2.', '3.'].includes(userMessage.trim())) {
          const num = parseInt(userMessage.trim(), 10);
          const lastAss = [...(chat.messages || [])]
            .slice(0, -1)
            .reverse()
            .find((m) => m && (m.role === 'assistant' || m.role === 'coach'));
          if (lastAss && Array.isArray(lastAss.followUps) && lastAss.followUps[num - 1]) {
            demoQuery = lastAss.followUps[num - 1];
          }
        }
        const demoData = this.fixturesModule.getDemoResponse(demoQuery, this.selectedFocus);
        const tokens = (demoData.reply || '').split(' ');
        for (let i = 0; i < tokens.length; i++) {
          if (this.currentAbortController.signal.aborted) break;
          const tok = (i === 0 ? '' : ' ') + tokens[i];
          accumulatedText += tok;
          contentEl.textContent = accumulatedText;
          this.scrollToBottom(false);
          await new Promise((r) => setTimeout(r, 15));
        }

        const assistantMsgObj = {
          id: `msg_${Date.now()}_a`,
          role: 'assistant',
          content: demoData.reply,
          source: demoData.source || 'demo',
          badge: demoData.badge || 'Demo data',
          timestamp: new Date().toISOString(),
          rating: null,
          followUps: demoData.followUps || [],
          blocks: demoData.blocks || []
        };

        chat.messages.push(assistantMsgObj);
        chat.updatedAt = Date.now();
        this.storageManager.saveState(this.state);

        updateFinal(assistantMsgObj);
        this.renderActiveChat();
        this.announce('Demo coach response received.');
      } catch (err) {
        if (err.name === 'AbortError') {
          this.announce('Generation stopped.');
        }
      } finally {
        this.setInFlight(false);
        this.scrollToBottom(true);
        this.updateSendButtonState();
        this.inputEl.focus();
      }
      return;
    }

    try {
      const priorHistory = (chat.messages || []).slice(0, -1).slice(-10);
      const data = await coachApi.chatStream(
        {
          message: userMessage,
          history: priorHistory,
          domain: this.selectedFocus,
          focus: this.selectedFocus
        },
        (token) => {
          accumulatedText += token;
          contentEl.textContent = accumulatedText;
          this.scrollToBottom(false);
        },
        this.currentAbortController.signal
      );

      const finalReply = data.reply || accumulatedText;

      // Update assistant message object
      const assistantMsgObj = {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        content: finalReply,
        source: data.source,
        badge: data.badge || (data.source === 'ai' ? 'AI-generated' : (data.source === 'data' ? 'Based on your data' : null)),
        timestamp: new Date().toISOString(),
        rating: null,
        followUps: data.followUps || [],
        blocks: data.blocks || []
      };

      chat.messages.push(assistantMsgObj);
      chat.updatedAt = Date.now();
      this.storageManager.saveState(this.state);

      updateFinal(assistantMsgObj);
      this.renderActiveChat();
      this.announce('Coach response received.');
    } catch (err) {
      if (err.name === 'AbortError') {
        if (accumulatedText.trim().length > 0) {
          const partialMsg = {
            id: `msg_${Date.now()}_a`,
            role: 'assistant',
            content: accumulatedText,
            source: 'deterministic',
            badge: null,
            timestamp: new Date().toISOString(),
            rating: null,
            followUps: [],
            blocks: []
          };
          chat.messages.push(partialMsg);
          this.storageManager.saveState(this.state);
          this.renderActiveChat();
        } else if (row.parentNode) {
          row.parentNode.removeChild(row);
        }
        this.announce('Generation stopped.');
      } else {
        if (row.parentNode && !accumulatedText) {
          row.parentNode.removeChild(row);
        }
        const msg = err.message || 'Unable to generate coach response. Please try again.';
        this.errorMessageEl.textContent = msg;
        this.errorBanner.classList.remove('hidden');
        this.announce(`Error: ${msg}`);
      }
    } finally {
      this.setInFlight(false);
      this.scrollToBottom(true);
      this.updateSendButtonState();
      this.inputEl.focus();
    }
  }

  createAssistantStreamingRow() {
    const row = document.createElement('div');
    row.className = 'message-row coach-message-row';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar coach-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>';

    const wrapper = document.createElement('div');
    wrapper.className = 'message-bubble-wrapper';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble coach-bubble';

    const author = document.createElement('div');
    author.className = 'message-author';
    author.textContent = 'DHRUV AI Coach';

    const contentEl = document.createElement('div');
    contentEl.className = 'message-content';
    contentEl.textContent = '';

    const metaBar = document.createElement('div');
    metaBar.className = 'message-meta';

    const badge = document.createElement('span');
    badge.className = 'meta-badge badge-data hidden';
    metaBar.appendChild(badge);

    const time = document.createElement('span');
    time.className = 'meta-time';
    const now = new Date();
    time.textContent = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    metaBar.appendChild(time);

    bubble.appendChild(author);
    bubble.appendChild(contentEl);
    bubble.appendChild(metaBar);
    wrapper.appendChild(bubble);

    row.appendChild(avatar);
    row.appendChild(wrapper);

    this.transcriptEl.appendChild(row);
    this.scrollToBottom(true);

    const updateFinal = (msgObj) => {
      renderMarkdownSafe(contentEl, msgObj.content);
      if (msgObj.source === 'data' && msgObj.badge === 'Based on your data') {
        badge.className = 'meta-badge badge-data';
        badge.textContent = 'Based on your data';
        badge.classList.remove('hidden');
      } else if ((msgObj.source === 'ai' || msgObj.source === 'llm') && msgObj.badge === 'AI-generated') {
        badge.className = 'meta-badge badge-ai';
        badge.textContent = 'AI-generated';
        badge.classList.remove('hidden');
      } else if (this.isDemo && (msgObj.source === 'demo' || msgObj.badge === 'Demo data')) {
        badge.className = 'meta-badge badge-demo';
        badge.textContent = 'Demo data';
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    };

    return { row, contentEl, updateFinal };
  }

  setInFlight(loading) {
    this.inFlight = loading;
    if (this.inputEl) this.inputEl.disabled = loading;

    if (loading) {
      if (this.typingIndicator) this.typingIndicator.classList.remove('hidden');
      if (this.sendBtn) this.sendBtn.classList.add('hidden');
      if (this.stopBtn) this.stopBtn.classList.remove('hidden');
    } else {
      if (this.typingIndicator) this.typingIndicator.classList.add('hidden');
      if (this.stopBtn) this.stopBtn.classList.add('hidden');
      if (this.sendBtn) {
        this.sendBtn.classList.remove('hidden');
        this.updateSendButtonState();
      }
      this.currentAbortController = null;
    }
  }

  announce(msg) {
    if (this.announcer) {
      this.announcer.textContent = msg;
    }
  }
}

// Instantiate and initialize
const coachView = new CoachViewController();
if (typeof document !== 'undefined' && document.readyState) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => coachView.init());
  } else {
    coachView.init();
  }
}

export { CoachViewController, coachView };
export default coachView;
