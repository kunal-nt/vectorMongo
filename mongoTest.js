import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config(); // Load .env file

// ✅ Replace 'langchain' with your actual DB name if needed
const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = 'langchain';
const COLLECTION_NAME = 'feature_embeddings';

class DBHandler {
  constructor(uri) {
    this.client = new MongoClient(uri);
  }

  async initDB() {
    try {
      if (!this.client.topology?.isConnected()) {
        console.log('🧩 Connecting to MongoDB...');
        await this.client.connect();
      }
      this.db = this.client.db(DB_NAME);
      this.collection = this.db.collection(COLLECTION_NAME);
      console.log(`✅ Connected to DB: ${DB_NAME}, Collection: ${COLLECTION_NAME}`);
    } catch (error) {
      console.error('❌ Error connecting to DB:', error);
      throw error;
    }
  }

  async getAllData() {
    try {
      console.log('🧩 MONGO_URI:', MONGO_URI);

      if (!MONGO_URI) {
        throw new Error('MONGO_URI is missing — check your .env file');
      }

      await this.initDB();

      const data = await this.collection
        .find({}, { projection: { id: 1, name: 1, pathName: 1, pathId: 1, _id: 0 } })
        .toArray();

      if (!data.length) {
        console.warn('⚠️ No documents found in collection');
      } else {
        console.log(`✅ Found ${data.length} documents`);
      }

      return data;
    } catch (error) {
      console.error('❌ Error while fetching data:', error);
      return [];
    } finally {
      await this.client.close();
      console.log('🔌 Connection closed');
    }
  }
}

// Run test
(async () => {
  const db = new DBHandler(MONGO_URI);
  const docs = await db.getAllData();
  console.log('📦 Data:');
  console.log(JSON.stringify(docs.slice(0, 4)));
})();
