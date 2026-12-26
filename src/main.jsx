// Install the Supabase-backed db adapter before App (and its pages)
// evaluate their top-level `const db = globalThis.__B44_DB__ || stub`.
import '../supabaseDb.js';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '../App.jsx'
import '../index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
