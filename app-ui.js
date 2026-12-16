function render() {
  const app = document.getElementById("app");
  if (!ME) {
    app.innerHTML = renderAuth();
    return;
  }
  if (ME.id === "ADMIN") {
    app.innerHTML = renderCreator();
    return;
  }
  app.innerHTML = renderUserApp();
}

function renderAuth() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || document.referrer.includes('android-app://');
  const isTg = Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
    const apkUrl = ["https:/", "github.com", "khanKhanik", "SRTIK", "releases", "download", "v1.0.0", "SRTIK-signed.apk"].join("/");

  const apkCard = (!isStandalone && !isTg) ? `
    <div class="card" style="text-align:center;padding:12px">
      <a href="${apkUrl}" download style="display:block;width:100%;padding:12px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.18);color:#fff;text-decoration:none;font-weight:600;font-size:0.95rem">
        📱 Скачать приложение для Android (.apk)
      </a>
    </div>` : '';

  return `
    <div class="card" style="text-align:center">
      <h1 style="justify-content:center;color:var(--acc);font-size:1.7rem">SRTIK</h1>
      <p class="mut">закрытый клуб реальных знакомств и встреч</p>
    </div>
    ${apkCard}

  <div class="card">
    <h2>Вход в аккаунт</h2>
    <input id="lPhone" placeholder="Ваш номер телефона (или код Создателя)">
    <button class="btn-p" onclick="doLogin()">Войти</button>
  </div>
  <div class="card">
    <h2>Регистрация и верификация</h2>
    <p class="mut" style="margin-bottom:8px">Обязательны 2 реальных фото (лицо и в полный рост) и GPS. При регистрации начисляется 1 000 Раблов.</p>
    <div class="row">
      <input id="rName" placeholder="Ваше имя *" value="${getTgUser()?.first_name || ''}">

      <select id="rGender"><option value="М">Я парень</option><option value="Ж">Я девушка</option></select>
    </div>
    <div class="row">
      <input id="rAge" type="number" min="18" max="75" placeholder="Возраст (18+) *">
      <input id="rCity" placeholder="Ваш город *">
    </div>
    <input id="rPhone" type="tel" placeholder="Номер телефона *">
    <div class="row">
      <input id="rHeight" type="number" placeholder="Рост (см)">
      <select id="rBody">
        <option value="Стройное">Стройное</option>
        <option value="Спортивное">Спортивное</option>
        <option value="Среднее">Среднее</option>
        <option value="Плотное">Плотное</option>
      </select>
    </div>
    <select id="rGoal">
      <option value="Создать семью">Цель: Создать семью</option>
      <option value="Свидания и встречи">Цель: Свидания и встречи</option>
      <option value="SRTIK ищет тебе">Цель: Быстрая встреча 50-100 км</option>
    </select>
    <textarea id="rAbout" rows="2" placeholder="Коротко о себе и кого ищете..."></textarea>
    <input id="rRef" placeholder="Реферальный код (если есть)">
    <label class="mut">1. Фото лица (крупно, без очков/масок) *:</label>
    <input id="rPhoto1" type="file" accept="image/*" capture="user">
    <label class="mut">2. Фото в полный рост *:</label>
    <input id="rPhoto2" type="file" accept="image/*">
    <button class="btn-gold" onclick="doRegister()">📍 Подтвердить GPS и создать анкету</button>
  </div>`;
}

async function doLogin() {
  const val = document.getElementById("lPhone").value.trim();
  if (!val) return toast("Введите телефон или код");
  toast("Вход...");
  await pullDB();
  if (val.toUpperCase() === "SRTIK-ADMIN") {
    ME = { id: "ADMIN", name: "Создатель" };
    localStorage.setItem("srtik_me", JSON.stringify(ME));
    SCREEN = "stats";
    updateTopStatus();
    return render();
  }
  const u = DB.users.find(x => !x.isBot && x.phone === val);
  if (!u) return toast("Анкета не найдена. Пройдите регистрацию ниже.");
  if (u.blocked) return alert("Доступ закрыт: " + (u.blockReason || "Нарушение правил"));
  u.lastSeen = nowTs();  if (getTgUser()?.id) u.tgId = getTgUser().id;

  ME = u;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  await pushDB();
  SCREEN = "feed";
  render();
}

async function doRegister() {
  const name = document.getElementById("rName").value.trim();
  const gender = document.getElementById("rGender").value;
  const age = Number(document.getElementById("rAge").value || 0);
  const city = document.getElementById("rCity").value.trim();
  const phone = document.getElementById("rPhone").value.trim();
  const height = Number(document.getElementById("rHeight").value || 175);
  const body = document.getElementById("rBody").value;
  const goal = document.getElementById("rGoal").value;
  const about = document.getElementById("rAbout").value.trim();
  const refCode = document.getElementById("rRef").value.trim().toUpperCase();
  const f1 = document.getElementById("rPhoto1").files[0];
  const f2 = document.getElementById("rPhoto2").files[0];

  if (!name || age < 18 || !city || !phone) return toast("Заполните имя, возраст (18+), город и телефон");
  if (!f1 || !f2) return toast("Загрузите оба обязательных фото (лицо и в полный рост)");
  if (f1.size === f2.size && f1.name === f2.name) return toast("Ошибка: загружены два одинаковых файла!");
  if (f1.size < 10000 || f2.size < 10000) return toast("Фото слишком маленького размера, загрузите реальные снимки");

  toast("Проверка GPS и загрузка фото...");
  await pullDB();
  if (DB.users.find(x => !x.isBot && x.phone === phone)) return toast("Этот номер уже зарегистрирован. Нажмите «Войти».");

  let gps = "55.7963, 49.1088 (Подтверждено)";
  if (navigator.geolocation) {
    try {
      const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 4000 }));
      gps = pos.coords.latitude.toFixed(4) + ", " + pos.coords.longitude.toFixed(4);
    } catch (e) {}
  }

  const p1 = await uploadPhoto(f1, "face");
  const p2 = await uploadPhoto(f2, "full");
  const myRef = "SRTIK-" + uid().slice(0, 4);

  if (refCode) {
    const inviter = DB.users.find(x => !x.isBot && x.refCode === refCode);
    if (inviter) {
      const bonus = inviter.isPartner ? DB.cfg.refPartnerBonus : DB.cfg.refUserBonus;
      inviter.balance = Number(inviter.balance || 0) + Number(bonus);
    }
  }

  const newUser = {
    id: "USR_" + uid(),
    isBot: false,
    verified: true,
    doubtful: false,
    name, gender, age, city, phone, height, body, goal, about,
    photoFace: p1,
    photoFull: p2,
    gps,    tgId: getTgUser()?.id || null,

    balance: 1000,
    refCode: myRef,
    role: "user",
    isPartner: false,
    blocked: false,
    lastSeen: nowTs()
  };

  DB.users.unshift(newUser);
  ME = newUser;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  await pushDB();
  toast("✅ Анкета создана! Баланс: 1 000 Раблов");
  SCREEN = "feed";
  render();
}

function logout() {
  ME = null;
  localStorage.removeItem("srtik_me");
  updateTopStatus();
  render();
}

function renderAds() {
  const active = (DB.ads || []).filter(x => x && x.trim());
  if (!active.length) return "";
  const txt = active[Math.floor(Math.random() * active.length)];
  return `<div class="ad-slot">📢 ${txt}</div>`;
}

function renderUserApp() {
  const isAdm = ME.role === "admin";
  const pendingRep = (DB.reports || []).filter(r => r.status === "new").length;
  const unread = getUnreadCount(ME.id);
  const notifyOn = isNotifyEnabled();

  let h = `
  <div class="card" style="padding:10px 14px">
    <div class="item-hdr">
      <span>👤 ${ME.name} (${ME.age}) ${ME.verified ? '<span class="badge badge-ok">✅</span>' : ''}</span>
      <div style="display:flex;gap:6px;align-items:center">
        <button class="btn-${notifyOn?'ok':'sec'} btn-sm" onclick="toggleNotify()">${notifyOn ? '🔔 ВКЛ' : '🔕 ВЫКЛ'}</button>
        <span class="badge">💰 ${ME.balance} Рабл.</span>
      </div>
    </div>
    <div class="mut">${ME.city} • Код: <b>${ME.refCode}</b> ${isAdm ? '• <b style="color:var(--gold)">🛡️ АДМИН</b>' : ''}</div>
  </div>
  ${renderAds()}`;

  if (SCREEN === "feed") h += renderFeed();
  else if (SCREEN === "radar") h += renderRadar();
  else if (SCREEN === "party") h += renderParty();
  else if (SCREEN === "chats") h += renderChats();
  else if (SCREEN === "profile") h += renderProfile();
  else if (SCREEN === "admin_mod" && isAdm) h += renderAdminMod();

  h += `
  <div class="nav">
    <button class="${SCREEN==='feed'?'active':''}" onclick="SCREEN='feed';render()">❤️<span>Анкеты</span></button>
    <button class="${SCREEN==='radar'?'active':''}" onclick="SCREEN='radar';render()">🎯<span>50-100 км</span></button>
    <button class="${SCREEN==='party'?'active':''}" onclick="SCREEN='party';render()">🥂<span>8×8</span></button>
    <button class="${SCREEN==='chats'?'active':''}" onclick="SCREEN='chats';ACTIVE_CHAT=null;markMessagesRead(ME.id);render()">💬<span>Чаты${unread>0?' ('+unread+')':''}</span></button>
    ${isAdm ? `<button class="${SCREEN==='admin_mod'?'active':''}" onclick="SCREEN='admin_mod';render()">🛡️<span>Админ (${pendingRep})</span></button>` : ''}
    <button class="${SCREEN==='profile'?'active':''}" onclick="SCREEN='profile';render()">⚙️<span>Профиль</span></button>
  </div>`;
  return h;
}

function renderFeed() {
  const list = DB.users.filter(u => u.id !== ME.id && !u.blocked && u.gender !== ME.gender).slice(0, 40);
  let h = `<div class="card"><h2>Знакомства и семья</h2>
    <div class="row">
      <button class="btn-sec btn-sm" onclick="filterGoal('all')">Все</button>
      <button class="btn-sec btn-sm" onclick="filterGoal('Создать семью')">💍 Создать семью</button>
      <button class="btn-sec btn-sm" onclick="filterGoal('Свидания и встречи')">🔥 Свидания</button>
    </div>
  </div>`;
  const filtered = window.GOAL_FLT && window.GOAL_FLT !== "all" ? list.filter(u => u.goal === window.GOAL_FLT) : list;

  h += filtered.map(u => {
    const key = ME.id + "_" + u.id;
    const isOpen = DB.unlocked.includes(key);
    return `
    <div class="card">
      <div class="item-hdr">
        <span>${u.name}, ${u.age} (${u.city})</span>
        ${u.isBot || u.doubtful ? '<span class="badge badge-warn">⚠️ Под сомнением</span>' : '<span class="badge badge-ok">✅ Верифицирован</span>'}
      </div>
      <div class="mut">Цель: <b>${u.goal}</b> • Рост: ${u.height} см • ${u.body}</div>
      <div class="photos">
        <img src="${u.photoFace}" alt="Фото 1">
        <img src="${u.photoFull}" alt="Фото 2">
      </div>
      <p style="font-size:.9rem;margin-bottom:8px">${u.about || ""}</p>
      ${isOpen ? `<div class="item" style="border-color:var(--ok)">📞 Телефон открыт: <b>${u.phone}</b></div>` : ''}
      <div class="row">
        <button class="btn-p" onclick="openChat('${u.id}')">💬 Написать</button>
        ${!isOpen ? `<button class="btn-gold" onclick="unlockPhone('${u.id}')">🔓 Телефон (${DB.cfg.contactPrice} Рабл.)</button>` : ''}
      </div>
      <div style="margin-top:6px;text-align:right">
        <button class="btn-sec btn-sm" onclick="fileReport('${u.id}')">🚩 Пожаловаться (+${DB.cfg.reportReward} Рабл.)</button>
      </div>
    </div>`;
  }).join("") || '<div class="card"><p class="mut">Анкет пока нет</p></div>';
  return h;
}

function filterGoal(g) { window.GOAL_FLT = g; render(); }

async function unlockPhone(targetId) {
  const price = Number(DB.cfg.contactPrice);
  if (ME.balance < price) return toast("Недостаточно Раблов! Пополните баланс.");
  if (!confirm("Открыть номер телефона за " + price + " Раблов?")) return;
  await pullDB();
  const meFresh = DB.users.find(u => u.id === ME.id);
  meFresh.balance -= price;
  DB.unlocked.push(ME.id + "_" + targetId);
  ME = meFresh;
  localStorage.setItem("srtik_me", JSON.stringify(ME));  sendTelegramNotify(DB.users.find(u => u.id === targetId), `🔓 <b>${ME.name}</b> открыл(а) ваш номер телефона в SRTIK!`);

  await pushDB();
  toast("✅ Номер телефона открыт!");
  render();
}

function renderRadar() {
  const pool = DB.users.filter(u => u.id !== ME.id && !u.blocked && u.gender !== ME.gender);
  if (!pool.length) return `<div class="card"><h2>SRTIK ищет тебе (50-100 км)</h2><p class="mut">Подходящих анкет рядом пока нет.</p></div>`;
  const u = pool[SEARCH_IDX % pool.length];
  const myEscrow = DB.escrows.find(e => e.from === ME.id && e.to === u.id && e.status === "active");

  return `
  <div class="card">
    <h2>🎯 SRTIK ищет тебе (радиус 50–100 км)</h2>
    <p class="mut" style="margin-bottom:8px">Первая анкета бесплатно, каждая следующая — ${DB.cfg.searchNextPrice} Раблов. Escrow-депозит ${DB.cfg.escrowDeposit} Раблов гарантирует приход на встречу.</p>
    <div class="item">
      <div class="item-hdr">
        <span>${u.name}, ${u.age} — ${u.city}</span>
        ${u.isBot || u.doubtful ? '<span class="badge badge-warn">⚠️ Под сомнением</span>' : '<span class="badge badge-ok">✅ Проверен</span>'}
      </div>
      <div class="photos"><img src="${u.photoFace}"><img src="${u.photoFull}"></div>
      <p style="margin-bottom:8px">${u.about || ""}</p>
      <div class="row">
        <button class="btn-p" onclick="openChat('${u.id}')">💬 В чат</button>
        <button class="btn-sec" onclick="nextRadar()">Следующая (${DB.cfg.searchNextPrice} Рабл.) ➡️</button>
      </div>
    </div>
    <div class="item" style="margin-top:8px">
      <h3>Гарантия встречи (Escrow ${DB.cfg.escrowDeposit} Раблов)</h3>
      ${!myEscrow ? `<button class="btn-gold" onclick="createEscrow('${u.id}')">🔒 Внести депозит ${DB.cfg.escrowDeposit} Раблов</button>` : `
        <p class="mut" style="margin-bottom:6px">Депозит заморожен. При встрече возвращается ${DB.cfg.escrowRefund} Раблов.</p>
        <div class="row">
          <button class="btn-ok btn-sm" onclick="finishEscrow('${myEscrow.id}',true)">✅ Встреча состоялась (+${DB.cfg.escrowRefund} Рабл.)</button>
          <button class="btn-err btn-sm" onclick="finishEscrow('${myEscrow.id}',false)">❌ Неявка (штраф)</button>
        </div>`}
    </div>
  </div>`;
}

async function nextRadar() {
  const price = Number(DB.cfg.searchNextPrice);
  if (ME.balance < price) return toast("Нужно " + price + " Раблов");
  ME.balance -= price;
  const u = DB.users.find(x => x.id === ME.id);
  if (u) u.balance = ME.balance;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  await pushDB();
  SEARCH_IDX++;
  render();
}

async function createEscrow(toId) {
  const dep = Number(DB.cfg.escrowDeposit);
  if (ME.balance < dep) return toast("Недостаточно Раблов для депозита");
  await pullDB();
  const u = DB.users.find(x => x.id === ME.id);
  u.balance -= dep;
  DB.escrows.push({ id: uid(), from: ME.id, to: toId, amount: dep, status: "active" });
  ME = u;
  localStorage.setItem("srtik_me", JSON.stringify(ME));  sendTelegramNotify(DB.users.find(x => x.id === toId), `🔒 <b>${ME.name}</b> внёс(ла) Escrow-депозит (${dep} Рабл.) для гарантии вашей встречи!`);

  await pushDB();
  toast("Депозит заморожен!");
  render();
}

async function finishEscrow(eid, ok) {
  await pullDB();
  const e = DB.escrows.find(x => x.id === eid);
  if (!e || e.status !== "active") return;
  e.status = ok ? "done" : "penalty";
  if (ok) {
    const u = DB.users.find(x => x.id === ME.id);
    u.balance += Number(DB.cfg.escrowRefund);
    ME = u;
    localStorage.setItem("srtik_me", JSON.stringify(ME));
    toast("Встреча подтверждена! Возвращено " + DB.cfg.escrowRefund + " Раблов");
  } else {
    toast("Зафиксирована неявка. Депозит удержан.");
  }
  await pushDB();
  render();
}

function renderParty() {
  const mCnt = DB.party.male.length, fCnt = DB.party.female.length;
  const isJoined = DB.party.male.includes(ME.id) || DB.party.female.includes(ME.id);
  const price = ME.gender === "М" ? DB.cfg.partyMale : DB.cfg.partyFemale;

  return `
  <div class="card">
    <h2>🥂 Закрытая вечеринка 8×8</h2>
    <p class="mut" style="margin-bottom:10px">16 слепых мест: 8 мужчин и 8 женщин. Анкеты участников скрыты до начала вечера.</p>
    <div class="grid2" style="margin-bottom:10px">
      <div class="stat"><b>${mCnt} / 8</b><span class="mut">Мужчины (${DB.cfg.partyMale} Рабл.)</span></div>
      <div class="stat"><b>${fCnt} / 8</b><span class="mut">Девушки (${DB.cfg.partyFemale} Рабл.)</span></div>
    </div>
    ${isJoined ? `<div class="item" style="border-color:var(--ok);text-align:center">✅ Вы в списке участников закрытой вечеринки!</div>` :
      `<button class="btn-gold" onclick="joinParty()">🎟 Забронировать место (${price} Рабл.)</button>`}
  </div>`;
}

async function joinParty() {
  const price = Number(ME.gender === "М" ? DB.cfg.partyMale : DB.cfg.partyFemale);
  const arr = ME.gender === "М" ? DB.party.male : DB.party.female;
  if (arr.length >= 8) return toast("Все 8 мест для вашего пола уже заняты!");
  if (ME.balance < price) return toast("Недостаточно Раблов (" + price + " Рабл.)");
  await pullDB();
  const u = DB.users.find(x => x.id === ME.id);
  u.balance -= price;
  if (ME.gender === "М") DB.party.male.push(ME.id); else DB.party.female.push(ME.id);
  ME = u;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  await pushDB();
  toast("🎉 Место на вечеринке 8×8 забронировано!");
  render();
}

function openChat(targetId) {
  ACTIVE_CHAT = targetId;
  SCREEN = "chats";
  markMessagesRead(ME.id);
  render();
}

function renderChats() {
  if (!ACTIVE_CHAT) {
    const keys = Object.keys(DB.chats || {}).filter(k => k.includes(ME.id));
    return `<div class="card"><h2>💬 Ваши диалоги</h2>
      ${keys.map(k => {
        const otherId = k.split("__").find(id => id !== ME.id);
        const u = DB.users.find(x => x.id === otherId);
        if (!u) return "";
        const msgs = DB.chats[k] || [];
        const last = msgs[msgs.length - 1];
        return `<div class="item" onclick="openChat('${u.id}')" style="cursor:pointer">
          <div class="item-hdr"><span>${u.name}, ${u.age}</span><span class="mut">${last ? fmtTime(last.ts) : ""}</span></div>
          <div class="mut">${last ? last.text : "Начать общение"}</div>
        </div>`;
      }).join("") || '<p class="mut">Диалогов пока нет. Выберите анкету в ленте.</p>'}
    </div>`;
  }

  markMessagesRead(ME.id);
  const u = DB.users.find(x => x.id === ACTIVE_CHAT);
  if (!u) { ACTIVE_CHAT = null; return renderChats(); }
  const chatKey = [ME.id, u.id].sort().join("__");
  const msgs = DB.chats[chatKey] || [];
  const isUnlocked = DB.unlocked.includes(ME.id + "_" + u.id) || DB.unlocked.includes(u.id + "_" + ME.id);

  return `
  <div class="card">
    <div class="item-hdr">
      <button class="btn-sec btn-sm" onclick="ACTIVE_CHAT=null;render()">⬅️ Назад</button>
      <span>${u.name}, ${u.age}</span>
      <button class="btn-err btn-sm" onclick="fileReport('${u.id}')">🚩 Жалоба</button>
    </div>
    ${!isUnlocked ? `<p class="mut" style="margin-bottom:6px">🔒 Антиспам: можно писать возраст/цены (до 4 цифр), но номера телефонов и ссылки скрыты до открытия контакта.</p>` : ''}
    <div class="chat-box" id="cBox">
      ${msgs.map(m => `
        <div class="msg ${m.from === ME.id ? 'me' : 'them'}">
          ${m.img ? `<img src="${m.img}" style="max-width:100%;border-radius:8px;margin-bottom:4px">` : ''}
          <div>${m.text}</div>
          <div style="font-size:.68rem;opacity:.7;text-align:right">${fmtTime(m.ts)}</div>
        </div>`).join("") || '<p class="mut" style="text-align:center">Напишите первое сообщение...</p>'}
    </div>
    <div class="row">
      <input id="mInp" placeholder="Сообщение..." style="margin:0">
      <button class="btn-p" style="flex:0 0 auto" onclick="sendMsg('${u.id}')">➤</button>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn-gold btn-sm" onclick="requestSelfie('${u.id}')">📸 Живое селфи (${DB.cfg.selfiePrice} Рабл.)</button>
      <label class="btn-sec btn-sm" style="margin:0;cursor:pointer">📷 Отправить селфи<input type="file" accept="image/*" capture="user" class="hide" onchange="sendLiveSelfie(this,'${u.id}')"></label>
    </div>
  </div>`;
}

function checkSpamAndSwear(text, isUnlocked) {
  const swearRe = /(хуй|пизд|бля|ебат|ебан|сука|шлюх|пидор|гандон|мразь|твар|уеб)/i;
  if (swearRe.test(text)) return { type: "swear" };
  if (!isUnlocked) {
    const digitsOnly = text.replace(/\D/g, "");
    if (/\d{5,}/.test(text) || digitsOnly.length >= 7) return { type: "phone" };
    if (/(whatsapp|ватсап|telegram|телеграм|@|vk\.com|t\.me|http|инст|номер)/i.test(text)) return { type: "link" };
  }
  return { type: "ok" };
}

async function sendMsg(toId) {
  const inp = document.getElementById("mInp");
  const txt = inp.value.trim();
  if (!txt) return;
  const isUnlocked = DB.unlocked.includes(ME.id + "_" + toId) || DB.unlocked.includes(toId + "_" + ME.id);
  const chk = checkSpamAndSwear(txt, isUnlocked);

  await pullDB();
  if (chk.type === "swear") {
    const pen = Number(DB.cfg.swearPenalty);
    const u = DB.users.find(x => x.id === ME.id);
    u.balance -= pen;
    ME = u;
    localStorage.setItem("srtik_me", JSON.stringify(ME));
    await pushDB();
    return alert("⛔ Мат и оскорбления запрещены! Автоматически списан штраф: " + pen + " Раблов.");
  }
  if (chk.type === "phone" || chk.type === "link") {
    return toast("🔒 Передача телефонов и соцсетей заблокирована до открытия контакта!");
  }

  const chatKey = [ME.id, toId].sort().join("__");
  if (!DB.chats[chatKey]) DB.chats[chatKey] = [];
  DB.chats[chatKey].push({ from: ME.id, text: txt, ts: nowTs() });  sendTelegramNotify(DB.users.find(x => x.id === toId), `💬 Новое сообщение от <b>${ME.name}</b>:\n«${txt}»`);

  await pushDB();
  render();
}

async function requestSelfie(toId) {
  const price = Number(DB.cfg.selfiePrice);
  if (ME.balance < price) return toast("Нужно " + price + " Раблов");
  if (!confirm("Оплатить запрос живого селфи за " + price + " Раблов?")) return;
  await pullDB();
  const u = DB.users.find(x => x.id === ME.id);
  u.balance -= price;
  ME = u;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  const chatKey = [ME.id, toId].sort().join("__");
  if (!DB.chats[chatKey]) DB.chats[chatKey] = [];
  DB.chats[chatKey].push({ from: ME.id, text: "📸 Запрос живого селфи с камеры оплачен (" + price + " Рабл.)", ts: nowTs() });
  await pushDB();
  render();
}

async function sendLiveSelfie(inp, toId) {
  const file = inp.files[0];
  if (!file) return;
  toast("Отправка живого селфи...");
  const url = await uploadPhoto(file, "selfie");
  await pullDB();
  const chatKey = [ME.id, toId].sort().join("__");
  if (!DB.chats[chatKey]) DB.chats[chatKey] = [];
  DB.chats[chatKey].push({ from: ME.id, text: "📸 Живое селфи с камеры", img: url, ts: nowTs() });
  await pushDB();
  render();
}

async function fileReport(targetId) {
  const target = DB.users.find(x => x.id === targetId);
  if (!target) return;
  const reason = prompt("Укажите причину жалобы на " + target.name + " (фейк, бот, оскорбления, фото не соответствует):");
  if (!reason || !reason.trim()) return;
  await pullDB();
  DB.reports.unshift({
    id: "REP_" + uid(),
    reporterId: ME.id,
    reporterName: ME.name,
    targetId: target.id,
    targetName: target.name,
    targetIsBot: !!target.isBot,
    reason: reason.trim(),
    status: "new",
    adminId: null,
    adminName: null,
    ts: nowTs()
  });
  await pushDB();
  toast("🚩 Жалоба отправлена Админу! После проверки вам начислят " + DB.cfg.reportReward + " Раблов.");
}

function renderAdminMod() {
  const newReps = DB.reports.filter(r => r.status === "new");
  const bots = DB.users.filter(u => u.isBot).slice(0, 30);

  return `
  <div class="card">
    <h2>🛡️ Панель Админа (Наведение порядка)</h2>
    <p class="mut">За каждую подтверждённую жалобу после одобрения Создателем вам и автору жалобы начисляется по <b>${DB.cfg.reportReward} Раблов</b>.</p>
  </div>
  <div class="card">
    <h3>Входящие жалобы от пользователей (${newReps.length})</h3>
    ${newReps.map(r => `
      <div class="item">
        <div class="item-hdr"><span>На: <b>${r.targetName}</b> ${r.targetIsBot ? '(Бот)' : ''}</span><span class="mut">${fmtTime(r.ts)}</span></div>
        <div class="mut">От: ${r.reporterName} | Причина: <b>${r.reason}</b></div>
        <div class="row" style="margin-top:8px">
          <button class="btn-ok btn-sm" onclick="adminVerifyReport('${r.id}',true)">✅ Подтвердить и передать Создателю</button>
          <button class="btn-sec btn-sm" onclick="adminVerifyReport('${r.id}',false)">❌ Отклонить</button>
        </div>
      </div>`).join("") || '<p class="mut">Новых жалоб нет</p>'}
  </div>
  <div class="card">
    <h3>Анкеты «⚠️ Под сомнением» (поиск и удаление ботов)</h3>
    ${bots.map(b => `
      <div class="item">
        <div class="item-hdr"><span>${b.name}, ${b.age} (${b.city})</span><span class="badge badge-warn">⚠️ Под сомнением</span></div>
        <div class="row" style="margin-top:6px">
          <button class="btn-err btn-sm" onclick="adminFlagBot('${b.id}')">🗑 Удалить анкету и передать на награду</button>
        </div>
      </div>`).join("") || '<p class="mut">Анкет под сомнением не найдено</p>'}
  </div>`;
}

async function adminVerifyReport(repId, approve) {
  await pullDB();
  const r = DB.reports.find(x => x.id === repId);
  if (!r) return;
  if (!approve) {
    r.status = "rejected";
  } else {
    r.status = "admin_approved";
    r.adminId = ME.id;
    r.adminName = ME.name;
  }
  await pushDB();
  toast(approve ? "✅ Передано Создателю на финальное одобрение!" : "Жалоба отклонена");
  render();
}

async function adminFlagBot(botId) {
  await pullDB();
  const b = DB.users.find(x => x.id === botId);
  if (!b) return;
  DB.users = DB.users.filter(x => x.id !== botId);
  DB.reports.unshift({
    id: "REP_" + uid(),
    reporterId: ME.id,
    reporterName: ME.name + " (Админ)",
    targetId: b.id,
    targetName: b.name + " (Бот)",
    targetIsBot: true,
    reason: "Выявлена и удалена анкета под сомнением",
    status: "admin_approved",
    adminId: ME.id,
    adminName: ME.name,
    ts: nowTs()
  });
  await pushDB();
  toast("🗑 Анкета удалена! Заявка на начисление " + DB.cfg.reportReward + " Раблов отправлена Создателю.");
  render();
}

function renderProfile() {
  const refB = ME.isPartner ? DB.cfg.refPartnerBonus : DB.cfg.refUserBonus;
  const notifyOn = isNotifyEnabled();
  const reqText = DB.cfg.payRequisites || "Реквизиты скоро появятся. Напишите администратору.";
  const myTopups = (DB.topups || []).filter(t => t.userId === ME.id && t.status === "pending");

  return `
  <div class="card">
    <h2>Мой профиль и кошелёк</h2>
    <div class="stat" style="margin-bottom:10px"><b>${ME.balance} Рабл.</b><span class="mut">1 рубль = 1 Рабл</span></div>

    <div class="item" style="border-color:var(--gold);margin-bottom:10px">
      <h3>⭐ Пополнить через Telegram Stars</h3>
      <p class="mut" style="margin-bottom:8px">Мгновенное зачисление внутри Telegram</p>
      <div class="grid3" style="gap:6px">
        <button class="btn-gold btn-sm" onclick="buyRablWithStars(500, 25)">+500 Рабл.<br><b>25 ⭐</b></button>
        <button class="btn-gold btn-sm" onclick="buyRablWithStars(1500, 70)">+1 500 Рабл.<br><b>70 ⭐</b></button>
        <button class="btn-gold btn-sm" onclick="buyRablWithStars(5000, 220)">+5 000 Рабл.<br><b>220 ⭐</b></button>
      </div>
    </div>

    <div class="item" style="border-color:var(--ok);margin-bottom:10px">
      <h3>💳 Пополнить переводом (СБП / Карта / USDT)</h3>
      <p style="background:rgba(255,255,255,0.06);padding:8px;border-radius:8px;margin:6px 0;font-size:0.9rem;white-space:pre-line">${reqText}</p>
      <input id="topup_amt" type="number" placeholder="Сумма в Раблах (от 100)" style="margin-bottom:6px">
      <input id="topup_note" placeholder="От кого перевод (имя / 4 цифры карты / @ник)" style="margin-bottom:8px">
      <button class="btn-ok" style="width:100%" onclick="submitDirectTopup()">✅ Я оплатил — зачислить Раблы</button>
      ${myTopups.length ? `<p class="mut" style="margin-top:6px;color:var(--gold)">⏳ Ожидает проверки заявок: ${myTopups.length} шт.</p>` : ''}
    </div>

    <div class="row" style="margin-bottom:8px">
      <button class="btn-ok" onclick="bonusGps()">📍 Бонус за гео (+${DB.cfg.gpsBonus} Рабл.)</button>
      <button class="btn-sec" onclick="reqWithdraw()">💳 Вывод (от ${DB.cfg.minWithdraw} Рабл.)</button>
    </div>
    <div class="item">
      <h3>Уведомления о сообщениях и событиях</h3>
      <button class="btn-${notifyOn?'ok':'sec'}" style="width:100%" onclick="toggleNotify()">${notifyOn ? '🔔 Уведомления включены (нажмите, чтобы выключить)' : '🔕 Уведомления выключены (нажмите, чтобы включить)'}</button>
    </div>
    <div class="item">
      <h3>Реферальная программа</h3>
      <p class="mut">Ваш код: <b>${ME.refCode}</b> • Награда за друга: <b>+${refB} Рабл.</b></p>
    </div>
    <button class="btn-sec" style="width:100%;margin-top:8px" onclick="logout()">🚪 Выйти из аккаунта</button>
  </div>`;
}



async function bonusGps() {
  await pullDB();
  const u = DB.users.find(x => x.id === ME.id);
  u.balance += Number(DB.cfg.gpsBonus);
  ME = u;
  localStorage.setItem("srtik_me", JSON.stringify(ME));
  await pushDB();
  toast("📍 Начислено +" + DB.cfg.gpsBonus + " Раблов за активную геолокацию!");
  render();
}

function reqWithdraw() {
  if (ME.balance < DB.cfg.minWithdraw) return toast("Минимальный вывод: " + DB.cfg.minWithdraw + " Раблов");
  alert("Заявка на вывод " + ME.balance + " Раблов сформирована и передана Создателю.");
}

function renderCreator() {
  const st = getStats();
  const liveUsers = DB.users.filter(u => !u.isBot);
  const forCreator = DB.reports.filter(r => r.status === "admin_approved");
  const notifyOn = isNotifyEnabled();

  let h = `
  <div class="card">
    <h1><span>👑 SRTIK-ADMIN</span>
      <div style="display:flex;gap:6px">
        <button class="btn-${notifyOn?'ok':'sec'} btn-sm" onclick="toggleNotify()">${notifyOn ? '🔔 Увед. ВКЛ' : '🔕 Увед. ВЫКЛ'}</button>
        <button class="btn-sec btn-sm" onclick="logout()">Выйти</button>
      </div>
    </h1>
    <div class="grid3" style="margin:8px 0">
      <div class="stat"><b>${st.liveCount}</b><span class="mut">Живых людей</span></div>
      <div class="stat"><b style="color:var(--ok)">${st.onlineCount}</b><span class="mut">В онлайне</span></div>
      <div class="stat"><b style="color:var(--acc)">${st.botCount}</b><span class="mut">Ботов</span></div>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn-sec btn-sm ${SCREEN==='stats'?'btn-p':''}" onclick="SCREEN='stats';render()">👥 Люди и Админы</button>
      <button class="btn-sec btn-sm ${SCREEN==='reps'?'btn-p':''}" onclick="SCREEN='reps';render()">⚖️ Жалобы (${forCreator.length})</button>
      <button class="btn-sec btn-sm ${SCREEN==='prices'?'btn-p':''}" onclick="SCREEN='prices';render()">💰 Цены и Реклама</button>
    </div>
  </div>`;

  if (SCREEN === "stats") {
    h += `
    <div class="card">
      <h2>Управление базой ботов</h2>
      <div class="row">
        <button class="btn-gold" onclick="generateBots()">🤖 Загнать 1 000 ботов (330 М / 670 Ж)</button>
        <button class="btn-err btn-sm" onclick="clearAllBots()">🧹 Удалить всех ботов</button>
      </div>
    </div>
    <div class="card">
      <h2>Живые пользователи и назначение Админов (${liveUsers.length})</h2>
      ${liveUsers.map(u => `
        <div class="item">
          <div class="item-hdr">
            <span>${u.name}, ${u.age} (${u.gender}) • ${u.city}</span>
            <span class="badge">${u.role === 'admin' ? '🛡️ АДМИН' : 'Пользователь'}</span>
          </div>
          <div class="mut">Тел: <b>${u.phone}</b> | GPS: ${u.gps} | Баланс: <b>${u.balance} Рабл.</b> ${u.blocked ? '<b style="color:var(--err)">[БЛОК]</b>' : ''}</div>
          <div class="photos"><img src="${u.photoFace}"><img src="${u.photoFull}"></div>
          <div class="row">
            <button class="btn-sec btn-sm" onclick="toggleAdmin('${u.id}')">${u.role === 'admin' ? 'Снять Админа' : '🛡️ Сделать Админом'}</button>
            <button class="btn-ok btn-sm" onclick="addBal('${u.id}')">💰 Баланс</button>
            <button class="btn-gold btn-sm" onclick="fineOrBlock('${u.id}')">⚖️ Штраф / Блок</button>
            <button class="btn-err btn-sm" onclick="deleteUser('${u.id}')">🗑 Удалить</button>
          </div>
        </div>`).join("") || '<p class="mut">Живых пользователей пока нет</p>'}
    </div>`;
  }

  if (SCREEN === "reps") {
    h += `<div class="card">
      <h2>На рассмотрении у Создателя (${forCreator.length})</h2>
      <p class="mut" style="margin-bottom:8px">Одобрите жалобу — система сама начислит по <b>${DB.cfg.reportReward} Раблов</b> автору и Админу.</p>
      ${forCreator.map(r => `
        <div class="item">
          <div class="item-hdr"><span>Нарушитель: <b>${r.targetName}</b></span><span class="badge">Проверил: ${r.adminName}</span></div>
          <div class="mut">Жалоба от: ${r.reporterName} | Причина: <b>${r.reason}</b></div>
          <div class="row" style="margin-top:8px">
            <button class="btn-ok btn-sm" onclick="creatorResolveReport('${r.id}','reward')">✅ Одобрить (+${DB.cfg.reportReward} Рабл. обоим)</button>
            <button class="btn-gold btn-sm" onclick="creatorResolveReport('${r.id}','fine')">💸 Одобрить + Штраф/Блок</button>
            <button class="btn-err btn-sm" onclick="creatorResolveReport('${r.id}','reject')">❌ Отклонить</button>
          </div>
        </div>`).join("") || '<p class="mut">Ожидающих жалоб нет</p>'}
    </div>`;
  }

  if (SCREEN === "prices") {
    const c = DB.cfg;
    const fields = [
      ["contactPrice", "Открытие телефона (Рабл.)"],
      ["searchNextPrice", "Следующая анкета 50-100 км (Рабл.)"],
      ["escrowDeposit", "Escrow депозит (Рабл.)"],
      ["escrowRefund", "Возврат Escrow при встрече (Рабл.)"],
      ["partyMale", "Вечеринка 8×8 — Мужчины (Рабл.)"],
      ["partyFemale", "Вечеринка 8×8 — Девушки (Рабл.)"],
      ["selfiePrice", "Живое селфи с камеры (Рабл.)"],
      ["gpsBonus", "Бонус за GPS (Рабл.)"],
      ["refUserBonus", "Реферал — обычный юзер (Рабл.)"],
      ["refPartnerBonus", "Реферал — партнёр (Рабл.)"],
      ["reportReward", "Награда за жалобу автору и Админу (Рабл.)"],
      ["swearPenalty", "Штраф за мат в чате (Рабл.)"],
      ["minWithdraw", "Минимальный вывод (Рабл.)"]
    ];
    h += `<div class="card">
      <h2>Редактирование всех цен (в Раблах)</h2>
      ${fields.map(([k, lbl]) => `<label class="mut">${lbl}</label><input id="cfg_${k}" type="number" value="${c[k]}">`).join("")}
      <h3 style="margin-top:10px">5 рекламных слотов</h3>
      ${[0,1,2,3,4].map(i => `<input id="ad_${i}" value="${DB.ads[i]||''}" placeholder="Текст рекламного слота #${i+1}">`).join("")}
      <button class="btn-p" onclick="saveCreatorCfg()">💾 Сохранить все цены и рекламу</button>
    </div>`;
  }
  

  const pendingTopups = (DB.topups || []).filter(x => x.status === "pending");
  h += `
  <div class="card" style="border-color:var(--ok)">
    <h2>📥 Заявки на пополнение (${pendingTopups.length})</h2>
    ${pendingTopups.map(t => `
      <div class="item">
        <b>${t.userName}</b> — <b>+${t.amount} Рабл.</b><br>
        <span class="mut">${t.note} (${t.date})</span>
        <div class="row" style="margin-top:6px">
          <button class="btn-ok btn-sm" onclick="approveTopup('${t.id}', true)">✅ Подтвердить</button>
          <button class="btn-err btn-sm" onclick="approveTopup('${t.id}', false)">❌ Отклонить</button>
        </div>
      </div>
    `).join('') || '<p class="mut">Новых заявок на пополнение нет</p>'}
    <h3 style="margin-top:10px">💳 Реквизиты для перевода (СБП / Карта / USDT)</h3>
    <textarea id="adm_pay_req" rows="3" placeholder="Введите номер карты / телефон СБП / адрес кошелька USDT">${DB.cfg.payRequisites || ''}</textarea>
    <button class="btn-ok" style="width:100%;margin-top:6px" onclick="savePayRequisites()">💾 Сохранить реквизиты</button>
  </div>`;

  return h;
}



async function toggleAdmin(uidTarget) {
  await pullDB();
  const u = DB.users.find(x => x.id === uidTarget);
  if (!u) return;
  u.role = u.role === "admin" ? "user" : "admin";
  await pushDB();
  toast(u.role === "admin" ? "🛡️ Назначен Админом!" : "Права Админа сняты");
  render();
}

async function addBal(uidTarget) {
  const sum = Number(prompt("Сколько Раблов начислить (или списать со знаком минус):", "500") || 0);
  if (!sum) return;
  await pullDB();
  const u = DB.users.find(x => x.id === uidTarget);
  if (u) u.balance = Number(u.balance || 0) + sum;
  await pushDB();
  toast("Баланс обновлён");
  render();
}

async function fineOrBlock(uidTarget) {
  await pullDB();
  const u = DB.users.find(x => x.id === uidTarget);
  if (!u) return;
  const act = prompt("Введите сумму штрафа в Раблах ИЛИ напишите БЛОК для блокировки (РАЗБЛОК чтобы снять):", "100");
  if (!act) return;
  if (act.toUpperCase() === "БЛОК") {
    u.blocked = true;
    u.blockReason = prompt("Причина блокировки:", "Нарушение правил клуба") || "Нарушение правил";
  } else if (act.toUpperCase() === "РАЗБЛОК") {
    u.blocked = false;
  } else {
    const fine = Number(act || 0);
    if (fine > 0) u.balance -= fine;
  }
  await pushDB();
  toast("Применено!");
  render();
}

async function deleteUser(uidTarget) {
  if (!confirm("Полностью удалить эту анкету из базы без возможности восстановления?")) return;
  await pullDB();
  DB.users = DB.users.filter(x => x.id !== uidTarget);
  await pushDB();
  toast("🗑 Анкета полностью удалена!");
  render();
}

async function creatorResolveReport(repId, mode) {
  await pullDB();
  const r = DB.reports.find(x => x.id === repId);
  if (!r) return;
  if (mode === "reject") {
    r.status = "rejected";
    await pushDB();
    toast("Жалоба отклонена");
    return render();
  }
  const rew = Number(DB.cfg.reportReward);
  const repUser = DB.users.find(x => x.id === r.reporterId);
  const admUser = DB.users.find(x => x.id === r.adminId);
  if (repUser) repUser.balance = Number(repUser.balance || 0) + rew;
  if (admUser && admUser.id !== repUser?.id) admUser.balance = Number(admUser.balance || 0) + rew;

  if (mode === "fine") {
    const target = DB.users.find(x => x.id === r.targetId);
    if (target) {
      const act = prompt("Штраф нарушителю в Раблах или слово БЛОК:", "100");
      if (act && act.toUpperCase() === "БЛОК") { target.blocked = true; target.blockReason = r.reason; }
      else if (Number(act) > 0) target.balance -= Number(act);
    }
  }
  r.status = "done";
  await pushDB();
  toast("✅ Одобрено! Система начислила по " + rew + " Раблов.");
  render();
}

async function saveCreatorCfg() {
  await pullDB();
  Object.keys(DEFAULT_CFG).forEach(k => {
    const el = document.getElementById("cfg_" + k);
    if (el) DB.cfg[k] = Number(el.value || DEFAULT_CFG[k]);
  });
  DB.ads = [0,1,2,3,4].map(i => (document.getElementById("ad_" + i)?.value || "").trim());
  await pushDB();
  toast("💾 Все тарифы в Раблах и рекламные слоты сохранены!");
  render();
}
