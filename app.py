from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from dotenv import load_dotenv
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash
import os, uuid, sqlite3, json
from datetime import datetime
from functools import wraps

load_dotenv()
app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "auravault-super-secret-2026")
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024

UPLOAD_FOLDER = os.path.join('static', 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
ALLOWED_EXT = {'png','jpg','jpeg','gif','webp','mp4','webm','mov','pdf','txt','doc','docx'}
DB_FILE = 'auravault.db'

# Initialize Groq client only if available; fail gracefully if not configured
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
try:
    from groq import Groq
    client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
except Exception:
    client = None

# ── Database ──────────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            is_admin INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chats (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            title TEXT DEFAULT "New Chat",
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS messages (
            id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            display TEXT,
            attachments TEXT DEFAULT "[]",
            timestamp TEXT NOT NULL
        );
    ''')
    # Seed admin account
    if not conn.execute("SELECT id FROM users WHERE email=?", ("admin2006@gmail.com",)).fetchone():
        conn.execute("INSERT INTO users VALUES (?,?,?,?,?,?)", (
            str(uuid.uuid4()), "admin2006@gmail.com", "Admin",
            generate_password_hash("admin"), 1, datetime.now().isoformat()
        ))
    conn.commit()
    conn.close()

# ── Auth decorators ───────────────────────────────────────────
def login_required(f):
    @wraps(f)
    def wrap(*a, **kw):
        if 'user_id' not in session:
            return (jsonify({"error":"Unauthorized"}), 401) if request.is_json else redirect('/login')
        return f(*a, **kw)
    return wrap

def admin_required(f):
    @wraps(f)
    def wrap(*a, **kw):
        if 'user_id' not in session: return jsonify({"error":"Unauthorized"}), 401
        if not session.get('is_admin'):  return jsonify({"error":"Forbidden"}), 403
        return f(*a, **kw)
    return wrap

def allowed(fn):
    return '.' in fn and fn.rsplit('.',1)[1].lower() in ALLOWED_EXT

# ── Pages ─────────────────────────────────────────────────────
@app.route("/")
def home():
    if 'user_id' not in session: return redirect('/login')
    return render_template("index.html")

@app.route("/login")
def auth_page():
    if 'user_id' in session: return redirect('/')
    return render_template("auth.html")

# ── Auth API ──────────────────────────────────────────────────
@app.route("/auth/register", methods=["POST"])
def register():
    d = request.json
    email = d.get("email","").strip().lower()
    name  = d.get("name","").strip()
    pw    = d.get("password","")
    if not email or not name or not pw:
        return jsonify({"error":"All fields required"}), 400
    if len(pw) < 6:
        return jsonify({"error":"Password must be at least 6 characters"}), 400
    conn = get_db()
    if conn.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone():
        conn.close(); return jsonify({"error":"Email already registered"}), 400
    uid = str(uuid.uuid4())
    conn.execute("INSERT INTO users VALUES (?,?,?,?,?,?)",
        (uid, email, name, generate_password_hash(pw), 0, datetime.now().isoformat()))
    conn.commit(); conn.close()
    session.update(user_id=uid, email=email, name=name, is_admin=False)
    return jsonify({"success":True,"name":name})

@app.route("/auth/login", methods=["POST"])
def login():
    d = request.json
    email = d.get("email","").strip().lower()
    pw    = d.get("password","")
    conn  = get_db()
    user  = conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    conn.close()
    if not user or not check_password_hash(user['password_hash'], pw):
        return jsonify({"error":"Invalid email or password"}), 401
    session.update(user_id=user['id'], email=user['email'],
                   name=user['name'], is_admin=bool(user['is_admin']))
    return jsonify({"success":True,"name":user['name'],"is_admin":bool(user['is_admin'])})

@app.route("/auth/logout", methods=["POST"])
def logout():
    session.clear(); return jsonify({"success":True})

@app.route("/auth/me")
@login_required
def me():
    return jsonify({"user_id":session['user_id'],"email":session['email'],
                    "name":session['name'],"is_admin":session.get('is_admin',False)})

# ── Chat sessions ─────────────────────────────────────────────
@app.route("/api/chats", methods=["GET"])
@login_required
def get_chats():
    conn = get_db()
    rows = conn.execute("SELECT id,title,created_at FROM chats WHERE user_id=? ORDER BY created_at DESC",
                        (session['user_id'],)).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/chats", methods=["POST"])
@login_required
def create_chat():
    cid = str(uuid.uuid4()); now = datetime.now().isoformat()
    conn = get_db()
    conn.execute("INSERT INTO chats VALUES (?,?,?,?)", (cid, session['user_id'], "New Chat", now))
    conn.commit(); conn.close()
    return jsonify({"id":cid,"title":"New Chat","created_at":now})

@app.route("/api/chats/<cid>", methods=["GET"])
@login_required
def get_chat(cid):
    conn = get_db()
    ch = conn.execute("SELECT * FROM chats WHERE id=? AND user_id=?", (cid,session['user_id'])).fetchone()
    if not ch: conn.close(); return jsonify({"error":"Not found"}), 404
    msgs = conn.execute("SELECT * FROM messages WHERE chat_id=? ORDER BY timestamp", (cid,)).fetchall()
    conn.close()
    result = dict(ch)
    result['messages'] = [{**dict(m),'attachments':json.loads(m['attachments'] or '[]')} for m in msgs]
    return jsonify(result)

@app.route("/api/chats/<cid>", methods=["DELETE"])
@login_required
def delete_chat(cid):
    conn = get_db()
    conn.execute("DELETE FROM messages WHERE chat_id=?", (cid,))
    conn.execute("DELETE FROM chats WHERE id=? AND user_id=?", (cid,session['user_id']))
    conn.commit(); conn.close()
    return jsonify({"success":True})

# ── File upload ───────────────────────────────────────────────
@app.route("/api/upload", methods=["POST"])
@login_required
def upload_file():
    if 'file' not in request.files: return jsonify({"error":"No file"}), 400
    f = request.files['file']
    if not f.filename or not allowed(f.filename): return jsonify({"error":"Invalid file"}), 400
    fname = f"{uuid.uuid4()}_{secure_filename(f.filename)}"
    f.save(os.path.join(UPLOAD_FOLDER, fname))
    ext = fname.rsplit('.',1)[1].lower()
    ftype = 'image' if ext in {'png','jpg','jpeg','gif','webp'} else \
            'video' if ext in {'mp4','webm','mov'} else 'document'
    return jsonify({"url":f"/static/uploads/{fname}","name":f.filename,"type":ftype})

# ── Send message ──────────────────────────────────────────────
@app.route("/api/chat", methods=["POST"])
@login_required
def chat():
    d = request.json
    cid = d.get("chat_id"); user_msg = d.get("message","").strip()
    attachments = d.get("attachments",[])
    conn = get_db()
    ch = conn.execute("SELECT * FROM chats WHERE id=? AND user_id=?", (cid,session['user_id'])).fetchone()
    if not ch: conn.close(); return jsonify({"error":"Chat not found"}), 404
    parts = ([user_msg] if user_msg else []) + [f"[Attached {a['type']}: {a['name']}]" for a in attachments]
    content = "\n".join(parts) or "(no content)"
    now = datetime.now().isoformat()
    conn.execute("INSERT INTO messages VALUES (?,?,?,?,?,?,?)",
        (str(uuid.uuid4()), cid, "user", content, user_msg, json.dumps(attachments), now))
    cnt = conn.execute("SELECT COUNT(*) FROM messages WHERE chat_id=? AND role='user'", (cid,)).fetchone()[0]
    title = dict(ch)['title']
    if cnt == 1 and user_msg:
        title = user_msg[:55] + ("..." if len(user_msg)>55 else "")
        conn.execute("UPDATE chats SET title=? WHERE id=?", (title, cid))
    all_msgs = conn.execute("SELECT role,content FROM messages WHERE chat_id=? ORDER BY timestamp",(cid,)).fetchall()
    api_msgs = [{"role": m['role'], "content": m['content']} for m in all_msgs]
    try:
        if not client:
            raise RuntimeError("Groq client not configured. Set GROQ_API_KEY environment variable.")
        resp = client.chat.completions.create(model="openai/gpt-oss-120b", messages=api_msgs,
                                              temperature=0.7, max_tokens=2048)
        reply = resp.choices[0].message.content
    except Exception as e:
        reply = f"⚠️ Error: {e}"
    conn.execute("INSERT INTO messages VALUES (?,?,?,?,?,?,?)",
        (str(uuid.uuid4()), cid, "assistant", reply, reply, "[]", datetime.now().isoformat()))
    conn.commit(); conn.close()
    return jsonify({"reply":reply,"chat_id":cid,"title":title})

# ── Admin routes ──────────────────────────────────────────────
@app.route("/api/admin/users", methods=["GET"])
@admin_required
def admin_users():
    conn = get_db()
    users = conn.execute("SELECT id,email,name,is_admin,created_at FROM users ORDER BY created_at DESC").fetchall()
    result = []
    for u in users:
        cnt = conn.execute("SELECT COUNT(*) FROM chats WHERE user_id=?", (u['id'],)).fetchone()[0]
        result.append({**dict(u), "chat_count": cnt})
    conn.close(); return jsonify(result)

@app.route("/api/admin/users/<uid>", methods=["DELETE"])
@admin_required
def admin_delete_user(uid):
    if uid == session['user_id']: return jsonify({"error":"Cannot delete yourself"}), 400
    conn = get_db()
    for c in conn.execute("SELECT id FROM chats WHERE user_id=?", (uid,)).fetchall():
        conn.execute("DELETE FROM messages WHERE chat_id=?", (c['id'],))
    conn.execute("DELETE FROM chats WHERE user_id=?", (uid,))
    conn.execute("DELETE FROM users WHERE id=?", (uid,))
    conn.commit(); conn.close()
    return jsonify({"success":True})

if __name__ == "__main__":
    init_db()
    app.run(host="0.0.0.0", debug=True)