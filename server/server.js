const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || "syntecxhub_secret_key";

const memoryUsers = [];
const memoryTransactions = [
  { _id: "1", userId: "demo", title: "Freelance Project", amount: 500, type: "income", category: "Salary" },
  { _id: "2", userId: "demo", title: "Groceries", amount: 85, type: "expense", category: "Food" },
  { _id: "3", userId: "demo", title: "Electric Bill", amount: 120, type: "expense", category: "Utilities" },
];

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

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  const existing = memoryUsers.find((u) => u.email === email);
  if (existing) return res.status(400).json({ message: "User already exists" });

  const hashed = await bcrypt.hash(password, 10);
  const user = { id: Date.now().toString(), name, email, password: hashed };
  memoryUsers.push(user);

  const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = memoryUsers.find((u) => u.email === email);
  if (!user) return res.status(400).json({ message: "Invalid credentials" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ message: "Invalid credentials" });

  const token = jwt.sign({ id: user.id, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.get("/api/transactions", authMiddleware, (req, res) => {
  res.json(memoryTransactions);
});

app.post("/api/transactions", authMiddleware, (req, res) => {
  const { title, amount, type, category } = req.body;
  if (!title || !amount) return res.status(400).json({ message: "Title and amount required" });

  const tx = {
    _id: Date.now().toString(),
    userId: req.user.id,
    title,
    amount: Number(amount),
    type: type || "expense",
    category: category || "General",
  };
  memoryTransactions.unshift(tx);
  res.status(201).json(tx);
});

app.delete("/api/transactions/:id", authMiddleware, (req, res) => {
  const idx = memoryTransactions.findIndex((t) => t._id === req.params.id);
  if (idx !== -1) memoryTransactions.splice(idx, 1);
  res.json({ message: "Deleted" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));