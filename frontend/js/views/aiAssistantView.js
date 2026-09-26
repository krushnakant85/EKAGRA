import { aiService } from '../services/aiService.js';
import { authService } from '../services/authService.js';

/**
 * AI Assistant View Controller
 */
class AIAssistantView {
  constructor() {
    this.currentConversationId = null;
    this.isRequestPending = false;
    this.conversations = [];

    // DOM Elements
    this.conversationsListEl = null;
    this.messagesContainerEl = null;
    this.chatInputEl = null;
    this.btnSendEl = null;
    this.btnNewChatEl = null;
    this.chatTitleEl = null;
    this.emptyStateEl = null;
    this.logoutBtnEl = null;
  }

  /**
   * Initialize view and event bindings
   */
  async init() {
    // 1. Auth Guard
    if (!authService.isAuthenticated()) {
      window.location.href = 'login.html';
      return;
    }

    this._cacheDom();
    this._bindEvents();

    // 2. Load conversations
    await this.loadConversations();
  }

  _cacheDom() {
    this.conversationsListEl = document.getElementById('conversation-list');
    this.messagesContainerEl = document.getElementById('messages-container');
    this.chatInputEl = document.getElementById('chat-input');
    this.btnSendEl = document.getElementById('btn-send');
    this.btnNewChatEl = document.getElementById('btn-new-chat');
    this.chatTitleEl = document.getElementById('active-chat-title');
    this.emptyStateEl = document.getElementById('ai-empty-state');
    this.logoutBtnEl = document.getElementById('logoutBtn') || document.getElementById('logout-btn');
  }

  _bindEvents() {
    // Logout button
    if (this.logoutBtnEl) {
      this.logoutBtnEl.addEventListener('click', () => {
        authService.logout();
      });
    }

    // New chat button
    if (this.btnNewChatEl) {
      this.btnNewChatEl.addEventListener('click', () => this.startNewChat());
    }

    // Send button
    if (this.btnSendEl) {
      this.btnSendEl.addEventListener('click', () => this.sendMessage());
    }

    // Textarea Enter/Shift+Enter & auto-resize
    if (this.chatInputEl) {
      this.chatInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendMessage();
        }
      });

      this.chatInputEl.addEventListener('input', () => {
        this.chatInputEl.style.height = 'auto';
        this.chatInputEl.style.height = `${Math.min(this.chatInputEl.scrollHeight, 160)}px`;
      });
    }

    // Quick action buttons
    document.querySelectorAll('.quick-action-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prompt = btn.getAttribute('data-prompt');
        if (prompt) {
          this.sendDirectMessage(prompt);
        }
      });
    });
  }

  /**
   * Load and render list of conversations
   */
  async loadConversations() {
    try {
      const res = await aiService.getConversations({ limit: 50 });
      this.conversations = res || [];
      this.renderConversationsList();
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  }

  renderConversationsList() {
    if (!this.conversationsListEl) return;

    if (this.conversations.length === 0) {
      this.conversationsListEl.innerHTML = `
        <div style="color: #64748b; font-size: 0.8rem; text-align: center; padding: 1rem;">
          No conversations yet
        </div>
      `;
      return;
    }

    this.conversationsListEl.innerHTML = this.conversations.map((c) => `
      <div class="conversation-item ${this.currentConversationId === c.id ? 'active' : ''}" data-id="${c.id}">
        <span class="conversation-item-title">${this.escapeHtml(c.title || 'Conversation')}</span>
        <button class="btn-delete-conv" data-id="${c.id}" title="Delete conversation" aria-label="Delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      </div>
    `).join('');

    // Attach click events
    this.conversationsListEl.querySelectorAll('.conversation-item').forEach((item) => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.btn-delete-conv')) return;
        const id = Number(item.getAttribute('data-id'));
        this.selectConversation(id);
      });
    });

    this.conversationsListEl.querySelectorAll('.btn-delete-conv').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute('data-id'));
        this.deleteConversation(id);
      });
    });
  }

  /**
   * Start clean new chat session
   */
  startNewChat() {
    this.currentConversationId = null;
    if (this.chatTitleEl) this.chatTitleEl.textContent = 'New Conversation';
    if (this.messagesContainerEl) this.messagesContainerEl.innerHTML = '';
    if (this.emptyStateEl) this.emptyStateEl.style.display = 'flex';
    this.renderConversationsList();
    if (this.chatInputEl) {
      this.chatInputEl.value = '';
      this.chatInputEl.focus();
    }
  }

  /**
   * Select and load an existing conversation
   */
  async selectConversation(id) {
    if (this.isRequestPending) return;
    this.currentConversationId = id;
    this.renderConversationsList();

    if (this.emptyStateEl) this.emptyStateEl.style.display = 'none';

    try {
      const conv = await aiService.getConversation(id);
      if (this.chatTitleEl) this.chatTitleEl.textContent = conv.title || 'Conversation';

      if (this.messagesContainerEl) {
        this.messagesContainerEl.innerHTML = '';
        (conv.messages || []).forEach((msg) => {
          this.appendMessageBubble(msg.role, msg.content);
        });
        this.scrollToBottom();
      }
    } catch (err) {
      console.error('Failed to load conversation details:', err);
    }
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(id) {
    if (!confirm('Are you sure you want to delete this conversation?')) return;

    try {
      await aiService.deleteConversation(id);
      if (this.currentConversationId === id) {
        this.startNewChat();
      }
      await this.loadConversations();
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
  }

  /**
   * Send direct message from quick action chip
   */
  sendDirectMessage(prompt) {
    if (this.chatInputEl) {
      this.chatInputEl.value = prompt;
      this.sendMessage();
    }
  }

  /**
   * Send message
   */
  async sendMessage() {
    if (this.isRequestPending) return;
    const text = this.chatInputEl?.value?.trim();
    if (!text) return;

    // Reset input
    this.chatInputEl.value = '';
    this.chatInputEl.style.height = 'auto';

    if (this.emptyStateEl) this.emptyStateEl.style.display = 'none';

    // 1. Append user message bubble immediately
    this.appendMessageBubble('user', text);
    this.scrollToBottom();

    // 2. Append thinking indicator
    const thinkingEl = this.appendThinkingIndicator();
    this.scrollToBottom();

    // 3. Disable controls
    this.setInputState(false);

    try {
      const response = await aiService.chat({
        message: text,
        conversation_id: this.currentConversationId
      });

      // Remove thinking indicator
      if (thinkingEl) thinkingEl.remove();

      // Update active conversation ID & title
      if (!this.currentConversationId && response.conversation_id) {
        this.currentConversationId = response.conversation_id;
        if (this.chatTitleEl) this.chatTitleEl.textContent = response.title || text.slice(0, 30);
        await this.loadConversations();
      }

      // Append assistant response
      const assistantText = response?.message?.content || 'No response generated.';
      this.appendMessageBubble('assistant', assistantText);
      this.scrollToBottom();

    } catch (err) {
      if (thinkingEl) thinkingEl.remove();
      this.appendMessageBubble('assistant', 'Something went wrong while generating the response. Your tracked data is still safe.');
      this.scrollToBottom();
      console.error('AI chat failed:', err);
    } finally {
      this.setInputState(true);
      if (this.chatInputEl) this.chatInputEl.focus();
    }
  }

  /**
   * Append message bubble to DOM
   */
  appendMessageBubble(role, content) {
    if (!this.messagesContainerEl) return;

    const row = document.createElement('div');
    row.className = `message-row ${role}`;

    const isUser = role === 'user';
    const avatar = document.createElement('div');
    avatar.className = `message-avatar ${isUser ? 'user-avatar' : 'ai-avatar'}`;
    avatar.textContent = isUser ? 'You' : 'AI';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    if (isUser) {
      bubble.textContent = content;
    } else {
      bubble.innerHTML = this.renderMarkdown(content);
    }

    row.appendChild(avatar);
    row.appendChild(bubble);
    this.messagesContainerEl.appendChild(row);
  }

  /**
   * Append thinking indicator
   */
  appendThinkingIndicator() {
    if (!this.messagesContainerEl) return null;

    const row = document.createElement('div');
    row.className = 'message-row assistant thinking-row';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar ai-avatar';
    avatar.textContent = 'AI';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.innerHTML = `
      <div class="thinking-indicator">
        <span>Thinking</span>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    `;

    row.appendChild(avatar);
    row.appendChild(bubble);
    this.messagesContainerEl.appendChild(row);
    return row;
  }

  /**
   * Safe Markdown Renderer
   * Sanitizes all HTML before formatting basic markdown tags.
   */
  renderMarkdown(text = '') {
    if (!text) return '';

    // 1. Escape HTML entities to prevent XSS injection
    let safe = this.escapeHtml(text);

    // 2. Headings (###, ##, #)
    safe = safe.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    safe = safe.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    safe = safe.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // 3. Bold (**text**)
    safe = safe.replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>');

    // 4. Inline code (`code`)
    safe = safe.replace(/`([^`]+)`/gim, '<code>$1</code>');

    // 5. Bullet lists (- or *)
    safe = safe.replace(/^\s*[-*]\s+(.*$)/gim, '<li>$1</li>');
    safe = safe.replace(/(<li>.*<\/li>)/gis, '<ul>$1</ul>');

    // 6. Paragraphs & line breaks
    safe = safe.replace(/\n\n+/g, '</p><p>');
    safe = safe.replace(/\n/g, '<br>');

    return `<p>${safe}</p>`;
  }

  /**
   * HTML escape helper
   */
  escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Scroll messages container to bottom
   */
  scrollToBottom() {
    if (this.messagesContainerEl) {
      this.messagesContainerEl.scrollTop = this.messagesContainerEl.scrollHeight;
    }
  }

  /**
   * Enable/disable input and buttons
   */
  setInputState(enabled) {
    this.isRequestPending = !enabled;
    if (this.btnSendEl) this.btnSendEl.disabled = !enabled;
    if (this.chatInputEl) this.chatInputEl.disabled = !enabled;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const view = new AIAssistantView();
  view.init();
});
