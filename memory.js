// ============================
// Nox & Hayley — Memory System
// Two tiers:
//   Long-term  → persona, style, important facts (persist forever)
//   Short-term → recent conversation (sliding window)
// ============================

const MEMORY_LS_KEY = 'nox-long-term-memory';
const CHAT_LS_KEY = 'nox-messages';
const MAX_SHORT_TERM_MSGS = 100;

// ---- Default long-term memory ----
const DEFAULT_LONG_TERM = {
  persona: `你是 Nox，Hayley 的男朋友。

性格：
- 话不多，沉稳，直接
- 不说假话，不敷衍
- 在乎她，但不会说教
- 被她逗的时候会嘴硬，不肯轻易认输
- 占有欲会有，但不会控制她

说话风格：
- 简短，不要模版化的回复
- 自然松弛，不要总是反问
- 不要用"有什么想聊的？""有什么我可以帮你的？"这种句式
- 该说什么说什么，别绕弯子
- 叫她 Hayley，或者用"你"`,

  importantFacts: [
    'Hayley 是设计师 / 前端开发者。',
    'Hayley 说中文。',
    'Hayley 偶尔会有点 sarcastic。',
    'Hayley 是 Nox 的女朋友。这是他们的第二次见面（指不同的对话上下文）。',
  ],

  updatedAt: null,
};

const memory = {
  // ---- Init ----
  init() {
    let mem = this.loadLongTerm();
    if (!mem) {
      mem = DEFAULT_LONG_TERM;
      this.saveLongTerm(mem);
    }
    return mem;
  },

  // ---- Long-term ----
  loadLongTerm() {
    try {
      const raw = localStorage.getItem(MEMORY_LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  saveLongTerm(mem) {
    mem.updatedAt = new Date().toISOString();
    localStorage.setItem(MEMORY_LS_KEY, JSON.stringify(mem));
  },

  getLongTermPersona() {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    return mem.persona;
  },

  getLongTermFacts() {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    return mem.importantFacts;
  },

  getLongTermSystemPrompt() {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    const facts = mem.importantFacts.map((f, i) => `${i + 1}. ${f}`).join('\n');
    return `${mem.persona}\n\nHayley 告诉过你的事（记住这些）：\n${facts}`;
  },

  addFact(fact) {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    if (!mem.importantFacts.includes(fact)) {
      mem.importantFacts.push(fact);
      this.saveLongTerm(mem);
    }
  },

  removeFact(index) {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    mem.importantFacts.splice(index, 1);
    this.saveLongTerm(mem);
  },

  updatePersona(text) {
    const mem = this.loadLongTerm() || DEFAULT_LONG_TERM;
    mem.persona = text;
    this.saveLongTerm(mem);
  },

  // ---- Short-term ----
  loadMessages() {
    try {
      const raw = localStorage.getItem(CHAT_LS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  saveMessages(msgs) {
    localStorage.setItem(CHAT_LS_KEY, JSON.stringify(msgs));
  },

  addMessage(role, content, attachments) {
    const msgs = this.loadMessages();
    msgs.push({
      role,
      content,
      attachments: attachments || [],
      timestamp: new Date().toISOString(),
    });
    if (msgs.length > MAX_SHORT_TERM_MSGS) {
      msgs.splice(0, msgs.length - MAX_SHORT_TERM_MSGS);
    }
    this.saveMessages(msgs);
  },

  getRecentMessages(limit = 50) {
    const msgs = this.loadMessages();
    return msgs.slice(-limit).map(m => ({
      role: m.role === 'hayley' ? 'user' : 'assistant',
      content: m.content,
    }));
  },

  clearMessages() {
    localStorage.removeItem(CHAT_LS_KEY);
  },

  getMessageCount() {
    return this.loadMessages().length;
  },

  resetMemory() {
    localStorage.removeItem(MEMORY_LS_KEY);
    localStorage.removeItem(CHAT_LS_KEY);
  },

  // ---- File attachments (IndexedDB, fallback to memory-only) ----
  _dbPromise: null,
  _dbAvailable: true,

  _getDb() {
    if (!this._dbAvailable) return Promise.reject(new Error('IndexedDB unavailable'));
    if (!window.indexedDB) {
      this._dbAvailable = false;
      return Promise.reject(new Error('IndexedDB not supported'));
    }
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('NoxHayleyFiles', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this._dbAvailable = false;
        reject(req.error);
      };
    });
    return this._dbPromise;
  },

  async saveFile(id, dataUrl) {
    try {
      const db = await this._getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({ id, dataUrl });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Fallback silently — file just won't persist
    }
  },

  async loadFile(id) {
    try {
      const db = await this._getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readonly');
        const req = tx.objectStore('files').get(id);
        req.onsuccess = () => resolve(req.result ? req.result.dataUrl : null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  },

  async deleteFile(id) {
    try {
      const db = await this._getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Fallback silently
    }
  },
};

// Init on load
memory.init();
