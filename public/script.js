class ChatbotApp {
  constructor() {
    this.sessionId = null;
    this.isStreaming = false;
    this.currentMode = 'general';
    this.initializeElements();
    this.initializeEventListeners();
    this.initializeSession();
    this.checkServerStatus();
  }

  initializeElements() {
    this.chatMessages = document.getElementById('chatMessages');
    this.messageInput = document.getElementById('messageInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.clearBtn = document.getElementById('clearBtn');
    this.quotationBtn = document.getElementById('quotationBtn');
    this.generalBtn = document.getElementById('generalBtn');
    this.memoryCount = document.getElementById('memoryCount');
    this.status = document.getElementById('status');
    this.quotationInfo = document.getElementById('quotationInfo');
    this.quotationPhase = document.getElementById('quotationPhase');
    this.quotationProgress = document.getElementById('quotationProgress');
  }

  initializeEventListeners() {
    this.sendBtn.addEventListener('click', () => this.sendMessage());
    this.clearBtn.addEventListener('click', () => this.clearConversation());
    this.quotationBtn.addEventListener('click', () => this.startQuotation());
    this.generalBtn.addEventListener('click', () => this.endQuotation());

    this.messageInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Auto-resize input
    this.messageInput.addEventListener('input', () => {
      this.messageInput.style.height = 'auto';
      this.messageInput.style.height = this.messageInput.scrollHeight + 'px';
    });
  }

  async initializeSession() {
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        this.sessionId = data.sessionId;
        this.updateStatus('Connected', 'online');
        this.enableInput();
      } else {
        throw new Error('Failed to create session');
      }
    } catch (error) {
      console.error('Session initialization error:', error);
      this.updateStatus('Connection failed', 'offline');
    }
  }

  async checkServerStatus() {
    try {
      const response = await fetch('/api/health');
      if (response.ok) {
        const data = await response.json();
        if (data.hasApiKey) {
          this.updateStatus('Ready', 'online');
        } else {
          this.updateStatus('API key missing', 'offline');
        }
      } else {
        this.updateStatus('Server error', 'offline');
      }
    } catch (error) {
      console.error('Health check error:', error);
      this.updateStatus('Server unreachable', 'offline');
    }
  }

  updateStatus(message, type) {
    this.status.innerHTML = `
            <span class="status-indicator ${type}"></span>
            ${message}
        `;
  }

  enableInput() {
    this.messageInput.disabled = false;
    this.sendBtn.disabled = false;
    this.messageInput.focus();
  }

  disableInput() {
    this.messageInput.disabled = true;
    this.sendBtn.disabled = true;
  }

  async sendMessage() {
    const message = this.messageInput.value.trim();
    if (!message || this.isStreaming) return;

    // Add user message to chat
    this.addMessage('user', message);
    this.messageInput.value = '';
    this.messageInput.style.height = 'auto';

    // Disable input while streaming
    this.disableInput();
    this.isStreaming = true;

    try {
      // Create assistant message placeholder
      const assistantMessageElement = this.addMessage('assistant', '');

      // Stream the response
      await this.streamResponse(message, assistantMessageElement);
    } catch (error) {
      console.error('Send message error:', error);
      this.addMessage('assistant', `Error: ${error.message}`);
    } finally {
      this.isStreaming = false;
      this.enableInput();
      this.updateMemoryCount();
      if (this.currentMode === 'quotation') {
        this.updateQuotationStatus();
      }
    }
  }

  async streamResponse(message, messageElement) {
    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: message,
          sessionId: this.sessionId,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponse = '';

      // Add streaming class
      messageElement.classList.add('streaming');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        fullResponse += chunk;

        // Update message content
        const contentElement = messageElement.querySelector('.message-content');
        contentElement.textContent = fullResponse;

        // Scroll to bottom
        this.scrollToBottom();
      }

      // Remove streaming class
      messageElement.classList.remove('streaming');
    } catch (error) {
      console.error('Streaming error:', error);
      const contentElement = messageElement.querySelector('.message-content');
      contentElement.textContent = `Error: ${error.message}`;
      messageElement.classList.remove('streaming');
    }
  }

  addMessage(role, content) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = role === 'user' ? '👤' : '🤖';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.textContent = content;

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(contentDiv);
    this.chatMessages.appendChild(messageDiv);

    this.scrollToBottom();
    return messageDiv;
  }

  scrollToBottom() {
    this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
  }

  async clearConversation() {
    if (!this.sessionId) return;

    try {
      const response = await fetch('/api/clear', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: this.sessionId,
        }),
      });

      if (response.ok) {
        // Clear chat messages
        this.chatMessages.innerHTML = '';
        this.updateMemoryCount();

        // Show confirmation
        this.addMessage('assistant', 'Conversation cleared successfully!');
      } else {
        throw new Error('Failed to clear conversation');
      }
    } catch (error) {
      console.error('Clear conversation error:', error);
      this.addMessage('assistant', `Error clearing conversation: ${error.message}`);
    }
  }

  async updateMemoryCount() {
    if (!this.sessionId) return;

    try {
      const response = await fetch(`/api/memory/${this.sessionId}`);
      if (response.ok) {
        const data = await response.json();
        const count = data.memoryLength;
        this.memoryCount.textContent =
          count > 0 ? `${count} messages in memory` : 'No messages in memory';
      }
    } catch (error) {
      console.error('Memory count error:', error);
    }
  }

  async startQuotation() {
    if (!this.sessionId) return;

    try {
      const response = await fetch(`/api/quotation/start/${this.sessionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        this.currentMode = 'quotation';
        this.quotationBtn.style.display = 'none';
        this.generalBtn.style.display = 'block';
        this.quotationInfo.style.display = 'block';
        
        // Add welcome message for quotation
        this.addMessage('assistant', 'Welcome! I\'m here to help you create a custom quotation for your e-commerce platform. Let\'s start by understanding your business requirements. What type of business are you running, and what are your main goals for the platform?');
        
        this.updateQuotationStatus();
      } else {
        throw new Error('Failed to start quotation mode');
      }
    } catch (error) {
      console.error('Start quotation error:', error);
      this.addMessage('assistant', `Error starting quotation: ${error.message}`);
    }
  }

  async endQuotation() {
    if (!this.sessionId) return;

    try {
      const response = await fetch(`/api/quotation/end/${this.sessionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        this.currentMode = 'general';
        this.quotationBtn.style.display = 'block';
        this.generalBtn.style.display = 'none';
        this.quotationInfo.style.display = 'none';
        
        this.addMessage('assistant', 'Switched back to general chat mode. How can I help you?');
      } else {
        throw new Error('Failed to end quotation mode');
      }
    } catch (error) {
      console.error('End quotation error:', error);
      this.addMessage('assistant', `Error ending quotation: ${error.message}`);
    }
  }

  async updateQuotationStatus() {
    if (!this.sessionId || this.currentMode !== 'quotation') return;

    try {
      const response = await fetch(`/api/quotation/status/${this.sessionId}`);
      if (response.ok) {
        const data = await response.json();
        const status = data.quotationStatus;
        
        // Update phase display
        const phaseMap = {
          'gathering': 'Gathering Requirements',
          'clarifying': 'Clarifying Details',
          'finalizing': 'Generating Quotation',
          'completed': 'Quotation Complete'
        };
        
        this.quotationPhase.textContent = `Phase: ${phaseMap[status.phase] || status.phase}`;
        
        // Update progress
        const progressMap = {
          'gathering': 25,
          'clarifying': 50,
          'finalizing': 75,
          'completed': 100
        };
        
        this.quotationProgress.textContent = `Progress: ${progressMap[status.phase] || 0}%`;
      }
    } catch (error) {
      console.error('Quotation status error:', error);
    }
  }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new ChatbotApp();
});
