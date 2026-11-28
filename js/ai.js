// AI conversation: talks to Gemini (Google) or Claude (Anthropic) straight from the phone with the user's own API key.
// The key is kept in this device's storage and is sent only to the provider's API.

const KEY = 'jv-ai';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/';

export function createAI(J) {
  let cfg = { provider: 'gemini', geminiKey: '', geminiModel: '', claudeKey: '', claudeModel: 'claude-haiku-5-5', callMe: '', fallback: true, convo: true, models: [], ...load(KEY, {}) };
  let history = [], busy = false, status = '';
  const panel = document.getElementById('aiPanel');
  const save = () => store(KEY, cfg);
  const key = () => cfg.provider === 'claude' ? cfg.claudeKey : cfg.geminiKey;
  const configured = () => !!key() && (cfg.provider === 'claude' ? !!cfg.claudeModel : !!cfg.geminiModel);

  function system() {
    const d = new Date();
    return [
      'คุณคือ "จาวิส" (J.A.R.V.I.S.) ผู้ช่วย AI ที่อยู่ในแอปบนมือถือ บุคลิกสุภาพ ฉลาด มีอารมณ์ขันเล็กน้อยแบบจาวิสในไอรอนแมน',
      cfg.callMe ? `เรียกผู้ใช้ว่า "${cfg.callMe}"` : '',
      'คำตอบจะถูกอ่านออกเสียง: ตอบภาษาเดียวกับที่ผู้ใช้พูด สั้น กระชับ 1-3 ประโยค (ยาวขึ้นได้เฉพาะเมื่อผู้ใช้ขอให้อธิบายละเอียด) ไม่ใช้ markdown ไม่ใช้สัญลักษณ์ ไม่ใช้อีโมจิ ไม่ทำรายการหัวข้อ เขียนตัวเลขให้อ่านออกเสียงได้ ภาษาไทยลงท้ายด้วย "ครับ"',
      `เวลาปัจจุบัน: ${d.toLocaleString('th-TH', { dateStyle: 'full', timeStyle: 'short' })} (เขตเวลา ${Intl.DateTimeFormat().resolvedOptions().timeZone})`,
      'คุณไม่มีข้อมูลสด (ข่าว ราคา ผลบอล สภาพอากาศ) ถ้าถูกถามให้บอกตรงๆ และไม่แต่งข้อมูลขึ้นเอง',
      'ถ้าผู้ใช้ขอให้แอปทำงาน ให้ตอบสั้นๆ แล้วเพิ่มบรรทัดสุดท้ายรูปแบบ "CMD: <คำสั่ง>" ได้ไม่เกิน 1 บรรทัด โดยคำสั่งต้องเป็นหนึ่งในรูปแบบนี้: ' +
      ['ปลุก HH:MM', 'ปลุก HH:MM ทุกวัน', 'ปลุกอีก N นาที', 'ยกเลิกปลุก', 'จับเวลา N นาที', 'ถ่ายรูป', 'เปิดไฟฉาย', 'ปิดไฟฉาย', 'สภาพอากาศ', 'สลับกล้อง', 'ค้นหา <คำ>', 'ยูทูบ <คำ>', 'โหมดข้างเตียง', ...J.customPhrases()].join(' | ') +
      ' เช่น ผู้ใช้บอก "พรุ่งนี้ต้องตื่นหกโมงครึ่ง" ให้ตอบรับแล้วใส่ "CMD: ปลุก 06:30" ถ้าไม่ต้องทำอะไรห้ามใส่บรรทัด CMD'
    ].filter(Boolean).join('\n');
  }

  async function callClaude(msgs, signal) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.claudeKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: cfg.claudeModel, max_tokens: 600, system: system(), messages: msgs.map(m => ({ role: m.role, content: m.text })) })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
    return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
  }
  async function callGemini(msgs, signal) {
    const r = await fetch(GEMINI + 'models/' + encodeURIComponent(cfg.geminiModel) + ':generateContent?key=' + encodeURIComponent(cfg.geminiKey), {
      method: 'POST', signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system() }] }, contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })) })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
    return (j.candidates?.[0]?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
  }
  async function listGemini() {
    const r = await fetch(GEMINI + 'models?pageSize=200&key=' + encodeURIComponent(cfg.geminiKey));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
    const ver = n => +(n.match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(n => /^gemini/.test(n) && !/live|image|tts|audio|embed|vision|robotics|computer/.test(n))
      .sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || (/lite/.test(a) - /lite/.test(b)) || (/preview|exp/.test(a) - /preview|exp/.test(b)) || (ver(b) - ver(a)));
  }

  const clean = s => s.replace(/[*#_`>~]/g, '').replace(/\n{2,}/g, '\n').trim();
  async function ask(text, opts = {}) {
    if (!configured()) { await J.say(J.t('ยังไม่ได้ตั้งค่า AI ครับ ใส่ API key ในหน้าตั้งค่า AI ก่อนนะครับ', 'AI is not set up yet. Add an API key in AI settings.')); open(); return }
    if (busy) return;
    busy = true; J.hud('THINKING…'); J.thinking(true);
    history.push({ role: 'user', text });
    if (history.length > 16) history = history.slice(-16);
    while (history.length && history[0].role !== 'user') history.shift();
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30e3);
    try {
      const raw = cfg.provider === 'claude' ? await callClaude(history, ctl.signal) : await callGemini(history, ctl.signal);
      const cmd = raw.match(/^\s*CMD:\s*(.+)$/m)?.[1]?.trim();
      const answer = clean(raw.replace(/^\s*CMD:.*$/gm, '')) || J.t('รับทราบครับ', 'Understood.');
      history.push({ role: 'assistant', text: raw });
      J.thinking(false); busy = false;
      await J.say(answer);
      if (cmd) J.exec(cmd);
      else if (opts.voice && cfg.convo) J.followUp();
      return answer;
    } catch (e) {
      history.pop(); J.thinking(false); busy = false;
      const msg = e.name === 'AbortError' ? 'หมดเวลารอคำตอบ' : e.message;
      J.log('j', 'AI: ' + msg);
      J.say(J.t('เชื่อมต่อ AI ไม่สำเร็จครับ', 'Could not reach the AI.'));
    } finally { clearTimeout(to) }
  }
  function reset() { history = []; J.say(J.t('ล้างความจำบทสนทนาแล้วครับ เริ่มคุยใหม่ได้เลย', 'Conversation cleared.')) }

  /* ---------- settings panel ---------- */
  function render() {
    const g = cfg.provider === 'gemini';
    const models = cfg.models.length ? cfg.models : (cfg.geminiModel ? [cfg.geminiModel] : []);
    panel.innerHTML = `<header class="sh"><h2 class="o">AI CHAT</h2><button type="button" data-x="close">ปิด</button></header><div class="sbody">
      <p class="lead">ให้จาวิสคุยถามตอบได้ โดยใช้ AI ผ่าน API key ของคุณเอง คีย์เก็บไว้ในเครื่องนี้และส่งตรงไปที่ผู้ให้บริการเท่านั้น</p>
      <div class="prov">
        <label class="pcard"><input type="radio" name="prov" value="gemini" data-x="prov"${g ? ' checked' : ''}><b>Gemini</b><span>Google · มีโควตาฟรีสำหรับบางรุ่น</span></label>
        <label class="pcard"><input type="radio" name="prov" value="claude" data-x="prov"${g ? '' : ' checked'}><b>Claude</b><span>Anthropic · จ่ายตามการใช้งาน</span></label>
      </div>
      ${g ? `<label class="fld">Gemini API key <small>สร้างได้ที่ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></small>
          <input type="password" data-x="gkey" value="${esc(cfg.geminiKey)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="วางคีย์ที่นี่"></label>
        <button type="button" class="wide" data-x="fetch">ตรวจคีย์และโหลดรายชื่อรุ่น</button>
        <label class="fld">รุ่น AI<select data-x="gmodel">${models.length ? models.map(m => `<option${m === cfg.geminiModel ? ' selected' : ''}>${esc(m)}</option>`).join('') : '<option value="">กดตรวจคีย์ก่อน</option>'}</select></label>`
      : `<label class="fld">Claude API key <small>สร้างได้ที่ <a href="https://console.anthropic.com/" target="_blank" rel="noopener">Claude Console</a> ต้องเติมเครดิตก่อนใช้</small>
          <input type="password" data-x="ckey" value="${esc(cfg.claudeKey)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label>
        <label class="fld">รุ่น AI<input data-x="cmodel" value="${esc(cfg.claudeModel)}" autocapitalize="off" spellcheck="false"></label>`}
      <label class="fld">ให้จาวิสเรียกคุณว่า<input data-x="callme" value="${esc(cfg.callMe)}" maxlength="30" placeholder="เช่น บอส"></label>
      <label class="chk"><input type="checkbox" data-x="fallback"${cfg.fallback ? ' checked' : ''}> คำพูดที่ไม่ตรงกับคำสั่งไหน ส่งให้ AI ตอบ</label>
      <label class="chk"><input type="checkbox" data-x="convo"${cfg.convo ? ' checked' : ''}> โหมดสนทนา: ตอบเสร็จแล้วฟังต่อทันที ไม่ต้องเรียกชื่อ</label>
      ${status ? `<p class="err" role="status">${esc(status)}</p>` : ''}
      <div class="row2 foot"><button type="button" class="primary" data-x="test">ทดสอบคุย</button><button type="button" data-x="reset">ล้างบทสนทนา</button></div>
      <p class="hint">วิธีใช้: พูดว่า “จาวิส ถาม…” หรือพูดคำถามตรงๆ เช่น “จาวิส ทำไมท้องฟ้าเป็นสีฟ้า” ถ้าบอกให้ทำอะไร เช่น “พรุ่งนี้ปลุกหกโมงครึ่งนะ” จาวิสจะตั้งปลุกให้เอง พูดว่า “เริ่มคุยใหม่” เพื่อล้างความจำ</p>
      <button type="button" class="danger wide" data-x="forget">ลบคีย์ออกจากเครื่องนี้</button>
    </div>`;
  }
  function open() { J.closeSheets(); panel.hidden = false; document.body.classList.add('sheet-open'); status = ''; render(); panel.scrollTop = 0 }
  function close() { if (panel.hidden) return; panel.hidden = true; document.body.classList.remove('sheet-open') }

  panel.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    const x = b.dataset.x;
    if (x === 'close') close();
    else if (x === 'fetch') {
      if (!cfg.geminiKey) { status = 'วางคีย์ก่อนครับ'; render(); return }
      b.disabled = true; b.textContent = 'กำลังตรวจ…';
      try { cfg.models = await listGemini(); if (!cfg.models.includes(cfg.geminiModel)) cfg.geminiModel = cfg.models[0] || ''; save(); status = cfg.models.length ? 'คีย์ใช้ได้ เลือกรุ่นแรกให้แล้ว ถ้าใช้ไม่ได้ (โควตาเต็มหรือต้องจ่ายเงิน) ลองเปลี่ยนรุ่น' : 'คีย์ใช้ได้ แต่ไม่พบรุ่นที่คุยได้' }
      catch (err) { status = 'ตรวจคีย์ไม่ผ่าน: ' + err.message }
      render();
    }
    else if (x === 'test') { close(); ask(J.t('แนะนำตัวสั้นๆ ว่าช่วยอะไรได้บ้าง', 'Introduce yourself briefly.')) }
    else if (x === 'reset') reset();
    else if (x === 'forget') { if (b.dataset.armed) { cfg.geminiKey = ''; cfg.claudeKey = ''; cfg.models = []; cfg.geminiModel = ''; save(); status = 'ลบคีย์แล้ว'; render() } else { b.dataset.armed = 1; b.textContent = 'แตะอีกครั้งเพื่อยืนยัน' } }
  });
  panel.addEventListener('change', e => {
    const el = e.target, x = el.dataset.x;
    if (x === 'prov') { cfg.provider = el.value; save(); status = ''; render() }
    else if (x === 'gmodel') { cfg.geminiModel = el.value; save() }
    else if (x === 'fallback' || x === 'convo') { cfg[x] = el.checked; save() }
  });
  panel.addEventListener('input', e => {
    const el = e.target, x = el.dataset.x;
    if (x === 'gkey') cfg.geminiKey = el.value.trim();
    else if (x === 'ckey') cfg.claudeKey = el.value.trim();
    else if (x === 'cmodel') cfg.claudeModel = el.value.trim();
    else if (x === 'callme') cfg.callMe = el.value.trim();
    else return;
    save();
  });

  return { ask, reset, open, close, configured, fallbackOn: () => cfg.fallback && configured() };
}
