import jwt from "jsonwebtoken";

export function authMiddleware(req, res, next){
  const h = req.headers.authorization;
  if(!h) return res.status(401).json({ error: "no auth" });
  const token = h.split(" ")[1];
  try{
    const payload = jwt.verify(token, process.env.JWT_SECRET || "secret");
    req.user = payload;   
    next();
  }catch(e){
    return res.status(401).json({ error: "invalid token" });
  }
}
 