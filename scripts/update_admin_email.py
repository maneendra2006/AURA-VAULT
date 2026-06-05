import sqlite3
import os
DB='auravault.db'
if not os.path.exists(DB):
    print('Database not found:', DB)
    raise SystemExit(1)
conn=sqlite3.connect(DB)
cur=conn.cursor()
cur.execute("SELECT id,email FROM users WHERE email=?", ('admin@gmail.com',))
row=cur.fetchone()
if row:
    cur.execute("UPDATE users SET email=? WHERE email=?", ('admin2006@gmail.com','admin@gmail.com'))
    conn.commit()
    print('Updated admin email to admin2006@gmail.com')
else:
    print('No user with admin@gmail.com found; no changes made')
conn.close()
