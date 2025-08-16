import { ChromaClient } from 'chromadb';

// This creates an in-memory instance
const client = new ChromaClient();

async function setupChroma() { 
  try {
    // Create a collection
    const collection = await client.createCollection({
      name: "my-collection",
    });
    
    // Add some documents
    await collection.add({
      ids: ["id1", "id2"],
      documents: ["This is document 1", "This is document 2"],
      metadatas: [{ source: "doc1" }, { source: "doc2" }]
    }); 
    
    console.log('In-memory ChromaDB setup complete!');
    
  } catch (error) {
    console.error('Error:', error);
  }
}

setupChroma();