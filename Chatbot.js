const OpenAI = require('openai');

class LongChainChatbot {
    constructor() {
        /**
         * Initialize the chatbot with OpenAI and memory.
         */
        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
        });
        this.memory = [];
    }

    /**
     * Get response from the chatbot.
     * @param {string} userInput - The user's input message
     * @returns {Promise<string>} - The chatbot's response
     */
    async getResponse(userInput) {
        try {
            // Add user message to memory
            this.memory.push({ role: 'user', content: userInput });

            // Prepare messages for OpenAI (include conversation history)
            const messages = [
                { role: 'system', content: 'You are a helpful AI assistant.' },
                ...this.memory
            ];

            // Get response from OpenAI
            const completion = await this.openai.chat.completions.create({
                model: 'gpt-4o',
                messages: messages,
                temperature: 0.7,
                max_tokens: 1000,
            });

            const response = completion.choices[0].message.content;

            // Add AI response to memory
            this.memory.push({ role: 'assistant', content: response });

            return response;
        } catch (error) {
            console.error('Error in getResponse:', error);
            return `Error: ${error.message}`;
        }
    }

    /**
     * Get streaming response from the chatbot.
     * @param {string} userInput - The user's input message
     * @returns {AsyncGenerator<string>} - Streaming response chunks
     */
    async* getStreamingResponse(userInput) {
        try {
            // Add user message to memory
            this.memory.push({ role: 'user', content: userInput });

            // Prepare messages for OpenAI (include conversation history)
            const messages = [
                { role: 'system', content: 'You are a helpful AI assistant.' },
                ...this.memory
            ];

            // Get streaming response from OpenAI
            const stream = await this.openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: messages,
                temperature: 0.7,
                max_tokens: 1000,
                stream: true,
            });

            let fullResponse = '';

            for await (const chunk of stream) {
                const content = chunk.choices[0]?.delta?.content || '';
                if (content) {
                    fullResponse += content;
                    yield content;
                }
            }

            // Add AI response to memory
            this.memory.push({ role: 'assistant', content: fullResponse });

        } catch (error) {
            console.error('Error in getStreamingResponse:', error);
            yield `Error: ${error.message}`;
        }
    }

    /**
     * Clear conversation memory.
     */
    clearMemory() {
        this.memory = [];
    }

    /**
     * Get conversation history.
     * @returns {Array} - Array of conversation messages
     */
    getMemory() {
        return this.memory;
    }

    /**
     * Get memory length.
     * @returns {number} - Number of messages in memory
     */
    getMemoryLength() {
        return this.memory.length;
    }
}

module.exports = LongChainChatbot;
