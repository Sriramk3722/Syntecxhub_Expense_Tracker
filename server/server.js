const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || "syntecxhub_secret_key";

// Optional MongoDB setup (works without MongoDB too)
let User = null;
let Transaction = null;

const toDateStr = (d) => {
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const today = new Date();
const daysAgo = (n) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  return toDateStr(d);
};

const memoryUsers = [];
const memoryTransactions = [
  {
    _id: "1",
    userId: "demo",
    title: "Freelance Project",
    amount: 50000,
    type: "income",
    category: "Salary",
    date: daysAgo(2),
  },
  {
    _id: "2",
    userId: "demo",
    title: "Groceries",
    amount: 1850,
    type: "expense",
    category: "Food",
    date: daysAgo(1),
  },
  {
    _id: "3",
    userId: "demo",
    title: "Electric Bill",
    amount: 2200,
    type: "expense",
    category: "Utilities",
    date: daysAgo(5),
  },
  {
    _id: "4",
    userId: "demo",
    title: "Metro Card Recharge",
    amount: 500,
    type: "expense",
    category: "Transport",
    date: daysAgo(0),
  },
];

async function initDB() {
  if (!process.env.MONGO_URI) {
    console.log("No MONGO_URI found — using in-memory database.");
    return;
  }
  try {
    const mongoose = require("mongoose");
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");

    const userSchema = new mongoose.Schema({
      name: String,
      email: { type: String, unique: true },
      password: String,
      resetCode: String,
      resetCodeExpires: Number,
    });

    const txSchema = new mongoose.Schema({
      userId: String,
      title: String,
      amount: Number,
      type: { type: String, enum: ["income", "expense"] },
      category: String,
      date: String,
    });

    User = mongoose.models.User || mongoose.model("User", userSchema);
    Transaction =
      mongoose.models.Transaction || mongoose.model("Transaction", txSchema);
  } catch (err) {
    console.error("MongoDB failed, using memory store:", err.message);
  }
}
initDB();

// Auth middleware
const authMiddleware = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ message: "No token provided" });

  try {
    const token = header.split(" ")[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};

// Register
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  if (User) {
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: "User already exists" });
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashed });
    const token = jwt.sign({ id: user._id, name: user.name }, JWT_SECRET);
    return res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  }

  const existing = memoryUsers.find((u) => u.email === email);
  if (existing) return res.status(400).json({ message: "User already exists" });

  const hashed = await bcrypt.hash(password, 10);
  const user = { id: Date.now().toString(), name, email, password: hashed };
  memoryUsers.push(user);
  const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

// Login
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;

  if (User) {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ message: "Invalid credentials" });
    const token = jwt.sign({ id: user._id, name: user.name }, JWT_SECRET);
    return res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  }

  const user = memoryUsers.find((u) => u.email === email);
  if (!user) return res.status(400).json({ message: "Invalid credentials" });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ message: "Invalid credentials" });
  const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

// Forgot Password — generate 6-digit reset code
app.post("/api/auth/forgot-password", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Email is required" });

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expires = Date.now() + 10 * 60 * 1000; // 10 minutes

  if (User) {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "No account found with this email" });
    user.resetCode = code;
    user.resetCodeExpires = expires;
    await user.save();
    return res.json({
      message: "Reset code generated. In production this is sent to your email.",
      resetCode: code,
    });
  }

  const user = memoryUsers.find((u) => u.email === email);
  if (!user) return res.status(404).json({ message: "No account found with this email" });

  user.resetCode = code;
  user.resetCodeExpires = expires;
  res.json({
    message: "Reset code generated. In production this is sent to your email.",
    resetCode: code,
  });
});

// Reset Password — verify code and update password
app.post("/api/auth/reset-password", async (req, res) => {
  const { email, resetCode, newPassword } = req.body;
  if (!email || !resetCode || !newPassword) {
    return res.status(400).json({ message: "All fields are required" });
  }
  if (newPassword.length < 4) {
    return res.status(400).json({ message: "Password must be at least 4 characters" });
  }

  if (User) {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (
      user.resetCode !== resetCode ||
      !user.resetCodeExpires ||
      user.resetCodeExpires < Date.now()
    ) {
      return res.status(400).json({ message: "Invalid or expired reset code" });
    }
    user.password = await bcrypt.hash(newPassword, 10);
    user.resetCode = undefined;
    user.resetCodeExpires = undefined;
    await user.save();
    return res.json({ message: "Password reset successful! You can now sign in." });
  }

  const user = memoryUsers.find((u) => u.email === email);
  if (!user) return res.status(404).json({ message: "User not found" });
  if (
    user.resetCode !== resetCode ||
    !user.resetCodeExpires ||
    user.resetCodeExpires < Date.now()
  ) {
    return res.status(400).json({ message: "Invalid or expired reset code" });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  delete user.resetCode;
  delete user.resetCodeExpires;
  res.json({ message: "Password reset successful! You can now sign in." });
});

// Get transactions
app.get("/api/transactions", authMiddleware, async (req, res) => {
  if (Transaction) {
    const txs = await Transaction.find({ userId: req.user.id });
    return res.json(txs);
  }
  res.json(memoryTransactions);
});

// Add transaction
app.post("/api/transactions", authMiddleware, async (req, res) => {
  const { title, amount, type, category, date } = req.body;
  if (!title || !amount) {
    return res.status(400).json({ message: "Title and amount required" });
  }

  const txDate = date || toDateStr(new Date());

  if (Transaction) {
    const tx = await Transaction.create({
      userId: req.user.id,
      title,
      amount: Number(amount),
      type: type || "expense",
      category: category || "General",
      date: txDate,
    });
    return res.status(201).json(tx);
  }

  const tx = {
    _id: Date.now().toString(),
    userId: req.user.id,
    title,
    amount: Number(amount),
    type: type || "expense",
    category: category || "General",
    date: txDate,
  };
  memoryTransactions.unshift(tx);
  res.status(201).json(tx);
});

// Update transaction (edit)
app.put("/api/transactions/:id", authMiddleware, async (req, res) => {
  const { title, amount, type, category, date } = req.body;
  if (!title || !amount) {
    return res.status(400).json({ message: "Title and amount required" });
  }

  const txDate = date || toDateStr(new Date());

  if (Transaction) {
    const updated = await Transaction.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      {
        title,
        amount: Number(amount),
        type: type || "expense",
        category: category || "General",
        date: txDate,
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: "Not found" });
    return res.json(updated);
  }

  const idx = memoryTransactions.findIndex((t) => t._id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Not found" });

  memoryTransactions[idx] = {
    ...memoryTransactions[idx],
    title,
    amount: Number(amount),
    type: type || "expense",
    category: category || "General",
    date: txDate,
  };
  res.json(memoryTransactions[idx]);
});

// Delete transaction
app.delete("/api/transactions/:id", authMiddleware, async (req, res) => {
  if (Transaction) {
    await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });
    return res.json({ message: "Deleted" });
  }
  const idx = memoryTransactions.findIndex((t) => t._id === req.params.id);
  if (idx !== -1) memoryTransactions.splice(idx, 1);
  res.json({ message: "Deleted" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));