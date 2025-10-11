// mongoBot.mjs
import { MongoClient } from 'mongodb';
import OpenAI from 'openai';
import { OpenAIEmbeddings } from '@langchain/openai';
import 'dotenv/config';

/**
 * 🌟 Configuration
 */

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = 'langchain';
const COLLECTION_NAME = 'feature_embeddings';
const VECTOR_INDEX = 'vector_index'; // must match Atlas vector search index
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

    this.client = new MongoClient(MONGO_URI);
  }

  /** 🔌 Connect to MongoDB */
  async initDB() {
    if (!this.client.topology?.isConnected()) await this.client.connect();
    this.db = this.client.db(DB_NAME);
    this.collection = this.db.collection(COLLECTION_NAME);
  }

  async getAllData() {
    try {
      console.log('🧩 Found Url', MONGO_URI);

      await this.initDB();

      // Fetch all documents
      const data = await this.collection
        .find({}, { projection: { id: 1, name: 1, pathName: 1, pathId: 1, _id: 0 } })
        .toArray();

      console.log('✅ Found documents:', data.length);
      return data;
    } catch (error) {
      console.log('🧩 Error while fetching data');
      console.error(error);
    }
  }

  /** 🔥 Stream GPT-4o responses with ecomm feature lookup */
  async *getStreamingResponse(userInput) {
    try {
      this.memory.push({ role: 'user', content: userInput });

      // 1️⃣ Check for ecomm keywords
      const ecommKeywords = ['ecomm', 'e-commerce', 'shop', 'product', 'cart', 'checkout'];
      const isEcomm = ecommKeywords.some((kw) => userInput.toLowerCase().includes(kw));
      console.log({ isEcomm });
      // Fetch All the Data From Mongo
      // make parent to child From [Normal to DeCentreal]
      // change prmot in the to tell data

      //  1. Explain Data Set  , Explain each colume of  JSon , Expain FeatureIds
      //  2. Ask fro Basic Ecom From Features Ids from the dataset  I have Provided

      let featureResults = await this.getAllData();
      let featuresJSON = JSON.stringify(featureResults);
      let userQuery = userInput;

      const template = `
You are an assistant that helps fetch e-commerce platform features from JSON data.

JSON data:
{featuresJSON}

User Query: "{userQuery}"

Instructions:
1. Identify all features from the JSON that match the user's query.
2. Return results only as a JSON array of objects with this structure: id, name, pathName, pathId.
3. Do not add or modify any features, only select matching ones.
4. If no match is found, return an empty array.
`;
      // 2️⃣ System message
      const systemContent = isEcomm ? template : 'You are a helpful AI assistant.';

      //      const systemContent = isEcomm
      // ? `You are a helpful AI assistant. List all  e-commerce features needed to make from the following features: ${featureResults.join(', ')}`
      // : 'You are a helpful AI assistant.';

      const messages = [{ role: 'system', content: systemContent }, ...this.memory];

      // 3️⃣ Stream GPT response
      const stream = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages,
        temperature: 0,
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

      // 4️⃣ Append ecomm results
      // if (featureResults) {
      //   fullResponse += `\n\n📝 Feature Results:\nHuman-Readable: ${featureResults.humanReadable.join(' | ')}\nMachine-Readable: ${featureResults.machineReadable.join(' | ')}`;
      // }

      console.log('🧩 fullResponse');
      console.log(fullResponse);
      this.memory.push({ role: 'assistant', content: fullResponse });
    } catch (err) {
      console.error('❌ Error in streaming:', err);
      yield `Error: ${err.message}`;
    }
  }

  /** 🔍 Query MongoDB vector search */
  async queryFeatures(userQuery, limit = 5) {
    await this.initDB();

    const embeddings = new OpenAIEmbeddings({
      openAIApiKey: OPENAI_KEY,
      model: 'text-embedding-3-small',
    });

    const queryVector = await embeddings.embedQuery(userQuery);

    const results = await this.collection
      .aggregate([
        {
          $vectorSearch: {
            index: VECTOR_INDEX,
            queryVector,
            path: 'vector',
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
            score: { $meta: 'vectorSearchScore' },
          },
        },
      ])
      .toArray();
    console.log('🔍 MongoDB vector search results:', results);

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

export default LongChainChatbot;
