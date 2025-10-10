// loadFeatures.mjs
import fs from "fs";
import path from "path";
import { MongoClient } from "mongodb";
import OpenAI from "openai";
import { OpenAIEmbeddings } from "@langchain/openai";

import dotenv from "dotenv";
dotenv.config();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = "langchain";
const COLLECTION_NAME = "feature_embeddings";
const JSON_FILE = path.join(process.cwd(), "features.json");

// ✅ Flatten nested JSON features
function extractFeatures(features, parentPath = [], parentIds = []) {
  let results = [];
  for (const f of features) {
    const currentPath = [...parentPath, f.name];
    const currentPathId = [...parentIds, f.id || ""];
    results.push({
      id: f.id || null,
      name: f.name,
      pathName: currentPath.join(" > "),
      pathId: currentPathId.join("#"),
    });
    if (Array.isArray(f.features) && f.features.length > 0) {
      results = results.concat(extractFeatures(f.features, currentPath, currentPathId));
    }
  }
  return results;
}

async function loadEmbeddings() {
  const client = new MongoClient(MONGO_URI);
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    const jsonData = JSON.parse(fs.readFileSync(JSON_FILE, "utf8"));
    const allFeatures = extractFeatures(jsonData.features);
    console.log(`🧩 Found ${allFeatures.length} features to embed...`);

    const embeddings = new OpenAIEmbeddings({ openAIApiKey: process.env.OPENAI_API_KEY });

    for (const feature of allFeatures) {
      console.log(`🔹 Embedding: ${feature.pathName}`);
      console.log(`🔹 Embedding Id: ${feature.pathId}`);


      // const vector = await embeddings.embedQuery(JSON.stringify(feature));

      const vector = await embeddings.embedQuery(feature.pathName);


      await collection.insertOne({
        ...feature,
        vector,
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

loadEmbeddings();
