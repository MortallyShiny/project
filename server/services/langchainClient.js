/**
 * LangChain + Chroma glue (illustrative).
 * You will need to install the correct langchain and chroma adapter packages
 * and possibly update imports to match versions.
 */ 
// import { OpenAI } from "langchain/llms/openai";
import { ChatOpenAI } from "@langchain/openai";
import { OpenAIEmbeddings } from "@langchain/openai"; 
import { Chroma } from "@langchain/community/vectorstores/chroma";
 
export function makeLLM(){  
  // return new OpenAI({ openAIApiKey: process.env.OPENAI_API_KEY, modelName: "gpt-4o-mini" });
  return new ChatOpenAI({ model: "gpt-4" });; 
}   
      
export function makeEmbeddings(){
  return new OpenAIEmbeddings({ openAIApiKey: process.env.OPENAI_API_KEY });
}  
 
// Create/append texts to Chroma collection via LangChain adapter
export async function createChromaFromTexts(texts, metadatas, collectionName){
  const embeddings = makeEmbeddings();
  const url = process.env.CHROMA_URL || "http://localhost:8000";
  const vs = await Chroma.fromTexts(texts, metadatas, embeddings, { collectionName, url });
  return vs;
}

export async function getRetriever(collectionName, k=4){
  const embeddings = makeEmbeddings();
  const url = process.env.CHROMA_URL || "http://localhost:8000";
  const vs = await Chroma.fromExistingCollection(collectionName, embeddings, { url });
  return vs.asRetriever({ k });
}
 