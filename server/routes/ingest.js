import express from "express";
import fs from "fs/promises";
import multer from "multer";
import pdfParse from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { ChromaClient } from "chromadb";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { authMiddleware } from "../middleware/auth.js";

const upload = multer({ dest: "uploads/" });
const client = new ChromaClient(); 

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Custom Gemini Embedding Function for ChromaDB
class GeminiEmbeddingFunction {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async generate(texts) { 
    // Use the same model as in the query route
    const model = this.genAI.getGenerativeModel({ model: "text-embedding-004" });
    
    const embeddings = await Promise.all(
      texts.map(async (text) => { 
        const result = await model.embedContent(text);
        return result.embedding.values;
      })
    );
    
    return embeddings;
  }
}

const router = express.Router();

router.post("/upload", authMiddleware, upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file uploaded" });

    // Validate environment variables
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    let text = "";
    const data = await fs.readFile(file.path);

    if (file.mimetype === "application/pdf") {
      const pdf = await pdfParse(data);
      text = pdf.text;
    } else if (file.mimetype === "text/plain" || file.mimetype === "text/markdown") {
      text = data.toString("utf-8");
    } else {
      // Clean up file and return error for unsupported types
      await fs.unlink(file.path);
      return res.status(400).json({ 
        error: "Unsupported file type. Please upload PDF or text files." 
      });
    }

    // Validate that we extracted text
    if (!text || text.trim().length === 0) {
      await fs.unlink(file.path);
      return res.status(400).json({ 
        error: "No text content found in the uploaded file" 
      });
    }

    // Split into chunks
    const splitter = new RecursiveCharacterTextSplitter({ 
      chunkSize: 1000, // Increased for better context
      chunkOverlap: 200  // Increased overlap
    });
    const docs = await splitter.splitText(text);

    // Validate we got chunks
    if (docs.length === 0) {
      await fs.unlink(file.path);
      return res.status(400).json({ 
        error: "Could not split document into chunks" 
      });
    }

    // Metadata for each chunk
    const orgId = req.user.orgId || "default_org";
    const timestamp = Date.now();
    const metadatas = docs.map((_, i) => ({   
      source: file.originalname,
      chunk: i,
      orgId,
      uploadedAt: new Date().toISOString(),
      totalChunks: docs.length
    }));

    const collectionName = `org_${orgId}_documents`;

    console.log(`Processing ${docs.length} chunks for org: ${orgId}`);

    try {
      // Create or get the collection with Gemini embeddings
      const collection = await client.getOrCreateCollection({
        name: collectionName,
        embeddingFunction: new GeminiEmbeddingFunction(process.env.GEMINI_API_KEY),
        metadata: {
          description: `Documents for org ${orgId}`,
          created: new Date().toISOString()
        } 
      });

      // Generate unique IDs for each chunk
      const ids = docs.map((_, i) => `${file.originalname.replace(/[^a-zA-Z0-9]/g, '_')}_${timestamp}_${i}`);

      // Add to Chroma in batches to avoid memory issues
      const batchSize = 100;
      let addedChunks = 0;

      for (let i = 0; i < docs.length; i += batchSize) {
        const batchDocs = docs.slice(i, i + batchSize);
        const batchIds = ids.slice(i, i + batchSize);
        const batchMetadatas = metadatas.slice(i, i + batchSize);

        await collection.add({
          ids: batchIds, 
          documents: batchDocs, 
          metadatas: batchMetadatas
        });

        addedChunks += batchDocs.length;
        console.log(`Added batch ${Math.floor(i/batchSize) + 1}: ${addedChunks}/${docs.length} chunks`);
      }

      // Clean up uploaded file
      await fs.unlink(file.path);

      console.log(`Successfully processed ${docs.length} chunks for ${file.originalname}`);

      res.json({ 
        success: true, 
        chunks: docs.length,
        filename: file.originalname,
        collection: collectionName,
        message: `Successfully uploaded and processed ${file.originalname} into ${docs.length} chunks`
      });

    } catch (chromaError) {
      console.error("Chroma database error:", chromaError);
      throw new Error(`Database error: ${chromaError.message}`);
    }

  } catch (err) {
    console.error("Upload error:", err);
    
    // Clean up file if it exists
    if (req.file?.path) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error("Error cleaning up file:", unlinkError);
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: err.message || "An error occurred during file upload",
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
});

export default router;