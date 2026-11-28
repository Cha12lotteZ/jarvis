// Alarms: Thai/English time parsing, in-app ringing (audio element + vibration + voice),
// bedside mode with screen wake lock, and optional hand-off to the iPhone Clock app via Shortcuts.

const KEY = 'jv-alarms', CFG = 'jv-alarm-cfg', WINDOW = 10 * 60e3;
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };

/* ---------- Thai number words -> digits (0–59), only used for time phrases ---------- */
const UNIT = { 'เอ็ด': 1, 'หนึ่ง': 1, 'สอง': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9 };
const TENS = { 'ยี่สิบ': 20, 'สองสิบ': 20, 'สามสิบ': 30, 'สี่สิบ': 40, 'ห้าสิบ': 50, 'สิบ': 10 };
const NUM_RE = /(ยี่สิบ|สองสิบ|สามสิบ|สี่สิบ|ห้าสิบ|สิบ)?(เอ็ด|หนึ่ง|สอง|สาม(?!ารถ)|สี่|ห้า|หก|เจ็ด|แปด|เก้า)?/g;
const EN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45 };
export function thaiNums(s) {
  s = s.replace(/ทุ่มนึง|ทุ่มหนึ่ง/g, '1 ทุ่ม').replace(/(ชั่วโมง|ชม\.?)นึง/g, '1 $1').replace(/นาทีนึง/g, '1 นาที').replace(/ครึ่งชั่วโมง/g, '30 นาที');
  s = s.replace(NUM_RE, (m, t, u) => m ? ' ' + ((t ? TENS[t] : 0) + (u ? UNIT[u] : 0)) + ' ' : m);
  s = s.replace(/\b(forty five|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty)\b/g, w => EN[w]);
  return s.replace(/\s+/g, ' ').trim();
}

/* ---------- time parsing: returns {h,m} | {rel:ms} | null ---------- */
const ok = (h, m) => (h >= 0 && h <= 24 && m >= 0 && m < 60) ? { h: h % 24, m } : null;
export function parseTime(raw) {
  const s = thaiNums(raw.toLowerCase());
  let m = s.match(/(?:อีก|in)\s*(\d+)\s*(ชั่วโมง|ชม|นาที|hours?|hrs?|minutes?|mins?)(?:\s*(?:กับ|and)?\s*(\d+)\s*(?:นาที|minutes?|mins?))?/);
  if (m) {
    let ms = (/ชั่วโมง|ชม|hour|hr/.test(m[2]) ? 3600e3 : 60e3) * +m[1];
    if (m[3]) ms += +m[3] * 60e3; else if (/ครึ่ง/.test(s) && /ชั่วโมง|ชม/.test(m[2])) ms += 30 * 60e3;
    return { rel: ms };
  }
  if (/อีก\s*ชั่วโมง/.test(s)) return { rel: (/ครึ่ง/.test(s) ? 90 : 60) * 60e3 };
  m = s.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);
  if (m) { let h = +m[1]; if (/pm|p\.m|บ่าย|เย็น|ทุ่ม/.test(s) && h < 12) h += 12; if (/am|a\.m/.test(s) && h === 12) h = 0; return ok(h, +m[2]) }
  m = s.match(/(\d{1,2})\s*(am|pm|a\.m|p\.m|o'?clock)/);
  if (m) { let h = +m[1] % 12; if (m[2][0] === 'p') h += 12; if (m[2][0] === 'o' && h < 6) h += 12; return ok(h, 0) }
  const mins = +(s.match(/(\d+)\s*นาที/)?.[1] ?? (/ครึ่ง/.test(s) ? 30 : 0));
  if (/เที่ยงคืน/.test(s)) return ok(0, mins);
  if (/เที่ยง/.test(s) && !/บ่าย/.test(s)) return ok(12, mins);
  if ((m = s.match(/ตี\s*(\d{1,2})/))) return ok(+m[1], mins);
  if ((m = s.match(/บ่าย\s*(\d{1,2})|บ่าย\s*โมง/))) return ok(12 + +(m[1] || 1), mins);
  if ((m = s.match(/(\d{1,2})\s*ทุ่ม/))) return ok(18 + +m[1], mins);
  if ((m = s.match(/(\d{1,2})\s*โมง\s*(เช้า|เย็น)?/))) {
    let h = +m[1];
    if (m[2] === 'เย็น' && h < 12) h += 12; else if (!m[2] && h >= 1 && h <= 5) h += 12;
    return ok(h, mins);
  }
  if ((m = s.match(/(\d+)\s*(ชั่วโมง|ชม|นาที)/))) return { rel: +m[1] * (m[2] === 'นาที' ? 60e3 : 3600e3) };
  return null;
}

/* ---------- alarm sound: WAV in an <audio> element (plays even when WebAudio is muted on iPhone) ---------- */
function makeWav() {
  const sr = 22050, len = Math.round(sr * 1.3), buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
  const beeps = [[0, .16, 880], [.24, .4, 880], [.48, .72, 1318]];
  for (let i = 0; i < len; i++) {
    const t = i / sr; let x = 0;
    for (const [a, b, f] of beeps) if (t >= a && t < b) { const env = Math.min(1, (t - a) * 80, (b - t) * 80); x = Math.sin(2 * Math.PI * f * t) * .8 * env + Math.sin(4 * Math.PI * f * t) * .15 * env }
    v.setInt16(44 + i * 2, x * 32767, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export function createAlarms(J) {
  let alarms = load(KEY, []);
  let cfg = { shortcut: false, shortcutName: 'Jarvis Alarm', ...load(CFG, {}) };
  let ringing = null, ringT = 0, speakT = 0, ringStart = 0, wakeLock = null, bedT = 0;
  const audio = new Audio(); audio.loop = true; audio.preload = 'auto'; audio.src = makeWav();
  const panel = document.getElementById('alarmPanel'), ringEl = document.getElementById('alarmRing'), bed = document.getElementById('bedside');
  const save = () => { store(KEY, alarms); store(CFG, cfg); renderChip() };

  // must be called from a tap (the "start" button) so iPhone lets the page play sound later
  function unlock() { try { audio.muted = true; const p = audio.play(); p?.then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false }).catch(() => { audio.muted = false }) } catch (e) { } }

  const recentDaily = (a, now) => { const d = new Date(now); d.setHours(a.h, a.m, 0, 0); let t = d.getTime(); if (t > now) t -= 86400e3; return t };
  const nextTime = (a, now = Date.now()) => a.daily ? recentDaily(a, now) + 86400e3 : a.at;
  const fmt = (h, m) => pad(h) + ':' + pad(m);
  function whenText(a) {
    if (a.daily) return 'ทุกวัน';
    const d = new Date(a.at), today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 86400e3);
    return diff === 0 ? 'วันนี้' : diff === 1 ? 'พรุ่งนี้' : d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  const nextAlarm = () => alarms.filter(a => a.on).map(a => ({ a, t: nextTime(a) })).sort((x, y) => x.t - y.t)[0] || null;

  function add({ h, m, daily = false, label = '', at }) {
    const now = Date.now();
    const a = { id: 'a' + now.toString(36), h, m, daily, label, on: true };
    if (!daily) { if (at == null) { const d = new Date(); d.setHours(h, m, 0, 0); at = d.getTime(); if (at <= now + 5e3) at += 86400e3 } a.at = at; const dd = new Date(at); a.h = dd.getHours(); a.m = dd.getMinutes() }
    else a.fired = recentDaily(a, now);
    alarms.push(a); save(); renderPanel(); return a;
  }
  function toShortcut(a) {
    if (!cfg.shortcut || !J.isIOS) return;
    location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(cfg.shortcutName) + '&input=text&text=' + encodeURIComponent(fmt(a.h, a.m));
  }

  /* ---------- voice ---------- */
  async function fromText(s) {
    const p = parseTime(s);
    if (!p) { J.say(J.t('จะให้ปลุกกี่โมงครับ ลองพูดว่า ปลุก 7 โมงเช้า, ปลุกตีห้าครึ่ง หรือ ปลุกอีก 20 นาที', 'What time? Try "wake me at 7 am" or "alarm in 20 minutes".')); return }
    const daily = /ทุกวัน|every ?day|daily/.test(s);
    const label = (s.match(/(?:ว่า|เพื่อ|สำหรับ|label|for)\s+(.+)$/)?.[1] || '').replace(/ทุกวัน|every ?day|daily/g, '').trim().slice(0, 40);
    const a = 'rel' in p ? add({ at: Date.now() + p.rel, label }) : add({ h: p.h, m: p.m, daily, label });
    await J.say(J.t(`ตั้งปลุก${daily ? 'ทุกวัน' : whenText(a)} เวลา ${a.h} นาฬิกา ${a.m ? a.m + ' นาที' : 'ตรง'}แล้วครับ${cfg.shortcut && J.isIOS ? ' กำลังส่งไปตั้งในแอปนาฬิกาด้วย' : ' เปิดแอปค้างไว้นะครับ'}`,
      `Alarm set for ${fmt(a.h, a.m)}${daily ? ' every day' : ' ' + whenText(a)}.`));
    toShortcut(a);
  }
  function listSay() {
    const on = alarms.filter(a => a.on).sort((x, y) => nextTime(x) - nextTime(y));
    if (!on.length) { J.say(J.t('ตอนนี้ไม่มีปลุกที่ตั้งไว้ครับ', 'No alarms set.')); return }
    J.say(J.t('ตั้งปลุกไว้ ' + on.map(a => whenText(a) + ' ' + a.h + ' นาฬิกา' + (a.m ? ' ' + a.m + ' นาที' : '')).join(', ') + ' ครับ', 'Alarms: ' + on.map(a => fmt(a.h, a.m)).join(', ')));
  }
  function cancelAll() { alarms.forEach(a => a.on = false); save(); renderPanel(); J.say(J.t('ยกเลิกปลุกทั้งหมดแล้วครับ', 'All alarms off.')) }

  /* ---------- ringing ---------- */
  function check() {
    if (ringing) return;
    const now = Date.now(); let changed = false;
    for (const a of alarms) {
      if (!a.on) continue;
      const due = a.daily ? recentDaily(a, now) : a.at;
      if (now < due || a.fired === due) continue;
      a.fired = due; changed = true;
      if (!a.daily) a.on = false;
      if (now - due < WINDOW) { save(); renderPanel(); ring(a); return }
      J.log('j', J.t('พลาดปลุก ' + fmt(a.h, a.m) + ' ตอนที่แอปปิดอยู่', 'Missed alarm ' + fmt(a.h, a.m)));
    }
    if (changed) { save(); renderPanel() }
  }
  function ring(a) {
    ringing = a; ringStart = Date.now();
    exitBedside(true);
    ringEl.querySelector('.rt').textContent = fmt(a.h, a.m);
    ringEl.querySelector('.rl').textContent = a.label || J.t('ได้เวลาตื่นแล้ว', 'Time to wake up');
    ringEl.hidden = false; document.body.classList.add('ringing');
    audio.currentTime = 0; audio.volume = 1; audio.play().catch(() => { });
    const buzz = () => { try { navigator.vibrate?.([500, 250, 500]) } catch (e) { } };
    buzz(); ringT = setInterval(() => { buzz(); if (Date.now() - ringStart > 10 * 60e3) stop(true) }, 2000);
    const talk = () => { const d = new Date(); audio.pause(); J.say(J.t(`ตื่นได้แล้วครับ ตอนนี้ ${d.getHours()} นาฬิกา ${d.getMinutes()} นาที${a.label ? ' ' + a.label : ''}`, `Wake up. It's ${fmt(d.getHours(), d.getMinutes())}.`)).then(() => { if (ringing) audio.play().catch(() => { }) }) };
    speakT = setInterval(talk, 30e3); setTimeout(talk, 6000);
  }
  function quiet() { clearInterval(ringT); clearInterval(speakT); audio.pause(); ringEl.hidden = true; document.body.classList.remove('ringing'); ringing = null }
  function stop(auto) { if (!ringing) return false; quiet(); if (!auto) J.say(J.t('ปิดปลุกแล้วครับ ขอให้เป็นวันที่ดีนะครับ', 'Alarm off. Have a good day.')); return true }
  function snooze(min = 5) {
    if (!ringing) return false; const lbl = ringing.label; quiet();
    add({ at: Date.now() + min * 60e3, label: lbl || J.t('เลื่อนปลุก', 'Snooze') });
    J.say(J.t(`เลื่อนไปอีก ${min} นาทีครับ`, `Snoozing ${min} minutes.`)); return true;
  }
  function test() { audio.currentTime = 0; audio.play().catch(() => J.log('j', 'เล่นเสียงไม่ได้ แตะปุ่มอีกครั้ง')); setTimeout(() => { if (!ringing) audio.pause() }, 2600) }
  function chime() { if (ringing) return; audio.currentTime = 0; audio.play().catch(() => { }); setTimeout(() => { if (!ringing) audio.pause() }, 2600) }

  /* ---------- bedside mode ---------- */
  async function bedside() {
    close(); bed.hidden = false; document.body.classList.add('bed'); J.pauseCam();
    try { wakeLock = await navigator.wakeLock?.request('screen') } catch (e) { wakeLock = null }
    const tick = () => {
      const d = new Date(), n = nextAlarm();
      bed.querySelector('.bt').textContent = fmt(d.getHours(), d.getMinutes());
      bed.querySelector('.bd').textContent = d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' });
      bed.querySelector('.bn').textContent = n ? 'ปลุกถัดไป ' + whenText(n.a) + ' ' + fmt(n.a.h, n.a.m) + (n.a.label ? ' · ' + n.a.label : '') : 'ยังไม่ได้ตั้งปลุก';
      bed.querySelector('.bw').textContent = wakeLock ? 'หน้าจอจะเปิดค้างไว้ เสียบชาร์จไว้ด้วยนะ' : 'ตั้งเวลาล็อกจอเป็น "ไม่ใช้" ชั่วคราว (การตั้งค่า > จอภาพ) เพื่อให้แอปทำงานทั้งคืน';
    };
    tick(); clearInterval(bedT); bedT = setInterval(tick, 5000);
    J.say(J.t('เข้าโหมดข้างเตียงแล้วครับ แตะหน้าจอเพื่อออก', 'Bedside mode. Tap to exit.'));
  }
  function exitBedside(keepCam) {
    if (bed.hidden) return; bed.hidden = true; document.body.classList.remove('bed'); clearInterval(bedT);
    try { wakeLock?.release() } catch (e) { } wakeLock = null; J.resumeCam();
  }
  bed.addEventListener('click', () => exitBedside());
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    check();
    if (!bed.hidden && !wakeLock) try { wakeLock = await navigator.wakeLock?.request('screen') } catch (e) { }
  });

  /* ---------- panel ---------- */
  function renderChip() {
    const c = document.getElementById('alarmChip'), n = nextAlarm();
    if (!c) return; c.hidden = !n; if (n) c.textContent = '⏰ ' + fmt(n.a.h, n.a.m);
  }
  function renderPanel() {
    if (panel.hidden) return;
    const list = alarms.slice().sort((x, y) => (y.on - x.on) || (nextTime(x) - nextTime(y)));
    panel.innerHTML = `<header class="sh"><h2 class="o">ALARM</h2><button type="button" data-x="close">ปิด</button></header><div class="sbody">
      <form class="anew" data-x="addform">
        <label class="fld">เวลา<input type="time" id="aTime" value="07:00" required></label>
        <label class="fld">ชื่อ (ไม่ใส่ก็ได้)<input id="aLabel" maxlength="40" placeholder="เช่น ประชุม 9 โมง"></label>
        <label class="chk"><input type="checkbox" id="aDaily"> ปลุกทุกวัน</label>
        <button type="submit" class="primary wide">ตั้งปลุก</button>
      </form>
      <p class="hint">หรือสั่งด้วยเสียง: “ปลุก 6 โมงครึ่ง”, “ปลุกตีห้าทุกวัน”, “ปลุกอีก 20 นาที”, “ปลุกบ่ายสอง ว่า ประชุม”</p>
      <div class="alist">${list.length ? list.map(a => `<div class="arow${a.on ? '' : ' off'}">
          <div><b class="o">${fmt(a.h, a.m)}</b><span>${esc(whenText(a))}${a.label ? ' · ' + esc(a.label) : ''}</span></div>
          <label class="sw"><input type="checkbox" data-x="toggle" data-id="${a.id}"${a.on ? ' checked' : ''}><span></span><em class="vh">เปิดปลุก</em></label>
          <button type="button" class="ic" data-x="del" data-id="${a.id}" aria-label="ลบปลุก">✕</button></div>`).join('') : '<p class="empty">ยังไม่มีปลุก</p>'}</div>
      <div class="row2"><button type="button" class="primary" data-x="bed">โหมดข้างเตียง</button><button type="button" data-x="test">ทดสอบเสียงปลุก</button></div>
      <div class="notice"><b>ปลุกจะดังเฉพาะตอนแอปเปิดอยู่บนหน้าจอ</b> ถ้าล็อกจอหรือสลับไปแอปอื่น iPhone จะหยุดแอปไว้ คืนไหนจะใช้ปลุก ให้เปิด <b>โหมดข้างเตียง</b> แล้วเสียบชาร์จไว้ ถ้าเปิดแอปกลับมาภายใน 10 นาทีหลังเวลาปลุก จะดังให้ทันที</div>
      <h3 class="sub">ปลุกจริงด้วยแอปนาฬิกาของ iPhone</h3>
      <label class="chk"><input type="checkbox" data-x="sc"${cfg.shortcut ? ' checked' : ''}> ส่งเวลาปลุกไปตั้งในแอปนาฬิกาด้วย (ผ่านคำสั่งลัด)</label>
      <label class="fld">ชื่อคำสั่งลัด<input data-x="scname" value="${esc(cfg.shortcutName)}"></label>
      <details class="how"><summary>วิธีสร้างคำสั่งลัด (ทำครั้งเดียว)</summary><ol>
        <li>เปิดแอป <b>คำสั่งลัด</b> (Shortcuts) แตะ <b>+</b> แล้วตั้งชื่อว่า <b>${esc(cfg.shortcutName)}</b></li>
        <li>เพิ่มการทำงาน <b>รับวันที่จากข้อมูลเข้า</b> (Get Dates from Input) ให้รับ <b>ข้อมูลเข้าคำสั่งลัด</b></li>
        <li>เพิ่มการทำงาน <b>สร้างการปลุก</b> (Create Alarm) แล้วตั้งเวลาเป็น <b>วันที่</b> จากขั้นก่อนหน้า</li>
        <li>บันทึก แล้วกลับมาตั้งปลุกในจาวิส แอปคำสั่งลัดจะเปิดขึ้นมาตั้งปลุกให้ในแอปนาฬิกา ซึ่งดังได้แม้ล็อกจอหรือปิดเสียงอยู่</li>
      </ol><p class="hint">ชื่อเมนูอาจต่างกันเล็กน้อยตามเวอร์ชัน iOS ครั้งแรก iPhone จะถามขออนุญาต ให้กดอนุญาต</p></details>
    </div>`;
  }
  function open() { J.closeSheets(); panel.hidden = false; document.body.classList.add('sheet-open'); renderPanel(); panel.scrollTop = 0 }
  function close() { if (panel.hidden) return; panel.hidden = true; document.body.classList.remove('sheet-open') }
  panel.addEventListener('submit', e => {
    e.preventDefault();
    const [h, m] = panel.querySelector('#aTime').value.split(':').map(Number);
    if (Number.isNaN(h)) return;
    const a = add({ h, m, daily: panel.querySelector('#aDaily').checked, label: panel.querySelector('#aLabel').value.trim() });
    J.say(J.t(`ตั้งปลุก ${whenText(a)} ${fmt(a.h, a.m)} แล้วครับ`, `Alarm set for ${fmt(a.h, a.m)}.`)); toShortcut(a);
  });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'FORM') return;
    const x = b.dataset.x;
    if (x === 'close') close();
    else if (x === 'del') { alarms = alarms.filter(a => a.id !== b.dataset.id); save(); renderPanel() }
    else if (x === 'bed') bedside();
    else if (x === 'test') test();
  });
  panel.addEventListener('change', e => {
    const el = e.target, x = el.dataset.x;
    if (x === 'toggle') { const a = alarms.find(a => a.id === el.dataset.id); if (!a) return; a.on = el.checked; if (a.on) { if (a.daily) a.fired = recentDaily(a, Date.now()); else if (a.at <= Date.now()) { a.at = nextTime({ ...a, daily: true }) } } save(); renderPanel() }
    else if (x === 'sc') { cfg.shortcut = el.checked; save() }
    else if (x === 'scname') { cfg.shortcutName = el.value.trim() || 'Jarvis Alarm'; save(); renderPanel() }
  });

  setInterval(check, 1000); renderChip();
  return { fromText, listSay, cancelAll, stop, snooze, isRinging: () => !!ringing, open, close, bedside, exitBedside, unlock, chime, check };
}
