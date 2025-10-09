// LongChainChatbot.js
const { MongoClient } = require("mongodb");
const { OpenAI } = require("openai");
const { OpenAIEmbeddings } = require("langchain/embeddings/openai");

class LongChainChatbot {
  constructor() {
    this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.memory = [];

    // MongoDB
    this.client = new MongoClient(process.env.MONGO_URI);
    this.dbName = "langchain";
    this.collectionName = "feature_embeddings";
  }

  async initDB() {
    if (!this.client.topology?.isConnected()) await this.client.connect();
    this.db = this.client.db(this.dbName);
    this.collection = this.db.collection(this.collectionName);
  }

  /** Streaming GPT-4o response */
  async* getStreamingResponse(userInput) {
    try {
      this.memory.push({ role: "user", content: userInput });
      const messages = [
        { role: "system", content: "You are a helpful AI assistant." },
        ...this.memory,
      ];

      const stream = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages,
        temperature: 0.7,
        max_tokens: 1000,
        stream: true,
      });

      let fullResponse = "";
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || "";
        if (content) {
          fullResponse += content;
          yield content;
        }
      }

      this.memory.push({ role: "assistant", content: fullResponse });
    } catch (err) {
      console.error("Error in streaming:", err);
      yield `Error: ${err.message}`;
    }
  }

  /** Query MongoDB vector search */
  async queryFeatures(userQuery, limit = 5) {
    await this.initDB();

    const embeddings = new OpenAIEmbeddings({
      openAIApiKey: process.env.OPENAI_API_KEY,
      model: "text-embedding-3-small",
    });

    const queryVector = await embeddings.embedQuery(userQuery);

    const results = await this.collection
      .aggregate([
        {
          $vectorSearch: {
            index: "vector_index", // must match Atlas index
            queryVector,
            path: "vector",
            numCandidates: 50,
            limit,
          },
        },
        {
          $project: {
            _id: 0,
            name: 1,
            pathId: 1,
            score: { $meta: "vectorSearchScore" },
          },
        },
      ])
      .toArray();

    return { outputjson: results.map((r) => r.pathId) };
  }

  clearMemory() {
    this.memory = [];
  }

  getMemory() {
    return this.memory;
  }

  getMemoryLength() {
    return this.memory.length;
  }
}

module.exports = LongChainChatbot;
