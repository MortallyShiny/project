/**
 * Minimal Chroma client wrapper.
 * NOTE: The real chromadb npm package API may differ; check official docs when integrating.
 */
import { ChromaClient } from "chromadb";

const CHROMA_URL = process.env.CHROMA_URL || "http://localhost:8000";

export const chroma = new ChromaClient({ path: CHROMA_URL });

export async function getCollection(name){
  try {
    const col = chroma.getCollection({ name });
    return col;
  } catch(e){
    // some clients require createCollection - handle lightly here
    return chroma.createCollection({ name });
  }
}
