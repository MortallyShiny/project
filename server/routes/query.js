import express from "express";
import { ChromaClient } from "chromadb";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { authMiddleware } from "../middleware/auth.js";
 
const client = new ChromaClient();
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Custom Gemini Embedding Function for ChromaDB (MUST match the upload route)
class GeminiEmbeddingFunction {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async generate(texts) {
    try {  
      // Use the same model as in upload route
      const model = this.genAI.getGenerativeModel({ model: "text-embedding-004" });
      
      const embeddings = await Promise.all(
        texts.map(async (text) => { 
          try {
            const result = await model.embedContent(text);
            return result.embedding.values;
          } catch (embeddingError) {
            console.error('Error generating embedding for text:', embeddingError);
            throw new Error(`Failed to generate embedding: ${embeddingError.message}`);
          }
        })
      );
      
      return embeddings;
    } catch (error) {
      console.error('Error in GeminiEmbeddingFunction.generate:', error);
      throw error;
    }
  }
}

const router = express.Router();

router.post("/", authMiddleware, async (req, res) => {
  try { 
    const { query } = req.body;
    
    // Validate inputs
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({ 
        success: false,
        error: "Please provide a valid query" 
      });
    }

    // Validate environment variables
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const orgId = req.user.orgId || "default_org";
    const collectionName = `org_${orgId}_documents`; // Match upload route naming

    console.log(`Processing query for org: ${orgId}`);
    console.log(`Collection: ${collectionName}`);
    console.log(`Query: ${query.substring(0, 100)}...`);

    try {
      // Get the collection with the same embedding function
      const collection = await client.getCollection({
        name: collectionName,
        embeddingFunction: new GeminiEmbeddingFunction(process.env.GEMINI_API_KEY)
      });

      console.log('Retrieved collection successfully');

      // Search for relevant documents
      const searchResults = await collection.query({
        queryTexts: [query],
        nResults: 5, // Get top 5 most relevant chunks
        include: ["documents", "metadatas", "distances"]
      });

      console.log(`Found ${searchResults.documents[0]?.length || 0} potential chunks`);

      // Check if we found any relevant documents
      if (!searchResults.documents[0] || searchResults.documents[0].length === 0) {
        return res.json({
          success: true,
          answer: "I couldn't find any relevant information in your uploaded documents to answer this question. Please make sure you've uploaded documents that contain information related to your query.",
          sources: [],
          query: query,
          suggestion: "Try uploading documents that contain information about your topic, or rephrase your question."
        });
      }

      // Extract relevant context from search results
      const relevantDocs = searchResults.documents[0];
      const metadatas = searchResults.metadatas[0];
      const distances = searchResults.distances[0];

      // Filter results by relevance (adjust threshold as needed)
      const relevanceThreshold = 1.6; // Lower = more strict, Higher = more lenient
      const filteredResults = relevantDocs
        .map((doc, index) => ({
          content: doc,
          metadata: metadatas[index],
          distance: distances[index]
        }))
        .filter(result => result.distance < relevanceThreshold)
        .sort((a, b) => a.distance - b.distance); // Sort by most relevant first

      console.log(`After filtering: ${filteredResults.length} relevant chunks`);

      if (filteredResults.length === 0) {
        return res.json({
          success: true,
          answer: "I found some documents but they don't seem closely related to your question. Could you try rephrasing your query or asking about topics that are more directly covered in your uploaded documents?",
          sources: [],
          query: query,
          suggestion: "Try using more specific keywords from your documents or ask about topics you know are covered in your uploaded files."
        });
      }

      // Prepare context for the AI (limit context length)
      const maxContextLength = 4000; // Adjust based on model limits
      let context = "";
      let usedChunks = [];

      for (let i = 0; i < filteredResults.length; i++) {
        const chunk = `[Source: ${filteredResults[i].metadata.source}, Chunk ${filteredResults[i].metadata.chunk}]:\n${filteredResults[i].content}\n\n`;
        
        if (context.length + chunk.length > maxContextLength) {
          break;
        }
        
        context += chunk;
        usedChunks.push(filteredResults[i]);
      }

      // Prepare sources information
      const sources = usedChunks.map((result, index) => ({
        source: result.metadata.source,
        chunk: result.metadata.chunk,
        relevanceScore: (1 - result.distance).toFixed(3), // Convert distance to relevance score
        preview: result.content.substring(0, 150) + "..."
      }));

      console.log(`Using ${usedChunks.length} chunks for context (${context.length} chars)`);

      // Generate answer using Gemini
      const model = genAI.getGenerativeModel({ 
        model: "gemini-2.5-flash",
        generationConfig: {
          temperature: 0.8, // Lower temperature for more factual responses
          maxOutputTokens: 1000,
        }
      }); 
      
      const prompt = `You are a helpful assistant that answers questions based strictly on the provided context from uploaded documents.

CONTEXT FROM DOCUMENTS:
${context}

USER QUESTION: ${query}

INSTRUCTIONS:
1. Answer the question based ONLY on the information provided in the context above
2. Be specific and reference which sources support your answer when possible
3. If the context doesn't contain enough information to fully answer the question, clearly state what information is missing
4. If the question cannot be answered from the context at all, clearly explain this
5. Be comprehensive but concise
6. Do not add information that isn't in the provided context
7. If you find conflicting information in the sources, mention this
8. Structure your answer clearly with proper paragraphs if needed

ANSWER:`;

      console.log('Generating answer with Gemini...');
      
      const result = await model.generateContent(prompt);
      const answer = result.response.text();

      if (!answer || answer.trim().length === 0) {
        throw new Error("Empty response from AI model");
      }

      console.log('Answer generated successfully');

      res.json({
        success: true,
        answer: answer.trim(),
        sources: sources,
        query: query,
        chunksUsed: usedChunks.length,
        totalChunksFound: filteredResults.length,
        processingTime: Date.now() 
      });

    } catch (collectionError) {
      console.error('Collection error:', collectionError);
      
      // Handle case where collection doesn't exist
      if (collectionError.message?.includes('does not exist') || 
          collectionError.message?.includes('Collection') ||
          collectionError.name === 'ValueError') {
        return res.json({
          success: true,    
          answer: "It looks like you haven't uploaded any documents yet. Please upload some documents first before asking questions.",
          sources: [],
          query: query,
          suggestion: "Upload PDF or text files using the upload feature, then try asking your question again."
        });
      }
      
      throw collectionError;
    }

  } catch (err) {
    console.error("Ask route error:", err);
    
    res.status(500).json({  
      success: false,
      error: err.message || "An error occurred while processing your question",
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
      query: req.body.query
    });
  }
});

// Health check endpoint
router.get("/health", (req, res) => {
  res.json({ 
    status: "ok", 
    service: "ask",
    timestamp: new Date().toISOString()
  });
});

export default router;