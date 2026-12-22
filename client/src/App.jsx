import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const toLocalDateStr = (d) => {
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const getTodayStr = () => toLocalDateStr(new Date());

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatINR = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

const CATEGORY_META = {
  Salary: { icon: "💼", color: "#10b981" },
  Freelance: { icon: "🚀", color: "#6366f1" },
  Food: { icon: "🍽️", color: "#f59e0b" },
  Utilities: { icon: "💡", color: "#3b82f6" },
  Transport: { icon: "🚕", color: "#8b5cf6" },
  Shopping: { icon: "🛍️", color: "#ec4899" },
  General: { icon: "📌", color: "#64748b" },
};

export default function App() {
  // ---------- Auth State (useState) ----------
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // "login" | "register" | "forgot"
  const [authView, setAuthView] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Password visibility toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot / Reset Password state
  const [resetStep, setResetStep] = useState(1); // 1 = email, 2 = code + new password
  const [forgotEmail, setForgotEmail] = useState("");
  const [demoResetCode, setDemoResetCode] = useState("");
  const [resetCodeInput, setResetCodeInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // ---------- Transaction & UI State (useState) ----------
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("Food");
  const [date, setDate] = useState(getTodayStr());
  const [editingId, setEditingId] = useState(null);
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [monthlyLimit, setMonthlyLimit] = useState(() => {
    const saved = localStorage.getItem("expense_monthly_limit");
    return saved !== null ? Number(saved) : 20000;
  });
  const [toast, setToast] = useState("");

  // ---------- Focus Management (useRef) ----------
  const authFirstInputRef = useRef(null);
  const txTitleInputRef = useRef(null);

  // Auto-focus first auth field
  useEffect(() => {
    if (!token && authFirstInputRef.current) {
      authFirstInputRef.current.focus();
    }
  }, [authView, resetStep, token]);

  // Toast auto-hide (useEffect)
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  // Persist monthly budget limit (useEffect)
  useEffect(() => {
    localStorage.setItem("expense_monthly_limit", String(monthlyLimit));
  }, [monthlyLimit]);

  // ---------- Login / Register Submit (useCallback) ----------
  const handleAuthSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      setAuthError("");
      setAuthLoading(true);
      const endpoint = authView === "login" ? "/auth/login" : "/auth/register";

      try {
        const res = await fetch(`${API_URL}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(authForm),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Authentication failed");

        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        setToken(data.token);
        setUser(data.user);
        setToast(`Welcome, ${data.user.name}!`);
      } catch (err) {
        setAuthError(err.message);
      } finally {
        setAuthLoading(false);
      }
    },
    [authView, authForm]
  );

  // ---------- Send Reset Code (useCallback) ----------
  const handleSendResetCode = useCallback(
    async (e) => {
      e.preventDefault();
      setAuthError("");
      setAuthLoading(true);

      try {
        const res = await fetch(`${API_URL}/auth/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: forgotEmail.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Could not send reset code");

        setDemoResetCode(data.resetCode || "");
        setResetStep(2);
        setToast("Reset code generated!");
      } catch (err) {
        setAuthError(err.message);
      } finally {
        setAuthLoading(false);
      }
    },
    [forgotEmail]
  );

  // ---------- Reset Password (useCallback) ----------
  const handleResetPassword = useCallback(
    async (e) => {
      e.preventDefault();
      setAuthError("");

      if (newPassword.length < 4) {
        setAuthError("New password must be at least 4 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }

      setAuthLoading(true);
      try {
        const res = await fetch(`${API_URL}/auth/reset-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: forgotEmail.trim(),
            resetCode: resetCodeInput.trim(),
            newPassword,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Reset failed");

        setAuthView("login");
        setResetStep(1);
        setDemoResetCode("");
        setResetCodeInput("");
        setNewPassword("");
        setConfirmPassword("");
        setForgotEmail("");
        setAuthForm({ name: "", email: "", password: "" });
        setShowPassword(false);
        setShowNewPassword(false);
        setShowConfirmPassword(false);
        setToast("Password reset successful! Please sign in.");
      } catch (err) {
        setAuthError(err.message);
      } finally {
        setAuthLoading(false);
      }
    },
    [forgotEmail, resetCodeInput, newPassword, confirmPassword]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken("");
    setUser(null);
    setTransactions([]);
    setToast("");
  }, []);

  // ---------- Fetch Transactions (useEffect) ----------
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
        try {
          const mockRes = await fetch(
            "https://jsonplaceholder.typicode.com/posts?_limit=4"
          );
          const mockData = await mockRes.json();
          const now = new Date();
          const dateFor = (daysAgo) => {
            const d = new Date(now);
            d.setDate(d.getDate() - daysAgo);
            return toLocalDateStr(d);
          };
          const fallbackTxs = mockData.map((item, i) => ({
            _id: `mock-${item.id}`,
            title: item.title.slice(0, 24) + "...",
            amount: (i + 1) * 1250,
            type: i === 0 ? "income" : "expense",
            category: i === 0 ? "Salary" : i % 2 === 0 ? "Food" : "Utilities",
            date: dateFor(i * 2),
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

  // ---------- Edit Helpers (useCallback) ----------
  const handleEdit = useCallback((tx) => {
    setEditingId(tx._id);
    setTitle(tx.title);
    setAmount(String(tx.amount));
    setType(tx.type);
    setCategory(CATEGORY_META[tx.category] ? tx.category : "General");
    setDate(tx.date || getTodayStr());
    setToast("Editing transaction...");
    if (txTitleInputRef.current) {
      txTitleInputRef.current.focus();
      txTitleInputRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
    setTitle("");
    setAmount("");
    setType("expense");
    setCategory("Food");
    setDate(getTodayStr());
  }, []);

  // ---------- Add or Update Transaction (useCallback) ----------
  const handleAddOrUpdateTransaction = useCallback(
    async (e) => {
      e.preventDefault();
      const numericAmount = Number(amount);
      if (!title.trim() || !numericAmount || numericAmount <= 0) {
        setToast("Please enter a valid title and positive amount.");
        return;
      }

      const payload = {
        title: title.trim(),
        amount: numericAmount,
        type,
        category,
        date: date || getTodayStr(),
      };

      if (editingId) {
        try {
          const res = await fetch(`${API_URL}/transactions/${editingId}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error("Failed");
          const updated = await res.json();
          setTransactions((prev) =>
            prev.map((tx) => (tx._id === editingId ? updated : tx))
          );
        } catch {
          setTransactions((prev) =>
            prev.map((tx) =>
              tx._id === editingId ? { ...tx, ...payload } : tx
            )
          );
        }
        setToast("Transaction updated!");
      } else {
        try {
          const res = await fetch(`${API_URL}/transactions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error("Failed");
          const saved = await res.json();
          setTransactions((prev) => [saved, ...prev]);
        } catch {
          setTransactions((prev) => [
            { ...payload, _id: Date.now().toString() },
            ...prev,
          ]);
        }
        setToast("Transaction added successfully!");
      }

      setEditingId(null);
      setTitle("");
      setAmount("");
      setType("expense");
      setCategory("Food");
      setDate(getTodayStr());

      if (txTitleInputRef.current) txTitleInputRef.current.focus();
    },
    [title, amount, type, category, date, editingId, token]
  );

  // ---------- Delete Transaction (useCallback) ----------
  const handleDelete = useCallback(
    async (id) => {
      try {
        await fetch(`${API_URL}/transactions/${id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {}
      setTransactions((prev) => prev.filter((tx) => tx._id !== id));

      if (editingId === id) {
        setEditingId(null);
        setTitle("");
        setAmount("");
        setType("expense");
        setCategory("Food");
        setDate(getTodayStr());
      }
      setToast("Transaction removed");
    },
    [token, editingId]
  );

  // ---------- Filtered Transactions (useMemo) ----------
  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        const matchesType = filterType === "all" || tx.type === filterType;
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q);
        const matchesMonth =
          !filterMonth || (tx.date && tx.date.startsWith(filterMonth));
        return matchesType && matchesSearch && matchesMonth;
      })
      .sort((a, b) => {
        const dateA = a.date || "";
        const dateB = b.date || "";
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        return String(b._id).localeCompare(String(a._id));
      });
  }, [transactions, filterType, searchQuery, filterMonth]);

  // ---------- All-Time Summary (useMemo) ----------
  const summary = useMemo(() => {
    const totals = transactions.reduce(
      (acc, tx) => {
        if (tx.type === "income") acc.income += tx.amount;
        else acc.expense += tx.amount;
        return acc;
      },
      { income: 0, expense: 0 }
    );
    const balance = totals.income - totals.expense;
    const savingsRate =
      totals.income > 0
        ? Math.max(0, Math.min(100, Math.round((balance / totals.income) * 100)))
        : 0;
    return { ...totals, balance, savingsRate };
  }, [transactions]);

  // ---------- This Week / This Month Stats (useMemo) ----------
  const periodStats = useMemo(() => {
    const now = new Date();
    const todayStr = getTodayStr();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    startOfWeek.setDate(startOfWeek.getDate() + diff);
    startOfWeek.setHours(0, 0, 0, 0);
    const startWeekStr = toLocalDateStr(startOfWeek);
    const monthPrefix = todayStr.slice(0, 7);

    let weekExpense = 0;
    let monthExpense = 0;
    let weekIncome = 0;
    let monthIncome = 0;

    transactions.forEach((tx) => {
      const d = tx.date || todayStr;
      if (d >= startWeekStr && d <= todayStr) {
        if (tx.type === "expense") weekExpense += tx.amount;
        else weekIncome += tx.amount;
      }
      if (d.startsWith(monthPrefix)) {
        if (tx.type === "expense") monthExpense += tx.amount;
        else monthIncome += tx.amount;
      }
    });

    return {
      weekExpense,
      weekIncome,
      monthExpense,
      monthIncome,
      monthPrefix,
    };
  }, [transactions]);

  // ---------- Monthly Budget Progress (useMemo) ----------
  const budgetProgress = useMemo(() => {
    const limit = Number(monthlyLimit) || 0;
    const hasLimit = limit > 0;
    const spent = periodStats.monthExpense;
    const remaining = hasLimit ? limit - spent : 0;
    const overAmount = hasLimit && spent > limit ? spent - limit : 0;
    const percent = hasLimit
      ? Math.min(100, Math.round((spent / limit) * 100))
      : 0;
    return {
      limit,
      hasLimit,
      spent,
      remaining,
      overAmount,
      percent,
      over: overAmount > 0,
    };
  }, [monthlyLimit, periodStats.monthExpense]);

  // ---------- Category Breakdown (useMemo) ----------
  const categoryBreakdown = useMemo(() => {
    const map = {};
    filteredTransactions.forEach((tx) => {
      if (tx.type !== "expense") return;
      map[tx.category] = (map[tx.category] || 0) + tx.amount;
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amt]) => ({
        category: cat,
        amount: amt,
        percent: total ? Math.round((amt / total) * 100) : 0,
        meta: CATEGORY_META[cat] || CATEGORY_META.General,
      }));
  }, [filteredTransactions]);

  // =========================================================
  // AUTH SCREEN (Login / Register / Forgot Password)
  // =========================================================
  if (!token) {
    return (
      <div className="auth-page">
        {toast && <div className="toast">{toast}</div>}

        <div className="auth-shell">
          <div className="auth-hero">
            <div className="brand-pill">✦ Syntecxhub Expense Tracker</div>
            <h1>
              Smart spending starts
              <br />
              with clear tracking.
            </h1>
            <p>
              Easily record your daily income and expenses, view your real-time
              balance, and stay in control of your personal finances.
            </p>
            <div className="hero-points">
              <span>✓ Real-time balance overview</span>
              <span>✓ Simple income & expense tracking</span>
              <span>✓ Clean, distraction-free dashboard</span>
            </div>
          </div>

          {/* LOGIN / REGISTER */}
          {authView !== "forgot" && (
            <form className="auth-card" onSubmit={handleAuthSubmit}>
              <h2>
                {authView === "login" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="auth-sub">
                {authView === "login"
                  ? "Sign in to manage your expenses"
                  : "Start tracking your income & spending"}
              </p>

              {authError && <div className="error-banner">{authError}</div>}

              {authView === "register" && (
                <label className="field">
                  <span>Full Name</span>
                  <input
                    ref={authFirstInputRef}
                    type="text"
                    placeholder="e.g. Sriram"
                    value={authForm.name}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, name: e.target.value })
                    }
                    required
                  />
                </label>
              )}

              <label className="field">
                <span>Email Address</span>
                <input
                  ref={authView === "login" ? authFirstInputRef : null}
                  type="email"
                  placeholder="you@example.com"
                  value={authForm.email}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, email: e.target.value })
                  }
                  required
                />
              </label>

              <label className="field">
                <span>Password</span>
                <div className="password-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={authForm.password}
                    onChange={(e) =>
                      setAuthForm({ ...authForm, password: e.target.value })
                    }
                    required
                  />
                  <button
                    type="button"
                    className="toggle-password-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </label>

              {authView === "login" && (
                <div className="forgot-row">
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setAuthError("");
                      setAuthView("forgot");
                      setResetStep(1);
                      setForgotEmail(authForm.email);
                      setDemoResetCode("");
                      setShowPassword(false);
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                className="primary-btn"
                type="submit"
                disabled={authLoading}
              >
                {authLoading
                  ? "Please wait..."
                  : authView === "login"
                  ? "Sign In"
                  : "Create Account"}
              </button>

              <p className="switch-text">
                {authView === "login"
                  ? "New here? "
                  : "Already have an account? "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthError("");
                    setAuthView(authView === "login" ? "register" : "login");
                    setShowPassword(false);
                  }}
                >
                  {authView === "login" ? "Create an account" : "Sign in"}
                </button>
              </p>
            </form>
          )}

          {/* FORGOT / RESET PASSWORD */}
          {authView === "forgot" && (
            <div className="auth-card">
              <h2>Reset Password</h2>
              <p className="auth-sub">
                {resetStep === 1
                  ? "Enter your registered email to receive a 6-digit reset code."
                  : "Enter the reset code and choose a new password."}
              </p>

              {authError && <div className="error-banner">{authError}</div>}

              {resetStep === 1 && (
                <form
                  onSubmit={handleSendResetCode}
                  style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}
                >
                  <label className="field">
                    <span>Registered Email</span>
                    <input
                      ref={authFirstInputRef}
                      type="email"
                      placeholder="you@example.com"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      required
                    />
                  </label>

                  <button
                    className="primary-btn"
                    type="submit"
                    disabled={authLoading}
                  >
                    {authLoading ? "Sending..." : "Send Reset Code"}
                  </button>
                </form>
              )}

              {resetStep === 2 && (
                <form
                  onSubmit={handleResetPassword}
                  style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}
                >
                  {demoResetCode && (
                    <div className="demo-code-box">
                      <span>Demo Reset Code (normally emailed):</span>
                      <strong>{demoResetCode}</strong>
                    </div>
                  )}

                  <label className="field">
                    <span>6-Digit Reset Code</span>
                    <input
                      ref={authFirstInputRef}
                      type="text"
                      placeholder="Enter 6-digit code"
                      value={resetCodeInput}
                      onChange={(e) => setResetCodeInput(e.target.value)}
                      maxLength={6}
                      required
                    />
                  </label>

                  <label className="field">
                    <span>New Password</span>
                    <div className="password-wrap">
                      <input
                        type={showNewPassword ? "text" : "password"}
                        placeholder="At least 4 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="toggle-password-btn"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                      >
                        {showNewPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </label>

                  <label className="field">
                    <span>Confirm New Password</span>
                    <div className="password-wrap">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="toggle-password-btn"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      >
                        {showConfirmPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </label>

                  <button
                    className="primary-btn"
                    type="submit"
                    disabled={authLoading}
                  >
                    {authLoading ? "Resetting..." : "Reset Password"}
                  </button>
                </form>
              )}

              <p className="switch-text">
                Remembered it?{" "}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthError("");
                    setAuthView("login");
                    setResetStep(1);
                    setDemoResetCode("");
                  }}
                >
                  Back to Sign In
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================
  // DASHBOARD SCREEN
  // =========================================================
  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      {/* Top Navbar */}
      <header className="navbar">
        <div className="brand">
          <div className="brand-logo">₹</div>
          <div>
            <h1>ExpenseFlow</h1>
            <span>Syntecxhub Internship Project</span>
          </div>
        </div>

        <div className="nav-right">
          <div className="user-chip">
            <div className="avatar">
              {(user?.name || "U").charAt(0).toUpperCase()}
            </div>
            <span>{user?.name || "User"}</span>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="dashboard">
        {/* Over-Limit Warning Banner */}
        {budgetProgress.over && (
          <div className="over-budget-banner" role="alert">
            <div className="alert-icon">⚠️</div>
            <div>
              <strong>
                Monthly Limit Exceeded — You spent more than the limit!
              </strong>
              <p>
                You have spent {formatINR(budgetProgress.spent)} this month,
                which is <strong>{formatINR(budgetProgress.overAmount)} over</strong>{" "}
                your monthly limit of {formatINR(budgetProgress.limit)}.
              </p>
            </div>
          </div>
        )}

        {/* Row 1: All-Time Summary Cards */}
        <section className="summary-grid">
          <div className="summary-card balance-card">
            <div className="card-top">
              <span>Total Balance</span>
              <span className="badge">Live</span>
            </div>
            <h2>{formatINR(summary.balance)}</h2>
            <p className="card-foot">Income minus Expenses</p>
          </div>

          <div className="summary-card income-card">
            <div className="card-top">
              <span>Total Income</span>
              <span className="icon-pill">↑</span>
            </div>
            <h2>+{formatINR(summary.income)}</h2>
            <p className="card-foot">Money earned</p>
          </div>

          <div className="summary-card expense-card">
            <div className="card-top">
              <span>Total Expenses</span>
              <span className="icon-pill">↓</span>
            </div>
            <h2>-{formatINR(summary.expense)}</h2>
            <p className="card-foot">Money spent</p>
          </div>

          <div className="summary-card savings-card">
            <div className="card-top">
              <span>Savings Rate</span>
              <strong>{summary.savingsRate}%</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${summary.savingsRate}%` }}
              />
            </div>
            <p className="card-foot">Of total income saved</p>
          </div>
        </section>

        {/* Row 2: This Week / This Month / Monthly Budget */}
        <section className="period-grid">
          <div className="summary-card week-card">
            <div className="card-top">
              <span>Spent This Week</span>
              <span className="icon-pill">📅</span>
            </div>
            <h2>{formatINR(periodStats.weekExpense)}</h2>
            <p className="card-foot">Monday to today</p>
          </div>

          <div className="summary-card month-card">
            <div className="card-top">
              <span>Spent This Month</span>
              <span className="icon-pill">🗓️</span>
            </div>
            <h2>{formatINR(periodStats.monthExpense)}</h2>
            <p className="card-foot">{periodStats.monthPrefix} expenses</p>
          </div>

          <div
            className={`summary-card budget-card ${
              budgetProgress.over ? "over-budget-card" : ""
            }`}
          >
            <div className="card-top">
              <span>Monthly Budget</span>
              <strong>{budgetProgress.percent}%</strong>
            </div>
            <div className="budget-row">
              <span>Limit: ₹</span>
              <input
                type="number"
                className="budget-input"
                value={monthlyLimit}
                onChange={(e) =>
                  setMonthlyLimit(Math.max(0, Number(e.target.value) || 0))
                }
                min="0"
                step="500"
              />
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill ${
                  budgetProgress.over
                    ? "over"
                    : budgetProgress.percent >= 80
                    ? "warn"
                    : ""
                }`}
                style={{ width: `${budgetProgress.percent}%` }}
              />
            </div>
            <p className="card-foot">
              {budgetProgress.hasLimit
                ? budgetProgress.over
                  ? `⚠️ You spent more than the limit by ${formatINR(
                      budgetProgress.overAmount
                    )}`
                  : `${formatINR(
                      Math.max(0, budgetProgress.remaining)
                    )} remaining`
                : "Enter a monthly limit above"}
            </p>
          </div>
        </section>

        {/* Add / Edit Transaction Form */}
        <section className="panel">
          <h3>{editingId ? "Edit Transaction" : "Add New Transaction"}</h3>
          <form className="tx-form" onSubmit={handleAddOrUpdateTransaction}>
            <input
              ref={txTitleInputRef}
              type="text"
              placeholder="What was this for? (e.g. Swiggy order)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <input
              type="number"
              placeholder="Amount (₹)"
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
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {Object.keys(CATEGORY_META).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].icon} {cat}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <div className="form-actions">
              <button className="add-btn" type="submit">
                {editingId ? "Update" : "+ Add"}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={handleCancelEdit}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Category Breakdown */}
        <section className="panel">
          <div className="list-header">
            <div>
              <h3>Category Breakdown</h3>
              <span className="muted">
                Expense distribution for current filters
              </span>
            </div>
          </div>
          {categoryBreakdown.length === 0 ? (
            <p className="empty-state">No expenses to analyze.</p>
          ) : (
            <div className="breakdown-list">
              {categoryBreakdown.map((item) => (
                <div className="breakdown-row" key={item.category}>
                  <div className="breakdown-top">
                    <span className="breakdown-label">
                      {item.meta.icon} {item.category}
                    </span>
                    <strong>
                      {formatINR(item.amount)}{" "}
                      <span className="muted">({item.percent}%)</span>
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${item.percent}%`,
                        background: item.meta.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Transactions List */}
        <section className="panel">
          <div className="list-header">
            <div>
              <h3>Recent Transactions</h3>
              <span className="muted">
                Showing {filteredTransactions.length} of {transactions.length}
              </span>
            </div>

            <div className="controls">
              <input
                type="text"
                className="search-input"
                placeholder="Search title or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <input
                type="month"
                className="month-input"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                title="Filter by month"
              />
              {filterMonth && (
                <button
                  type="button"
                  className="clear-month-btn"
                  onClick={() => setFilterMonth("")}
                >
                  All Months
                </button>
              )}
              <div className="filters">
                {["all", "income", "expense"].map((f) => (
                  <button
                    key={f}
                    className={filterType === f ? "active" : ""}
                    onClick={() => setFilterType(f)}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <p className="empty-state">Loading transactions...</p>
          ) : filteredTransactions.length === 0 ? (
            <div className="empty-state">
              <p>No transactions match your filter.</p>
              <span>
                Try clearing search/month filter or adding a new entry.
              </span>
            </div>
          ) : (
            <ul className="tx-list">
              {filteredTransactions.map((tx) => {
                const meta =
                  CATEGORY_META[tx.category] || CATEGORY_META.General;
                return (
                  <li key={tx._id} className={`tx-item ${tx.type}`}>
                    <div className="tx-left">
                      <div
                        className="cat-icon"
                        style={{
                          background: `${meta.color}18`,
                          color: meta.color,
                        }}
                      >
                        {meta.icon}
                      </div>
                      <div>
                        <strong className="tx-title">{tx.title}</strong>
                        <div className="tx-meta">
                          <span
                            className="cat-badge"
                            style={{ color: meta.color }}
                          >
                            {tx.category}
                          </span>
                          <span className="dot">•</span>
                          <span className="tx-date">
                            {formatDisplayDate(tx.date || getTodayStr())}
                          </span>
                          <span className="dot">•</span>
                          <span className="tx-type-label">
                            {tx.type === "income" ? "Credit" : "Debit"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="tx-right">
                      <span className={`tx-amount ${tx.type}`}>
                        {tx.type === "income" ? "+" : "-"}
                        {formatINR(Math.abs(tx.amount))}
                      </span>
                      <button
                        className="edit-btn"
                        onClick={() => handleEdit(tx)}
                        title="Edit transaction"
                      >
                        ✎
                      </button>
                      <button
                        className="delete-btn"
                        onClick={() => handleDelete(tx._id)}
                        title="Delete transaction"
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}