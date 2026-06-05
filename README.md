# ✦ AuraVault — AI Chat Assistant

<div align="center">

![AuraVault Banner](https://img.shields.io/badge/AuraVault-AI%20Chat-7c6df8?style=for-the-badge&logo=openai&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.8+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-2.x-000000?style=for-the-badge&logo=flask&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-AI%20API-F55036?style=for-the-badge)
![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)

**A premium, full-stack AI chatbot web app — inspired by ChatGPT and Gemini.**  
Built with Flask, Groq API, SQLite, and a beautiful dark UI. Supports multi-user auth, file uploads, voice input, and PWA install.



</div>

---

## 🖼 Preview

```
┌─────────────────────────────────────────────────────────────┐
│  ✦ AuraVault          Aura Vault    ● GPT-4 Turbo  [Logout] │
├──────────────┬──────────────────────────────────────────────┤
│  + New Chat  │                                              │
│  ─────────── │          ✦                                   │
│  🔍 Search   │     How can I help you?                      │
│  ─────────── │   Chat, ask, upload files, or speak          │
│  📄 Chat 1   │                                              │
│  📄 Chat 2   │  [Write something] [Research] [Debug code]   │
│  📄 Chat 3   │                                              │
│              ├──────────────────────────────────────────────┤
│  [Install]   │  📎  Message Aura Vault...          🎤  ➤   │
└──────────────┴──────────────────────────────────────────────┘
```

---

## 🔄 How It Works

### Architecture Flow

```
User
 │
 ▼
Frontend UI  (auth.html / index.html + style.css + script.js)
 │  ← HTML forms, fetch() API calls, real-time rendering
 ▼
Flask Backend  (app.py)
 │  ← Handles routing, session auth, file uploads
 │  ← render_template()  →  serves HTML pages
 │  ← request            →  receives JSON from frontend
 │  ← jsonify()          →  sends Python dicts as JSON
 │  ← session            →  stores logged-in user info
 ▼
SQLite Database  (auravault.db)
 │  ← Stores users, chats, messages permanently
 ▼
Groq API  (openai/gpt-oss-120b model)
 │  ← Sends full conversation history for context
 ▼
AI Response  →  Back to Flask  →  Saved to DB  →  Returned to Frontend  →  Displayed to User
```

### Request Lifecycle

```
1. User types a message and hits Send
2. script.js sends POST /api/chat  { chat_id, message, attachments }
3. app.py validates session → fetches chat from SQLite
4. Saves user message to DB
5. Sends full chat history to Groq API
6. Groq returns AI response
7. Saves AI response to DB
8. Returns { reply, title, chat_id } as JSON
9. script.js renders the reply in the chat box
```

### Tech Explanation

| Module | Role |
|--------|------|
| `flask` | Creates the web application and handles HTTP routing |
| `render_template` | Renders HTML templates (index.html, auth.html) |
| `request` | Receives data sent from the frontend (JSON body, files) |
| `jsonify` | Converts Python dicts/lists into JSON responses |
| `session` | Stores user login state server-side (cookie-based) |
| `groq` | Python SDK to call the Groq AI API |
| `sqlite3` | Lightweight database — stores users, chats, messages |
| `werkzeug` | Password hashing + secure file upload utilities |
| `python-dotenv` | Loads secrets from `.env` file |

---

## 🛠 Features

- 🔐 **Auth System** — Register / Login / Logout with hashed passwords
- 👤 **Multi-User** — Each user has their own private chat history
- 🛡️ **Admin Panel** — Admin-only view of all users + ability to delete accounts
- 💬 **Multi-Chat** — Create, switch, search, and delete chat sessions
- 📁 **File Uploads** — Attach images, videos, PDFs, and documents
- 🎤 **Voice Input** — Speak your message using browser speech recognition
- 📝 **Markdown Rendering** — AI responses render with full markdown (bold, code, tables, lists)
- 📲 **PWA Support** — Installable as a mobile/desktop app with offline caching
- 🔄 **Service Worker** — Caches static assets for fast repeat loads
- 🌙 **Dark UI** — Premium ChatGPT/Gemini-inspired dark theme
- 📱 **Responsive** — Works on mobile, tablet, and desktop

---

## 📁 Project Structure

```
auravault/
│
├── app.py                    # Flask app — all routes, auth, DB, API logic
├── update_admin_email.py     # One-time script to migrate admin email
├── requirements.txt          # Python dependencies
├── .env                      # Secret keys (not committed to git)
├── .gitignore
├── auravault.db              # SQLite database (auto-created on first run)
│
├── templates/
│   ├── index.html            # Main chat interface
│   └── auth.html             # Login / Register page
│
└── static/
    ├── style.css             # All UI styles (dark theme, responsive)
    ├── script.js             # Frontend logic (chat, auth, voice, PWA)
    ├── manifest.json         # PWA manifest
    ├── sw.js                 # Service worker (offline caching)
    ├── icon-192.png          # PWA icon (add your own)
    ├── icon-512.png          # PWA icon (add your own)
    └── uploads/              # User-uploaded files (auto-created)
```

---

## 🚀 Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/maneendra2006/AuraVault.git
cd AuraVault
```

### 2. Create a virtual environment

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Set up your `.env` file

```bash
cp .env.example .env
```

Edit `.env`:
```
GROQ_API_KEY=your_groq_api_key_here
SECRET_KEY=your-random-secret-key
```

> Get a free Groq API key at: https://console.groq.com

### 5. Run the app

```bash
python app.py
```

Open your browser: **http://localhost:5000**

---

## 🔑 Admin Access

The admin account is automatically created on first run:

| Field | Value |
|-------|-------|
| Email | `admin2006@gmail.com` |
| Password | `admin` |

> **Change the password** after first login for security.  
> Admin users can see all registered users and delete accounts via the Admin Panel (visible only when logged in as admin).

---

## 🌐 Deploying to GitHub

```bash
# Initialize git
git init
git add .
git commit -m "🚀 Initial commit — AuraVault AI Chat"

# Push to GitHub
git remote add origin https://github.com/maneendra2006/AuraVault.git
git branch -M main
git push -u origin main
```

> ⚠️ Make sure `.env` and `auravault.db` are in `.gitignore` — never commit secrets or user data!

---

## ☁️ Deploy to Production

### Option A — Render.com (free tier)
1. Push to GitHub
2. Go to [render.com](https://render.com) → New Web Service
3. Connect your repo
4. Set environment variables: `GROQ_API_KEY`, `SECRET_KEY`
5. Start command: `python app.py`

### Option B — Railway.app
1. Connect GitHub repo at [railway.app](https://railway.app)
2. Add env vars in the dashboard
3. Auto-deploys on every push

### Option C — VPS (Ubuntu)
```bash
pip install gunicorn
gunicorn -w 4 -b 0.0.0.0:5000 app:app
```

---

## 🔧 Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `GROQ_API_KEY` | Your Groq API key | required |
| `SECRET_KEY` | Flask session secret | `auravault-super-secret-2026` |
| `MAX_CONTENT_LENGTH` | Max upload size | 50 MB |

---

## 📡 API Endpoints

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/` | Main chat page | ✅ |
| GET | `/login` | Auth page | ❌ |
| POST | `/auth/register` | Create account | ❌ |
| POST | `/auth/login` | Sign in | ❌ |
| POST | `/auth/logout` | Sign out | ✅ |
| GET | `/auth/me` | Current user info | ✅ |
| GET | `/api/chats` | List all chats | ✅ |
| POST | `/api/chats` | Create new chat | ✅ |
| GET | `/api/chats/<id>` | Get chat + messages | ✅ |
| DELETE | `/api/chats/<id>` | Delete chat | ✅ |
| POST | `/api/upload` | Upload a file | ✅ |
| POST | `/api/chat` | Send message, get AI reply | ✅ |
| GET | `/api/admin/users` | List all users | 🛡 Admin |
| DELETE | `/api/admin/users/<id>` | Delete a user | 🛡 Admin |

---

## 🗄 Database Schema

```sql
-- Users table
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_admin INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

-- Chats table
CREATE TABLE chats (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT DEFAULT "New Chat",
    created_at TEXT NOT NULL
);

-- Messages table
CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    role TEXT NOT NULL,          -- 'user' or 'assistant'
    content TEXT NOT NULL,       -- full content (with attachment notes)
    display TEXT,                -- display text (without attachment notes)
    attachments TEXT DEFAULT "[]", -- JSON array of attachment objects
    timestamp TEXT NOT NULL
);
```

---

## 🙏 Tech Stack

| Technology | Version | Purpose |
|-----------|---------|---------|
| Python | 3.8+ | Backend language |
| Flask | 2.x | Web framework |
| Groq SDK | latest | AI API client |
| SQLite | built-in | Database |
| Werkzeug | latest | Auth utilities |
| Marked.js | CDN | Markdown rendering |
| Web Speech API | browser | Voice input |
| Service Worker | browser | PWA / offline |

---

## 👤 Author

**Your Name**
- GitHub: [@maneendra2006]

---

<div align="center">

⭐ If you found this project helpful, please give it a star — it helps others discover it!

</div>


