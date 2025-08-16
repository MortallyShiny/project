import express from "express"
import dotenv from "dotenv" 
import mongoose from "mongoose" 
import router from "./routes/auth.js";
import ingestRoutes from "./routes/ingest.js"
import queryRoutes from "./routes/query.js"
import cors from "cors"



dotenv.config({ quiet: true })

const app = express();  
const port = process.env.PORT     

app.use(cors())

mongoose.connect("mongodb://localhost:27017/rag").then(()=>{
    console.log("Database connected......")
})



app.use(express.json());

app.use("/api/auth", router); 
app.use("/api/ingest", ingestRoutes);
app.use("/api/query", queryRoutes); 
                       
             

   
app.listen(3000,()=>{
    console.log(`server is live on ${port}`)
}) 