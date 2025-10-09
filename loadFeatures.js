// loadSingleJsonEmbedding.js
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
const { OpenAIEmbeddings } = require("@langchain/openai");
const OpenAI = require("openai");


require("dotenv").config();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017";
const DB_NAME = "langchain";
const COLLECTION_NAME = "feature_embeddings";


const VECTOR_FIELD = "vector"; // field storing embeddings
const INDEX_NAME = "vector_index"; // name of the index
const DIMENSIONS = 1536; // for text-embedding-3-small
const METRIC = "cosine"; // or "euclidean"

// 1️⃣ Read and parse JSON
const jsonPath = path.join(__dirname, "features.json"); // rename if needed
const jsonData = JSON.parse(fs.readFileSync(jsonPath, "utf8"));

// 2️⃣ Recursive extractor to flatten the tree
function extractFeatures(features, parentPath = [] , parentIds = []) {
  let results = [];

  for (const f of features) {
    const currentPath = [...parentPath, f.name];
    const currentPathId = [...parentIds , f.id];
    results.push({
      id: f.id || null,
      name: f.name,
      pathName: currentPath.join(" > "),
      path:  currentPathId.join("#")
    });

    if (Array.isArray(f.features) && f.features.length > 0) {
      results = results.concat(extractFeatures(f.features, currentPath , currentPathId));
    }
  }
  return results;
}

// 3️⃣ Load embeddings
async function loadEmbeddings() {
  const client = new MongoClient(MONGO_URI);
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    const allFeatures = extractFeatures(jsonData.features);
    console.log(`🧩 Found ${allFeatures.length} features to embed...`);

    for (const feature of allFeatures) {
      console.log(`🔹 Embedding: ${feature.path}`);
      console.log(`🔹 Embedding Name: ${feature.pathName}`);

      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: feature.path,
      });

      const embedding = embeddingResponse.data[0].embedding;

      await collection.insertOne({
        ...feature,
        vector:embedding,
        createdAt: new Date(),
      });
    }

    console.log("✅ All embeddings stored successfully!");
  } catch (err) {
    console.error("❌ Error:", err);
  } finally {
    await client.close();
  }
}

loadEmbeddings()