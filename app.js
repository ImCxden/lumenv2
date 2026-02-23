// ======================= Firebase =======================
const firebaseConfig = {
  apiKey: "C5W+mTVyIad28#rF",
  authDomain: "chatlipcation1.firebaseapp.com",
  databaseURL: "https://chatlipcation1-default-rtdb.firebaseio.com/",
  projectId: "chatlipcation1",
  storageBucket: "chatlipcation1.appspot.com",
  messagingSenderId: "280448039096",
  appId: "1:280448039096:web:451d34a5f1a3f4f1ab1c4d",
  measurementId: "G-5L4Z7ZS17J",
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ======================= DOM refs =======================
const usernameScreen = document.getElementById("usernameScreen");
const mainScreen     = document.getElementById("mainScreen");
const chatScreen     = document.getElementById("chatScreen");
const usernameInput  = document.getElementById("usernameInput");
const messageInput   = document.getElementById("messageInput");
const chatWindow     = document.getElementById("chatWindow");
const autoScrollCheckbox = document.getElementById("autoScrollCheckbox");
const fileInput      = document.getElementById("fileInput");
const leaveRoomButton= document.getElementById("leaveRoomButton");
const chatHeader     = document.getElementById("chatHeader");
const sendButton     = document.getElementById("sendButton");
const accountUsernameInput = document.getElementById("accountUsernameInput");
const accountError   = document.getElementById("accountError");
const accountCodeInput = document.getElementById("accountCodeInput");

// Settings controls
const themeTypeFillEl      = document.getElementById("themeTypeFill");
const themeTypeGradEl      = document.getElementById("themeTypeGradient");
const fillThemeColorEl     = document.getElementById("fillThemeColor");
const gradColorAEl         = document.getElementById("gradColorA");
const gradColorBEl         = document.getElementById("gradColorB");
const themePreviewEl       = document.getElementById("themePreview");
const usernameColorPicker  = document.getElementById("usernameColorPicker");
const settingsConfirmBtn   = document.getElementById("settingsConfirmButton");

// Call button near header — declare ONCE here
let startJoinCallBtn = document.getElementById("startJoinCallButton");

// ==== tiny helper: bind listener exactly once by element id ====
function bindOnce(id, event, handler){
  const el = document.getElementById(id);
  if (el && !el._wired) {
    el.addEventListener(event, handler);
    el._wired = true;
  }
  return el;
}
function wireStartJoinIfPresent() {
  startJoinCallBtn = document.getElementById("startJoinCallButton");
  if (startJoinCallBtn && !startJoinCallBtn._wired) {
    startJoinCallBtn.addEventListener("click", startOrJoinCall);
    startJoinCallBtn._wired = true;
  }
}

// ======================= State =======================
let username = null;
let currentAccountCode = null;
let currentRoom = null;
let loadedMessages = new Set();

let userColors = {};
const DEFAULT_NAME_COLOR = "#4caf50";

// ---- Theme persistence ----
const THEME_KEYS = { type:"themeType", fill:"themeFillColor", a:"themeGradA", b:"themeGradB" };
const DEFAULT_THEME = { type:"fill", fill:"#181818", a:"#7c5cff", b:"#1DB954" };

let savedTheme   = loadThemeFromStorage();
let pendingTheme = { ...savedTheme };

let savedMyUsernameColor = null;
let pendingMyUsernameColor = null;

// ======================= Auto-scroll =======================
let autoScrollEnabled = true;
if (autoScrollCheckbox) autoScrollCheckbox.checked = true;

function elementScrollTo(el, top, smooth = true) {
  try { el.scrollTo({ top, behavior: smooth ? "smooth" : "auto" }); }
  catch { el.scrollTop = top; }
}
function scrollToBottom({ smooth = true, retries = 8, delayMs = 0 } = {}) {
  if (!autoScrollEnabled) return;
  const doScroll = () => elementScrollTo(chatWindow, chatWindow.scrollHeight, smooth);
  let count = 0;
  const tick = () => {
    if (!autoScrollEnabled) return;
    doScroll();
    if (++count < retries) requestAnimationFrame(tick);
  };
  if (delayMs > 0) setTimeout(() => requestAnimationFrame(tick), delayMs);
  else requestAnimationFrame(tick);
}
function registerMediaLoadScroll(container) {
  const imgs = container.querySelectorAll("img");
  imgs.forEach(img => {
    if (!img.complete) {
      img.addEventListener("load",  () => scrollToBottom({ smooth:true, retries:4 }), { once:true });
      img.addEventListener("error", () => scrollToBottom({ smooth:true, retries:2 }), { once:true });
    }
  });
  const videos = container.querySelectorAll("video");
  videos.forEach(v => {
    const re = () => scrollToBottom({ smooth:true, retries:6 });
    v.addEventListener("loadedmetadata", re, { once:true });
    v.addEventListener("loadeddata",     re, { once:true });
    v.addEventListener("canplay",        re, { once:true });
  });
  const audios = container.querySelectorAll("audio");
  audios.forEach(a => {
    const re = () => scrollToBottom({ smooth:true, retries:4 });
    a.addEventListener("loadedmetadata", re, { once:true });
    a.addEventListener("canplay",        re, { once:true });
  });
}

// ======================= Account / Login =======================
function goToMakeAccount() {
  document.getElementById("entryScreen").style.display = "none";
  document.getElementById("makeAccountScreen").style.display = "block";
}
function goToLogin() {
  document.getElementById("entryScreen").style.display = "none";
  document.getElementById("loginScreen").style.display = "block";
}
function setAccountUsername() {
  const nameLower = accountUsernameInput.value.trim().toLowerCase();
  if (!nameLower) { accountError.textContent = "Username cannot be empty!"; return; }
  const usersRef = db.ref("users");
  usersRef.once("value", (snapshot) => {
    let taken = false;
    snapshot.forEach((child) => {
      const u = child.val();
      if (u?.username?.toLowerCase() === nameLower) taken = true;
    });
    accountError.textContent = taken ? "Unavailable for use, this username is taken." : "Username set!";
  });
}
function confirmAccount() {
  const nameExact = accountUsernameInput.value.trim();
  if (!nameExact) { accountError.textContent = "Set your username before confirming!"; return; }
  const usersRef = db.ref("users");
  usersRef.orderByChild("username").equalTo(nameExact).once("value", (snap) => {
    if (snap.exists()) {
      accountError.textContent = "Unavailable for use, this username is taken.";
    } else {
      const accountCode = Math.random().toString(36).substring(2, 12);
      alert(`Your account code: ${accountCode}. Save this somewhere safe!`);
      db.ref(`users/${accountCode}`).set({
        username: nameExact,
        profilePicture: null,
        usernameColor: DEFAULT_NAME_COLOR,
      });
      document.getElementById("makeAccountScreen").style.display = "none";
      document.getElementById("entryScreen").style.display = "block";
    }
  });
}
function login() {
  const code = accountCodeInput.value.trim();
  if (!code) { document.getElementById("loginError").textContent = "Please enter an account code!"; return; }
  db.ref(`users/${code}`)
    .once("value")
    .then((snap) => {
      const user = snap.val();
      if (user) {
        username = user.username;
        currentAccountCode = code;
        savedMyUsernameColor = user.usernameColor || DEFAULT_NAME_COLOR;
        pendingMyUsernameColor = savedMyUsernameColor;
        if (usernameColorPicker) usernameColorPicker.value = savedMyUsernameColor;

        document.getElementById("loginScreen").style.display = "none";
        document.getElementById("mainScreen").style.display = "block";
      } else {
        document.getElementById("loginError").textContent = "Invalid account code. Please try again.";
      }
    })
    .catch((err) => {
      console.error(err);
      document.getElementById("loginError").textContent = "Error logging in. Please try again.";
    });
}

// Live map username -> color
function subscribeUserColors() {
  const usersRef = db.ref("users");
  usersRef.on("value", (snap) => {
    const next = {};
    snap.forEach((child) => {
      const v = child.val();
      if (v?.username) next[v.username] = v.usernameColor || DEFAULT_NAME_COLOR;
    });
    userColors = next;
    document.querySelectorAll(".messageBlock .chatUsername").forEach(el => {
      const u = el.textContent;
      el.style.color = userColors[u] || DEFAULT_NAME_COLOR;
    });
    refreshCallParticipantsUI();
  });
}
subscribeUserColors();

// ======================= Chat =======================
let chatCooldown = 1000;
let canSendMessage = true;

async function promptJoinRoom() {
  const roomCode = prompt("Enter room code:");
  if (!roomCode) return;
  const roomRef = db.ref(`rooms/${roomCode}`);
  const snap = await roomRef.once("value");
  if (!snap.exists()) { alert("Room does not exist. Please enter a valid room code."); }
  else { joinRoom(roomCode); }
}
function createRoom() {
  const roomCode = Math.floor(Math.random() * 100000).toString();
  joinRoom(roomCode);
  alert(`Room created! Share this code: ${roomCode}`);
}
function joinRoom(roomCode) {
  currentRoom = roomCode;
  mainScreen.style.display = "none";
  chatScreen.style.display = "block";

  chatWindow.innerHTML = "";
  loadedMessages.clear();
  document.getElementById("roomCode").textContent = currentRoom;

  wireStartJoinIfPresent();
  updateStartJoinButton();

  const baseRef = db.ref(`rooms/${roomCode}/messages`);
  baseRef.off();

  const orderedRef = baseRef.orderByChild("timestamp");
  orderedRef.once("value", (snap) => {
    const items = [];
    snap.forEach((child) => items.push({ key: child.key, data: child.val() }));
    items.sort((a, b) => new Date(a.data.timestamp) - new Date(b.data.timestamp));
    items.forEach(({ key, data }) => {
      if (!loadedMessages.has(key)) {
        loadedMessages.add(key);
        addMessageToChat(data, key);
      }
    });
    scrollToBottom({ smooth: true, retries: 10, delayMs: 30 });
    orderedRef.on("child_added", (childSnap) => {
      const key = childSnap.key;
      if (!loadedMessages.has(key)) {
        loadedMessages.add(key);
        addMessageToChat(childSnap.val(), key);
      }
    });
  });
}
function createMessageBlock(data, messageId) {
  const lastMessageBlock = chatWindow.lastElementChild;

  if (
    lastMessageBlock &&
    lastMessageBlock.classList.contains("messageBlock") &&
    lastMessageBlock.querySelector(".chatUsername") &&
    lastMessageBlock.querySelector(".chatUsername").textContent === data.username
  ) {
    const messageElement = document.createElement("div");
    messageElement.className = "chatMessage";
    messageElement.innerHTML = `${data.text} <span class="timestamp">${new Date(
      data.timestamp
    ).toLocaleString()}</span>`;
    lastMessageBlock.appendChild(messageElement);
    registerMediaLoadScroll(messageElement);
    return lastMessageBlock;
  }

  const messageBlock = document.createElement("div");
  messageBlock.className = "messageBlock animatedMessage";
  messageBlock.id = messageId;

  const usernameElement = document.createElement("div");
  usernameElement.className = "chatUsername";
  usernameElement.textContent = data.username;
  usernameElement.style.color = userColors[data.username] || DEFAULT_NAME_COLOR;
  messageBlock.appendChild(usernameElement);

  const messageElement = document.createElement("div");
  messageElement.className = "chatMessage";
  messageElement.innerHTML = `${data.text} <span class="timestamp">${new Date(
      data.timestamp
  ).toLocaleString()}</span>`;
  messageBlock.appendChild(messageElement);

  registerMediaLoadScroll(messageBlock);
  return messageBlock;
}
function addMessageToChat(data, messageId) {
  if (document.getElementById(messageId)) return;
  const block = createMessageBlock(data, messageId);
  chatWindow.appendChild(block);
  scrollToBottom({ smooth: true, retries: 10 });
}
function prependMessageToChat(data, messageId) {
  if (document.getElementById(messageId)) return;
  const block = createMessageBlock(data, messageId);
  chatWindow.insertBefore(block, chatWindow.firstChild);
}
function sanitizeInput(input) {
  const doc = new DOMParser().parseFromString(input, "text/html");
  return doc.body.textContent || "";
}
function sendMessage() {
  if (!canSendMessage) { alert("Please wait 1 second before sending another message."); return; }
  const text = sanitizeInput(messageInput.value.trim());
  if (!text || !currentRoom) return;

  const timestamp = new Date().toISOString();
  db.ref(`rooms/${currentRoom}/messages`).push({ username, text, timestamp });

  messageInput.value = "";
  scrollToBottom({ smooth: true, retries: 8 });

  canSendMessage = false;
  setTimeout(() => (canSendMessage = true), chatCooldown);
}
function handleEnter(event){
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}
if (autoScrollCheckbox) {
  autoScrollCheckbox.addEventListener("change", () => {
    autoScrollEnabled = !!autoScrollCheckbox.checked;
    if (autoScrollEnabled) scrollToBottom({ smooth: true, retries: 8 });
  });
}
if (fileInput) {
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file || !currentRoom) return;

    const reader = new FileReader();
    reader.onload = () => {
      let fileContent;
      if (file.type.startsWith("image/")) {
        fileContent = `<img src="${reader.result}" alt="${file.name}" style="max-width: 100%; max-height: 300px;" />`;
      } else if (file.type.startsWith("video/")) {
        fileContent = `<video controls style="max-width: 100%; max-height: 300px;">
                         <source src="${reader.result}" type="${file.type}">
                         Your browser does not support the video tag.
                       </video>`;
      } else if (file.type.startsWith("audio/")) {
        fileContent = `<audio controls>
                         <source src="${reader.result}" type="${file.type}">
                         Your browser does not support the audio tag.
                       </audio>`;
      } else {
        fileContent = `<a href="${reader.result}" download="${file.name}">${file.name}</a>`;
      }

      const timestamp = new Date().toISOString();
      db.ref(`rooms/${currentRoom}/messages`).push({ username, text: fileContent, timestamp });
      scrollToBottom({ smooth: true, retries: 10 });
    };
    reader.readAsDataURL(file);
  });
}
function leaveRoom() {
  if (currentRoom) {
    db.ref(`rooms/${currentRoom}/messages`).off();
    mainScreen.style.display = "block";
    chatScreen.style.display  = "none";
    currentRoom = null;
    updateStartJoinButton();
  }
}

// ======================= Theme =======================
function applyTheme(theme) {
  const body = document.body;
  const oldLayer = document.getElementById("animatedGradientLayer");
  if (oldLayer && oldLayer.parentNode) oldLayer.parentNode.removeChild(oldLayer);

  if (theme.type === "fill") {
    body.style.backgroundColor    = theme.fill;
    body.style.backgroundImage    = "none";
    body.style.backgroundRepeat   = "";
    body.style.backgroundSize     = "";
    body.style.backgroundPosition = "";
    body.style.animation          = "";
    body.style.willChange         = "";
    return;
  }

  body.style.backgroundColor    = "#000";
  body.style.backgroundImage    = `
    radial-gradient(48vmax 48vmax at 12% 18%, ${theme.a} 0%, transparent 60%),
    radial-gradient(48vmax 48vmax at 88% 82%, ${theme.b} 0%, transparent 60%),
    radial-gradient(40vmax 40vmax at 42% 72%, ${theme.a} 0%, transparent 60%),
    radial-gradient(40vmax 40vmax at 68% 22%, ${theme.b} 0%, transparent 60%)
  `;
  body.style.backgroundRepeat    = "no-repeat";
  body.style.backgroundSize      = "130% 130%, 130% 130%, 130% 130%, 130% 130%";
  body.style.backgroundPosition  = "5% 10%, 95% 90%, 30% 80%, 70% 20%";
  body.style.animation           = "ag-move 12s ease-in-out infinite alternate";
  body.style.willChange          = "background-position";

  let st = document.getElementById("ag-anim-style");
  if (!st) {
    st = document.createElement("style");
    st.id = "ag-anim-style";
    document.head.appendChild(st);
  }
  st.textContent = `
    @keyframes ag-move {
      0%   { background-position: 5% 10%, 95% 90%, 30% 80%, 70% 20%; }
      50%  { background-position: 95% 10%, 5% 90%, 10% 20%, 90% 80%; }
      100% { background-position: 5% 10%, 95% 90%, 30% 80%, 70% 20%; }
    }
    @media (prefers-reduced-motion: reduce) {
      body { animation: none !important; }
    }
  `;
}
function loadThemeFromStorage() {
  return {
    type: localStorage.getItem(THEME_KEYS.type) || DEFAULT_THEME.type,
    fill: localStorage.getItem(THEME_KEYS.fill) || DEFAULT_THEME.fill,
    a:    localStorage.getItem(THEME_KEYS.a)    || DEFAULT_THEME.a,
    b:    localStorage.getItem(THEME_KEYS.b)    || DEFAULT_THEME.b,
  };
}
function saveThemeToStorage(theme) {
  localStorage.setItem(THEME_KEYS.type, theme.type);
  localStorage.setItem(THEME_KEYS.fill, theme.fill);
  localStorage.setItem(THEME_KEYS.a,    theme.a);
  localStorage.setItem(THEME_KEYS.b,    theme.b);
}
function setRowVisibilityFromInput(inputEl, show) {
  if (!inputEl) return;
  const row = inputEl.closest(".color-field");
  if (row) row.style.display = show ? "" : "none";
  const labelDiv = row ? row.previousElementSibling : null;
  if (labelDiv) labelDiv.style.display = show ? "" : "none";
}
function updateThemePreview(theme) {
  if (!themePreviewEl) return;
  if (theme.type === "fill") {
    themePreviewEl.style.background = theme.fill;
    themePreviewEl.querySelectorAll(".blob").forEach(b => b.style.opacity = "0");
  } else {
    themePreviewEl.style.background = "black";
    const blobs = themePreviewEl.querySelectorAll(".blob");
    if (blobs[0]) { blobs[0].style.opacity = "0.55"; blobs[0].style.background = `radial-gradient(closest-side, ${rgba(theme.a, .9)}, rgba(0,0,0,0))`; }
    if (blobs[1]) { blobs[1].style.opacity = "0.55"; blobs[1].style.background = `radial-gradient(closest-side, ${rgba(theme.b, .9)}, rgba(0,0,0,0))`; }
    if (blobs[2]) { blobs[2].style.opacity = "0.55"; blobs[2].style.background = `radial-gradient(closest-side, ${rgba(mixHex(theme.a, theme.b), .8)}, rgba(0,0,0,0))`; }
  }
  setRowVisibilityFromInput(fillThemeColorEl, theme.type === "fill");
  setRowVisibilityFromInput(gradColorAEl,    theme.type === "gradient");
}
function rgba(hex, a=1){ const {r,g,b} = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function hexToRgb(hex){ if(!hex) return {r:0,g:0,b:0}; const s=hex.replace("#","").trim(); const full=s.length===3?s.split("").map(c=>c+c).join(""):s; const n=parseInt(full,16); return { r:(n>>16)&255, g:(n>>8)&255, b:n&255 }; }
const clamp = (n) => Math.max(0, Math.min(255, n));
function mixHex(a,b){ const A=hexToRgb(a), B=hexToRgb(b); const r=clamp(Math.round((A.r+B.r)/2)); const g=clamp(Math.round((A.g+B.g)/2)); const b2=clamp(Math.round((A.b+B.b)/2)); return "#"+[r,g,b2].map(x=>x.toString(16).padStart(2,"0")).join(""); }
function initThemeControls() {
  if (themeTypeFillEl && themeTypeGradEl) {
    themeTypeFillEl.checked = savedTheme.type === "fill";
    themeTypeGradEl.checked = savedTheme.type === "gradient";
  }
  if (fillThemeColorEl) fillThemeColorEl.value = savedTheme.fill;
  if (gradColorAEl)     gradColorAEl.value   = savedTheme.a;
  if (gradColorBEl)     gradColorBEl.value   = savedTheme.b;

  pendingTheme = { ...savedTheme };
  updateThemePreview(pendingTheme);

  const onTypeChange = () => { pendingTheme.type = themeTypeGradEl && themeTypeGradEl.checked ? "gradient" : "fill"; updateThemePreview(pendingTheme); };
  const onFillChange = () => { pendingTheme.fill = fillThemeColorEl.value; updateThemePreview(pendingTheme); };
  const onAChange    = () => { pendingTheme.a    = gradColorAEl.value;     updateThemePreview(pendingTheme); };
  const onBChange    = () => { pendingTheme.b    = gradColorBEl.value;     updateThemePreview(pendingTheme); };

  [themeTypeFillEl, themeTypeGradEl].filter(Boolean).forEach(el => el.addEventListener("change", onTypeChange));
  if (fillThemeColorEl) fillThemeColorEl.addEventListener("change", onFillChange);
  if (gradColorAEl)     gradColorAEl.addEventListener("change", onAChange);
  if (gradColorBEl)     gradColorBEl.addEventListener("change", onBChange);

  if (usernameColorPicker) {
    if (savedMyUsernameColor) usernameColorPicker.value = savedMyUsernameColor;
    pendingMyUsernameColor = usernameColorPicker.value;
    usernameColorPicker.addEventListener("change", () => { pendingMyUsernameColor = usernameColorPicker.value; });
  }

  if (settingsConfirmBtn) {
    settingsConfirmBtn.addEventListener("click", async () => {
      savedTheme = { ...pendingTheme };
      saveThemeToStorage(savedTheme);
      applyTheme(savedTheme);

      if (currentAccountCode && pendingMyUsernameColor) {
        try {
          await db.ref(`users/${currentAccountCode}/usernameColor`).set(pendingMyUsernameColor);
          savedMyUsernameColor = pendingMyUsernameColor;
          if (username) {
            userColors[username] = savedMyUsernameColor;
            document.querySelectorAll(".messageBlock .chatUsername").forEach(el => {
              if (el.textContent === username) el.style.color = savedMyUsernameColor;
            });
          }
        } catch (e) { console.error("Failed saving username color:", e); }
      }
    });
  }
}

/* =====================================================================
   CALLS — WebRTC mesh + Firebase signaling
   - Stable m-lines via 3 precreated transceivers [audio, camera, screen]
   - Perfect negotiation (glare handling) + queued ICE until remote SDP
   - Autoplay unlock for remote audio
   - JSON-safe SDP/ICE payloads + setStreams(stream) to signal msid
   - Mute / Deafen with Firebase presence + UI badges
   - Always-clickable names + viewer refresh on new tracks (late join OK)
   ===================================================================== */

const PEER_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    // Add a TURN server for tough NATs if you have one:
    // { urls: "turn:YOUR_TURN:3478", username:"USER", credential:"PASS" }
  ],
  iceCandidatePoolSize: 4,
  bundlePolicy: "max-bundle",
  rtcpMuxPolicy: "require",
};

const MY_ID = "p_" + Math.random().toString(36).slice(2) + "_" + Date.now().toString(36);

let currentCallRoom = null;
let callRef = null;
let callUnsub = null;
let callParticipantsCache = {};

// Track which peer the viewer is currently showing, so we can live-refresh
let currentViewerPeerId = null;

// local media (mic separate so you can talk w/o camera)
let localMicStream = null;
let localCameraStream = null;
let localScreenStream = null;

// current “published” tracks
const currentTracks = { audio:null, camera:null, screen:null };

// Mute/deafen state
let isMuted = false;     // mic only
let isDeafened = false;  // mic + all remote audio muted

// signaling
let mySignalRef = null;

// peer state
// peerId -> { pc, transceivers:[tA,tC,tS], polite, makingOffer, ignoreOffer, negotiating,
//             needRenegotiate, pendingCandidates:[], closed }
const peers = {};
// peerId -> { videos:[MediaStreamTrack], audios:[HTMLAudioElement] }
const remoteMedia = {};

/* ----------------------- autoplay unlock (audio) ---------------------- */
let audioUnlockShown = false;
const pendingPlay = new Set();
let _audioCtx = null;
function showAudioUnlocker() {
  if (audioUnlockShown) return;
  audioUnlockShown = true;
  const bar = document.createElement("div");
  bar.id = "soundUnlockBar";
  bar.style.cssText = `
    position:fixed; left:50%; transform:translateX(-50%); bottom:16px; z-index:99999;
    background:#111; color:#fff; border:1px solid #333; border-radius:12px; padding:10px 14px;
    display:flex; gap:10px; align-items:center; box-shadow:0 6px 24px rgba(0,0,0,.45);
    font:14px ui-sans-serif, system-ui;
  `;
  bar.innerHTML = `<span>Click to enable call audio</span>`;
  const btn = document.createElement("button");
  btn.textContent = "Enable sound";
  btn.style.cssText = "padding:8px 12px; border-radius:10px; background:#21cf00; color:#000; font-weight:700; border:none;";
  btn.onclick = async () => {
    try {
      if (!_audioCtx) _audioCtx = new (window.AudioContext||window.webkitAudioContext)();
      if (_audioCtx.state !== "running") await _audioCtx.resume();
    } catch {}
    pendingPlay.forEach(a => { try { a.play(); } catch {} });
    pendingPlay.clear();
    bar.remove();
  };
  bar.appendChild(btn);
  document.body.appendChild(bar);
}
function tryAutoplay(el){
  const p = el.play?.();
  if (p && typeof p.catch === "function") p.catch(()=>{ pendingPlay.add(el); showAudioUnlocker(); });
}
/* --------------------------------------------------------------------- */

function sanitizeKey(k){ return (k||"").replace(/[.#$\[\]]/g, "_"); }
const isViewerOpen = () => {
  const v = document.getElementById("callViewer");
  return !!(v && v.style.display === "block");
};

/* ------------------------------ UI hooks ------------------------------ */
function ensureCallUI() {
  const once = (id, ev, fn) => { const el = document.getElementById(id); if (el && !el._wired){ el.addEventListener(ev, fn); el._wired = true; } return el; };

  once("shareScreenBtn","click",toggleShareScreen);
  once("enableCameraBtn","click",toggleCamera);
  once("leaveCallBtn","click",leaveCall);
  once("callViewerBackBtn","click",()=>{ const v=document.getElementById("callViewer"); const m=document.getElementById("callMenu"); if(v&&m){ v.style.display="none"; m.style.display=currentCallRoom?"block":"none"; currentViewerPeerId=null; }});
  once("muteBtn","click",onToggleMuteClicked);
  once("deafenBtn","click",onToggleDeafenClicked);

  let btn = document.getElementById("startJoinCallButton");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "startJoinCallButton";
    btn.textContent = "Start Call";
    btn.style.marginLeft = "8px";
    btn.addEventListener("click", startOrJoinCall);
    const header = document.getElementById("chatHeader");
    if (header) header.appendChild(btn);
  }
  startJoinCallBtn = btn;
}
function showCallMenu(){
  ensureCallUI();
  const m=document.getElementById("callMenu");
  if (m && !isViewerOpen()) { m.style.display="block"; }
  document.body.classList.add("with-call");
  // Do NOT hide the viewer here anymore.
}
function hideCallMenu(){
  const m=document.getElementById("callMenu"); if (m) m.style.display="none";
  document.body.classList.remove("with-call");
  // Do not touch viewer visibility here; back button handles that.
}
function updateStartJoinButton(){
  ensureCallUI();
  if (startJoinCallBtn && !startJoinCallBtn._wired) { startJoinCallBtn.addEventListener("click", startOrJoinCall); startJoinCallBtn._wired = true; }
  if (!startJoinCallBtn) return;
  if (currentCallRoom) startJoinCallBtn.style.display = "none";
  else {
    startJoinCallBtn.style.display = (typeof chatScreen !== "undefined" && chatScreen && chatScreen.style.display !== "none") ? "inline-block" : "none";
    startJoinCallBtn.textContent = "Start Call";
  }
}

/* ------------------------------- enter/leave --------------------------- */
async function startOrJoinCall(){
  if (!currentRoom || !username) return;
  if (currentCallRoom && currentCallRoom !== currentRoom) await leaveCall();

  await ensureMic(); // get mic early

  const roomCallRef = db.ref(`calls/${currentRoom}`);
  const activeSnap = await roomCallRef.child("active").once("value");
  if (!activeSnap.exists()) await roomCallRef.child("active").set(true);

  await joinCallRoom(currentRoom);
}

async function joinCallRoom(roomCode){
  currentCallRoom = roomCode;
  callRef = db.ref(`calls/${roomCode}`);

  // Start in unmuted/undeafened state
  isMuted = false;
  isDeafened = false;
  updateMuteDeafenButtons();
  updateSelfStatusUI();

  const me = {
    username,
    color: (typeof savedMyUsernameColor !== "undefined" && savedMyUsernameColor) || (userColors && userColors[username]) || DEFAULT_NAME_COLOR,
    sharing: !!currentTracks.screen,
    camera:  !!currentTracks.camera,
    muted: false,
    deafened: false,
    peerId:  MY_ID,
    joinedAt: Date.now()
  };
  await callRef.child(`participants/${sanitizeKey(username)}`).set(me);
  callRef.child(`participants/${sanitizeKey(username)}`).onDisconnect().remove();
  callRef.child("active").onDisconnect().set(true);

  if (callUnsub) callRef.off("value", callUnsub);
  callUnsub = callRef.on("value", (snap) => {
    const v = snap.val() || {};
    callParticipantsCache = v.participants || {};
    const lbl = document.getElementById("callRoomLabel"); if (lbl) lbl.textContent = String(currentCallRoom);
    refreshCallParticipantsUI();
    if (!isViewerOpen()) showCallMenu(); // don't close viewer on updates
    updateStartJoinButton();
    meshUpdate();
    // if the viewer is open for someone, ensure it reflects new flags
    if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
  });

  if (mySignalRef) mySignalRef.off();
  mySignalRef = db.ref(`calls/${currentCallRoom}/signal/${MY_ID}`);
  mySignalRef.on("child_added", async (snap) => {
    const msg = snap.val(); snap.ref.remove();
    if (!msg || msg.from === MY_ID) return;

    const entry = getPeerEntry(msg.from);
    const pc = entry.pc;

    try {
      if (msg.sdp) {
        const desc = { type: msg.sdp.type, sdp: msg.sdp.sdp };

        const readyForOffer = !entry.makingOffer &&
          (pc.signalingState === "stable" ||
           (pc.signalingState === "have-local-offer" && desc.type === "answer"));
        const offerCollision = desc.type === "offer" && !readyForOffer;

        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) return;

        if (offerCollision) await pc.setLocalDescription({ type: "rollback" });

        // Drop unexpected/stale answers to avoid "called in wrong state: stable"
        if (desc.type === "answer" && pc.signalingState !== "have-local-offer") {
          console.warn("Ignoring stale answer; state:", pc.signalingState);
          return;
        }

        await pc.setRemoteDescription(desc);
        flushQueuedCandidates(entry);

        if (desc.type === "offer") {
          applyLocalTracksToPeer(entry);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal(msg.from, { type: "answer", sdp: pc.localDescription });
        }

      } else if (msg.candidate) {
        if (!pc.remoteDescription) entry.pendingCandidates.push(msg.candidate);
        else {
          try { await pc.addIceCandidate(msg.candidate); }
          catch (e) { if (!entry.ignoreOffer) console.error("ICE add failed:", e); }
        }
      }
    } catch (e) {
      console.error("Signaling error:", e);
    }
  });
}

async function leaveCall(){
  clearLocalMedia();
  if (!currentCallRoom || !callRef) { hideCallMenu(); currentCallRoom = null; updateStartJoinButton(); return; }

  try {
    await callRef.child(`participants/${sanitizeKey(username)}`).remove();
    const leftSnap = await callRef.child("participants").once("value");
    if (!leftSnap.exists()) await callRef.child("active").remove();
  } catch(e) { console.error("leaveCall error:", e); }

  if (mySignalRef) { mySignalRef.off(); mySignalRef = null; }
  Object.keys(peers).forEach(closePeer);
  if (callUnsub) { callRef.off("value", callUnsub); callUnsub = null; }
  callRef = null; currentCallRoom = null;

  hideCallMenu(); updateStartJoinButton();
}
window.addEventListener("beforeunload", () => {
  try { clearLocalMedia(); } catch {}
  try { if (currentCallRoom && callRef) callRef.child(`participants/${sanitizeKey(username)}`).remove(); } catch {}
});

/* ---------------------------- signaling utils ------------------------- */
function sendSignal(toId, payload){
  // Ensure SDP / candidates are plain JSON, not live WebRTC objects
  const safe = {
    from: MY_ID,
    type: payload.type || null,
    sdp: payload.sdp
      ? (payload.sdp.toJSON ? payload.sdp.toJSON() : { type: payload.sdp.type, sdp: payload.sdp.sdp })
      : null,
    candidate: payload.candidate
      ? (payload.candidate.toJSON ? payload.candidate.toJSON() : payload.candidate)
      : null
  };
  db.ref(`calls/${currentCallRoom}/signal/${toId}`).push(safe);
}

function getPeerEntry(peerId){
  if (peers[peerId]) return peers[peerId];

  const pc = new RTCPeerConnection(PEER_CONFIG);

  // lock SDP m-line order with 3 transceivers: [audio, camera, screen]
  const tA = pc.addTransceiver("audio", { direction:"sendrecv" });
  const tC = pc.addTransceiver("video", { direction:"recvonly" }); // camera slot
  const tS = pc.addTransceiver("video", { direction:"recvonly" }); // screen slot

  const entry = peers[peerId] = {
    pc, transceivers:[tA,tC,tS],
    polite: MY_ID > peerId,
    makingOffer:false, ignoreOffer:false,
    negotiating:false, needRenegotiate:false,
    pendingCandidates:[], closed:false
  };

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      const cand = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate;
      sendSignal(peerId, { type:"candidate", candidate: cand });
    }
  };
  pc.onicecandidateerror = (e)=>console.warn("ICE candidate error:", e.errorText||e);

  pc.onnegotiationneeded = () => scheduleOffer(entry); // guarded

  pc.ontrack = (ev) => {
    if (!remoteMedia[peerId]) remoteMedia[peerId] = { videos:[], audios:[] };

    // helper to prune dead/muted tracks and refresh UI
    const pruneAndRefresh = () => {
      pruneRemoteTracks(peerId);
      _refreshViewerIfShowing(peerId);
    };

    if (ev.track.kind === "audio") {
      const audio = new Audio();
      audio.autoplay = true; audio.playsInline = true;
      audio.muted = !!isDeafened; // respect deafen at creation
      audio.srcObject = ev.streams?.[0] ? ev.streams[0] : new MediaStream([ev.track]);
      document.body.appendChild(audio);
      tryAutoplay(audio);
      remoteMedia[peerId].audios.push(audio);
      _tryAutoOpenViewerFor(peerId);
    } else if (ev.track.kind === "video") {
      // Keep only one copy of a given track id
      const arr = remoteMedia[peerId].videos;
      if (!arr.find(t => t.id === ev.track.id)) arr.push(ev.track);

      // Track lifecycle to prevent black tiles
      ev.track.addEventListener("ended", pruneAndRefresh);
      ev.track.addEventListener("mute",  () => { ev.track._forceMuted = true;  pruneAndRefresh(); });
      ev.track.addEventListener("unmute",() => { ev.track._forceMuted = false; pruneAndRefresh(); });

      _tryAutoOpenViewerFor(peerId);
      _refreshViewerIfShowing(peerId); // late joiners get instant refresh
    }
  };

  pc.onconnectionstatechange = () => {
    if (["disconnected","failed","closed"].includes(pc.connectionState)) closePeer(peerId);
  };

  // seed with whatever we already have
  applyLocalTracksToPeer(entry);

  return entry;
}

function flushQueuedCandidates(entry){
  if (!entry.pc.remoteDescription) return;
  const q = entry.pendingCandidates.splice(0);
  q.forEach(async c => { try { await entry.pc.addIceCandidate(c); } catch(e){ if(!entry.ignoreOffer) console.error("ICE flush failed:", e); } });
}

function closePeer(peerId){
  const entry = peers[peerId];
  if (!entry) return;
  try { entry.pc.close(); } catch {}
  entry.closed = true;
  delete peers[peerId];
  const rm = remoteMedia[peerId];
  if (rm?.audios) rm.audios.forEach(a => { try { a.srcObject=null; a.remove(); } catch {} });
  delete remoteMedia[peerId];
  if (currentViewerPeerId === peerId) _refreshViewerIfShowing(peerId);
}

/* ------------------- offer scheduling (no overlap) -------------------- */
async function scheduleOffer(entry){
  if (entry.negotiating) { entry.needRenegotiate = true; return; }
  entry.negotiating = true;
  try {
    entry.makingOffer = true;
    const offer = await entry.pc.createOffer();
    await entry.pc.setLocalDescription(offer);
    sendSignal(findPeerId(entry), { type:"offer", sdp: entry.pc.localDescription });
  } catch (e) {
    console.error("negotiationneeded error:", e);
  } finally {
    entry.makingOffer = false;
    entry.negotiating = false;
    if (entry.needRenegotiate) { entry.needRenegotiate = false; scheduleOffer(entry); }
  }
}
function findPeerId(entry){ for (const id in peers) if (peers[id] === entry) return id; return null; }

/* --------------------------- mesh connectivity ------------------------ */
function meshUpdate(){
  const others = Object.values(callParticipantsCache||{}).filter(p => p.peerId && p.peerId !== MY_ID);

  // create new PCs as needed
  others.forEach(p => {
    if (!peers[p.peerId]) {
      const entry = getPeerEntry(p.peerId);
      // initial tie-break: lower id offers first
      if (MY_ID < p.peerId) scheduleOffer(entry);
    }
  });

  // cleanup PCs that no longer exist
  Object.keys(peers).forEach(pid => {
    if (!others.some(p => p.peerId === pid)) closePeer(pid);
  });
}

/* ------------------------- local media helpers ------------------------ */
async function ensureMic(){
  if (currentTracks.audio) return;
  try {
    localMicStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    currentTracks.audio = localMicStream.getAudioTracks()[0] || null;
    // honor current mute/deafen state on initial capture
    applyLocalAudioState();
    updateAllPeerSenders(); // triggers negotiationneeded
  } catch (e) {
    console.error("Mic error:", e);
    alert("Microphone permission is required to talk.");
  }
}
function stopStream(stream){ try { stream.getTracks().forEach(t => t.stop()); } catch {} }
function clearLocalMedia(){
  if (localScreenStream){ stopStream(localScreenStream); localScreenStream=null; currentTracks.screen=null; }
  if (localCameraStream){ stopStream(localCameraStream); localCameraStream=null; currentTracks.camera=null; }
}

function applyLocalTracksToPeer(entry){
  const [tA, tC, tS] = entry.transceivers;

  // AUDIO
  if (currentTracks.audio) {
    tA.direction = "sendrecv";
    tA.sender.replaceTrack(currentTracks.audio);
    if (tA.sender.setStreams) tA.sender.setStreams(localMicStream || new MediaStream([currentTracks.audio]));
  } else {
    tA.sender.replaceTrack(null);
    tA.direction = "recvonly";
    if (tA.sender.setStreams) tA.sender.setStreams(); // clear
  }

  // CAMERA
  if (currentTracks.camera) {
    tC.direction = "sendrecv";
    tC.sender.replaceTrack(currentTracks.camera);
    if (tC.sender.setStreams) tC.sender.setStreams(localCameraStream || new MediaStream([currentTracks.camera]));
  } else {
    tC.sender.replaceTrack(null);
    tC.direction = "recvonly";
    if (tC.sender.setStreams) tC.sender.setStreams(); // clear
  }

  // SCREEN
  if (currentTracks.screen) {
    tS.direction = "sendrecv";
    tS.sender.replaceTrack(currentTracks.screen);
    if (tS.sender.setStreams) tS.sender.setStreams(localScreenStream || new MediaStream([currentTracks.screen]));
  } else {
    tS.sender.replaceTrack(null);
    tS.direction = "recvonly";
    if (tS.sender.setStreams) tS.sender.setStreams(); // clear
  }
}
function updateAllPeerSenders(){ Object.values(peers).forEach(applyLocalTracksToPeer); }

/* ---------------------- Mute / Deafen logic --------------------------- */
function applyLocalAudioState(){
  // If we have a mic track, just toggle .enabled to keep m-line stable
  const shouldEnable = !(isMuted || isDeafened);
  if (currentTracks.audio) {
    try { currentTracks.audio.enabled = shouldEnable; } catch {}
  }
}
function setRemoteAudiosMuted(m){
  Object.values(remoteMedia).forEach(rm => {
    (rm?.audios || []).forEach(a => { try { a.muted = !!m; } catch {} });
  });
}
function updateMuteDeafenButtons(){
  const muteBtn   = document.getElementById("muteBtn");
  const deafenBtn = document.getElementById("deafenBtn");
  if (muteBtn)   muteBtn.textContent   = isMuted ? "Unmute"   : "Mute";
  if (deafenBtn) deafenBtn.textContent = isDeafened ? "Undeafen" : "Deafen";
  if (muteBtn)   muteBtn.disabled   = false;
  if (deafenBtn) deafenBtn.disabled = false;
}
function updateSelfStatusUI(){
  const el = document.getElementById("selfStatusText");
  if (!el) return;
  if (isDeafened) el.textContent = "Deafened";
  else if (isMuted) el.textContent = "Muted";
  else el.textContent = "Unmuted • Undeafened";
}
async function setMuted(next){
  next = !!next;
  if (next && isDeafened) { // enforce exclusivity
    isDeafened = false;
    setRemoteAudiosMuted(false);
  }
  isMuted = next;
  applyLocalAudioState();
  updateMuteDeafenButtons();
  updateSelfStatusUI();
  try {
    if (callRef && currentCallRoom && username) {
      await callRef.child(`participants/${sanitizeKey(username)}`).update({ muted: isMuted, deafened: false });
    }
  } catch(e){ console.warn("mute status update failed", e); }
}
async function setDeafened(next){
  next = !!next;
  if (next && isMuted) isMuted = false; // exclusivity
  isDeafened = next;
  // deafen implies mic off + remote audios muted
  applyLocalAudioState();
  setRemoteAudiosMuted(isDeafened);
  updateMuteDeafenButtons();
  updateSelfStatusUI();
  try {
    if (callRef && currentCallRoom && username) {
      await callRef.child(`participants/${sanitizeKey(username)}`).update({ muted: false, deafened: isDeafened });
    }
  } catch(e){ console.warn("deafen status update failed", e); }
}
function onToggleMuteClicked(){ if (!currentCallRoom) return; setMuted(!isMuted); }
function onToggleDeafenClicked(){ if (!currentCallRoom) return; setDeafened(!isDeafened); }

/* ------------------------------ buttons ------------------------------- */
async function toggleShareScreen(){
  if (!currentCallRoom || !callRef) return;
  const btn = document.getElementById("shareScreenBtn"); if (btn) btn.disabled = true;

  try {
    if (!currentTracks.screen) {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("getDisplayMedia not supported on this origin.");
      localScreenStream = await navigator.mediaDevices.getDisplayMedia({ video:{ cursor:"always" }, audio:false });
      currentTracks.screen = localScreenStream.getVideoTracks()[0] || null;

      const vt = currentTracks.screen;
      if (vt) vt.addEventListener("ended", async () => {
        currentTracks.screen = null; stopStream(localScreenStream); localScreenStream=null;
        const b=document.getElementById("shareScreenBtn"); if (b) b.textContent="Share Screen";
        await callRef.child(`participants/${sanitizeKey(username)}/sharing`).set(false);
        updateAllPeerSenders();
        if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
      });

      if (btn) btn.textContent = "Stop Share Screen";
      await callRef.child(`participants/${sanitizeKey(username)}/sharing`).set(true);
      updateAllPeerSenders();
      if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
    } else {
      currentTracks.screen = null; stopStream(localScreenStream); localScreenStream=null;
      if (btn) btn.textContent = "Share Screen";
      await callRef.child(`participants/${sanitizeKey(username)}/sharing`).set(false);
      updateAllPeerSenders();
      if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
    }
  } catch (err) {
    console.error("share error:", err);
    alert("Couldn't start screen share.");
    currentTracks.screen = null; stopStream(localScreenStream); localScreenStream=null;
    await callRef.child(`participants/${sanitizeKey(username)}/sharing`).set(false);
  } finally { if (btn) btn.disabled=false; }
}

async function toggleCamera(){
  if (!currentCallRoom || !callRef) return;
  const btn = document.getElementById("enableCameraBtn"); if (btn) btn.disabled = true;

  try {
    if (!currentTracks.camera) {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("getUserMedia not supported on this origin.");
      localCameraStream = await navigator.mediaDevices.getUserMedia({ video:true, audio:false });
      currentTracks.camera = localCameraStream.getVideoTracks()[0] || null;

      const vt = currentTracks.camera;
      if (vt) vt.addEventListener("ended", async () => {
        currentTracks.camera = null; stopStream(localCameraStream); localCameraStream=null;
        const b=document.getElementById("enableCameraBtn"); if (b) b.textContent="Enable Camera";
        await callRef.child(`participants/${sanitizeKey(username)}/camera`).set(false);
        updateAllPeerSenders();
        if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
      });

      if (btn) btn.textContent = "Disable Camera";
      await callRef.child(`participants/${sanitizeKey(username)}/camera`).set(true);
      updateAllPeerSenders();
      if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
    } else {
      currentTracks.camera = null; stopStream(localCameraStream); localCameraStream=null;
      if (btn) btn.textContent = "Enable Camera";
      await callRef.child(`participants/${sanitizeKey(username)}/camera`).set(false);
      updateAllPeerSenders();
      if (currentViewerPeerId) _refreshViewerIfShowing(currentViewerPeerId);
    }
  } catch (err) {
    console.error("camera error:", err);
    alert("Couldn't access camera.");
    currentTracks.camera = null; stopStream(localCameraStream); localCameraStream=null;
    await callRef.child(`participants/${sanitizeKey(username)}/camera`).set(false);
  } finally { if (btn) btn.disabled=false; }
}

/* ---------------------- participants UI & viewer ---------------------- */
function refreshCallParticipantsUI(){
  const listEl = document.getElementById("callParticipants"); if (!listEl) return;
  const entries = Object.values(callParticipantsCache||{}).sort((a,b)=>(a.joinedAt||0)-(b.joinedAt||0));
  listEl.innerHTML = "";
  entries.forEach(p=>{
    // Always clickable (even before screen/cam is live)
    const line = document.createElement("div"); line.style.cssText="display:flex;align-items:center;gap:8px;margin:4px 0;";
    const name = document.createElement("span");
    name.textContent = p.username;
    name.style.fontWeight = "700";
    name.style.cursor = "pointer";
    name.style.textDecoration = "underline";
    name.style.color = (userColors && userColors[p.username]) || p.color || DEFAULT_NAME_COLOR;
    name.className = "clickable-user";
    name.addEventListener("click", ()=>openViewerForUser(p));

    const badges = document.createElement("span");
    badges.style.cssText="font-size:12px;opacity:.9;";
    const share = p.sharing ? "📺" : "";
    const cam   = p.camera  ? " 📷" : "";
    const mut   = p.muted ? " 🔇" : "";
    const deaf  = p.deafened ? " 🔕" : "";
    badges.textContent = `${share}${cam}${mut}${deaf}`.trim();

    line.appendChild(name);
    if (badges.textContent) line.appendChild(badges);
    listEl.appendChild(line);
  });
}

// Prefer a live, unmuted screen track; otherwise a live camera track
function pickPreferredRemoteTracks(p){
  const vids = ((remoteMedia[p.peerId] && remoteMedia[p.peerId].videos) || [])
    .filter(t => t && t.readyState === "live" && !t._forceMuted);

  const isScreen = (t) => {
    try {
      const s = t.getSettings?.();
      if (s && typeof s.displaySurface !== "undefined") return true;
    } catch {}
    const label = (t.label||"").toLowerCase();
    return label.includes("screen") || label.includes("display") || label.includes("share");
  };

  const screen = vids.find(isScreen) || null;
  const camera = vids.find(t => !isScreen(t)) || null;

  if (screen && camera) return [screen, camera];
  if (screen) return [screen, null];
  if (camera) return [camera, null];
  return [null, null];
}

function openViewerForUser(p){
  const viewer=document.getElementById("callViewer");
  const menu=document.getElementById("callMenu");
  const title=document.getElementById("callViewerTitle");
  const content=document.getElementById("callViewerContent");
  if (!viewer || !menu) return;

  currentViewerPeerId = p.peerId || null;

  title.textContent = `${p.username} — ${currentCallRoom}`;
  content.innerHTML = "";
  const stage=document.createElement("div"); stage.className="call-stage"; content.appendChild(stage);
  const main=document.createElement("div"); main.className="call-main"; stage.appendChild(main);

  const mk = (track) => {
    const v=document.createElement("video");
    v.autoplay=true; v.muted=true; v.playsInline=true;
    v.srcObject=new MediaStream([track]);
    v.addEventListener("loadedmetadata", ()=> { try { v.play(); } catch {} });
    return v;
  };
  const ph = (t) => { const d=document.createElement("div"); d.className="tile-placeholder"; d.textContent=t; return d; };

  const isMe = p.username === username;
  let first=null, second=null;

  if (isMe) {
    // Prefer screen as primary if sharing
    first  = currentTracks.screen || currentTracks.camera || null;
    second = currentTracks.screen && currentTracks.camera ? currentTracks.camera : null;
  } else if (p.peerId) {
    const [a,b] = pickPreferredRemoteTracks(p);
    first = a; second = b;
  }

  if (first) main.appendChild(mk(first));
  else if (p.sharing) main.appendChild(ph("📺 Screen Share"));
  else if (p.camera)  main.appendChild(ph("📷 Camera"));
  else                main.appendChild(ph("Nothing being shared (yet)"));

  if (second) { const pip=document.createElement("div"); pip.className="call-pip"; pip.appendChild(mk(second)); stage.appendChild(pip); }

  viewer.style.display="block";
  menu.style.display="none";
}

/* ----- cleanup/prune to avoid black tiles ----------------------------- */
function pruneRemoteTracks(peerId){
  const rm = remoteMedia[peerId];
  if (!rm) return;
  rm.videos = (rm.videos || []).filter(t => t && t.readyState === "live" && !t._forceMuted);
}

/* ----- viewer live refresh when tracks arrive (late join fix) -------- */
function _refreshViewerIfShowing(peerId){
  const viewer=document.getElementById("callViewer");
  if (!viewer || viewer.style.display!=="block") return;
  if (!peerId || peerId !== currentViewerPeerId) return;
  // Re-open with latest track list (keeps current user selection)
  const p = Object.values(callParticipantsCache || {}).find(x => x.peerId === peerId);
  if (p) openViewerForUser(p);
}

/* --------------------- viewer auto-open on ontrack -------------------- */
/* Disabled auto-open: never force a viewer to open */
function _tryAutoOpenViewerFor(peerId){
  return; // no-op by design
}
/* ===================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  ensureCallUI();
  wireStartJoinIfPresent();

  applyTheme(savedTheme);
  initThemeControls();
  updateStartJoinButton();
});

// Key handlers
if (messageInput && !messageInput.hasAttribute("onkeydown")) {
  messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });
}
if (sendButton) sendButton.addEventListener("click", sendMessage);