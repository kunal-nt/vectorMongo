class ChatbotApp {
    constructor() {
        this.sessionId = null;
        this.isStreaming = false;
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
        this.memoryCount = document.getElementById('memoryCount');
        this.status = document.getElementById('status');
    }

    initializeEventListeners() {
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.clearBtn.addEventListener('click', () => this.clearConversation());
        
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
                    sessionId: this.sessionId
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
                    sessionId: this.sessionId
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
                this.memoryCount.textContent = count > 0 
                    ? `${count} messages in memory` 
                    : 'No messages in memory';
            }
        } catch (error) {
            console.error('Memory count error:', error);
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new ChatbotApp();
});


