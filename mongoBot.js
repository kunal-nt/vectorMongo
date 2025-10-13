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
      let isEcomm = ecommKeywords.some((kw) => userInput.toLowerCase().includes(kw));
      isEcomm = true;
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
You are an AI assistant that analyzes a large JSON dataset of e-commerce platform features.

JSON Data:
{featuresJSON}

Task: From this dataset, extract the **pathName** and **pathId** of all features required to build a basic e-commerce website.

---

### Dataset Description
Each JSON entry represents an e-commerce feature with these keys:
- **id** → Unique identifier for the feature.
- **name** → The display title (e.g., "Add to Cart", "Checkout").
- **pathName** → The hierarchical or functional path of the feature (e.g., "User > Authentication > Login").
- **pathId** → A unique internal mapping ID corresponding to that path.

**Feature IDs** indicate distinct platform modules (for example: “Cart Management”, “Product Listing”, “Checkout Flow”).

---

### Instructions
1. The JSON data can be large — analyze it efficiently without summarizing or rewriting it.
2. Identify only the features related to **basic e-commerce functionalities**, such as:
   - Product browsing and details  
   - Shopping cart  
   - Checkout and payments  
   - User login / signup  
   - Order summary  
3. Match features semantically — not just by keyword.
4. Do **not** modify, infer, or add features that don’t exist in the dataset.
5. If no relevant match is found, return an empty array \`[]\`.

---

### Output Format
Return **only** the matching feature paths as a valid JSON array:

\`\`\`json
[
  { "pathName": "", "pathId": "" }
]
\`\`\`

No explanations, no text — just the JSON array.

---

### Example
If relevant features exist such as “Cart”, “Checkout”, or “Login”, the output might look like:

\`\`\`json
[
  { "pathName": "Cart > Add to Cart", "pathId": "12345" },
  { "pathName": "Checkout > Payment", "pathId": "56789" }
]
\`\`\`

Goal: Efficiently extract the **core e-commerce feature paths** (\`pathName\`, \`pathId\`) needed to build a basic online store.
`;

      const template2 = `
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

      console.log({ systemContent });

      //      const systemContent = isEcomm
      // ? `You are a helpful AI assistant. List all  e-commerce features needed to make from the following features: ${featureResults.join(', ')}`
      // : 'You are a helpful AI assistant.';

      const messages = [{ role: 'system', content: systemContent }, ...this.memory];

      // 3️⃣ Stream GPT response
      const stream = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages,
        temperature: 0,
        // max_tokens: 1000,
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

  async getSingleResponse() {
    await this.initDB();

    let featureResults = await this.getAllData();
    let featuresJSON = JSON.stringify(featureResults);

    console.log('🧠 getSingleResponse');

    console.table(featureResults.slice(10, 14));
    console.log('\n\n');
    const prompt = `
You are an AI assistant that analyzes a large JSON dataset of e-commerce platform features.

JSON Data:
${featuresJSON}

Task: From this dataset, extract the pathName and pathId of all features required to build a  e-commerce website.

Instructions:

- Search Logically For making a e-commerce website .
- Return only a JSON array in this format:
[
  { "pathName": "", "pathId": "" }
]
- If no relevant match is found, return [].
`;

    const prompt2 = `
You are an AI assistant that analyzes a large JSON dataset of e-commerce platform features.

JSON Data:
${featuresJSON}

Task: From this dataset, extract the pathName and pathId of relevant features required to build a only product catalog page of e-commerce website.

Instructions:

- Return only a JSON array in this format:
[
  { "pathName": "", "pathId": "" }
]
- If no relevant match is found, return [].

  `;

    //

    try {
      const response = await this.openai.completions.create({
        model: 'gpt-4o-mini', // or "gpt-4o"
        prompt: prompt,
        max_tokens: 2000,
      });

      const result = response.choices[0].text.trim();
      console.log('🧠 result');
      console.log(result);
      return result;
    } catch (error) {
      console.error('OpenAI Error:', error);
      return 'Error processing your request.';
    }
  }
}

export default LongChainChatbot;
