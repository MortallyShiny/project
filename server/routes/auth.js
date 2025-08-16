import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const router = express.Router();  

// Simple signup/login stubs for demo
router.post("/signup", async (req, res) => {
  // console.log("hii")
  const { email } = req.body;
  const orgId = (email || "org") + "__org";
  const user = await User.create({ email, passwordHash: "noop", orgId });
  const token = jwt.sign({ userId: user._id, orgId }, process.env.JWT_SECRET || "secret");
  res.json({ token });
}); 



router.post("/login", async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if(!user) return res.status(401).json({ error: "no user" });
  const token = jwt.sign({ userId: user._id, orgId: user.orgId }, process.env.JWT_SECRET || "secret");
  res.json({ token });
});

export default router;

