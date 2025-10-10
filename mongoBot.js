// mongoBot.mjs
import { MongoClient } from "mongodb";
import OpenAI from "openai";
import { OpenAIEmbeddings } from "@langchain/openai";
import "dotenv/config";

/**
 * 🌟 Configuration
 */
const DB_NAME = "longchain";
const COLLECTION_NAME = "feature_embeddings";
const VECTOR_INDEX = "vector_index"; // must match Atlas vector search index
const OPENAI_KEY = process.env.OPENAI_API_KEY;

/**
 * 📝 Chatbot Class Flow:
 * 1. Initialize MongoDB & OpenAI
 * 2. Query MongoDB embeddings
 * 3. Stream GPT-4o response
 * 4. If ecomm keywords present, include relevant features
 */
export class LongChainChatbot {
  constructor() {
    this.openai = new OpenAI({ apiKey: OPENAI_KEY });
    this.memory = [];
    this.client = new MongoClient(process.env.MONGO_URI);
  }

  /** 🔌 Connect to MongoDB */
  async initDB() {
    if (!this.client.topology?.isConnected()) await this.client.connect();
    this.db = this.client.db(DB_NAME);
    this.collection = this.db.collection(COLLECTION_NAME);
  }

  /** 🔥 Stream GPT-4o responses with ecomm feature lookup */
  async* getStreamingResponse(userInput) {
    try {
      this.memory.push({ role: "user", content: userInput });

      // 1️⃣ Check for ecomm keywords
      const ecommKeywords = ["ecomm", "e-commerce", "shop", "product", "cart", "checkout"];
      const isEcomm = ecommKeywords.some((kw) => userInput.toLowerCase().includes(kw));

      let featureResults = null;
      if (isEcomm || true) {
        console.log("🛒 Ecomm keyword detected, querying features...");
        const promt = `find all realted features based on the following context 
        ----
        ${userInput}`
        featureResults = await this.queryFeatures(userInput, 5);
      }

      // 2️⃣ System message
      const systemContent = isEcomm
        ? `You are a helpful AI assistant. List all  e-commerce features needed to make from the following features: ${featureResults.humanReadable.join(", ")}`
        : "You are a helpful AI assistant.";

      const messages = [
        { role: "system", content: systemContent },
        ...this.memory,
      ];

      // 3️⃣ Stream GPT response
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

      // 4️⃣ Append ecomm results
      if (featureResults) {
        fullResponse += `\n\n📝 Feature Results:\nHuman-Readable: ${featureResults.humanReadable.join(" | ")}\nMachine-Readable: ${featureResults.machineReadable.join(" | ")}`;
      }

      console.log("🧩 fullResponse")
      // console.log(fullResponse)
      this.memory.push({ role: "assistant", content: fullResponse });
    } catch (err) {
      console.error("❌ Error in streaming:", err);
      yield `Error: ${err.message}`;
    }
  }

  /** 🔍 Query MongoDB vector search */
  async queryFeatures(userQuery, limit = 5) {
    await this.initDB();

    const embeddings = new OpenAIEmbeddings({
      openAIApiKey: OPENAI_KEY,
      model: "text-embedding-3-small",
    });

    const queryVector = await embeddings.embedQuery(userQuery);

    const results = await this.collection
      .aggregate([
        {
          $vectorSearch: {
            index: VECTOR_INDEX,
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
            pathName: 1,
            pathId: 1,
            score: { $meta: "vectorSearchScore" },
          },
        },
      ])
      .toArray();
console.log("🔍 MongoDB vector search results:", results);


    return {
      humanReadable: results.map((r) => r.pathName),
      machineReadable: results.map((r) => r.pathId),
    };
  }

  /** 🗑 Clear chat memory */
  clearMemory() {
    this.memory = [];
  }

  /** 🧠 Get memory */
  getMemory() {
    return this.memory;
  }

  /** 📏 Memory length */
  getMemoryLength() {
    return this.memory.length;
  }
}

export default LongChainChatbot