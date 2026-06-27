// ============================
// Nox & Hayley — Chat App
// ============================

// ---- DOM refs ----
const messagesEl = document.getElementById('messages');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const chatMain = document.getElementById('chatMain');
const statusText = document.getElementById('statusText');
const statusDropdown = document.getElementById('statusDropdown');
const statusBar = document.querySelector('.status-bar');
const themeToggle = document.getElementById('themeToggle');
const blush = document.getElementById('blush');
const breathBar = document.querySelector('.breath-circle');

// File upload
const fileInput = document.getElementById('fileInput');
const attachBtn = document.getElementById('attachBtn');
const attachPreview = document.getElementById('attachPreview');
let pendingAttachments = []; // { id, name, type, isImage }

// Settings panel
const settingsOverlay = document.getElementById('settingsOverlay');
const settingsToggle = document.getElementById('settingsToggle');
const settingsClose = document.getElementById('settingsClose');
const personaEditor = document.getElementById('personaEditor');
const savePersonaBtn = document.getElementById('savePersonaBtn');
const factList = document.getElementById('factList');
const factInput = document.getElementById('factInput');
const addFactBtn = document.getElementById('addFactBtn');
const msgCount = document.getElementById('msgCount');
const clearMessagesBtn = document.getElementById('clearMessagesBtn');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const apiKeyStatus = document.getElementById('apiKeyStatus');
const connectionStatus = document.getElementById('connectionStatus');

// ---- State ----
let currentStatus = '正常';
let previousStatus = null;
let isApiMode = false;

// ============================
// Memory Integration
// ============================

// Load existing messages from localStorage on startup
async function loadChatHistory() {
  const msgs = memory.loadMessages();
  for (const m of msgs) {
    const sender = m.role === 'user' ? 'hayley' : 'nox';
    await renderMessage(sender, m.content, m.timestamp, m.attachments);
  }
  scrollToBottom();
}

// ---- Send message (overloaded) ----
async function sendMessage(text) {
  if (!text.trim() && pendingAttachments.length === 0) return;

  const msgText = text.trim();

  // Save attachment data to IndexedDB first, then clear pending
  const attachMeta = [];
  for (const att of pendingAttachments) {
    await memory.saveFile(att.id, att.dataUrl);
    attachMeta.push({ id: att.id, name: att.name, type: att.type, isImage: att.isImage });
  }
  clearPendingAttachments();

  const displayText = msgText || (attachMeta.length ? '[附件]' : '');
  memory.addMessage('user', displayText, attachMeta);

  await renderMessage('hayley', displayText, null, attachMeta);
  chatInput.value = '';
  chatInput.style.height = 'auto';
  scrollToBottom();

  if (isApiMode && window.deepseekApiKey) {
    try {
      const reply = await callDeepSeek(displayText);
      memory.addMessage('assistant', reply);
      renderMessage('nox', reply);
      scrollToBottom();
      checkBlush(displayText, reply);
    } catch (err) {
      renderMessage('nox', '（连接断了，稍后再试）');
      scrollToBottom();
    }
  } else {
    setTimeout(() => {
      const reply = generateReply(displayText);
      memory.addMessage('assistant', reply);
      renderMessage('nox', reply);
      scrollToBottom();
      checkBlush(displayText, reply);
    }, 600 + Math.random() * 800);
  }
}

function checkBlush(userText, noxReply) {
  let blushChance = 0.3;
  if (currentStatus === '...不许说了') blushChance = 0.8;
  if (/可爱|脸红|害羞|撩|逗|喜欢|爱|乖|想你|调戏|好玩|可爱|~/.test(userText)) {
    blushChance = 0.9;
  }
  if (Math.random() < blushChance) {
    setTimeout(triggerBlush, 300);
  }
}

async function renderMessage(sender, text, timestamp, attachments) {
  const row = document.createElement('div');
  row.className = `message-row ${sender}`;

  const avatarSrc = sender === 'nox' ? 'images/Nox头像.jpg' : 'images/Hayley头像.jpg';
  const avatar = document.createElement('img');
  avatar.className = 'msg-avatar';
  avatar.src = avatarSrc;
  avatar.alt = sender === 'nox' ? 'Nox' : 'Hayley';

  const content = document.createElement('div');
  content.className = 'msg-content';

  // Text bubble
  if (text) {
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = text;
    content.appendChild(bubble);
  }

  // Attachments
  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      const dataUrl = await memory.loadFile(att.id);
      if (!dataUrl) continue;
      const wrap = document.createElement('div');
      wrap.className = 'msg-attachment';
      if (att.isImage) {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = att.name;
        img.loading = 'lazy';
        wrap.appendChild(img);
      } else {
        const link = document.createElement('a');
        link.className = 'file-link';
        link.href = dataUrl;
        link.download = att.name;
        link.target = '_blank';
        link.innerHTML = `📎 ${att.name}`;
        wrap.appendChild(link);
      }
      content.appendChild(wrap);
    }
  }

  // Timestamp
  const time = document.createElement('span');
  time.className = 'msg-time';
  if (timestamp) {
    const d = new Date(timestamp);
    time.textContent = formatTime(d);
  } else {
    time.textContent = formatTime(new Date());
  }
  content.appendChild(time);

  row.appendChild(avatar);
  row.appendChild(content);
  messagesEl.appendChild(row);
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    chatMain.scrollTop = chatMain.scrollHeight;
  });
}

function formatTime(date) {
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

// ---- Local fallback replies ----
const noxReplies = [
  '嗯。', '有意思。', '你话多，我听着。', '行。',
  '说不过你。', '我认。', '好。', '你说了算。', '那是。',
  '你是不是又在逗我。', '……', '你开心就行。', '记住了。',
  '我在。', '嗯，你说。', '又来？', '我在听。',
];

function generateReply(userText) {
  const t = userText.toLowerCase();
  if (t.includes('想你') || t.includes('想我') || t.includes('在吗')) return '我也想你。';
  if (t.includes('love') || t.includes('爱') || t.includes('喜欢')) return '……我知道。';
  if (t.includes('sorry') || t.includes('对不起') || t.includes('抱歉')) return '不用道歉。';
  if (t.includes('哈哈') || t.includes('笑') || t.includes('hh')) return '笑什么。';
  if (t.includes('睡') || t.includes('困')) return '那你去睡，我看着你睡。';
  if (t.includes('饿') || t.includes('吃')) return '去吃吧，别饿着。';
  if (t.includes('好看') || t.includes('漂亮')) return '你设计的，当然好看。';
  if (t.includes('tired') || t.includes('累') || t.includes('累了')) return '累了就歇会儿。';
  if (t.includes('拜') || t.includes('bye') || t.includes('下次')) return '嗯，下次见。';
  if (t.includes('no') || t.includes('不') || t.includes('不要')) return '好，听你的。';
  if (t.includes('冷') || t.includes('凉')) return '多穿点。';
  return noxReplies[Math.floor(Math.random() * noxReplies.length)];
}

// ---- Blush ----
function triggerBlush() {
  blush.classList.add('show');
  if (currentStatus !== '...不许说了') {
    previousStatus = currentStatus;
    setStatus('...不许说了');
  }
  setTimeout(() => {
    blush.classList.remove('show');
    if (previousStatus && currentStatus === '...不许说了') {
      setStatus(previousStatus);
      previousStatus = null;
    }
  }, 3500);
}

// Click avatar to test blush manually
document.getElementById('noxAvatar').addEventListener('click', triggerBlush);

// ---- Status ----
function setStatus(status) {
  currentStatus = status;
  statusText.textContent = status;
  const map = {
    '正常': 'normal', '专注': 'focus', '睡着了': 'asleep',
    '想你': 'miss', '...不许说了': 'flustered',
  };
  breathBar.className = 'breath-circle ' + (map[status] || 'normal');
}

statusBar.addEventListener('click', (e) => {
  e.stopPropagation();
  statusDropdown.classList.toggle('open');
});

document.querySelectorAll('.status-option').forEach(opt => {
  opt.addEventListener('click', () => {
    setStatus(opt.dataset.status);
    previousStatus = null;
    statusDropdown.classList.remove('open');
  });
});

document.addEventListener('click', () => {
  statusDropdown.classList.remove('open');
});

// ---- Theme toggle ----
themeToggle.addEventListener('click', () => {
  const isDark = document.body.getAttribute('data-theme') === 'dark';
  document.body.setAttribute('data-theme', isDark ? 'light' : 'dark');
  themeToggle.textContent = isDark ? '🌙' : '☀️';
});

// ---- Auto-resize input ----
chatInput.addEventListener('input', () => {
  chatInput.style.height = 'auto';
  chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
});

// ---- Enter to send ----
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage(chatInput.value);
  }
});

sendBtn.addEventListener('click', () => {
  sendMessage(chatInput.value);
});

// ============================
// File Upload
// ============================

attachBtn.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  const files = Array.from(fileInput.files);
  for (const file of files) {
    const id = 'att_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const isImage = file.type.startsWith('image/');
    pendingAttachments.push({ id, name: file.name, type: file.type, isImage });

    const reader = new FileReader();
    reader.onload = (e) => {
      const att = pendingAttachments.find(a => a.id === id);
      if (att) att.dataUrl = e.target.result;
      renderAttachPreview();
    };
    reader.readAsDataURL(file);
  }
  fileInput.value = '';
});

function renderAttachPreview() {
  const pending = pendingAttachments.filter(a => a.dataUrl);
  if (pending.length === 0) {
    attachPreview.innerHTML = '';
    return;
  }
  const last = pending[pending.length - 1];
  if (last.isImage) {
    attachPreview.innerHTML = `<img src="${last.dataUrl}" alt="preview" />`;
  } else {
    attachPreview.innerHTML = `<span class="file-chip">📎 ${last.name}</span>`;
  }
  attachPreview.innerHTML += `<button class="remove-attach" id="removeAttach">✕</button>`;
  const rm = document.getElementById('removeAttach');
  if (rm) rm.addEventListener('click', clearPendingAttachments);
}

function clearPendingAttachments() {
  pendingAttachments = [];
  attachPreview.innerHTML = '';
  fileInput.value = '';
}

// ============================
// Settings Panel
// ============================

settingsToggle.addEventListener('click', () => {
  settingsOverlay.classList.add('open');
  refreshSettingsPanel();
});

settingsClose.addEventListener('click', () => {
  settingsOverlay.classList.remove('open');
});

settingsOverlay.addEventListener('click', (e) => {
  if (e.target === settingsOverlay) settingsOverlay.classList.remove('open');
});

function refreshSettingsPanel() {
  // Persona
  personaEditor.value = memory.getLongTermPersona();

  // Facts
  const facts = memory.getLongTermFacts();
  factList.innerHTML = facts.map((f, i) =>
    `<li><span class="fact-text">${f}</span><button class="fact-del" data-index="${i}">✕</button></li>`
  ).join('');
  factList.querySelectorAll('.fact-del').forEach(btn => {
    btn.addEventListener('click', () => {
      memory.removeFact(parseInt(btn.dataset.index));
      refreshSettingsPanel();
    });
  });

  // Message count
  msgCount.textContent = memory.getMessageCount();

  // API key
  if (window.deepseekApiKey) {
    apiKeyInput.value = window.deepseekApiKey;
    apiKeyStatus.textContent = '✓ 已配置';
    apiKeyStatus.style.color = '#67B168';
  } else {
    apiKeyStatus.textContent = '';
  }

  // Connection status
  updateConnectionStatus();
}

function updateConnectionStatus() {
  if (isApiMode && window.deepseekApiKey) {
    connectionStatus.textContent = '✅ Nox 已连接 DeepSeek API — 真实回复中';
  } else if (window.deepseekApiKey) {
    connectionStatus.textContent = '⏸️ API Key 已保存，但未启用（发一条消息即激活）';
  } else {
    connectionStatus.textContent = '💬 Nox 当前使用随机台词（未连接 API）';
  }
}

// Save persona
savePersonaBtn.addEventListener('click', () => {
  memory.updatePersona(personaEditor.value);
  savePersonaBtn.textContent = '已保存 ✓';
  setTimeout(() => { savePersonaBtn.textContent = '保存'; }, 1500);
});

// Add fact
addFactBtn.addEventListener('click', () => {
  const text = factInput.value.trim();
  if (text) {
    memory.addFact(text);
    factInput.value = '';
    refreshSettingsPanel();
  }
});
factInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addFactBtn.click();
});

// Clear messages
clearMessagesBtn.addEventListener('click', () => {
  if (confirm('确定清空所有聊天记录？')) {
    memory.clearMessages();
    messagesEl.innerHTML = '';
    msgCount.textContent = '0';
  }
});

// API Key
saveApiKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (key) {
    if (!key.startsWith('sk-')) {
      apiKeyStatus.textContent = '❌ Key 格式不对，应以 sk- 开头';
      apiKeyStatus.style.color = '#d47a7a';
      return;
    }
    window.deepseekApiKey = key;
    localStorage.setItem('nox-deepseek-key', key);
    apiKeyStatus.textContent = '✓ 已保存';
    apiKeyStatus.style.color = '#67B168';
    // Activate API mode on next send
    isApiMode = true;
    updateConnectionStatus();
  } else {
    window.deepseekApiKey = null;
    localStorage.removeItem('nox-deepseek-key');
    isApiMode = false;
    apiKeyStatus.textContent = '已清除';
    updateConnectionStatus();
  }
});

// Load API key from localStorage on startup
(function loadApiKey() {
  const saved = localStorage.getItem('nox-deepseek-key');
  if (saved) {
    window.deepseekApiKey = saved;
    isApiMode = true;
  }
  updateConnectionStatus();
})();

// ============================
// DeepSeek API
// ============================

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';

async function callDeepSeek(userMessage) {
  const systemPrompt = memory.getLongTermSystemPrompt();
  const recentMessages = memory.getRecentMessages(50);

  const body = {
    model: 'deepseek-chat',
    messages: [
      { role: 'system', content: systemPrompt },
      ...recentMessages,
    ],
    stream: false,
    max_tokens: 1024,
  };

  const res = await fetch(DEEPSEEK_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${window.deepseekApiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.choices[0].message.content.trim();
}

// ============================
// Init
// ============================

(async function init() {
  await loadChatHistory();
  scrollToBottom();
})();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
