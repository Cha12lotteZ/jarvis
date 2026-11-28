// Command Studio — your own voice phrases, gesture bindings and multi-step routines.
// Everything is stored on this device (localStorage) and can be exported/imported as JSON.

const KEY_CMDS = 'jv-cmds', KEY_G = 'jv-gmap';

export const GESTURES = [
  { id: 'Open_Palm', icon: '✋', th: 'แบมือ' },
  { id: 'Victory', icon: '✌️', th: 'ชูสองนิ้ว' },
  { id: 'Thumb_Up', icon: '👍', th: 'ยกนิ้วโป้ง' },
  { id: 'Thumb_Down', icon: '👎', th: 'คว่ำนิ้วโป้ง' },
  { id: 'ILoveYou', icon: '🤟', th: 'ท่าเลิฟยู' }
];
const FIXED = { Pointing_Up: '☝️ POINT', Closed_Fist: '✊ GRAB' };

// built-in actions a routine or gesture can call: [id, Thai label, HUD code]
export const BUILTIN = [
  ['time', 'บอกเวลา', 'TIME'], ['date', 'บอกวันที่', 'DATE'], ['photo', 'ถ่ายรูป', 'SNAP'],
  ['camera', 'สลับกล้อง', 'CAM'], ['torchOn', 'เปิดไฟฉาย', 'LUX'], ['torchOff', 'ปิดไฟฉาย', 'LUX OFF'],
  ['weather', 'สภาพอากาศ', 'WX'], ['battery', 'แบตเตอรี่', 'PWR'], ['scan', 'โหมดสแกน', 'SCAN'],
  ['status', 'รายงานสถานะ', 'STATUS'], ['menu', 'เปิด/ปิดเมนู', 'MENU'], ['listen', 'ฟังคำสั่งเสียง', 'VOICE'],
  ['stop', 'หยุดทุกอย่าง', 'STOP'], ['alarms', 'นาฬิกาปลุก', 'ALARM'], ['bedside', 'โหมดข้างเตียง', 'NIGHT'],
  ['ai', 'ตั้งค่า AI', 'AI'], ['studio', 'เปิดสตูดิโอคำสั่ง', 'STUDIO']
];
const DEFAULT_G = { Open_Palm: 'builtin:menu', ILoveYou: 'builtin:listen', Victory: 'builtin:photo', Thumb_Up: 'builtin:status', Thumb_Down: 'builtin:stop' };

const STEP_TYPES = [
  ['say', 'พูดข้อความ'], ['ask', 'ถาม AI แล้วพูดคำตอบ'], ['action', 'ใช้คำสั่งในตัว'], ['timer', 'จับเวลา'], ['open', 'เปิดลิงก์ / แอป'],
  ['wait', 'รอ'], ['hud', 'แสดงข้อความบนจอ'], ['vibrate', 'สั่น']
];
const STEP_DEFAULT = {
  say: () => ({ type: 'say', text: '' }), ask: () => ({ type: 'ask', text: '' }), action: () => ({ type: 'action', id: 'time' }),
  timer: () => ({ type: 'timer', n: 5, unit: 'min' }), open: () => ({ type: 'open', url: 'https://' }),
  wait: () => ({ type: 'wait', sec: 3 }), hud: () => ({ type: 'hud', text: '' }), vibrate: () => ({ type: 'vibrate' })
};

const TEMPLATES = [
  { name: 'อรุณสวัสดิ์', phrases: ['อรุณสวัสดิ์', 'good morning'], menu: true,
    steps: [{ type: 'say', text: 'อรุณสวัสดิ์ครับ ตอนนี้เวลา {time}' }, { type: 'action', id: 'weather' }] },
  { name: 'โหมดโฟกัส', phrases: ['โหมดโฟกัส', 'เริ่มทำงาน', 'focus mode'], menu: true,
    steps: [{ type: 'hud', text: 'FOCUS 25:00' }, { type: 'say', text: 'เริ่มโหมดโฟกัส 25 นาที ขอให้ทำงานอย่างมีสมาธิครับ' }, { type: 'timer', n: 25, unit: 'min' }] },
  { name: 'เปิดเพลง', phrases: ['เปิดเพลง *', 'ขอเพลง *', 'play *'],
    steps: [{ type: 'say', text: 'เปิดเพลง {q} ให้แล้วครับ' }, { type: 'open', url: 'https://www.youtube.com/results?search_query={q}' }] },
  { name: 'พาไป', phrases: ['พาไป *', 'ไปที่ *', 'navigate to *'],
    steps: [{ type: 'say', text: 'กำลังเปิดแผนที่ไป {q} ครับ' }, { type: 'open', url: 'https://www.google.com/maps/search/?api=1&query={q}' }] },
  { name: 'อธิบายให้ฟัง', phrases: ['อธิบาย *', 'คืออะไร *', 'explain *'],
    steps: [{ type: 'ask', text: 'อธิบายเรื่อง {q} ให้เข้าใจง่ายใน 3 ประโยค' }] },
  { name: 'ศัพท์วันนี้', phrases: ['ศัพท์วันนี้', 'word of the day'], menu: true,
    steps: [{ type: 'ask', text: 'สอนคำศัพท์ภาษาอังกฤษระดับกลาง 1 คำ บอกความหมายภาษาไทยและตัวอย่างประโยคสั้นๆ 1 ประโยค' }] },
  { name: 'พักสายตา', phrases: ['พักสายตา', 'rest my eyes'],
    steps: [{ type: 'say', text: 'พักสายตา 20 วินาที มองไปไกลๆ นะครับ' }, { type: 'hud', text: 'REST 20s' }, { type: 'wait', sec: 20 }, { type: 'vibrate' }, { type: 'say', text: 'กลับมาทำงานต่อได้แล้วครับ' }] }
];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clone = o => JSON.parse(JSON.stringify(o));
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d } catch (e) { return d } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };
const PARTICLES = /\s*(หน่อย|ด้วย|ครับ|ค่ะ|คะ|นะ|จ้า|please)\s*$/;

// "เปิดเพลง *" -> regex that tolerates the spaces speech recognition inserts, * captures the rest
function compile(phrase) {
  const p = phrase.toLowerCase().trim();
  if (!p.replace(/[\s*]/g, '')) return null;
  const wild = p.includes('*');
  const body = p.split('*').map(x => [...x.replace(/\s+/g, '')].map(reEsc).join('\\s*')).join('\\s*(.*?)\\s*');
  return { re: new RegExp(body + (wild ? '$' : '')), score: p.replace(/[\s*]/g, '').length };
}

export function createStudio(J) {
  let cmds = load(KEY_CMDS, []);
  let gmap = { ...DEFAULT_G, ...load(KEY_G, {}) };
  let compiled = [], running = null;
  let view = 'list', draft = null, note = '';
  const root = document.getElementById('studio');
  const legend = document.getElementById('legend');

  function persist() {
    store(KEY_CMDS, cmds); store(KEY_G, gmap);
    compiled = cmds.filter(c => c.enabled !== false).flatMap(c => c.phrases.map(compile).filter(Boolean).map(x => ({ ...x, cmd: c })));
    renderTiles(); renderLegend();
  }

  /* ---------- matching and running ---------- */
  function match(s) {
    let best = null;
    for (const c of compiled) {
      const m = s.match(c.re);
      if (m && (!best || c.score > best.score)) best = { score: c.score, cmd: c.cmd, q: (m[1] || '').replace(PARTICLES, '').trim() };
    }
    return best;
  }
  function fill(str, q, url) {
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const vars = { q, time: d.getHours() + ':' + pad(d.getMinutes()), date: d.toLocaleDateString(J.getLang() === 'th' ? 'th-TH' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) };
    return String(str || '').replace(/\{(q|time|date)\}/g, (_, k) => url ? encodeURIComponent(vars[k]) : vars[k]);
  }
  async function step(st, q, job, name) {
    switch (st.type) {
      case 'say': if (st.text) await J.say(fill(st.text, q)); break;
      case 'ask': if (st.text) await J.ask(fill(st.text, q)); break;
      case 'action': J.ACT[st.id]?.(); await sleep(500); break;
      case 'timer': J.startTimer(Math.max(1, Math.round((+st.n || 1) * (st.unit === 'sec' ? 1 : st.unit === 'hr' ? 3600 : 60)))); await sleep(300); break;
      case 'open': {
        const u = fill(st.url, q, true);
        if (/^https?:\/\//i.test(u)) J.openLink(u, name); else if (u) location.href = u;
        break;
      }
      case 'wait': for (let i = 0; i < (+st.sec || 1) * 10 && !job.cancel; i++) await sleep(100); break;
      case 'hud': J.hud(fill(st.text, q)); break;
      case 'vibrate': J.vibrate([220, 120, 220]); break;
    }
  }
  async function run(cmd, q = '') {
    if (running) running.cancel = true;
    const job = { cancel: false }; running = job;
    J.log('j', '▸ ' + cmd.name + (q ? ' — ' + q : ''));
    for (const st of cmd.steps) { if (job.cancel) break; await step(st, q, job, cmd.name) }
    if (running === job) running = null;
  }
  const runById = id => { const c = cmds.find(x => x.id === id); if (c) run(c) };
  const cancel = () => { if (running) running.cancel = true };

  /* ---------- gestures ---------- */
  function target(g) {
    const v = gmap[g] || '';
    if (v.startsWith('builtin:')) { const id = v.slice(8), b = BUILTIN.find(x => x[0] === id); return b ? { fn: () => J.ACT[id]?.(), code: b[2], label: b[1] } : null }
    if (v.startsWith('custom:')) { const c = cmds.find(x => x.id === v.slice(7) && x.enabled !== false); return c ? { fn: () => run(c), code: c.name.slice(0, 12), label: c.name } : null }
    return null;
  }
  const gestureFn = g => target(g)?.fn || null;
  function gestureLabel(g) {
    if (FIXED[g]) return FIXED[g];
    const G = GESTURES.find(x => x.id === g), tg = target(g);
    return G ? G.icon + ' ' + (tg ? tg.code : '—') : '';
  }

  /* ---------- menu tiles and legend ---------- */
  function renderTiles() {
    if (!J.tiles) return;
    J.tiles.innerHTML = cmds.filter(c => c.menu && c.enabled !== false)
      .map(c => `<button class="tile" type="button" data-cmd="${esc(c.id)}"><i>MY</i>${esc(c.name)}</button>`).join('');
  }
  function renderLegend() {
    if (!legend) return;
    legend.innerHTML = GESTURES.map(g => `<span><b>${g.icon}</b> ${esc(target(g.id)?.label || 'ยังไม่ได้ตั้ง')}</span>`).join('') +
      '<span><b>☝️</b> ชี้ = เลื่อนเคอร์เซอร์</span><span><b>✊</b> กำมือแล้วลาก = หมุนโฮโลแกรม</span><span><b>🤏</b> สองมือจีบนิ้ว = ย่อ/ขยาย</span>';
  }

  /* ---------- studio UI ---------- */
  const tabs = () => `<nav class="stabs">${[['list', 'คำสั่งของฉัน'], ['gestures', 'ท่ามือ'], ['backup', 'สำรองข้อมูล']]
    .map(([v, l]) => `<button type="button" data-s="tab" data-v="${v}" aria-selected="${view === v || (view === 'edit' && v === 'list')}">${l}</button>`).join('')}</nav>`;
  const opt = (v, l, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`;
  const targetOptions = sel => opt('', 'ไม่ใช้', sel) +
    `<optgroup label="คำสั่งในตัว">${BUILTIN.map(b => opt('builtin:' + b[0], b[1], sel)).join('')}</optgroup>` +
    (cmds.length ? `<optgroup label="คำสั่งของฉัน">${cmds.map(c => opt('custom:' + c.id, c.name, sel)).join('')}</optgroup>` : '');
  const gestureOf = id => GESTURES.find(g => gmap[g.id] === 'custom:' + id);

  function listView() {
    const cards = cmds.map(c => {
      const g = gestureOf(c.id);
      return `<article class="scard${c.enabled === false ? ' off' : ''}">
        <div class="shead"><h3>${esc(c.name)}</h3>
          <label class="sw"><input type="checkbox" data-s="toggle" data-id="${esc(c.id)}"${c.enabled === false ? '' : ' checked'}><span></span><em class="vh">เปิดใช้</em></label></div>
        <p class="phr">${c.phrases.length ? c.phrases.map(p => '“' + esc(p) + '”').join(' · ') : '<i>ไม่มีคำพูด</i>'}</p>
        <p class="meta">${c.steps.length} ขั้นตอน${g ? ' · ' + g.icon + ' ' + g.th : ''}${c.menu ? ' · ปุ่มในเมนู' : ''}</p>
        <div class="row2"><button type="button" data-s="test" data-id="${esc(c.id)}">ทดสอบ</button><button type="button" data-s="edit" data-id="${esc(c.id)}">แก้ไข</button></div>
      </article>`;
    }).join('');
    return `<p class="lead">สร้างคำสั่งเสียงหรือท่ามือของคุณเอง แต่ละคำสั่งทำได้หลายขั้นตอนต่อกัน เช่น พูด → เช็กอากาศ → จับเวลา</p>
      <button type="button" class="primary wide" data-s="new">+ สร้างคำสั่งใหม่</button>
      ${cmds.length ? `<div class="cards">${cards}</div>` : '<p class="empty">ยังไม่มีคำสั่งของคุณ ลองเพิ่มจากตัวอย่างด้านล่าง แล้วกดแก้ไขให้เป็นแบบที่ชอบ</p>'}
      <h3 class="sub">ตัวอย่างพร้อมใช้</h3>
      <div class="tpls">${TEMPLATES.map((t, i) => `<div class="tpl"><div><b>${esc(t.name)}</b><span>“${esc(t.phrases[0])}”</span></div><button type="button" data-s="tpl" data-i="${i}">เพิ่ม</button></div>`).join('')}</div>`;
  }

  function stepFields(st, i) {
    const a = `data-i="${i}"`;
    switch (st.type) {
      case 'say': case 'hud': case 'ask': return `<input ${a} data-k="text" value="${esc(st.text)}" placeholder="${st.type === 'say' ? 'เช่น เปิดเพลง {q} ให้แล้วครับ' : st.type === 'ask' ? 'เช่น อธิบายคำว่า {q} แบบสั้นๆ' : 'เช่น FOCUS MODE'}">`;
      case 'action': return `<select ${a} data-k="id">${BUILTIN.filter(b => b[0] !== 'studio').map(b => opt(b[0], b[1], st.id)).join('')}</select>`;
      case 'timer': return `<div class="pair"><input ${a} data-k="n" type="number" min="1" inputmode="numeric" value="${esc(st.n)}"><select ${a} data-k="unit">${opt('sec', 'วินาที', st.unit)}${opt('min', 'นาที', st.unit)}${opt('hr', 'ชั่วโมง', st.unit)}</select></div>`;
      case 'open': return `<input ${a} data-k="url" type="url" inputmode="url" value="${esc(st.url)}" placeholder="https://… ใส่ {q} แทนคำที่พูด">`;
      case 'wait': return `<div class="pair"><input ${a} data-k="sec" type="number" min="1" inputmode="numeric" value="${esc(st.sec)}"><span class="unit">วินาที</span></div>`;
      default: return '<span class="unit">สั่นเครื่องสั้นๆ (Android)</span>';
    }
  }
  function editView() {
    const d = draft, g = gestureOf(d.id)?.id || d.gesture || '';
    return `<button type="button" class="back" data-s="back">‹ กลับ</button>
      <label class="fld">ชื่อคำสั่ง<input data-f="name" value="${esc(d.name)}" placeholder="เช่น โหมดออกกำลังกาย"></label>
      <label class="fld">คำพูดที่ใช้สั่ง <small>บรรทัดละ 1 แบบ · ใส่ * แทนคำที่เปลี่ยนได้ แล้วใช้ {q} ในขั้นตอน</small>
        <textarea data-f="phrases" rows="3" placeholder="เปิดเพลง *&#10;ขอเพลง *">${esc(d.phrases.join('\n'))}</textarea></label>
      <label class="fld">ท่ามือ <small>ท่าที่เลือกจะเปลี่ยนมาเรียกคำสั่งนี้แทนของเดิม</small>
        <select data-f="gesture">${opt('', 'ไม่ใช้ท่ามือ', g)}${GESTURES.map(x => opt(x.id, x.icon + ' ' + x.th + (gmap[x.id] && gmap[x.id] !== 'custom:' + d.id ? ' (ตอนนี้: ' + (target(x.id)?.label || '—') + ')' : ''), g)).join('')}</select></label>
      <label class="chk"><input type="checkbox" data-f="menu"${d.menu ? ' checked' : ''}> แสดงเป็นปุ่มในเมนู</label>
      <h3 class="sub">ขั้นตอน <small>ทำตามลำดับจากบนลงล่าง</small></h3>
      <ol class="steps">${d.steps.map((st, i) => `<li><div class="stop"><span class="num">${i + 1}</span>
          <select data-i="${i}" data-k="type">${STEP_TYPES.map(([v, l]) => opt(v, l, st.type)).join('')}</select>
          <button type="button" class="ic" data-s="up" data-i="${i}" aria-label="เลื่อนขึ้น"${i ? '' : ' disabled'}>↑</button>
          <button type="button" class="ic" data-s="down" data-i="${i}" aria-label="เลื่อนลง"${i < d.steps.length - 1 ? '' : ' disabled'}>↓</button>
          <button type="button" class="ic" data-s="delstep" data-i="${i}" aria-label="ลบขั้นตอน">✕</button></div>
          ${stepFields(st, i)}</li>`).join('')}</ol>
      <button type="button" class="wide" data-s="addstep">+ เพิ่มขั้นตอน</button>
      <p class="hint">ตัวแปรที่ใช้ได้: <code>{q}</code> คำที่พูดแทน * · <code>{time}</code> เวลาตอนนี้ · <code>{date}</code> วันนี้ · เปิดแอปอื่นได้ด้วยลิงก์ เช่น <code>tel:0812345678</code> หรือ <code>line://</code></p>
      ${note ? `<p class="err" role="alert">${esc(note)}</p>` : ''}
      <div class="row2 foot"><button type="button" data-s="testdraft">ทดสอบ</button><button type="button" class="primary" data-s="save">บันทึก</button></div>
      ${cmds.some(c => c.id === d.id) ? '<button type="button" class="danger wide" data-s="delete">ลบคำสั่งนี้</button>' : ''}`;
  }
  function gestureView() {
    return `<p class="lead">เลือกว่าแต่ละท่ามือจะสั่งอะไร ทำค้างไว้ประมาณครึ่งวินาทีเพื่อสั่ง ส่วนท่าชี้นิ้ว กำมือ และจีบนิ้ว สงวนไว้สำหรับเคอร์เซอร์และโฮโลแกรม</p>
      <div class="glist">${GESTURES.map(g => `<label class="grow"><span class="gi">${g.icon}</span><span class="gn">${g.th}</span>
        <select data-g="${g.id}">${targetOptions(gmap[g.id] || '')}</select></label>`).join('')}</div>
      <button type="button" class="wide" data-s="greset">คืนค่าท่ามือเริ่มต้น</button>`;
  }
  function backupView() {
    const data = JSON.stringify({ app: 'jarvis', v: 1, commands: cmds, gestures: gmap });
    return `<p class="lead">คำสั่งทั้งหมดเก็บไว้ในเครื่องนี้เท่านั้น ถ้าติดตั้งแอปไว้บนหน้าจอโฮมของ iPhone ข้อมูลในแอปจะแยกจากใน Safari ให้คัดลอกจากฝั่งหนึ่งไปนำเข้าอีกฝั่ง</p>
      <label class="fld">ข้อมูลสำรอง<textarea rows="4" readonly id="sExport">${esc(data)}</textarea></label>
      <button type="button" class="primary wide" data-s="copy">คัดลอกข้อมูลสำรอง</button>
      <label class="fld">นำเข้า <small>วางข้อมูลสำรอง คำสั่งที่ซ้ำกันจะถูกแทนที่</small><textarea rows="4" id="sImport" placeholder='{"app":"jarvis",…}'></textarea></label>
      <button type="button" class="wide" data-s="import">นำเข้า</button>
      ${note ? `<p class="err" role="status">${esc(note)}</p>` : ''}
      <button type="button" class="danger wide" data-s="wipe">ลบคำสั่งของฉันทั้งหมด</button>`;
  }
  let lastView = '';
  function render() {
    const body = view === 'edit' ? editView() : view === 'gestures' ? gestureView() : view === 'backup' ? backupView() : listView();
    root.innerHTML = `<header class="sh"><h2 class="o">COMMAND STUDIO</h2><button type="button" data-s="close">ปิด</button></header>${tabs()}<div class="sbody">${body}</div>`;
    if (view !== lastView) { root.scrollTop = 0; lastView = view }
  }

  function edit(c) { draft = clone(c); note = ''; view = 'edit'; render(); root.scrollTop = 0 }
  function validate(d) {
    if (!d.name.trim()) return 'ตั้งชื่อคำสั่งก่อนครับ';
    if (!d.phrases.length && !d.gesture && !gestureOf(d.id) && !d.menu) return 'ใส่คำพูดอย่างน้อย 1 แบบ หรือเลือกท่ามือ หรือให้แสดงเป็นปุ่มในเมนู';
    if (!d.steps.length) return 'เพิ่มขั้นตอนอย่างน้อย 1 ขั้นตอน';
    if (d.steps.some(s => s.type === 'open' && !/^[a-z][\w+.-]*:/i.test(s.url || ''))) return 'ลิงก์ต้องขึ้นต้นด้วย https:// หรือชื่อแอป เช่น tel:';
    return '';
  }
  function save() {
    const d = draft; d.name = d.name.trim(); d.phrases = d.phrases.map(p => p.trim()).filter(Boolean);
    note = validate(d); if (note) { render(); return }
    const g = d.gesture; delete d.gesture;
    if (g !== undefined) {
      for (const k in gmap) if (gmap[k] === 'custom:' + d.id) gmap[k] = DEFAULT_G[k] || '';
      if (g) gmap[g] = 'custom:' + d.id;
    }
    const i = cmds.findIndex(c => c.id === d.id);
    if (i < 0) cmds.push(d); else cmds[i] = d;
    persist(); J.say(J.t('บันทึกคำสั่ง ' + d.name + ' แล้วครับ', 'Saved ' + d.name + '.'));
    view = 'list'; note = ''; render();
  }
  function arm(btn, fn) {
    if (btn.dataset.armed) { fn(); return }
    btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = 'แตะอีกครั้งเพื่อยืนยัน';
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old } }, 3000);
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b || b.tagName === 'INPUT') return;
    const s = b.dataset.s, id = b.dataset.id, i = +b.dataset.i;
    if (s === 'close') close();
    else if (s === 'tab') { view = b.dataset.v; note = ''; render() }
    else if (s === 'back') { view = 'list'; note = ''; render() }
    else if (s === 'new') edit({ id: uid(), name: '', phrases: [], menu: false, enabled: true, steps: [STEP_DEFAULT.say()] });
    else if (s === 'tpl') { const t = clone(TEMPLATES[i]); edit({ id: uid(), enabled: true, menu: false, ...t }) }
    else if (s === 'edit') { const c = cmds.find(x => x.id === id); if (c) edit(c) }
    else if (s === 'test') runById(id);
    else if (s === 'testdraft') run({ ...draft, name: draft.name || 'ทดสอบ' }, J.t('ตัวอย่าง', 'sample'));
    else if (s === 'save') save();
    else if (s === 'addstep') { draft.steps.push(STEP_DEFAULT.say()); render() }
    else if (s === 'delstep') { draft.steps.splice(i, 1); render() }
    else if (s === 'up' || s === 'down') { const j = s === 'up' ? i - 1 : i + 1; [draft.steps[i], draft.steps[j]] = [draft.steps[j], draft.steps[i]]; render() }
    else if (s === 'delete') arm(b, () => {
      cmds = cmds.filter(c => c.id !== draft.id);
      for (const k in gmap) if (gmap[k] === 'custom:' + draft.id) gmap[k] = DEFAULT_G[k] || '';
      persist(); view = 'list'; render();
    });
    else if (s === 'greset') { gmap = { ...DEFAULT_G }; persist(); render() }
    else if (s === 'copy') {
      const ta = root.querySelector('#sExport');
      const fallback = () => { ta.focus(); ta.select(); b.textContent = 'เลือกข้อความแล้ว กดคัดลอกเองได้เลย' };
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(() => { b.textContent = 'คัดลอกแล้ว ✓' }, fallback); else fallback();
    }
    else if (s === 'import') {
      try {
        const d = JSON.parse(root.querySelector('#sImport').value);
        if (d.app !== 'jarvis' || !Array.isArray(d.commands)) throw 0;
        const ok = d.commands.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.phrases) && Array.isArray(c.steps));
        for (const c of ok) { const k = cmds.findIndex(x => x.id === c.id); if (k < 0) cmds.push(c); else cmds[k] = c }
        if (d.gestures && typeof d.gestures === 'object') for (const g of GESTURES) if (typeof d.gestures[g.id] === 'string') gmap[g.id] = d.gestures[g.id];
        persist(); note = 'นำเข้า ' + ok.length + ' คำสั่งเรียบร้อย';
      } catch (err) { note = 'ข้อมูลไม่ถูกต้อง ลองคัดลอกข้อมูลสำรองมาใหม่ทั้งหมด' }
      render();
    }
    else if (s === 'wipe') arm(b, () => { cmds = []; gmap = { ...DEFAULT_G }; persist(); note = 'ลบคำสั่งของฉันทั้งหมดแล้ว'; render() });
  });
  const onField = e => {
    const el = e.target;
    if (el.dataset.s === 'toggle') { const c = cmds.find(x => x.id === el.dataset.id); if (c) { c.enabled = el.checked; persist(); el.closest('.scard')?.classList.toggle('off', !el.checked) } return }
    if (el.dataset.g) { gmap[el.dataset.g] = el.value; persist(); return }
    if (!draft || view !== 'edit') return;
    const f = el.dataset.f, k = el.dataset.k;
    if (f === 'phrases') draft.phrases = el.value.split('\n');
    else if (f === 'menu') draft.menu = el.checked;
    else if (f) draft[f] = el.value;
    else if (k) {
      const st = draft.steps[+el.dataset.i]; if (!st) return;
      if (k === 'type') { if (e.type === 'change') { draft.steps[+el.dataset.i] = STEP_DEFAULT[el.value](); render() } return }
      st[k] = el.type === 'number' ? +el.value : el.value;
    }
  };
  root.addEventListener('input', onField);
  root.addEventListener('change', onField);

  function open() { J.closeSheets?.(); view = 'list'; note = ''; root.hidden = false; document.body.classList.add('sheet-open'); render() }
  function close() { if (root.hidden) return; root.hidden = true; document.body.classList.remove('sheet-open'); draft = null }
  const phrases = () => cmds.filter(c => c.enabled !== false).flatMap(c => c.phrases).slice(0, 24);

  persist();
  return { match, run, runById, cancel, phrases, gestureFn, gestureLabel, open, close, isOpen: () => !root.hidden };
}
