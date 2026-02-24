const path = require("path");
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
require("dotenv").config();

const app = express();

// Middleware
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;

// MongoDB
const uri = process.env.MONGO_URI;
if (!uri) {
  console.error("❌ MONGO_URI missing. Add it in .env or Vercel env variables.");
}

const client = new MongoClient(uri);
let db;

async function connectDB() {
  if (db) return db; // reuse connection
  await client.connect();
  db = client.db("zenith_cms");
  console.log("✅ Connected to Cloud Database");
  return db;
}

function isValidObjectId(id) {
  return ObjectId.isValid(id) && String(new ObjectId(id)) === id;
}

function cleanText(value, maxLen) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

// Connect once at startup
connectDB().catch((err) => console.error("❌ DB connect error:", err));

// Health route
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", app: "project-zenith" });
});

/**
 * ✅ GET ALL POSTS
 * GET /api/posts
 */
app.get("/api/posts", async (req, res) => {
  try {
    const db = await connectDB();
    const posts = await db
      .collection("blogs")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    res.json(posts);
  } catch (err) {
    console.error("GET /api/posts:", err);
    res.status(500).json({ message: "Failed to fetch posts." });
  }
});

/**
 * ✅ GET SINGLE POST (needed for Single Post View)
 * GET /api/posts/:id
 */
app.get("/api/posts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid post id." });

    const db = await connectDB();
    const post = await db.collection("blogs").findOne({ _id: new ObjectId(id) });

    if (!post) return res.status(404).json({ message: "Post not found." });
    res.json(post);
  } catch (err) {
    console.error("GET /api/posts/:id:", err);
    res.status(500).json({ message: "Failed to fetch post." });
  }
});

/**
 * ✅ CREATE POST
 * POST /api/posts
 * body: { title, category, content }
 */
app.post("/api/posts", async (req, res) => {
  try {
    const title = cleanText(req.body?.title, 120);
    const category = cleanText(req.body?.category, 40);
    const content = cleanText(req.body?.content, 15000);

    if (!title || !category || !content) {
      return res.status(400).json({ message: "Title, Category, Content are required." });
    }

    const newPost = {
      title,
      category,
      content,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const db = await connectDB();
    const result = await db.collection("blogs").insertOne(newPost);

    res.status(201).json({ message: "Post created.", id: result.insertedId });
  } catch (err) {
    console.error("POST /api/posts:", err);
    res.status(500).json({ message: "Failed to create post." });
  }
});

/**
 * ✅ DELETE POST
 * DELETE /api/posts/:id
 */
app.delete("/api/posts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid post id." });

    const db = await connectDB();
    const result = await db.collection("blogs").deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Post not found." });
    }

    res.json({ message: "Post deleted." });
  } catch (err) {
    console.error("DELETE /api/posts/:id:", err);
    res.status(500).json({ message: "Failed to delete post." });
  }
});

/**
 * ✅ UPDATE POST
 * PATCH /api/posts/:id
 * body can include: title/category/content
 */
app.patch("/api/posts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid post id." });

    const updates = {};
    if ("title" in req.body) updates.title = cleanText(req.body.title, 120);
    if ("category" in req.body) updates.category = cleanText(req.body.category, 40);
    if ("content" in req.body) updates.content = cleanText(req.body.content, 15000);

    // remove empty values
    Object.keys(updates).forEach((k) => {
      if (!updates[k]) delete updates[k];
    });

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "Nothing valid to update." });
    }

    updates.updatedAt = new Date();

    const db = await connectDB();
    const result = await db.collection("blogs").findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!result.value) return res.status(404).json({ message: "Post not found." });
    res.json({ message: "Post updated.", post: result.value });
  } catch (err) {
    console.error("PATCH /api/posts/:id:", err);
    res.status(500).json({ message: "Failed to update post." });
  }
});

// SPA fallback (so refresh works)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});