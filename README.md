# Syntecxhub Expense Tracker

A responsive full-stack Expense Tracker built with React (Vite) and Node.js/Express.

## Features
- User Login & Signup with JWT authentication
- Add, delete, and filter income/expense transactions
- Live Balance, Income, and Expense summary cards
- Responsive layout for mobile and desktop
- Mock API fallback support

## React Hooks Used
- `useState` – form inputs & transactions state
- `useEffect` – fetching data from API / mock API
- `useRef` – auto-focusing form fields
- `useMemo` – filtering transactions & calculating totals
- `useCallback` – memoizing event handlers

## Run Locally

### Backend
cd server
npm install
node server.js

### Frontend
cd client
npm install
npm run dev
