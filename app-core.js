const SB_URL = "https://kplofnggynamqrhufugp.supabase.co";
const SB_KEY = "sb_publishable_G4YJxlvjcSC9K8ha89iA_w_36i5sQ_7";
const SB_API = SB_URL + "/rest/v1/srtik_state";
const SB_HDR = {
  "apikey": SB_KEY,
  "Authorization": "Bearer " + SB_KEY,
  "Content-Type": "application/json"
};

const DEFAULT_CFG = {
  contactPrice: 500,
  searchNextPrice: 50,
  escrowDeposit: 500,
  escrowRefund: 250,
  partyMale: 5000,
  partyFemale: 3000,
  selfiePrice: 150,
  gpsBonus: 50,
  refUserBonus: 30,
  refPartnerBonus: 50,
  minWithdraw: 500,
  reportReward: 10,
  swearPenalty: 100
};

let DB = {
  cfg: Object.assign({}, DEFAULT_CFG),
  users: [],
  chats: {},
  unlocked: [],
  party: { male: [], female: [] },
  escrows: [],
  reports: [],
  ads: ["", "", "", "", ""]
};

let ME = JSON.parse(localStorage.getItem("srtik_me") || "null");
let SCREEN = "feed";
let ACTIVE_CHAT = null;
let SEARCH_IDX = 0;

function toast(m) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = m;
  el.classList.remove("hide");
  setTimeout(() => el.classList.add("hide"), 3200);
}

const uid = () => Math.random().toString(36).slice(2, 9).toUpperCase();
const nowTs = () => Date.now();
const fmtTime = (ts) => new Date(ts).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

function setStatus(txt, ok) {
  const el = document.getElementById("cloudStatus");
  if (el) el.innerHTML = (ok ? "✅ " : "⚠️ ") + txt;
}

function getStats() {
  const now = nowTs();
  const live = DB.users.filter(u => !u.isBot);
  const online = live.filter(u => u.lastSeen && (now - u.lastSeen) < 300000);
  const bots = DB.users.filter(u => u.isBot);
  return { liveCount: live.length, onlineCount: online.length, botCount: bots.length };
}

function getDisplayOnline() {
  const st = getStats();
  const simulated = st.botCount > 0 ? Math.max(12, Math.floor(st.botCount * 0.14)) : 0;
  return st.onlineCount + simulated;
}

function updateTopStatus() {
  const st = getStats();
  if (ME && ME.id === "ADMIN") {
    setStatus("Онлайн: " + st.onlineCount + " | Людей: " + st.liveCount + " | Ботов: " + st.botCount, true);
  } else {
    setStatus("В онлайне: " + getDisplayOnline() + " чел.", true);
  }
}

let LAST_COUNTS = JSON.parse(localStorage.getItem("srtik_notify_cnt") || "null");

function isNotifyEnabled() {
  const key = ME ? ("srtik_notify_" + ME.id) : "srtik_notify_guest";
  const val = localStorage.getItem(key);
  if (val === null) return ME && ME.id !== "ADMIN";
  return val === "1";
}

function toggleNotify() {
  if (!ME) return;
  const key = "srtik_notify_" + ME.id;
  const next = !isNotifyEnabled();
  if (next && "Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
  }
  localStorage.setItem(key, next ? "1" : "0");
  toast(next ? "🔔 Уведомления ВКЛЮЧЕНЫ" : "🔕 Уведомления ОТКЛЮЧЕНЫ");
  if (typeof render === "function") render();
}

function sendAppAlert(title, body) {
  if (!isNotifyEnabled()) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch (e) {}
  toast("🔔 " + title + ": " + body);
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body: body, icon: "icon-512.png" });
  }
}

function getIncomingMsgCount(userId) {
  let total = 0;
  Object.keys(DB.chats || {}).forEach(k => {
    if (k.includes(userId)) {
      const msgs = DB.chats[k] || [];
      total += msgs.filter(m => m.from !== userId).length;
    }
  });
  return total;
}

function getUnreadCount(userId) {
  const seen = Number(localStorage.getItem("srtik_seen_msgs_" + userId) || 0);
  return Math.max(0, getIncomingMsgCount(userId) - seen);
}

function markMessagesRead(userId) {
  localStorage.setItem("srtik_seen_msgs_" + userId, String(getIncomingMsgCount(userId)));
}

function checkAllEvents() {
  if (!ME) return;
  if (ME.id === "ADMIN") {
    const liveCnt = DB.users.filter(u => !u.isBot).length;
    const repCnt = DB.reports.filter(r => r.status === "admin_approved" || r.status === "new").length;
    const partyCnt = DB.party.male.length + DB.party.female.length;

    if (LAST_COUNTS && LAST_COUNTS.uid === "ADMIN") {
      if (liveCnt > LAST_COUNTS.liveCnt) {
        const lastU = DB.users.find(u => !u.isBot);
        sendAppAlert("SRTIK: Новая регистрация", lastU ? (lastU.name + ", " + lastU.city) : "Новый пользователь");
      }
      if (repCnt > LAST_COUNTS.repCnt) {
        sendAppAlert("SRTIK: Новая жалоба", "Поступила жалоба на рассмотрение");
      }
      if (partyCnt > LAST_COUNTS.partyCnt) {
        sendAppAlert("SRTIK: Вечеринка 8×8", "Забронировано новое место (" + partyCnt + "/16)");
      }
    }
    LAST_COUNTS = { uid: "ADMIN", liveCnt, repCnt, partyCnt };
    localStorage.setItem("srtik_notify_cnt", JSON.stringify(LAST_COUNTS));
    return;
  }

  const inMsgs = getIncomingMsgCount(ME.id);
  const unlocks = (DB.unlocked || []).filter(k => k.endsWith("_" + ME.id)).length;
  const freshMe = DB.users.find(u => u.id === ME.id);
  const bal = freshMe ? Number(freshMe.balance || 0) : Number(ME.balance || 0);
  const admReps = ME.role === "admin" ? DB.reports.filter(r => r.status === "new").length : 0;

  if (LAST_COUNTS && LAST_COUNTS.uid === ME.id) {
    if (inMsgs > LAST_COUNTS.inMsgs) {
      sendAppAlert("SRTIK: Новое сообщение", "Вам написали в чат!");
    }
    if (unlocks > LAST_COUNTS.unlocks) {
      sendAppAlert("SRTIK: Интерес к анкете", "Кто-то открыл ваш номер телефона!");
    }
    if (bal > LAST_COUNTS.bal) {
      sendAppAlert("SRTIK: Пополнение баланса", "Начислено +" + (bal - LAST_COUNTS.bal) + " Раблов");
    }
    if (ME.role === "admin" && admReps > LAST_COUNTS.admReps) {
      sendAppAlert("SRTIK Админ: Жалоба", "Поступила новая жалоба на проверку");
    }
  }
  LAST_COUNTS = { uid: ME.id, inMsgs, unlocks, bal, admReps };
  localStorage.setItem("srtik_notify_cnt", JSON.stringify(LAST_COUNTS));
}

async function pullDB() {
  try {
    const r = await fetch(SB_API + "?id=eq.main&select=data", {
      method: "GET",
      headers: SB_HDR,
      cache: "no-store"
    });
    if (!r.ok) {
      setStatus("Ошибка облака (" + r.status + ")", false);
      return false;
    }
    const rows = await r.json();
    if (rows && rows[0] && rows[0].data) {
      const d = rows[0].data;
      DB.cfg = Object.assign({}, DEFAULT_CFG, d.cfg || {});
      DB.users = Array.isArray(d.users) ? d.users : [];
      DB.chats = d.chats || {};
      DB.unlocked = Array.isArray(d.unlocked) ? d.unlocked : [];
      DB.party = d.party || { male: [], female: [] };
      if (!Array.isArray(DB.party.male)) DB.party.male = [];
      if (!Array.isArray(DB.party.female)) DB.party.female = [];
      DB.escrows = Array.isArray(d.escrows) ? d.escrows : [];
      DB.reports = Array.isArray(d.reports) ? d.reports : [];
      DB.ads = Array.isArray(d.ads) && d.ads.length === 5 ? d.ads : ["", "", "", "", ""];
      localStorage.setItem("srtik_cache", JSON.stringify(DB));
    }
    updateTopStatus();
    checkAllEvents();
    return true;
  } catch (e) {
    const c = localStorage.getItem("srtik_cache");
    if (c) DB = JSON.parse(c);
    setStatus("Автономный режим (кэш)", false);
    return false;
  }
}

async function pushDB() {
  localStorage.setItem("srtik_cache", JSON.stringify(DB));
  try {
    const res = await fetch(SB_API, {
      method: "POST",
      headers: Object.assign({}, SB_HDR, { "Prefer": "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({ id: "main", data: DB, updated_at: new Date().toISOString() })
    });
    if (!res.ok) {
      toast("Ошибка записи в Supabase: " + res.status);
      return false;
    }
    updateTopStatus();
    return true;
  } catch (e) {
    toast("Нет связи с сервером");
    return false;
  }
}

async function syncAll(manual) {
  await pullDB();
  if (ME && ME.id !== "ADMIN") {
    const fresh = DB.users.find(u => u.id === ME.id);
    if (!fresh) {
      ME = null;
      localStorage.removeItem("srtik_me");
    } else if (fresh.blocked) {
      alert("Ваш аккаунт заблокирован: " + (fresh.blockReason || "Нарушение правил"));
      ME = null;
      localStorage.removeItem("srtik_me");
    } else {
      fresh.lastSeen = nowTs();
      ME = fresh;
      localStorage.setItem("srtik_me", JSON.stringify(ME));
      await pushDB();
    }
  }
  updateTopStatus();
  if (manual) toast("Данные обновлены");
  if (typeof render === "function") render();
}

setInterval(() => {
  if (ME && isNotifyEnabled()) {
    pullDB().then(() => {
      if (ME && ME.id !== "ADMIN") {
        const fresh = DB.users.find(u => u.id === ME.id);
        if (fresh) { ME = fresh; localStorage.setItem("srtik_me", JSON.stringify(ME)); }
      }
      if (typeof render === "function") render();
    });
  }
}, 20000);

async function uploadPhoto(file, prefix) {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = prefix + "_" + Date.now() + "_" + uid() + "." + ext;
  const r = await fetch(SB_URL + "/storage/v1/object/srtik-photos/" + path, {
    method: "POST",
    headers: {
      "apikey": SB_KEY,
      "Authorization": "Bearer " + SB_KEY,
      "Content-Type": file.type || "image/jpeg"
    },
    body: file
  });
  if (!r.ok) {
    return await new Promise(res => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.readAsDataURL(file);
    });
  }
  return SB_URL + "/storage/v1/object/public/srtik-photos/" + path;
}

function buildBotSVG(isMale, seed, city) {
  const mPalette = [
    ["#1e3a8a", "#0f172a", "#38bdf8", "#1e293b"],
    ["#064e3b", "#022c22", "#34d399", "#0f172a"],
    ["#312e81", "#1e1b4b", "#818cf8", "#111827"],
    ["#374151", "#111827", "#f59e0b", "#1f2937"],
    ["#1e293b", "#090d16", "#60a5fa", "#0f172a"]
  ];
  const fPalette = [
    ["#831843", "#3b0764", "#f472b6", "#f59e0b"],
    ["#701a75", "#2e1065", "#e879f9", "#fb7185"],
    ["#881337", "#4c0519", "#fda4af", "#fbbf24"],
    ["#4c1d95", "#1e1b4b", "#c084fc", "#f43f5e"],
    ["#9d174d", "#1f1235", "#f9a8d4", "#eab308"]
  ];
  const pal = isMale ? mPalette[seed % mPalette.length] : fPalette[seed % fPalette.length];
  const skin = ["#f8d5c2", "#f1c27d", "#ffdbac", "#e0ac69"][seed % 4];
  const hair = isMale ? ["#1c1917", "#44403c", "#78350f", "#09090b"][seed % 4] : ["#27272a", "#713f12", "#9a3412", "#eab308", "#09090b"][seed % 5];

  const faceSvg = isMale
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 360">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal[0]}"/><stop offset="100%" stop-color="${pal[1]}"/></linearGradient></defs>
        <rect width="300" height="360" fill="url(#g)"/>
        <circle cx="${60 + (seed%180)}" cy="${50 + (seed%80)}" r="75" fill="${pal[2]}" opacity="0.16"/>
        <path d="M55 360 C55 255 245 255 245 360 Z" fill="${pal[3]}"/>
        <rect x="132" y="185" width="36" height="45" rx="12" fill="${skin}"/>
        <ellipse cx="150" cy="142" rx="46" ry="56" fill="${skin}"/>
        <path d="M104 132 C104 82 196 82 196 132 C196 105 175 96 150 96 C125 96 104 105 104 132 Z" fill="${hair}"/>
        <circle cx="134" cy="138" r="4" fill="#111"/><circle cx="166" cy="138" r="4" fill="#111"/>
        <path d="M136 168 Q150 178 164 168" stroke="#991b1b" stroke-width="3" fill="none" stroke-linecap="round"/>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 360">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal[0]}"/><stop offset="100%" stop-color="${pal[1]}"/></linearGradient></defs>
        <rect width="300" height="360" fill="url(#g)"/>
        <circle cx="${70 + (seed%160)}" cy="${60 + (seed%90)}" r="85" fill="${pal[2]}" opacity="0.2"/>
        <path d="M92 135 C85 75 215 75 208 135 L218 245 L82 245 Z" fill="${hair}"/>
        <path d="M68 360 C68 258 232 258 232 360 Z" fill="${pal[2]}"/>
        <rect x="135" y="182" width="30" height="42" rx="12" fill="${skin}"/>
        <ellipse cx="150" cy="140" rx="42" ry="52" fill="${skin}"/>
        <path d="M108 132 C112 92 188 92 192 132 C178 108 122 108 108 132 Z" fill="${hair}"/>
        <circle cx="135" cy="137" r="4" fill="#111"/><circle cx="165" cy="137" r="4" fill="#111"/>
        <path d="M138 165 Q150 176 162 165" stroke="#e11d48" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      </svg>`;

  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 360">
      <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${pal[1]}"/><stop offset="100%" stop-color="${pal[0]}"/></linearGradient></defs>
      <rect width="300" height="360" fill="url(#bg)"/>
      <circle cx="150" cy="68" r="24" fill="${skin}"/>
      ${isMale
        ? `<rect x="122" y="96" width="56" height="92" rx="14" fill="${pal[3]}"/><rect x="126" y="188" width="21" height="115" rx="8" fill="#1e293b"/><rect x="153" y="188" width="21" height="115" rx="8" fill="#1e293b"/>`
        : `<path d="M128 96 L172 96 L186 210 L114 210 Z" fill="${pal[2]}"/><rect x="133" y="210" width="14" height="95" rx="6" fill="${skin}"/><rect x="153" y="210" width="14" height="95" rx="6" fill="${skin}"/>`}
      <rect x="40" y="314" width="220" height="28" rx="14" fill="#00000066"/>
      <text x="150" y="333" fill="#fbbf24" font-size="14" font-weight="bold" font-family="sans-serif" text-anchor="middle">📍 ${city}</text>
    </svg>`;

  return {
    face: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(faceSvg),
    full: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(fullSvg)
  };
}

async function generateBots() {
  if (!confirm("Создать 1 000 ботов вперемешку (330 парней и 670 девушек) со статусом «Под сомнением»?")) return;
  toast("Генерация 1 000 разнообразных анкет...");
  await pullDB();
  DB.users = DB.users.filter(u => !u.isBot);

  const mNames = ["Артём","Дмитрий","Максим","Александр","Иван","Кирилл","Егор","Никита","Илья","Алексей","Руслан","Тимур","Марат","Айдар","Рамиль","Денис","Роман","Владислав","Артур","Дамир","Ильдар","Рустем","Эмиль","Алмаз","Булат","Камиль","Ренат","Салават","Азат","Рафаэль"];
  const fNames = ["Анна","Мария","Екатерина","Алина","Дарья","Ксения","Виктория","Полина","Елизавета","Анастасия","Диана","Камилла","Аделина","Регина","Лейсан","Алсу","Гульназ","Эльвира","Валерия","София","Айгуль","Алия","Вероника","Милана","Кристина","Юлия","Ольга","Наталья","Ирина","Светлана","Зарина","Диляра","Лилия","Мадина","Сабина"];
  const cities = ["Казань","Москва","Набережные Челны","Альметьевск","Нижнекамск","Уфа","Самара","Екатеринбург","Санкт-Петербург","Чебоксары","Ижевск","Оренбург","Саратов","Пермь","Тюмень"];
  const goals = ["Создать семью","Свидания и встречи","SRTIK ищет тебе"];
  const bodies = ["Стройное","Спортивное","Среднее"];

  const mAbouts = [
    "Работаю, развиваюсь, ценю искренность и лёгкость в общении. Ищу девушку для серьёзных отношений.",
    "Люблю ночные поездки по городу, хороший кофе и спортзал. Пиши, если не любишь скучать.",
    "Свой небольшой бизнес, много времени провожу за рулём. Буду рад познакомиться для тёплых встреч.",
    "Спокойный, надёжный, без вредных привычек. Хочу встретить ту самую для создания семьи.",
    "Обожаю природу, баню, шашлыки и путешествия на авто. Ищу адекватную и позитивную спутницу.",
    "В свободное время играю в футбол и смотрю кино. Открыт к новым знакомствам и свиданиям.",
    "Не люблю долгие переписки, предпочитаю живую встречу за ужином или прогулку в парке.",
    "Ценю верность, чувство юмора и домашний уют. Готов к серьёзному шагу.",
    "Люблю горы, море и активный отдых. Давай знакомиться, если наши цели совпадают!",
    "Ищу девушку без лишних заморочек для приятного общения и романтических вечеров."
  ];

  const fAbouts = [
    "Люблю уютные кофейни, долгие прогулки и искренних людей. Ищу надёжного мужчину для семьи.",
    "Обожаю путешествия, танцы и вкусную еду. Пиши, если настроен на живое общение!",
    "Ценю заботу, чувство юмора и мужские поступки. Пустые приветы не интересны.",
    "Мечтаю о крепкой семье, путешествиях и тёплых вечерах вдвоём. Буду рада знакомству.",
    "Работаю в бьюти-сфере, люблю спорт и красивые закаты. Ищу интересного собеседника для встреч.",
    "Скромная, домашняя, люблю готовить и создавать уют. Хочу встретить своего человека.",
    "Обожаю спонтанные поездки и хорошие фильмы. Давай выпьем кофе и пообщаемся вживую?",
    "Ищу серьёзного и целеустремлённого мужчину, с которым спокойно и надёжно.",
    "Люблю цветы без повода, живую музыку и вечерний город. Открыта к новым знакомствам.",
    "Не трачу время на пустую болтовню — если понравимся друг другу, с радостью встречусь."
  ];

  const pool = [];
  for (let m = 0; m < 330; m++) pool.push(true);
  for (let f = 0; f < 670; f++) pool.push(false);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }

  for (let i = 0; i < pool.length; i++) {
    const isMale = pool[i];
    const r1 = Math.floor(Math.random() * 10000);
    const r2 = Math.floor(Math.random() * 10000);
    const name = isMale ? mNames[(i + r1) % mNames.length] : fNames[(i + r1) % fNames.length];
    const age = isMale ? (22 + ((i + r2) % 24)) : (19 + ((i + r2) % 21));
    const city = cities[(i * 7 + r1) % cities.length];
    const about = isMale ? mAbouts[(i + r2) % mAbouts.length] : fAbouts[(i + r2) % fAbouts.length];
    const imgs = buildBotSVG(isMale, i + r1, city);

    DB.users.push({
      id: "BOT_" + uid() + "_" + i,
      isBot: true,
      verified: false,
      doubtful: true,
      name: name,
      gender: isMale ? "М" : "Ж",
      age: age,
      city: city,
      phone: "+7900" + String(1000000 + i),
      height: isMale ? (172 + ((i + r1) % 19)) : (156 + ((i + r1) % 19)),
      body: bodies[(i + r2) % bodies.length],
      goal: goals[(i + r1) % goals.length],
      about: about,
      photoFace: imgs.face,
      photoFull: imgs.full,
      gps: "55." + (7000 + (r1 % 999)) + ", 49." + (1000 + (r2 % 999)),
      balance: 0,
      role: "user",
      blocked: false,
      lastSeen: nowTs() - ((i + r1) * 9000)
    });
  }
  const ok = await pushDB();
  if (ok) toast("✅ 1 000 ботов перемешаны (330 М / 670 Ж)!");
  render();
}

async function clearAllBots() {
  if (!confirm("Удалить всех ботов из базы?")) return;
  await pullDB();
  DB.users = DB.users.filter(u => !u.isBot);
  await pushDB();
  toast("Все боты удалены");
  render();
}// --- ИНТЕГРАЦИЯ С TELEGRAM MINI APP, УВЕДОМЛЕНИЯ И ОПЛАТА STARS ---
const SUPABASE_NOTIFY_URL = SB_URL + "/functions/v1/send-tg-notify";
const SUPABASE_INVOICE_URL = SB_URL + "/functions/v1/create-stars-invoice";

function getTgUser() {
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe) {
    return window.Telegram.WebApp.initDataUnsafe.user || null;
  }
  return null;
}

async function sendTelegramNotify(targetUser, text) {
  if (!targetUser || !targetUser.tgId || targetUser.isBot || !SUPABASE_NOTIFY_URL) return;
  try {
    const appLink = ["https:/", "t.me", "srtik_meet_bot", "app"].join("/");
    await fetch(SUPABASE_NOTIFY_URL, {
      method: "POST",
      headers: SB_HDR,
      body: JSON.stringify({
        chatId: targetUser.tgId,
        text: text + "\n\n👉 Открыть SRTIK: " + appLink
      })
    });
  } catch (e) {}
}

async function buyRablWithStars(rablAmount, starsAmount) {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (!tg || !tg.openInvoice) {
    return toast("⚠️ Оплата Telegram Stars доступна при открытии SRTIK через бота @srtik_meet_bot");
  }
  toast("Создаём счёт на " + starsAmount + " ⭐...");
  try {
    const res = await fetch(SUPABASE_INVOICE_URL, {
      method: "POST",
      headers: SB_HDR,
      body: JSON.stringify({
        action: "create_invoice",
        rablAmount: rablAmount,
        starsAmount: starsAmount,
        userId: ME.id
      })
    });
    const data = await res.json();
    if (!data.ok || !data.result) {
      return toast("Ошибка создания счёта: " + (data.description || "попробуйте позже"));
    }
    tg.openInvoice(data.result, async (status) => {
      if (status === "paid") {
        await pullDB();
        const u = DB.users.find(x => x.id === ME.id);
        if (u) {
          u.balance = Number(u.balance || 0) + Number(rablAmount);
          ME = u;
          localStorage.setItem("srtik_me", JSON.stringify(ME));
          await pushDB();
          toast("✅ Оплачено! Начислено +" + rablAmount + " Раблов");
          if (typeof render === "function") render();
        }
      } else if (status === "cancelled") {
        toast("Оплата отменена");
      } else if (status === "failed") {
        toast("Ошибка при оплате Звёздами");
      }
    });
  } catch (e) {
    toast("Ошибка соединения с сервером оплаты");
  }
}
// --- ПРЯМОЕ ПОПОЛНЕНИЕ ПО РЕКВИЗИТАМ (ЧЕРЕЗ АДМИНКУ) ---
async function submitDirectTopup() {
  const amtEl = document.getElementById("topup_amt");
  const noteEl = document.getElementById("topup_note");
  const amount = Number(amtEl ? amtEl.value : 0);
  const note = (noteEl ? noteEl.value : "").trim();

  if (!amount || amount < 100) return toast("Минимальная сумма пополнения — 100 Раблов");
  if (!note) return toast("Укажите, откуда перевели (имя, последние 4 цифры карты или хеш)");

  await pullDB();
  if (!Array.isArray(DB.topups)) DB.topups = [];
  DB.topups.unshift({
    id: "top_" + Date.now(),
    userId: ME.id,
    userName: ME.name,
    amount: amount,
    note: note,
    status: "pending",
    date: new Date().toLocaleString("ru-RU")
  });
  await pushDB();
  toast("✅ Заявка отправлена! После проверки Раблы зачислятся на ваш баланс");
  if (typeof render === "function") render();
}

async function approveTopup(topupId, approve) {
  await pullDB();
  if (!Array.isArray(DB.topups)) return;
  const t = DB.topups.find(x => x.id === topupId);
  if (!t || t.status !== "pending") return;

  if (approve) {
    t.status = "approved";
    const u = DB.users.find(x => x.id === t.userId);
    if (u) {
      u.balance = Number(u.balance || 0) + Number(t.amount);
      sendTelegramNotify(u, `✅ Ваше пополнение на +${t.amount} Раблов подтверждено!`);
    }
    toast("Начислено +" + t.amount + " Раблов");
  } else {
    t.status = "rejected";
    toast("Заявка отклонена");
  }
  await pushDB();
  if (typeof render === "function") render();
}

async function savePayRequisites() {
  const val = (document.getElementById("adm_pay_req")?.value || "").trim();
  await pullDB();
  DB.cfg.payRequisites = val;
  await pushDB();
  toast("✅ Реквизиты для пополнения сохранены");
}
