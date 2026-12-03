/* تعليم مصر — teacher management v1. All data device-local (localStorage tm_data).
   Trial 3 days then subscription (manual receipt via WhatsApp, Gymawy pattern). */
'use strict';
var TMKEY = 'tm_data', TMMETA = 'tm_meta';
var OWNER_WA = '201128465341'; /* site owner WhatsApp for subscriptions */
var TRIAL_DAYS = 3, PRICE = 99; /* EGP / month */
var FREE_MODE = true; /* pilot: fully free. Flip to false to bring back trial + paywall. */
var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var WDAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعه', 'السبت'];
var GRADES = ['أولى ابتدائي', 'تانية ابتدائي', 'تالته ابتدائي', 'رابعة ابتدائي', 'خامسة ابتدائي', 'سادسة ابتدائي',
  'أولى إعدادي', 'تانية إعدادي', 'تالته إعدادي', 'أولى ثانوي', 'تانية ثانوي', 'تالته ثانوي'];

var DB = null, CUR = 1, ATT = null; /* ATT = {sid, date} attendance being edited */
var PM = null; /* payments month view 'YYYY-MM' */

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function $(id) { return document.getElementById(id); }
function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function monthKey(d) { return d.slice(0, 7); }
function monthAr(mk) { var p = mk.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
function uid() { return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function load() {
  try { DB = JSON.parse(localStorage.getItem(TMKEY) || 'null'); } catch (e) { DB = null; }
  if (!DB || typeof DB !== 'object') DB = null;
  if (!DB) DB = { students: [], sessions: [], att: {}, pay: {}, settings: { name: '', subject: '' } };
  if (!DB.students) DB.students = [];
  if (!DB.sessions) DB.sessions = [];
  if (!DB.att) DB.att = {};
  if (!DB.pay) DB.pay = {};
  if (!DB.exams) DB.exams = [];
  if (!DB.settings) DB.settings = { name: '', subject: '' };
}
function save() { try { localStorage.setItem(TMKEY, JSON.stringify(DB)); } catch (e) {} }

function meta() {
  var m = null;
  try { m = JSON.parse(localStorage.getItem(TMMETA) || 'null'); } catch (e) {}
  if (!m) { m = { t0: todayISO(), pro: false }; try { localStorage.setItem(TMMETA, JSON.stringify(m)); } catch (e) {} }
  return m;
}
function trialLeft() {
  var m = meta(), t0 = new Date(m.t0 + 'T12:00:00').getTime();
  var gone = Math.floor((Date.now() - t0) / 864e5);
  return Math.max(0, TRIAL_DAYS - gone);
}
function isPro() { return meta().pro === true; }
function unlocked() { return FREE_MODE || isPro() || trialLeft() > 0; }
function demoPro() { var m = meta(); m.pro = true; try { localStorage.setItem(TMMETA, JSON.stringify(m)); } catch (e) {} tab(CUR); }

/* ---------- phones & WhatsApp ---------- */
function normPhone(p) {
  var d = String(p || '').replace(/\D/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('0') === 0) d = '2' + d;
  if (d.indexOf('20') !== 0 && d.length === 10) d = '20' + d;
  return d;
}
function waLink(phone, text) { return 'https://wa.me/' + normPhone(phone) + '?text=' + encodeURIComponent(text); }

/* ---------- lookups ---------- */
function stById(id) { for (var i = 0; i < DB.students.length; i++) if (DB.students[i].id === id) return DB.students[i]; return null; }
function sessById(id) { for (var i = 0; i < DB.sessions.length; i++) if (DB.sessions[i].id === id) return DB.sessions[i]; return null; }
function sessToday() {
  var wd = new Date().getDay(), out = [];
  DB.sessions.forEach(function (s) { if ((s.days || []).indexOf(wd) >= 0) out.push(s); });
  out.sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
  return out;
}
function attGet(sid, date) { return (DB.att[sid] && DB.att[sid][date]) || null; }
function payGet(mk, sid) { return (DB.pay[mk] && DB.pay[mk][sid]) || null; }
function monthStats(mk) {
  var coll = 0, exp = 0;
  DB.students.forEach(function (s) {
    exp += +s.fee || 0;
    var p = payGet(mk, s.id);
    if (p && p.paid) coll += +p.amount || +s.fee || 0;
  });
  return { coll: coll, exp: exp };
}

/* ---------- messages ---------- */
function msgAttend(st, sess, topic, date, present) {
  var t = 'أهلًا بحضرتك 🌟\n';
  var d = new Date(date + 'T12:00:00');
  if (present) {
    t += 'ابنك/ابنتك ' + st.name + ' حضر(ت) حصة ' + (DB.settings.subject || sess.name) + ' النهارده ' + WDAYS[d.getDay()] + ' ' + date.split('-').reverse().join('/') + ' ✅';
    if (topic) t += '\n📖 الدرس: ' + topic;
  } else {
    t += 'ابنك/ابنتك ' + st.name + ' اتغيب(ت) عن حصة ' + (DB.settings.subject || sess.name) + ' النهارده ' + WDAYS[d.getDay()] + ' ' + date.split('-').reverse().join('/') + ' ⚠️';
    t += '\nلو في ظرف، كلمنا نعوّضها في أقرب وقت.';
  }
  if (DB.settings.name) t += '\n— ' + DB.settings.name;
  return t;
}
function msgLatePay(st, mk) {
  return 'أهلًا بحضرتك 🌹\nتذكير لطيف بشهرية ' + monthAr(mk) + ' لابنك/ابنتك ' + st.name +
    ' (' + (+st.fee || 0) + ' جنيه).\nشكرًا لتعاونكم 🙏' + (DB.settings.name ? '\n— ' + DB.settings.name : '');
}

/* ---------- router ---------- */
function tab(n) {
  CUR = n;
  if (!unlocked() && n !== 5) { drawLock(); setNav(0); return; }
  ATT = null;
  if (n === 1) drawDash();
  else if (n === 2) drawStudents();
  else if (n === 3) drawSessions();
  else if (n === 4) drawPayments();
  else if (n === 5) drawAccount();
  else if (n === 6) drawExams();
  setNav(n);
}
function setNav(n) {
  var bs = document.querySelectorAll('#bnav button');
  for (var i = 0; i < bs.length; i++) bs[i].className = (+bs[i].getAttribute('data-t') === n) ? 'on' : '';
}

/* ---------- lock / paywall ---------- */
function drawLock() {
  var m = meta();
  $('app').innerHTML = '<div class="lockwrap"><div class="lock">' +
    '<div style="font-size:44px">🎓</div>' +
    '<h2>خلصت التجربة المجانية</h2>' +
    '<p class="mute">اشترك عشان تكمّل تنظيم طلبك وحصصك وفلوسك.<br>الاشتراك: <b style="color:var(--acc)">' + PRICE + ' جنيه في الشهر</b> بس.</p>' +
    '<div class="card" style="background:var(--soft);text-align:right;font-size:14px;margin:14px 0">' +
    '1️⃣ حوّل ' + PRICE + ' جنيه فودافون كاش على الرقم اللي هيبعتهولك.<br>' +
    '2️⃣ ابعت صورة التحويل على واتساب.<br>' +
    '3️⃣ هيوصلك كود التفعيل فورًا.</div>' +
    '<a class="btn wa" href="' + waLink(OWNER_WA, 'أهلًا، عايز أشترك في تعليم مصر (' + PRICE + ' جنيه/شهر). رقم نسختي: ' + installId() ) + '" target="_blank" rel="noopener">اشترك عبر واتساب 💬</a>' +
    '<div style="margin-top:14px;text-align:right"><label>كود التفعيل</label>' +
    '<input id="actCode" placeholder="اكتب الكود اللي وصلك" style="text-align:center"></div>' +
    '<button class="btn" onclick="activate()">فعّل الاشتراك</button>' +
    '<p id="actMsg" class="mute" style="margin-top:8px"></p></div></div>';
}
function installId() {
  var m = meta();
  if (!m.iid) { m.iid = 'TM-' + Math.random().toString(36).slice(2, 7).toUpperCase(); try { localStorage.setItem(TMMETA, JSON.stringify(m)); } catch (e) {} }
  return m.iid;
}
function actCodeFor(iid) {
  /* simple offline code: sum of chars, owner-side computable */
  var s = 0, raw = String(iid).replace(/[^A-Z0-9]/gi, '');
  for (var i = 0; i < raw.length; i++) s = (s + raw.charCodeAt(i) * (i + 3)) % 9973;
  return 'TM' + s + raw.length;
}
function activate() {
  var v = ($('actCode').value || '').trim();
  if (v === actCodeFor(installId())) {
    var m = meta(); m.pro = true;
    try { localStorage.setItem(TMMETA, JSON.stringify(m)); } catch (e) {}
    tab(1);
  } else $('actMsg').textContent = 'الكود غلط. تأكد منه أو ابعتلنا واتساب.';
}

/* ---------- dashboard ---------- */
function setHeader(title, sub) {
  var t = $('httl'), s = $('hsub');
  if (t && title) t.textContent = title;
  if (s) s.textContent = sub || '';
}
function fmtTime12(t) {
  if (!t) return '';
  var p = t.split(':'), h = +p[0], m = p[1];
  var am = h < 12;
  h = h % 12 || 12;
  return h + ':' + m + ' ' + (am ? 'ص' : 'م');
}
var DAYOFF = 0; /* dashboard day offset from today */
function dayISO(off) { var d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dayLabel(off) {
  if (off === 0) return 'النهارده';
  if (off === 1) return 'بكره';
  if (off === -1) return 'إمبارح';
  var d = new Date(); d.setDate(d.getDate() + off);
  return WDAYS[d.getDay()] + ' ' + dayISO(off).split('-').reverse().join('/');
}
function dayNav(off) { DAYOFF = Math.max(-14, Math.min(14, off)); drawDash(); }
function sessForDate(dateISO) {
  var wd = new Date(dateISO + 'T12:00:00').getDay(), out = [];
  DB.sessions.forEach(function (s) { if ((s.days || []).indexOf(wd) >= 0) out.push(s); });
  out.sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
  return out;
}
function sessStatus(s, dateISO) {
  var a = attGet(s.id, dateISO);
  if (a) return 'done';
  var now = new Date(), d = new Date(dateISO + 'T' + (s.time || '23:59') + ':00');
  return d.getTime() < now.getTime() ? 'past' : 'next';
}
function drawDash() {
  var name = DB.settings.name || 'أستاذ';
  var mk = monthKey(todayISO()), st = monthStats(mk);
  var t = dayISO(DAYOFF), list = sessForDate(t);
  var dd = new Date(t + 'T12:00:00');
  setHeader('أهلًا يا ' + name, WDAYS[new Date().getDay()] + '، ' + todayISO().split('-').reverse().join('/'));
  var h = '';
  if (!FREE_MODE && !isPro()) h += '<div class="tbanner">🎁 متبقّي <b>' + trialLeft() + '</b> يوم من التجربة المجانية · <a href="#" onclick="tab(5);return false">اشترك</a></div>';
  h += '<div class="mnav"><button onclick="dayNav(DAYOFF-1)">‹</button><b>' + dayLabel(DAYOFF) + '</b><button onclick="dayNav(DAYOFF+1)">›</button></div>';
  if (!list.length) h += '<div class="card empty">مفيش حصص في اليوم ده 🎉<br><br><button class="btn sm" onclick="tab(3)">+ ضيف حصة جديدة</button></div>';
  else h += '<div class="tl">';
  list.forEach(function (s) {
    var stt = sessStatus(s, t);
    var pill = stt === 'done' ? '<span class="pill ok">اتسجّل ✓</span>' : stt === 'past' ? '<span class="pill no">فاتت</span>' : '<span class="pill mid">جاية</span>';
    var btn = stt === 'done' ? '<button class="btn out" onclick="openAtt(\'' + s.id + '\',\'' + t + '\')">📤 التقارير</button>'
      : '<button class="btn" onclick="openAtt(\'' + s.id + '\',\'' + t + '\')">سجّل الحضور</button>';
    var tp = fmtTime12(s.time).split(' ');
    h += '<div class="tlitem ' + stt + '"><div class="tltime"><b>' + esc(tp[0]) + '</b><i>' + esc(tp[1] || '') + '</i></div>' +
      '<div class="card hero">' +
      '<div class="row" style="justify-content:space-between"><span class="hname" style="margin:0">' + esc(s.name) + '</span>' + pill + '</div>' +
      '<div class="hsub">' + (s.studentIds || []).length + ' طالب</div>' + btn + '</div></div>';
  });
  if (list.length) h += '</div>';
  var pct = st.exp ? Math.round(st.coll / st.exp * 100) : 0;
  h += '<div class="secttl">شهرية ' + MONTHS[new Date().getMonth()] + '</div>' +
    '<div class="card" onclick="tab(4)" style="cursor:pointer">' +
    '<div class="row" style="justify-content:space-between"><b style="font-size:15px">اتحصّل ' + st.coll.toLocaleString('en') + ' من ' + st.exp.toLocaleString('en') + ' ج</b><span class="mute" style="font-size:13px">' + pct + '٪</span></div>' +
    '<div class="prog"><i style="width:' + pct + '%"></i></div>' +
    '<small class="mute">' + (DB.students.length - lateStudents(mk).length) + ' من ' + DB.students.length + ' دفعوا · دوس للتفاصيل</small></div>';
  $('app').innerHTML = '<img class="cover" src="cover-1.png" alt="">' + h;
}
function lateStudents(mk) {
  return DB.students.filter(function (s) { var p = payGet(mk, s.id); return !(p && p.paid); });
}

/* ---------- students ---------- */
var EDIT_ST = null;
function drawStudents() {
  var h = '<div class="tabhdr"><h2>الطلبة (' + DB.students.length + ')</h2><button class="btn sm" onclick="stForm()">+ طالب جديد</button></div>';
  if (!DB.students.length) {
    h += '<div class="card empty">لسه مفيش طلبة.<br>ضيف أول طالب وابدأ نظّم شغلك 💪</div>';
  }
  DB.students.forEach(function (s) {
    h += '<div class="card srow"><div class="grow"><b>' + esc(s.name) + '</b><br>' +
      '<small class="mute">' + esc(s.grade || '') + ' · ' + (+s.fee || 0) + ' ج/شهر · ولي الأمر: ' + esc(s.phone || '-') + '</small></div>' +
      '<button class="iconbtn" title="تعديل" onclick="stForm(\'' + s.id + '\')">✏️</button>' +
      '<button class="iconbtn" title="حذف" onclick="stDel(\'' + s.id + '\')">🗑</button></div>';
  });
  $('app').innerHTML = '<img class="cover" src="cover-2.png" alt="">' + h;
}
function stForm(id) {
  EDIT_ST = id || null;
  var s = id ? stById(id) : { name: '', grade: '', phone: '', fee: '' };
  var gopts = '<option value="">اختار السنة</option>';
  GRADES.forEach(function (g) { gopts += '<option' + (s.grade === g ? ' selected' : '') + '>' + g + '</option>'; });
  $('app').innerHTML = '<button class="backbtn" onclick="drawStudents()">‹ رجوع</button>' +
    '<div class="card"><h2>' + (id ? 'تعديل طالب' : 'طالب جديد') + '</h2>' +
    '<label>اسم الطالب</label><input id="stName" value="' + esc(s.name) + '" placeholder="مثال: يوسف أحمد">' +
    '<label>السنة الدراسية</label><select id="stGrade">' + gopts + '</select>' +
    '<label>موبايل ولي الأمر (واتساب)</label><input id="stPhone" inputmode="tel" value="' + esc(s.phone) + '" placeholder="01xxxxxxxxx">' +
    '<label>الشهرية (جنيه)</label><input id="stFee" inputmode="numeric" value="' + esc(s.fee) + '" placeholder="مثال: 300">' +
    '<button class="btn" onclick="stSave()">' + (id ? 'احفظ التعديل' : 'ضيف الطالب') + '</button>' +
    '<p id="stMsg" class="mute" style="margin-top:8px"></p></div>';
}
function stSave() {
  var name = $('stName').value.trim(), phone = $('stPhone').value.trim(), fee = $('stFee').value.trim(), grade = $('stGrade').value;
  if (!name) { $('stMsg').textContent = 'اكتب اسم الطالب.'; return; }
  if (phone && normPhone(phone).length < 11) { $('stMsg').textContent = 'رقم الموبايل مش كامل.'; return; }
  if (EDIT_ST) {
    var s = stById(EDIT_ST);
    if (s) { s.name = name; s.grade = grade; s.phone = phone; s.fee = +fee || 0; }
  } else DB.students.push({ id: uid(), name: name, grade: grade, phone: phone, fee: +fee || 0 });
  save(); drawStudents();
}
function stDel(id) {
  var s = stById(id);
  if (!s) return;
  if (!confirm('امسح الطالب "' + s.name + '"؟ سجلاته هتفضل محفوظة.')) return;
  DB.students = DB.students.filter(function (x) { return x.id !== id; });
  save(); drawStudents();
}

/* ---------- sessions ---------- */
var EDIT_SS = null;
function drawSessions() {
  var h = '<div class="tabhdr"><h2>الحصص الأسبوعية</h2><button class="btn sm" onclick="ssForm()">+ حصة جديدة</button></div>';
  if (!DB.sessions.length) h += '<div class="card empty">لسه مفيش حصص.<br>ضيف مواعيد حصصك الأسبوعية وهتظهرلك في الرئيسية كل يوم 📅</div>';
  var byDay = {};
  DB.sessions.forEach(function (s) { (s.days || []).forEach(function (d) { (byDay[d] = byDay[d] || []).push(s); }); });
  WDAYS.forEach(function (wd, d) {
    if (!byDay[d]) return;
    byDay[d].sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
    h += '<div class="card"><h2>' + wd + '</h2>';
    byDay[d].forEach(function (s) {
      h += '<div class="srow"><div class="grow"><b>' + esc(s.name) + '</b><br><small class="mute">🕐 ' + esc(s.time || '') + ' · ' + (s.studentIds || []).length + ' طالب</small></div>' +
        '<button class="btn sm" onclick="openAtt(\'' + s.id + '\')">حضور</button>' +
        '<button class="iconbtn" onclick="ssForm(\'' + s.id + '\')">✏️</button>' +
        '<button class="iconbtn" onclick="ssDel(\'' + s.id + '\')">🗑</button></div>';
    });
    h += '</div>';
  });
  $('app').innerHTML = '<img class="cover" src="cover-3.png" alt="">' + h;
}
function ssForm(id) {
  EDIT_SS = id || null;
  var s = id ? sessById(id) : { name: '', days: [], time: '', studentIds: [] };
  if (!DB.students.length) { alert('ضيف طلبة الأول من صفحة الطلبة.'); return; }
  var dopts = '';
  WDAYS.forEach(function (w, d) { dopts += '<label class="chk" style="display:inline-flex;margin-inline-end:6px"><input type="checkbox" class="ssDay" value="' + d + '"' + ((s.days || []).indexOf(d) >= 0 ? ' checked' : '') + '>' + w + '</label>'; });
  var stu = '';
  DB.students.forEach(function (st) {
    stu += '<label class="chk"><input type="checkbox" class="ssStu" value="' + st.id + '"' + ((s.studentIds || []).indexOf(st.id) >= 0 ? ' checked' : '') + '>' + esc(st.name) + ' <small class="mute">(' + esc(st.grade || '') + ')</small></label>';
  });
  $('app').innerHTML = '<button class="backbtn" onclick="drawSessions()">‹ رجوع</button>' +
    '<div class="card"><h2>' + (id ? 'تعديل حصة' : 'حصة جديدة') + '</h2>' +
    '<label>اسم الحصة / المجموعة</label><input id="ssName" value="' + esc(s.name) + '" placeholder="مثال: تالتة ثانوي — مجموعة أ">' +
    '<label>أيام الحصة</label><div style="margin-bottom:10px">' + dopts + '</div>' +
    '<label>الميعاد</label><input id="ssTime" type="time" value="' + esc(s.time || '') + '">' +
    '<label>الطلبة في الحصة</label>' + stu +
    '<button class="btn" style="margin-top:8px" onclick="ssSave()">' + (id ? 'احفظ التعديل' : 'ضيف الحصة') + '</button>' +
    '<p id="ssMsg" class="mute" style="margin-top:8px"></p></div>';
}
function ssSave() {
  var name = $('ssName').value.trim(), time = $('ssTime').value;
  var days = [], stu = [];
  document.querySelectorAll('.ssDay:checked').forEach(function (c) { days.push(+c.value); });
  document.querySelectorAll('.ssStu:checked').forEach(function (c) { stu.push(c.value); });
  if (!name) { $('ssMsg').textContent = 'اكتب اسم الحصة.'; return; }
  if (!days.length) { $('ssMsg').textContent = 'اختار يوم واحد على الأقل.'; return; }
  if (!stu.length) { $('ssMsg').textContent = 'اختار طالب واحد على الأقل.'; return; }
  if (EDIT_SS) {
    var s = sessById(EDIT_SS);
    if (s) { s.name = name; s.days = days; s.time = time; s.studentIds = stu; }
  } else DB.sessions.push({ id: uid(), name: name, days: days, time: time, studentIds: stu });
  save(); drawSessions();
}
function ssDel(id) {
  var s = sessById(id);
  if (!s) return;
  if (!confirm('امسح حصة "' + s.name + '"؟ سجل حضورها هيتمسح.')) return;
  DB.sessions = DB.sessions.filter(function (x) { return x.id !== id; });
  delete DB.att[id];
  save(); drawSessions();
}

/* ---------- attendance ---------- */
function openAtt(sid, date) {
  ATT = { sid: sid, date: date || todayISO() };
  drawAtt();
}
function drawAtt() {
  var s = sessById(ATT.sid);
  if (!s) { drawSessions(); return; }
  var rec = attGet(ATT.sid, ATT.date) || { p: [], topic: '' };
  var d = new Date(ATT.date + 'T12:00:00');
  var h = '<button class="backbtn" onclick="drawSessions()">‹ رجوع</button>' +
    '<div class="card"><h2>حضور: ' + esc(s.name) + '</h2>' +
    '<p class="mute">' + WDAYS[d.getDay()] + ' ' + ATT.date.split('-').reverse().join('/') + '</p>' +
    '<label style="margin-top:8px">التاريخ</label><input type="date" id="attDate" value="' + ATT.date + '" onchange="ATT.date=this.value;drawAtt()">';
  (s.studentIds || []).forEach(function (sid) {
    var st = stById(sid);
    if (!st) return;
    var on = rec.p.indexOf(sid) >= 0;
    h += '<div class="srow"><div class="grow"><b>' + esc(st.name) + '</b></div>' +
      '<button class="attbtn ' + (on ? 'on' : '') + '" onclick="attTgl(\'' + sid + '\',1)">✓</button>' +
      '<button class="attbtn ' + (on ? '' : 'off') + '" onclick="attTgl(\'' + sid + '\',0)">✗</button></div>';
  });
  h += '<label style="margin-top:8px">درس النهارده (هيتبعت لأولياء الأمور)</label>' +
    '<input id="attTopic" value="' + esc(rec.topic || '') + '" placeholder="مثال: مراجعة الوحدة التالتة">' +
    '<button class="btn" onclick="attSave()">احفظ الحضور ✅</button></div>';
  var saved = attGet(ATT.sid, ATT.date);
  if (saved) {
    h += '<div class="card"><h2>📤 تقارير أولياء الأمور</h2><p class="mute">دوس على الطالب عشان يتفتح واتساب بالرسالة جاهزة.</p>';
    (s.studentIds || []).forEach(function (sid) {
      var st = stById(sid);
      if (!st || !st.phone) return;
      var present = saved.p.indexOf(sid) >= 0;
      h += '<div class="srow"><div class="grow"><b>' + esc(st.name) + '</b> <span class="pill ' + (present ? 'ok' : 'no') + '">' + (present ? 'حضر' : 'غاب') + '</span></div>' +
        '<a class="btn sm wa" target="_blank" rel="noopener" href="' + waLink(st.phone, msgAttend(st, s, saved.topic, ATT.date, present)) + '">📤 التقرير</a></div>';
    });
    h += '</div>';
  }
  $('app').innerHTML = h;
}
function attTgl(sid, present) {
  var rec = attGet(ATT.sid, ATT.date) || { p: [], topic: '' };
  var i = rec.p.indexOf(sid);
  if (present && i < 0) rec.p.push(sid);
  if (!present && i >= 0) rec.p.splice(i, 1);
  rec.topic = $('attTopic') ? $('attTopic').value : rec.topic;
  if (!DB.att[ATT.sid]) DB.att[ATT.sid] = {};
  DB.att[ATT.sid][ATT.date] = rec;
  save(); drawAtt();
}
function attSave() {
  var topic = $('attTopic') ? $('attTopic').value.trim() : '';
  var rec = attGet(ATT.sid, ATT.date) || { p: [] };
  rec.topic = topic;
  DB.att[ATT.sid][ATT.date] = rec;
  save(); drawAtt();
}

/* ---------- payments ---------- */
function drawPayments() {
  PM = PM || monthKey(todayISO());
  var st = monthStats(PM), late = lateStudents(PM);
  var h = '<div class="tabhdr"><h2>الفلوس 💰</h2></div>' +
    '<div class="mnav"><button onclick="pmNav(-1)">‹</button><b>' + monthAr(PM) + '</b><button onclick="pmNav(1)">›</button></div>' +
    '<div class="stats"><div><b>' + st.coll + '</b><small>اتحصّل (ج)</small></div>' +
    '<div><b>' + (st.exp - st.coll) + '</b><small>لسه (ج)</small></div>' +
    '<div><b>' + (DB.students.length - late.length) + '/' + DB.students.length + '</b><small>دفعوا</small></div></div>';
  if (!DB.students.length) h += '<div class="card empty">ضيف طلبة الأول عشان تتابع الأقساط.</div>';
  if (late.length && PM === monthKey(todayISO())) {
    h += '<div class="card"><h2>⏰ لسه ما دفعوش (' + late.length + ')</h2>';
    late.forEach(function (s) {
      h += '<div class="srow"><div class="grow"><b>' + esc(s.name) + '</b><br><small class="mute">' + (+s.fee || 0) + ' ج</small></div>' +
        (s.phone ? '<a class="btn sm wa" target="_blank" rel="noopener" href="' + waLink(s.phone, msgLatePay(s, PM)) + '">📤 ذكّره</a>' : '<small class="mute">مفيش رقم</small>') + '</div>';
    });
    h += '</div>';
  }
  h += '<div class="card"><h2>كل الطلبة</h2>';
  DB.students.forEach(function (s) {
    var p = payGet(PM, s.id), paid = p && p.paid;
    h += '<div class="srow"><div class="grow"><b>' + esc(s.name) + '</b><br><small class="mute">' + esc(s.grade || '') + ' · ' + (+s.fee || 0) + ' ج' + (paid ? ' · اتدفع ' + (p.date || '').split('-').reverse().join('/') : '') + '</small></div>' +
      (paid ? '<span class="pill ok">دفع ✅</span><button class="btn sm out" onclick="paySet(\'' + s.id + '\',0)">تراجع</button>'
            : '<button class="btn sm gold" onclick="paySet(\'' + s.id + '\',1)">سجّل الدفع</button>') + '</div>';
  });
  h += '</div>';
  $('app').innerHTML = '<img class="cover" src="cover-4.png" alt="">' + h;
}
function pmNav(d) {
  var p = PM.split('-'), y = +p[0], m = +p[1] + d;
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  PM = y + '-' + String(m).padStart(2, '0');
  drawPayments();
}
function paySet(sid, paid) {
  if (!DB.pay[PM]) DB.pay[PM] = {};
  if (paid) {
    var s = stById(sid);
    DB.pay[PM][sid] = { paid: true, amount: +s.fee || 0, date: todayISO() };
  } else delete DB.pay[PM][sid];
  save(); drawPayments();
}

/* ---------- account ---------- */
function drawAccount() {
  var m = meta(), pro = isPro(), left = trialLeft();
  var h = '<div class="tabhdr"><h2>حسابي</h2></div>' +
    '<div class="card"><h2>بياناتي</h2>' +
    '<label>اسمك (بيظهر في رسائل أولياء الأمور)</label><input id="setName" value="' + esc(DB.settings.name) + '" placeholder="مثال: أ/ محمد السيد">' +
    '<label>المواد اللي بتدرّسها</label>' + subjChips() +
    '<button class="btn" onclick="setSave()">احفظ</button></div>' +
    installCard() +
    cloudCard() +
    (FREE_MODE ? '' :
    '<div class="card"><h2>الاشتراك</h2>' +
    (pro ? '<p><span class="pill ok">اشتراك مفعّل ✅</span></p><p class="mute" style="margin-top:6px">تعليم مصر كامل مفتوح ليك.</p>'
         : left > 0 ? '<p><span class="pill mid">تجربة مجانية — متبقّي ' + left + ' يوم</span></p><p class="mute" style="margin-top:6px">بعدها الاشتراك ' + PRICE + ' جنيه في الشهر.</p>'
         : '<p><span class="pill no">التجربة خلصت</span></p>') +
    '<button class="btn out" style="margin-top:10px" onclick="drawLockSub()">' + (pro ? 'تجديد الاشتراك' : 'اشترك دلوقتي') + '</button></div>') +
    '<div class="card"><h2>بياناتي على الجهاز</h2>' +
    '<p class="mute">كل بياناتك متسجلة على جهازك بس. نزّل نسخة احتياطية كل فترة.</p>' +
    '<button class="btn out" style="margin-top:8px" onclick="exportData()">⬇️ نزّل نسخة احتياطية</button>' +
    '<button class="btn out" style="margin-top:8px;color:var(--red);border-color:var(--red)" onclick="wipeAll()">امسح كل البيانات</button></div>';
  $('app').innerHTML = '<img class="cover" src="cover-5.png" alt="">' + h;
}
function drawLockSub() { drawLock(); setNav(0); }
function setSave() { DB.settings.name = $('setName').value.trim(); save(); drawAccount(); }
function exportData() {
  var blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'talim-masr-backup-' + todayISO() + '.json';
  a.click();
}
function wipeAll() {
  if (!confirm('ده هيمسح كل الطلبة والحصص والفلوس من الجهاز ده. متأكد؟')) return;
  localStorage.removeItem(TMKEY);
  load(); tab(1);
}


/* ---------- subject specializations ---------- */
var SUBJECTS = ['عربي', 'إنجليزي', 'فرنساوي', 'ألماني', 'رياضيات', 'علوم', 'فيزياء', 'كيمياء', 'أحياء', 'جيولوجيا', 'دراسات اجتماعية', 'فلسفة ومنطق', 'محاسبة', 'حاسب آلي'];
function mySubjects() {
  var s = DB.settings.subjects;
  if (!s || !s.length) { s = DB.settings.subject ? [DB.settings.subject] : []; DB.settings.subjects = s; }
  return s;
}
function subjChips() {
  var mine = mySubjects(), h = '<div class="chipswrap">';
  SUBJECTS.forEach(function (s) {
    var on = mine.indexOf(s) >= 0;
    h += '<button type="button" class="chip' + (on ? ' on' : '') + '" onclick="subjToggle(this,\'' + s + '\')">' + s + '</button>';
  });
  return h + '</div><p class="mute" style="margin-top:2px">اختار كل المواد اللي بتدرّسها.</p>';
}
function subjToggle(el, s) {
  var mine = mySubjects(), i = mine.indexOf(s);
  if (i >= 0) mine.splice(i, 1); else mine.push(s);
  DB.settings.subject = mine[0] || '';
  el.className = 'chip' + (mine.indexOf(s) >= 0 ? ' on' : '');
}

/* ---------- مساعد ---------- */
var CHAT_OPEN = false, CHAT_LOG = [];
function chatToggle(open) {
  CHAT_OPEN = open === undefined ? !CHAT_OPEN : open;
  $('chatpanel').style.display = CHAT_OPEN ? 'flex' : 'none';
  if (CHAT_OPEN && !CHAT_LOG.length) {
    botSay('أهلًا ' + (DB.settings.name || 'أستاذ') + ' 👋 أنا مساعدك في تعليم مصر. اسألني عن طلبتك وحصصك وفلوسك، أو عن أي حاجة في الموقع.');
  }
  if (CHAT_OPEN) setTimeout(function () { var i = $('chatin'); if (i) i.focus(); }, 150);
}
function chipAsk(q) { $('chatin').value = ''; ask(q); }
function chatSend() { var i = $('chatin'), q = i.value.trim(); if (!q) return; i.value = ''; ask(q); }
function ask(q) {
  CHAT_LOG.push({ me: 1, t: q });
  botSay(answer(q));
}
function botSay(t) {
  CHAT_LOG.push({ me: 0, t: t });
  var m = $('chatmsgs');
  m.innerHTML = CHAT_LOG.map(function (x) { return '<div class="msg ' + (x.me ? 'me' : 'bot') + '">' + x.t + '</div>'; }).join('');
  m.scrollTop = m.scrollHeight;
}
function has(q) { var ws = Array.prototype.slice.call(arguments, 1); for (var i = 0; i < ws.length; i++) if (q.indexOf(ws[i]) >= 0) return true; return false; }
function answer(q) {
  q = q.replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ');
  var t = todayISO(), mk = monthKey(t), wd = new Date().getDay();
  if (has(q, 'ازيك', 'أهلا', 'اهلا', 'هاي', 'صباح', 'مساء', 'السلام')) return 'أهلًا بيك 👋 تقدر تسألني مثلًا: حصص النهارده؟ مين لسه ما دفعش؟ أضيف طالب إزاي؟';
  if (has(q, 'امتحان', 'درجة', 'درجات', 'نتيجة', 'نتايج')) {
    if (has(q, 'إزاي', 'ازاي', 'أضيف', 'اضيف', 'أعمل', 'اعمل', 'أسجل', 'اسجل')) {
      return 'من صفحة «الامتحانات» دوس «+ امتحان جديد»، اكتب الاسم والمادة والدرجة النهائية، وبعدها سجّل درجة كل طالب — والتقرير يتبعت لولي الأمر بزرار 📤 <button class="msgbtn" onclick="chatToggle(false);tab(6)">افتح الامتحانات</button>';
    }
    var exs2 = DB.exams.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!exs2.length) return 'لسه مضفتش امتحانات. من صفحة «الامتحانات» دوس «+ امتحان جديد» وابدأ سجّل الدرجات 📝 <button class="msgbtn" onclick="chatToggle(false);tab(6)">افتح الامتحانات</button>';
    var ex0 = exs2[0], gks = Object.keys(ex0.grades || {});
    if (!gks.length) return 'آخر امتحان: «' + esc(ex0.name) + '» (' + esc(ex0.subject || '') + ') — لسه مسجلتش درجاته. <button class="msgbtn" onclick="chatToggle(false);tab(6)">سجّل الدرجات</button>';
    var sm = 0, tp = null;
    gks.forEach(function (sid) { sm += ex0.grades[sid] / ex0.max * 100; if (!tp || ex0.grades[sid] > ex0.grades[tp]) tp = sid; });
    var tpn = (stById(tp) || {}).name || '—';
    return 'آخر امتحان: «' + esc(ex0.name) + '» (' + esc(ex0.subject || '') + ' — من ' + ex0.max + ')<br>• المتوسط: ' + Math.round(sm / gks.length) + '% (' + gks.length + ' طالب)<br>• الأعلى درجة: ' + esc(tpn) + ' (' + ex0.grades[tp] + '/' + ex0.max + ') <button class="msgbtn" onclick="chatToggle(false);tab(6)">افتح الامتحانات</button>';
  }
  if (has(q, 'ما دفع', 'مادفع', 'متأخر', 'لسه دفع', 'فلوس مين', 'مين دفع', 'تحصيل', 'اتحصل')) {
    var late = lateStudents(mk), st = monthStats(mk);
    if (has(q, 'اتحصل', 'تحصيل', 'كام')) return 'الشهر ده اتحصّل ' + st.coll + ' من ' + st.exp + ' جنيه (' + (st.exp ? Math.round(st.coll / st.exp * 100) : 0) + '٪). لسه ' + (st.exp - st.coll) + ' جنيه.';
    if (!late.length) return 'كل الطلبة دفعوا شهرية ' + monthAr(mk) + ' ✅';
    return 'لسه ما دفعوش شهرية ' + monthAr(mk) + ':<br>' + late.map(function (s) { return '• ' + esc(s.name) + ' (' + (+s.fee || 0) + ' ج)'; }).join('<br>') + '<br>تقدر تسجّل الدفع من تبويب الفلوس.';
  }
  if (has(q, 'حصص', 'حصة', 'مواعيد', 'جدول')) {
    if (has(q, 'اضيف', 'أضيف', 'اعمل', 'أعمل', 'جديد')) return 'من تبويب الحصص دوس "+ حصة جديدة"، اكتب اسم المجموعة واختار الأيام والمعاد والطلبة، وهتظهرلك في الرئيسية كل يوم في معادها 📅 <button class="msgbtn" onclick="chatToggle(false);tab(3)">روح للحصص</button>';
    var list = DB.sessions.filter(function (s) { return (s.days || []).indexOf(wd) >= 0; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    if (!list.length) return 'مفيش حصص النهارده 🎉 لو عايز تضيف: تبويب الحصص > "+ حصة جديدة".';
    return 'حصص النهارده (' + list.length + '):<br>' + list.map(function (s) { return '• ' + esc(s.name) + ' — ' + fmtTime12(s.time); }).join('<br>') + '<br><button class="msgbtn" onclick="chatToggle(false);tab(1)">سجّل الحضور</button>';
  }
  if (has(q, 'طالب', 'طلبة', 'طلبتك', 'عدد')) {
    if (has(q, 'اضيف', 'أضيف', 'اعمل', 'أعمل', 'جديد')) return 'من تبويب الطلبة دوس "+ طالب جديد" واكتب اسمه وسنته ورقم ولي أمره وشهريته 👌 <button class="msgbtn" onclick="chatToggle(false);tab(2)">روح للطلبة</button>';
    if (has(q, 'عدد', 'كام')) return 'معاك ' + DB.students.length + ' طالب و' + DB.sessions.length + ' مجموعة.';
    return 'معاك ' + DB.students.length + ' طالب مسجّل. تقدر تشوفهم كلهم من تبويب الطلبة.';
  }
  if (has(q, 'حضور', 'سجل الحضور', 'غياب')) return 'من الرئيسية، كل حصة النهارده معاها زرار "سجّل الحضور". دوس عليه وعلّم ✓ على اللي حضر و ✗ على اللي غاب، وبعدها تقدر تبعت تقارير أولياء الأمور بضغطة واحدة 📤 <button class="msgbtn" onclick="chatToggle(false);tab(1)">افتح الرئيسية</button>';
  if (has(q, 'تقرير', 'تقارير', 'ولي', 'أولياء', 'واتساب')) return 'بعد ما تسجّل حضور حصة، هتلاقي تحتها "تقارير أولياء الأمور": دوس على الطالب ويتفتح واتساب بالرسالة جاهزة للإرسال لولي أمره 📤';
  if (has(q, 'نسخة', 'احتياط', 'باك اب', 'ضاعت', 'بيانات')) return 'كل بياناتك متسجلة على جهازك بس. نزّل نسخة احتياطية كل فترة من حسابي > "نزّل نسخة احتياطية" عشان تضمنها 💾';
  if (has(q, 'مادة', 'تخصص', 'مواد')) return 'من حسابي > بياناتي تقدر تختار كل المواد اللي بتدرّسها من التخصصات الجاهزة، وأول مادة بتتستخدم في رسائل أولياء الأمور تلقائيًا.';
  if (has(q, 'شكرا', 'شكر', 'تمام', 'عاش')) return 'العفو 🌹 أي سؤال تاني أنا موجود.';
  return 'مش متأكد إني فاهم قصدك. جرّب تسألني عن: حصص النهارده، مين لسه ما دفعش، إزاي أضيف طالب أو حصة، تقارير أولياء الأمور، أو الامتحانات والدرجات 💡';
}


/* ---------- exams ---------- */
function examById(id) { for (var i = 0; i < DB.exams.length; i++) if (DB.exams[i].id === id) return DB.exams[i]; return null; }
function band(pct) {
  if (pct >= 85) return ['ممتاز', 'ok'];
  if (pct >= 70) return ['جيد جدًا', 'ok'];
  if (pct >= 50) return ['جيد', 'mid'];
  return ['يحتاج متابعة', 'no'];
}
function bandNote(b) {
  return b === 'ممتاز' ? 'ما شاء الله، مستوى ممتاز وثابت 🌟' :
    b === 'جيد جدًا' ? 'قريب جدًا من القمة، شوية تشجيع ويوصلها 👏' :
    b === 'جيد' ? 'محتاج مراجعة بسيطة للنقاط اللي فاتته 💪' :
    'هنتابع معاه الفترة الجاية عشان نرفع المستوى 🤝';
}
function fmtD(d) { return d ? d.split('-').reverse().join('/') : ''; }
function drawExams() {
  var h = '<div class="tabhdr"><h2>الامتحانات والدرجات</h2><button class="btn" onclick="examForm()">+ امتحان جديد</button></div>';
  if (!DB.exams.length) {
    h += '<div class="card empty">لسه مفيش امتحانات 📝<br>أضف أول امتحان وسجّل درجات طلبتك، والتقرير جاهز يتبعت لولي الأمر.</div>';
  } else {
    var exs = DB.exams.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    exs.forEach(function (ex) {
      var gs = Object.keys(ex.grades || {}), n = gs.length, sum = 0;
      gs.forEach(function (sid) { sum += (ex.grades[sid] / ex.max) * 100; });
      var avg = n ? Math.round(sum / n) : null;
      var bp = avg !== null ? band(avg) : null;
      h += '<div class="card srow" onclick="drawExam(\'' + ex.id + '\')" style="cursor:pointer"><div class="grow"><b>' + esc(ex.name) + '</b><br>' +
        '<small class="mute">' + esc(ex.subject || '') + ' · ' + fmtD(ex.date) + ' · من ' + ex.max + '</small></div>' +
        '<div style="text-align:center"><span class="pill ' + (bp ? bp[1] : 'mid') + '">' + n + ' درجة</span>' +
        (avg !== null ? '<br><small class="mute">متوسط ' + avg + '%</small>' : '') + '</div></div>';
    });
  }
  $('app').innerHTML = '<img class="cover" src="cover-6.png" alt="">' + h;
}
function examForm() {
  var sopts = '';
  SUBJECTS.forEach(function (s) { sopts += '<option' + (mySubjects()[0] === s ? ' selected' : '') + '>' + s + '</option>'; });
  $('app').innerHTML = '<button class="backbtn" onclick="drawExams()">‹ رجوع</button>' +
    '<div class="card"><h2>امتحان جديد</h2>' +
    '<label>اسم الامتحان</label><input id="exName" placeholder="مثال: امتحان الوحدة الأولى">' +
    '<label>المادة</label><select id="exSubj">' + sopts + '</select>' +
    '<label>التاريخ</label><input id="exDate" type="date" value="' + todayISO() + '">' +
    '<label>الدرجة النهائية (من كام)</label><input id="exMax" type="number" inputmode="numeric" min="1" placeholder="مثال: 60">' +
    '<button class="btn" onclick="examSave()">احفظ وسجّل الدرجات</button></div>';
}
function examSave() {
  var name = $('exName').value.trim(), max = +$('exMax').value || 0;
  if (!name) { alert('اكتب اسم الامتحان'); return; }
  if (max <= 0) { alert('اكتب الدرجة النهائية'); return; }
  var ex = { id: uid(), name: name, subject: $('exSubj').value, date: $('exDate').value || todayISO(), max: max, grades: {} };
  DB.exams.push(ex); save(); drawExam(ex.id);
}
function drawExam(id) {
  var ex = examById(id); if (!ex) { drawExams(); return; }
  var gs = Object.keys(ex.grades || {}), n = gs.length, sum = 0, top = null;
  gs.forEach(function (sid) {
    var pct = (ex.grades[sid] / ex.max) * 100; sum += pct;
    if (!top || ex.grades[sid] > ex.grades[top]) top = sid;
  });
  var h = '<button class="backbtn" onclick="drawExams()">‹ رجوع</button>' +
    '<div class="tabhdr"><h2>' + esc(ex.name) + '</h2><button class="iconbtn" title="حذف" onclick="examDel(\'' + id + '\')">🗑</button></div>' +
    '<div class="stats">' +
    '<div><b>' + n + '/' + DB.students.length + '</b><small>اتسجّلوا</small></div>' +
    '<div><b>' + (n ? Math.round(sum / n) + '%' : '—') + '</b><small>المتوسط</small></div>' +
    '<div><b style="font-size:15px">' + (top ? esc((stById(top) || {}).name || '—') : '—') + '</b><small>الأعلى درجة</small></div></div>' +
    '<p class="mute" style="margin:2px 4px 10px">' + esc(ex.subject || '') + ' · ' + fmtD(ex.date) + ' · الدرجة من ' + ex.max + '</p>';
  if (!DB.students.length) {
    h += '<div class="card empty">ضيف طلبة الأول من صفحة الطلبة.</div>';
  } else {
    DB.students.forEach(function (st) {
      var g = ex.grades[st.id];
      var has = g !== undefined && g !== null && g !== '';
      var pct = has ? Math.round((g / ex.max) * 100) : null;
      var b = has ? band(pct) : null;
      h += '<div class="srow"><div class="grow"><b>' + esc(st.name) + '</b><br>' +
        '<small class="mute">' + esc(st.grade || '') + '</small> <span class="pill ' + (b ? b[1] : 'mid') + '" id="bd-' + st.id + '" style="' + (b ? '' : 'display:none') + ' margin-inline-start:6px">' + (b ? b[0] + ' · ' + pct + '%' : '') + '</span></div>' +
        '<input type="number" inputmode="numeric" min="0" max="' + ex.max + '" class="gradein" id="g-' + st.id + '" value="' + (has ? g : '') + '" placeholder="—" oninput="bandLive(\'' + st.id + '\',' + ex.max + ')">' +
        (st.phone ? '<a class="btn sm wa" id="rp-' + st.id + '" style="' + (has ? '' : 'display:none') + '" target="_blank" rel="noopener" href="' + (has ? waLink(st.phone, msgExam(st, ex)) : '#') + '">📤 التقرير</a>' : '') +
        '</div>';
    });
    h += '<button class="btn" style="margin-top:12px" onclick="examGradesSave(\'' + id + '\')">احفظ الدرجات</button>';
  }
  $('app').innerHTML = h;
}
function bandLive(sid, max) {
  var v = $('g-' + sid).value, chip = $('bd-' + sid), rp = $('rp-' + sid);
  if (v === '' || v === null) { chip.style.display = 'none'; if (rp) rp.style.display = 'none'; return; }
  var pct = Math.round((+v / max) * 100), b = band(pct);
  chip.className = 'pill ' + b[1]; chip.style.display = ''; chip.textContent = b[0] + ' · ' + pct + '%';
  if (rp) rp.style.display = '';
}
function examGradesSave(id) {
  var ex = examById(id); if (!ex) return;
  DB.students.forEach(function (st) {
    var el = $('g-' + st.id); if (!el) return;
    var v = el.value.trim();
    if (v === '') { delete ex.grades[st.id]; return; }
    var g = Math.max(0, Math.min(ex.max, +v || 0));
    ex.grades[st.id] = g;
  });
  save(); drawExam(id);
}
function examDel(id) {
  if (!confirm('تمسح الامتحان ده بدرجاته؟')) return;
  DB.exams = DB.exams.filter(function (e) { return e.id !== id; });
  save(); drawExams();
}
function msgExam(st, ex) {
  var g = ex.grades[st.id], pct = Math.round((g / ex.max) * 100), b = band(pct);
  var d = new Date(ex.date + 'T12:00:00');
  var t = 'أهلًا بحضرتك 🌟\nنتيجة ابنك/ابنتك ' + st.name + ' في ' + ex.name +
    (ex.subject ? ' — مادة ' + ex.subject : '') +
    ' يوم ' + WDAYS[d.getDay()] + ' ' + fmtD(ex.date) + ':\n' +
    '📊 الدرجة: ' + g + ' من ' + ex.max + ' (' + pct + '%)\n' +
    '🎖 التقدير: ' + b[0] + '\n' + bandNote(b[0]);
  if (DB.settings.name) t += '\n— ' + DB.settings.name;
  return t;
}

/* ---------- app install (PWA) ---------- */
var DEFERRED_INSTALL = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); DEFERRED_INSTALL = e; });
function appInstalled() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
function installCard() {
  if (appInstalled()) return '';
  return '<div class="card"><h2>نزّل التطبيق 📲</h2>' +
    '<p class="mute">ثبّت تعليم مصر على موبايلك — يفتح من الشاشة الرئيسية زي أي تطبيق، ويشتغل من غير نت.</p>' +
    '<button class="btn" style="margin-top:10px" onclick="installApp()">نزّل التطبيق</button>' +
    '<div id="installhelp"></div></div>';
}
function installApp() {
  var box = $('installhelp');
  if (DEFERRED_INSTALL) {
    DEFERRED_INSTALL.prompt();
    DEFERRED_INSTALL.userChoice.then(function () { DEFERRED_INSTALL = null; });
    return;
  }
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  box.innerHTML = '<div class="tbanner" style="margin-top:10px">' + (ios ?
    'من متصفح سفاري: دوس زرار المشاركة <b>⬆︎</b> وبعدين <b>«إضافة إلى الشاشة الرئيسية»</b>.' :
    'من متصفح كروم: دوس قائمة <b>⋮</b> وبعدين <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.') + '</div>';
}

/* ---------- boot ---------- */
load();
PM = monthKey(todayISO());
tab(unlocked() ? 1 : 5);
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
  try { navigator.serviceWorker.register('sw.js'); } catch (e) {}
}
