// ============================================================
// AURA VAULT — Server-backed Chat Script
// Uses Flask auth and SQLite-backed chat storage.
// ============================================================

let currentChatId = null;
let currentChat = null;
let chats = [];
let pendingFiles = [];
let isRecording = false;
let recognition = null;

const chatBox = document.getElementById('chat-box');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const typingEl = document.getElementById('typing');
const welcomeEl = document.getElementById('welcome');
const chatList = document.getElementById('chat-list');
const searchInput = document.getElementById('search-input');
const titleBar = document.getElementById('chat-title-bar');
const filePreviews = document.getElementById('file-previews');
const inputBox = document.getElementById('input-box');
const voiceBtn = document.getElementById('voice-btn');
const userBadge = document.getElementById('user-badge');
const logoutBtn = document.getElementById('logout-btn');

const isAuthPage = Boolean(document.getElementById('auth-page'));

window.addEventListener('DOMContentLoaded', () => {
  setupMarked();
  setupPWA();
  setupServiceWorker();
  setupVoice();

  if (isAuthPage) {
    initAuthPage();
  } else {
    initMainPage();
  }
});

function initAuthPage() {
  switchAuthTab('login');
}

function switchAuthTab(tab) {
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
  document.getElementById('login-panel').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-panel').classList.toggle('hidden', tab !== 'register');
  showAuthError('');
}

function showAuthError(message) {
  const errorEl = document.getElementById('auth-error');
  if (!errorEl) return;
  errorEl.textContent = message;
  errorEl.classList.toggle('hidden', !message);
}

async function submitLogin() {
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;
  if (!email || !password) return showAuthError('Please enter email and password.');
  try {
    const res = await apiPost('/auth/login', { email, password });
    if (res.error) return showAuthError(res.error);
    window.location.href = '/';
  } catch (err) {
    showAuthError(err.message || 'Unable to sign in. Try again.');
  }
}

async function submitRegister() {
  const name = document.getElementById('register-name').value.trim();
  const email = document.getElementById('register-email').value.trim().toLowerCase();
  const password = document.getElementById('register-password').value;
  if (!name || !email || !password) return showAuthError('All fields are required.');
  if (password.length < 6) return showAuthError('Password must be at least 6 characters.');
  try {
    const res = await apiPost('/auth/register', { name, email, password });
    if (res.error) return showAuthError(res.error);
    window.location.href = '/';
  } catch (err) {
    showAuthError(err.message || 'Unable to create account. Try again.');
  }
}

async function initMainPage() {
  if (logoutBtn) logoutBtn.addEventListener('click', logout);
  try {
    const user = await apiGet('/auth/me');
    if (userBadge) {
      userBadge.textContent = user.is_admin ? `${user.email} (admin)` : user.email;
    }
    await refreshChatList();
    if (chats.length) {
      loadChat(chats[0].id);
    } else {
      clearChatUI(true);
      if (titleBar) titleBar.textContent = 'Aura Vault';
    }
  } catch (err) {
    window.location.href = '/login';
  }
}

async function logout() {
  try {
    await apiPost('/auth/logout', {});
  } catch (err) {
    console.warn('Logout failed', err);
  }
  window.location.href = '/login';
}

async function refreshChatList() {
  try {
    chats = await apiGet('/api/chats');
    renderChatList(chats);
  } catch (err) {
    console.error('Chat list fetch failed', err);
  }
}

function renderChatList(items) {
  if (!chatList) return;
  chatList.innerHTML = '';
  if (!items || !items.length) {
    chatList.innerHTML = '<div style="padding:10px 8px;font-size:0.78rem;color:var(--t3)">No conversations yet</div>';
    return;
  }
  items.forEach(c => {
    const item = document.createElement('div');
    item.className = 'chat-item' + (c.id === currentChatId ? ' active' : '');
    item.dataset.id = c.id;
    item.innerHTML = `\n      <svg class="chat-item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">\n        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>\n      </svg>\n      <span class="chat-item-title" title="${escHtml(c.title)}">${escHtml(c.title)}</span>\n      <button class="chat-del-btn" title="Delete" onclick="deleteChat(event,'${c.id}')">\n        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">\n          <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>\n        </svg>\n      </button>`;
    item.addEventListener('click', (e) => {
      if (e.target.closest('.chat-del-btn')) return;
      loadChat(c.id);
      closeSidebar();
    });
    chatList.appendChild(item);
  });
}

async function newChat() {
  try {
    const created = await apiPost('/api/chats', {});
    if (!created || !created.id) return;
    await refreshChatList();
    loadChat(created.id);
  } catch (err) {
    console.error('Unable to create chat', err);
  }
}

async function loadChat(chatId) {
  try {
    const data = await apiGet(`/api/chats/${chatId}`);
    currentChatId = data.id;
    currentChat = data;
    if (titleBar) titleBar.textContent = data.title || 'Chat';
    clearChatUI(false);
    data.messages.forEach(msg => {
      appendMessage(msg.role, msg.display || msg.content, msg.attachments || [], false);
    });
    document.querySelectorAll('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.id === chatId));
  } catch (err) {
    console.error('Unable to load chat', err);
  }
}

async function deleteChat(event, chatId) {
  event.stopPropagation();
  try {
    await apiDelete(`/api/chats/${chatId}`);
    if (currentChatId === chatId) {
      currentChatId = null;
      currentChat = null;
      clearChatUI(true);
      if (titleBar) titleBar.textContent = 'Aura Vault';
    }
    await refreshChatList();
  } catch (err) {
    console.error('Delete failed', err);
  }
}

async function sendChat() {
  const message = userInput ? userInput.value.trim() : '';
  if (!message && pendingFiles.length === 0) return;
  if (!currentChatId) {
    await newChat();
    if (!currentChatId) return;
  }
  const attachments = [...pendingFiles];
  appendMessage('user', message, attachments, true);
  const now = new Date().toISOString();
  if (currentChat) {
    currentChat.messages.push({ role: 'user', content: attachments.length ? attachments.map(a => `[Attached ${a.type}: ${a.name}]`).join('\n') : message, display: message, attachments, timestamp: now });
  }
  if (message && currentChat && currentChat.messages.filter(m => m.role === 'user').length === 1) {
    const title = message.slice(0, 55) + (message.length > 55 ? '...' : '');
    if (titleBar) titleBar.textContent = title;
  }
  if (userInput) {
    userInput.value = '';
    autoResize(userInput);
  }
  clearFilePreviews();
  if (sendBtn) sendBtn.disabled = true;
  showTyping();
  try {
    const result = await apiPost('/api/chat', { chat_id: currentChatId, message, attachments });
    if (result.error) {
      appendMessage('assistant', `⚠️ ${result.error}`, [], true);
    } else {
      const reply = result.reply || 'No response.';
      appendMessage('assistant', reply, [], true);
      if (currentChat) {
        currentChat.messages.push({ role: 'assistant', content: reply, display: reply, attachments: [], timestamp: new Date().toISOString() });
      }
      if (result.title) {
        if (titleBar) titleBar.textContent = result.title;
        await refreshChatList();
      }
    }
  } catch (err) {
    appendMessage('assistant', '⚠️ Network error. Please check your connection.', [], true);
    console.error(err);
  } finally {
    hideTyping();
    if (sendBtn) sendBtn.disabled = false;
    if (userInput) userInput.focus();
  }
}

function appendMessage(role, text, attachments = [], animate = true) {
  if (!chatBox) return;
  if (welcomeEl) welcomeEl.classList.add('hidden');
  const isUser = role === 'user';
  const row = document.createElement('div');
  row.className = `msg-row ${isUser ? 'user-row' : 'bot-row'}`;
  if (!animate) row.style.animation = 'none';
  const av = document.createElement('div');
  av.className = `msg-avatar ${isUser ? 'user-av' : 'bot-av'}`;
  av.textContent = isUser ? 'YOU' : '';
  if (!isUser) {
    av.innerHTML = `<svg width="14" height="14" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="21" r="10" fill="url(#bg${Date.now()})"/><defs><linearGradient id="bg${Date.now()}" x1="10" y1="10" x2="30" y2="32"><stop offset="0%" stop-color="#c084fc"/><stop offset="100%" stop-color="#818cf8"/></linearGradient></defs></svg>`;
  }
  const content = document.createElement('div');
  content.className = 'msg-content';
  if (attachments && attachments.length) {
    const attDiv = document.createElement('div');
    attDiv.className = 'chat-attachments';
    attachments.forEach(att => {
      if (att.type === 'image') {
        const img = document.createElement('img');
        img.src = att.url;
        img.alt = att.name;
        img.className = 'chat-att-img';
        img.onclick = () => window.open(att.url, '_blank');
        attDiv.appendChild(img);
      } else if (att.type === 'video') {
        const vid = document.createElement('video');
        vid.src = att.url;
        vid.controls = true;
        vid.className = 'chat-att-video';
        attDiv.appendChild(vid);
      } else {
        const a = document.createElement('a');
        a.href = att.url;
        a.target = '_blank';
        a.download = att.name;
        a.className = 'chat-att-doc';
        a.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>${escHtml(att.name)}</span>`;
        attDiv.appendChild(a);
      }
    });
    content.appendChild(attDiv);
  }
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  if (isUser) {
    bubble.textContent = text;
  } else {
    const rendered = (typeof marked !== 'undefined' && text) ? marked.parse(text) : escHtml(text).replace(/\n/g, '<br>');
    bubble.innerHTML = rendered;
  }
  content.appendChild(bubble);
  const t = document.createElement('div');
  t.className = 'msg-time';
  t.textContent = new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  content.appendChild(t);
  row.appendChild(av);
  row.appendChild(content);
  chatBox.appendChild(row);
  chatBox.scrollTo({ top: chatBox.scrollHeight, behavior: 'smooth' });
}

function clearChatUI(showWelcome = true) {
  if (!chatBox) return;
  document.querySelectorAll('.msg-row').forEach(el => el.remove());
  if (welcomeEl) {
    welcomeEl.classList.toggle('hidden', !showWelcome);
  }
  clearFilePreviews();
}

function filterChats(query) {
  if (!chatList) return;
  const q = query.toLowerCase();
  const filtered = q ? chats.filter(c => c.title.toLowerCase().includes(q)) : chats;
  renderChatList(filtered);
}

async function handleFiles(files) {
  for (const file of files) {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData, credentials: 'same-origin' });
      if (!res.ok) continue;
      const data = await res.json();
      pendingFiles.push(data);
      addFilePreview(data);
    } catch (e) {
      console.error('Upload failed:', e);
    }
  }
  const fileInput = document.getElementById('file-input');
  if (fileInput) fileInput.value = '';
}

function addFilePreview(att) {
  if (!filePreviews || !inputBox) return;
  filePreviews.classList.remove('hidden');
  inputBox.classList.add('has-files');
  const item = document.createElement('div');
  item.className = 'prev-item';
  item.dataset.url = att.url;
  if (att.type === 'image') {
    item.innerHTML = `<img class="prev-img" src="${att.url}" alt="${escHtml(att.name)}">`;
  } else if (att.type === 'video') {
    item.innerHTML = `<video class="prev-vid" src="${att.url}" muted></video>`;
  } else {
    item.innerHTML = `<div class="prev-doc"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>${escHtml(att.name)}</span></div>`;
  }
  const removeBtn = document.createElement('button');
  removeBtn.className = 'prev-remove';
  removeBtn.innerHTML = '✕';
  removeBtn.onclick = () => {
    pendingFiles = pendingFiles.filter(f => f.url !== att.url);
    item.remove();
    if (!filePreviews.children.length) {
      filePreviews.classList.add('hidden');
      inputBox.classList.remove('has-files');
    }
  };
  item.appendChild(removeBtn);
  filePreviews.appendChild(item);
}

function clearFilePreviews() {
  if (!filePreviews || !inputBox) return;
  pendingFiles = [];
  filePreviews.innerHTML = '';
  filePreviews.classList.add('hidden');
  inputBox.classList.remove('has-files');
}

function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (voiceBtn) {
      voiceBtn.title = 'Voice not supported in this browser';
      voiceBtn.style.opacity = '0.4';
      voiceBtn.style.cursor = 'not-allowed';
    }
    return;
  }
  recognition = new SR();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  recognition.onresult = (e) => {
    let transcript = '';
    for (let i = e.resultIndex; i < e.results.length; i++) transcript += e.results[i][0].transcript;
    if (userInput) {
      userInput.value = transcript;
      autoResize(userInput);
    }
  };
  recognition.onend = () => {
    isRecording = false;
    if (voiceBtn) voiceBtn.classList.remove('recording');
  };
  recognition.onerror = () => {
    isRecording = false;
    if (voiceBtn) voiceBtn.classList.remove('recording');
  };
}

function toggleVoice() {
  if (!recognition || !voiceBtn) return;
  if (isRecording) {
    recognition.stop();
    isRecording = false;
    voiceBtn.classList.remove('recording');
  } else {
    if (userInput) userInput.value = '';
    recognition.start();
    isRecording = true;
    voiceBtn.classList.add('recording');
  }
}

function autoResize(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 180) + 'px';
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChat();
  }
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

async function apiGet(path) {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || 'Request failed');
  }
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

async function apiDelete(path) {
  const res = await fetch(path, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Delete failed');
  }
  return res.json();
}

function setupMarked() {
  if (typeof marked !== 'undefined') marked.setOptions({ breaks: true, gfm: true });
}

let deferredPrompt = null;
function setupPWA() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const installRow = document.getElementById('install-row');
    if (installRow) installRow.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    const installRow = document.getElementById('install-row');
    if (installRow) installRow.classList.add('hidden');
    deferredPrompt = null;
  });
  const btn = document.getElementById('install-btn');
  if (btn) btn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      const installRow = document.getElementById('install-row');
      if (installRow) installRow.classList.add('hidden');
    }
    deferredPrompt = null;
  });
}

function setupServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/static/sw.js').catch(e => console.warn('SW failed:', e));
  }
}

function showTyping() {
  if (typingEl) typingEl.classList.remove('hidden');
  if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}
function hideTyping() {
  if (typingEl) typingEl.classList.add('hidden');
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');
  if (sidebar) sidebar.classList.remove('open');
  if (overlay) overlay.classList.remove('show');
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');
  if (!sidebar || !overlay) return;
  sidebar.classList.toggle('open');
  overlay.classList.toggle('show');
}
