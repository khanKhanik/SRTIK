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
    const live = DB.users.filter(u => !u.isBot);
    const bots = DB.users.filter(u => u.isBot);
    setStatus("Онлайн • Людей: " + live.length + " | Ботов: " + bots.length, true);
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
  if (manual) toast("Данные обновлены");
  if (typeof render === "function") render();
}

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

function getStats() {
  const now = nowTs();
  const live = DB.users.filter(u => !u.isBot);
  const online = live.filter(u => u.lastSeen && (now - u.lastSeen) < 300000);
  const bots = DB.users.filter(u => u.isBot);
  return { liveCount: live.length, onlineCount: online.length, botCount: bots.length };
}

async function generateBots() {
  if (!confirm("Создать 1 000 ботов (330 парней и 670 девушек) со статусом «Под сомнением»? Это займёт пару секунд.")) return;
  toast("Генерация 1 000 анкет...");
  await pullDB();
  const mNames = ["Артём","Дмитрий","Максим","Александр","Иван","Кирилл","Егор","Никита","Илья","Алексей","Руслан","Тимур","Марат","Айдар","Рамиль","Денис","Роман","Владислав","Артур","Дамир"];
  const fNames = ["Анна","Мария","Екатерина","Алина","Дарья","Ксения","Виктория","Полина","Елизавета","Анастасия","Диана","Камилла","Аделина","Регина","Лейсан","Алсу","Гульназ","Эльвира","Валерия","София"];
  const cities = ["Казань","Москва","Набережные Челны","Альметьевск","Нижнекамск","Уфа","Самара","Екатеринбург","Санкт-Петербург","Чебоксары"];
  const goals = ["Создать семью","Свидания и встречи","Общение и прогулки"];
  const bodies = ["Стройное","Спортивное","Среднее"];

  for (let i = 0; i < 1000; i++) {
    const isMale = i < 330;
    const name = isMale ? mNames[i % mNames.length] : fNames[i % fNames.length];
    const age = 20 + (i % 21);
    const city = cities[i % cities.length];
    const bg1 = isMale ? "1e3a8a" : "831843";
    const bg2 = isMale ? "0f172a" : "3b0764";
    const p1 = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='300' height='360'><rect width='300' height='360' fill='#${bg1}'/><circle cx='150' cy='125' r='52' fill='#ffffff33'/><path d='M75 310 C75 235 225 235 225 310' fill='#ffffff33'/><text x='150' y='340' fill='#fff' font-size='18' font-family='sans-serif' text-anchor='middle'>${name}, ${age}</text></svg>`);
    const p2 = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='300' height='360'><rect width='300' height='360' fill='#${bg2}'/><rect x='115' y='65' width='70' height='210' rx='35' fill='#ffffff22'/><text x='150' y='340' fill='#fbbf24' font-size='15' font-family='sans-serif' text-anchor='middle'>${city}</text></svg>`);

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
      height: isMale ? (172 + (i % 18)) : (158 + (i % 17)),
      body: bodies[i % bodies.length],
      goal: goals[i % goals.length],
      about: "Люблю путешествия, живое общение и уютные вечера. Пиши, пообщаемся!",
      photoFace: p1,
      photoFull: p2,
      gps: "55." + (7000 + (i % 999)) + ", 49." + (1000 + (i % 999)),
      balance: 0,
      role: "user",
      blocked: false,
      lastSeen: nowTs() - (i * 12000)
    });
  }
  const ok = await pushDB();
  if (ok) toast("✅ 1 000 ботов созданы (330 М / 670 Ж)!");
  render();
}

async function clearAllBots() {
  if (!confirm("Удалить всех ботов из базы?")) return;
  await pullDB();
  DB.users = DB.users.filter(u => !u.isBot);
  await pushDB();
  toast("Все боты удалены");
  render();
}
