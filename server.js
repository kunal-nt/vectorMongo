import express from 'express';
import cors from 'cors';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import 'dotenv/config';

import { fileURLToPath } from 'url';
import { dirname } from 'path';

import LongChainChatbot from './mongoBot.js';

// Recreate __filename and __dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// console.log(process.env.OPENAI_API_KEY)

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Store chatbot instances per session
const chatbotSessions = new Map();

// Helper function to get or create chatbot for session
function getChatbotForSession(sessionId) {
  if (!chatbotSessions.has(sessionId)) {
    chatbotSessions.set(sessionId, new LongChainChatbot());
  }
  return chatbotSessions.get(sessionId);
}

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Get or create session
app.post('/api/session', (req, res) => {
  const sessionId = uuidv4();
  chatbotSessions.set(sessionId, new LongChainChatbot());
  res.json({ sessionId });
});

// Chat endpoint with streaming
app.post('/api/chat/stream', async (req, res) => {
  const { message, sessionId } = req.body;

  if (!message || !sessionId) {
    return res.status(400).json({ error: 'Message and sessionId are required' });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OpenAI API key not configured' });
  }

  const chatbot = getChatbotForSession(sessionId);

  // Set headers for streaming
  res.writeHead(200, {
    'Content-Type': 'text/plain',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
  });

  try {
    // Stream the response
    for await (const chunk of chatbot.getStreamingResponse(message)) {
      res.write(chunk);
    }
    res.end();
  } catch (error) {
    console.error('Streaming error:', error);
    res.write(`Error: ${error.message}`);
    res.end();
  }
});

// Regular chat endpoint (non-streaming)
app.post('/api/chat', async (req, res) => {
  const { message, sessionId } = req.body;

  if (!message || !sessionId) {
    return res.status(400).json({ error: 'Message and sessionId are required' });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OpenAI API key not configured' });
  }

  try {
    const chatbot = getChatbotForSession(sessionId);
    const response = await chatbot.getResponse(message);
    res.json({ response });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Clear conversation memory
app.post('/api/clear', (req, res) => {
  const { sessionId } = req.body;

  if (!sessionId) {
    return res.status(400).json({ error: 'SessionId is required' });
  }

  const chatbot = getChatbotForSession(sessionId);
  chatbot.clearMemory();
  res.json({ message: 'Conversation cleared successfully' });
});

// Get conversation memory info
app.get('/api/memory/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const chatbot = getChatbotForSession(sessionId);

  res.json({
    memoryLength: chatbot.getMemoryLength(),
    memory: chatbot.getMemory(),
  });
});

// Get quotation status
app.get('/api/quotation/status/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const chatbot = getChatbotForSession(sessionId);

  res.json(chatbot.getQuotationStatus());
});

// Switch to quotation mode
app.post('/api/quotation/start/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const chatbot = getChatbotForSession(sessionId);
  
  chatbot.switchToQuotationMode();
  res.json({ message: 'Switched to quotation mode', mode: 'quotation' });
});

// Switch to general mode
app.post('/api/quotation/end/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const chatbot = getChatbotForSession(sessionId);
  
  chatbot.switchToGeneralMode();
  res.json({ message: 'Switched to general mode', mode: 'general' });
});

// Reset quotation
app.post('/api/quotation/reset/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const chatbot = getChatbotForSession(sessionId);
  
  chatbot.quotationAssistant.resetQuotation();
  res.json({ message: 'Quotation reset successfully' });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    hasApiKey: !!process.env.OPENAI_API_KEY,
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🤖 LongChain Chatbot Server running on http://localhost:${PORT}`);
  // console.log(`📝 Make sure to set OPENAI_API_KEY in your .env file`);

  if (!process.env.OPENAI_API_KEY) {
    console.warn('⚠️  WARNING: OPENAI_API_KEY not found in environment variables');
  }
});

// Export app for use in other modules
export default app;
