import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import "./App.css";

const API_URL = "http://localhost:5000/api";

export default function App() {
  // Auth states (useState)
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });
  const [isLogin, setIsLogin] = useState(true);
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");

  // Expense states (useState)
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("General");
  const [filterType, setFilterType] = useState("all");

  // useRef for focus management
  const authFirstInputRef = useRef(null);
  const txTitleInputRef = useRef(null);

  // Auto-focus first field on auth switch
  useEffect(() => {
    if (!token && authFirstInputRef.current) {
      authFirstInputRef.current.focus();
    }
  }, [isLogin, token]);

  // useCallback: Auth submit
  const handleAuthSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      setAuthError("");
      const endpoint = isLogin ? "/auth/login" : "/auth/register";

      try {
        const res = await fetch(`${API_URL}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(authForm),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Auth failed");

        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        setToken(data.token);
        setUser(data.user);
      } catch (err) {
        setAuthError(err.message);
      }
    },
    [isLogin, authForm]
  );

  // useCallback: Logout
  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken("");
    setUser(null);
    setTransactions([]);
  }, []);

  // useEffect: Fetch transactions (backend + mock API fallback)
  useEffect(() => {
    if (!token) return;

    const fetchTransactions = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error("Backend unavailable");
        const data = await res.json();
        setTransactions(data);
      } catch {
        // Mock API fallback (satisfies slide requirement)
        try {
          const mockRes = await fetch("https://jsonplaceholder.typicode.com/posts?_limit=3");
          const mockData = await mockRes.json();
          const fallbackTxs = mockData.map((item, i) => ({
            _id: `mock-${item.id}`,
            title: item.title.slice(0, 22) + "...",
            amount: (i + 1) * 100,
            type: i === 0 ? "income" : "expense",
            category: i === 0 ? "Salary" : "Food",
          }));
          setTransactions(fallbackTxs);
        } catch (err) {
          console.error(err);
        }
      } finally {
        setLoading(false);
        if (txTitleInputRef.current) txTitleInputRef.current.focus();
      }
    };

    fetchTransactions();
  }, [token]);

  // useCallback: Add transaction
  const handleAddTransaction = useCallback(
    async (e) => {
      e.preventDefault();
      if (!title.trim() || !amount) return;

      const newTxPayload = {
        title: title.trim(),
        amount: Number(amount),
        type,
        category,
      };

      try {
        const res = await fetch(`${API_URL}/transactions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(newTxPayload),
        });
        if (!res.ok) throw new Error("Failed");
        const saved = await res.json();
        setTransactions((prev) => [saved, ...prev]);
      } catch {
        setTransactions((prev) => [
          { ...newTxPayload, _id: Date.now().toString() },
          ...prev,
        ]);
      }

      setTitle("");
      setAmount("");
      setType("expense");
      setCategory("General");

      if (txTitleInputRef.current) txTitleInputRef.current.focus();
    },
    [title, amount, type, category, token]
  );

  // useCallback: Delete transaction
  const handleDelete = useCallback(
    async (id) => {
      try {
        await fetch(`${API_URL}/transactions/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {}
      setTransactions((prev) => prev.filter((tx) => tx._id !== id));
    },
    [token]
  );

  // useMemo: Filtered transactions
  const filteredTransactions = useMemo(() => {
    if (filterType === "all") return transactions;
    return transactions.filter((tx) => tx.type === filterType);
  }, [transactions, filterType]);

  // useMemo: Summary totals
  const summary = useMemo(() => {
    return transactions.reduce(
      (acc, tx) => {
        if (tx.type === "income") acc.income += tx.amount;
        else acc.expense += tx.amount;
        acc.balance = acc.income - acc.expense;
        return acc;
      },
      { income: 0, expense: 0, balance: 0 }
    );
  }, [transactions]);

  // ---------- Login / Signup View ----------
  if (!token) {
    return (
      <div className="auth-wrapper">
        <form className="auth-card" onSubmit={handleAuthSubmit}>
          <h2>{isLogin ? "Login" : "Create Account"}</h2>
          {authError && <p className="error">{authError}</p>}

          {!isLogin && (
            <input
              ref={authFirstInputRef}
              type="text"
              placeholder="Full Name"
              value={authForm.name}
              onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
              required
            />
          )}

          <input
            ref={isLogin ? authFirstInputRef : null}
            type="email"
            placeholder="Email"
            value={authForm.email}
            onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={authForm.password}
            onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
            required
          />

          <button type="submit">{isLogin ? "Login" : "Sign Up"}</button>

          <p className="switch-text">
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <span onClick={() => setIsLogin(!isLogin)}>
              {isLogin ? "Sign Up" : "Login"}
            </span>
          </p>
        </form>
      </div>
    );
  }

  // ---------- Dashboard View ----------
  return (
    <div className="dashboard">
      <header className="topbar">
        <h1>Expense Tracker</h1>
        <div>
          <span>Hi, {user?.name || "User"}</span>
          <button className="logout-btn" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <section className="summary-cards">
        <div className="card balance">
          <h3>Balance</h3>
          <p>${summary.balance.toFixed(2)}</p>
        </div>
        <div className="card income">
          <h3>Income</h3>
          <p>+${summary.income.toFixed(2)}</p>
        </div>
        <div className="card expense">
          <h3>Expense</h3>
          <p>-${summary.expense.toFixed(2)}</p>
        </div>
      </section>

      <form className="tx-form" onSubmit={handleAddTransaction}>
        <input
          ref={txTitleInputRef}
          type="text"
          placeholder="Transaction title..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <input
          type="number"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          min="1"
          step="0.01"
          required
        />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="General">General</option>
          <option value="Food">Food</option>
          <option value="Utilities">Utilities</option>
          <option value="Salary">Salary</option>
        </select>
        <button type="submit">Add</button>
      </form>

      <div className="filters">
        {["all", "income", "expense"].map((f) => (
          <button
            key={f}
            className={filterType === f ? "active" : ""}
            onClick={() => setFilterType(f)}
          >
            {f.toUpperCase()}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="loading">Loading transactions...</p>
      ) : (
        <ul className="tx-list">
          {filteredTransactions.map((tx) => (
            <li key={tx._id} className={`tx-item ${tx.type}`}>
              <div>
                <strong>{tx.title}</strong>
                <small>{tx.category}</small>
              </div>
              <div className="tx-right">
                <span>
                  {tx.type === "income" ? "+" : "-"}${Math.abs(tx.amount).toFixed(2)}
                </span>
                <button onClick={() => handleDelete(tx._id)}>✕</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}