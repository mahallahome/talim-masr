/* تعليم مصر — cloud accounts + sync (phase 1: teacher accounts).
   Local-first: the app works fully offline; when a teacher signs in, DB syncs to Firebase.
   Requires window.TMFB_CONFIG (set in index.html) and the firebase compat CDN scripts. */

var CLOUD = { user: null, ready: false, pushing: false, lastPush: 0, timer: null, err: '' };

function cloudOn() {
  return typeof firebase !== 'undefined' && typeof TMFB_CONFIG !== 'undefined' && TMFB_CONFIG && TMFB_CONFIG.apiKey;
}
function cloudInit() {
  if (!cloudOn() || CLOUD.ready) return;
  try {
    firebase.initializeApp(TMFB_CONFIG);
    CLOUD.ready = true;
    firebase.auth().onAuthStateChanged(function (u) {
      var was = CLOUD.user;
      CLOUD.user = u;
      if (u && !was) cloudAfterLogin();
      if (!u && was && CUR === 5) tab(5);
      cloudBadge();
    });
  } catch (e) { CLOUD.err = String(e); }
}
function tmEmail(phone) { return String(phone).replace(/[^0-9]/g, '') + '@talim-masr.app'; }
function fdb() { return firebase.firestore(); }
function teacherRef() { return fdb().collection('teachers').doc(CLOUD.user.uid); }

/* ---------- auth screens ---------- */
function drawAuth(mode) {
  NAV_AUTH = mode || 'login';
  var h = '<button class="backbtn" onclick="tab(5)">‹ رجوع</button>' +
    '<div class="card"><div style="text-align:center;margin-bottom:6px"><img src="logo-128.png" style="width:60px;height:60px" alt=""></div>' +
    '<h2 style="text-align:center">' + (NAV_AUTH === 'signup' ? 'إنشاء حساب مدرس ✨' : 'تسجيل الدخول') + '</h2>' +
    '<p class="mute" style="text-align:center;font-size:13px">' + (NAV_AUTH === 'signup' ? 'احفظ بياناتك في السحابة واشتغل من أي جهاز' : 'ادخل بحسابك عشان تزامن بياناتك') + '</p>';
  if (NAV_AUTH === 'signup') h += '<label>اسمك</label><input id="auName" value="' + esc(DB.settings.name || '') + '" placeholder="مثال: أ/ محمد السيد">';
  h += '<label>رقم الموبايل</label><input id="auPhone" inputmode="tel" placeholder="01xxxxxxxxx" style="text-align:left" dir="ltr">' +
    '<label>كلمة السر</label><input id="auPass" type="password" placeholder="٦ حروف أو أرقام على الأقل" style="text-align:left" dir="ltr">' +
    '<p id="auMsg" class="mute" style="color:var(--red);min-height:18px;margin:8px 0 0"></p>' +
    '<button class="btn" style="margin-top:6px" onclick="' + (NAV_AUTH === 'signup' ? 'cloudSignup()' : 'cloudLogin()') + '">' + (NAV_AUTH === 'signup' ? 'إنشاء الحساب' : 'دخول') + '</button>' +
    '<p class="mute" style="text-align:center;font-size:13px;margin:12px 0 0">' +
    (NAV_AUTH === 'signup' ? 'عندك حساب؟ <a href="#" onclick="drawAuth(\'login\');return false">سجّل دخولك</a>' : 'مدرس جديد؟ <a href="#" onclick="drawAuth(\'signup\');return false">أنشئ حسابك</a>') +
    '</p></div>';
  $('app').innerHTML = h;
}
function auErr(m) { var e = $('auMsg'); if (e) e.textContent = m; }
function auMsg(e) {
  var m = String((e && e.code) || e || '');
  if (m.indexOf('email-already-in-use') >= 0) return 'الرقم ده متسجل قبل كده — جرّب تسجيل الدخول';
  if (m.indexOf('wrong-password') >= 0 || m.indexOf('invalid-credential') >= 0) return 'رقم الموبايل أو كلمة السر غلط';
  if (m.indexOf('weak-password') >= 0) return 'كلمة السر لازم ٦ حروف أو أرقام على الأقل';
  if (m.indexOf('network') >= 0) return 'مفيش نت — اتأكد من الاتصال وجرّب تاني';
  if (m.indexOf('user-not-found') >= 0) return 'مفيش حساب بالرقم ده — أنشئ حساب جديد';
  return 'حصلت مشكلة — جرّب تاني';
}
function auPhone() { var p = ($('auPhone').value || '').replace(/[^0-9]/g, ''); return p; }
function cloudSignup() {
  var p = auPhone(), pw = $('auPass').value, nm = ($('auName').value || '').trim();
  if (!/^01[0-9]{9}$/.test(p)) return auErr('اكتب رقم موبايل صحيح (11 رقم يبدأ بـ 01)');
  if (!nm) return auErr('اكتب اسمك');
  if (pw.length < 6) return auErr('كلمة السر لازم ٦ حروف أو أرقام على الأقل');
  auErr('ثانية…');
  firebase.auth().createUserWithEmailAndPassword(tmEmail(p), pw).then(function (cr) {
    DB.settings.name = nm; save();
    return teacherRef().set({ name: nm, phone: p, createdAt: Date.now() });
  }).then(function () {
    return cloudPushNow(true);
  }).then(function () {
    alert('تم إنشاء حسابك ورفع بياناتك ✅');
    tab(5);
  }).catch(function (e) { auErr(auMsg(e)); });
}
function cloudLogin() {
  var p = auPhone(), pw = $('auPass').value;
  if (!/^01[0-9]{9}$/.test(p)) return auErr('اكتب رقم موبايل صحيح (11 رقم يبدأ بـ 01)');
  if (pw.length < 6) return auErr('اكتب كلمة السر');
  auErr('ثانية…');
  firebase.auth().signInWithEmailAndPassword(tmEmail(p), pw).catch(function (e) { auErr(auMsg(e)); });
}
function cloudLogout() {
  if (!confirm('تسجيل الخروج من المزامنة؟ بياناتك هتفضل على جهازك وعلى السحابة.')) return;
  firebase.auth().signOut().then(function () { tab(5); });
}

/* ---------- sync ---------- */
function cloudAfterLogin() {
  teacherRef().collection('data').doc('main').get().then(function (doc) {
    var localEmpty = !DB.students.length && !Object.keys(DB.sessions).length && !DB.exams.length;
    if (!doc.exists) { cloudPushNow(true).then(function () { tab(5); }); return; }
    if (localEmpty) { DB = normDB(doc.data().payload); save(); alert('نزّلنا بياناتك من السحابة ✅'); tab(0); return; }
    var cloudAt = doc.data().updatedAt || 0;
    if (cloudAt > (CLOUD.lastPush || 0) && JSON.stringify(doc.data().payload) !== JSON.stringify(DB)) {
      if (confirm('في نسخة أحدث على السحابة. تنزّلها على الجهاز ده؟\n\nOK = نزّل نسخة السحابة\nCancel = خلّي بيانات الجهاز وارفعها')) {
        DB = normDB(doc.data().payload); save(); tab(0);
      } else { cloudPushNow(true); tab(5); }
    } else { tab(5); }
  }).catch(function () { tab(5); });
}
function normDB(p) {
  p = p || {};
  return { settings: p.settings || {}, students: p.students || [], sessions: p.sessions || {}, att: p.att || {}, pay: p.pay || {}, exams: p.exams || [] };
}
function cloudSchedulePush() {
  if (!CLOUD.user) return;
  if (CLOUD.timer) clearTimeout(CLOUD.timer);
  CLOUD.timer = setTimeout(function () { cloudPushNow(false); }, 2500);
}
function cloudPushNow(manual) {
  if (!CLOUD.user || !CLOUD.ready) return Promise.resolve();
  CLOUD.pushing = true; cloudBadge();
  var batch = fdb().batch();
  batch.set(teacherRef().collection('data').doc('main'), { payload: DB, updatedAt: Date.now() });
  var pubs = buildPubs();
  pubs.forEach(function (pb) { batch.set(teacherRef().collection('publish').doc(pb.id), pb.doc); });
  return batch.commit().then(function () {
    CLOUD.pushing = false; CLOUD.lastPush = Date.now(); CLOUD.err = ''; cloudBadge();
    if (manual && CUR === 5) tab(5);
  }).catch(function (e) {
    CLOUD.pushing = false; CLOUD.err = auMsg(e); cloudBadge();
  });
}

/* ---------- derived per-student publish docs (for parent/student portals) ---------- */
function buildPubs() {
  var out = [];
  var tname = DB.settings.name || 'مدرسك';
  DB.students.forEach(function (s) {
    var att = [];
    Object.keys(DB.att || {}).forEach(function (gid) {
      var g = DB.sessions[gid];
      Object.keys(DB.att[gid] || {}).forEach(function (d) {
        var rec = DB.att[gid][d];
        if ((rec.p || []).indexOf(s.id) >= 0) att.push({ d: d, ok: true, topic: rec.topic || '', g: g ? g.name : '' });
        else if (rec.p) att.push({ d: d, ok: false, topic: rec.topic || '', g: g ? g.name : '' });
      });
    });
    att.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    att = att.slice(0, 40);
    var grades = [];
    (DB.exams || []).forEach(function (ex) {
      if (ex.grades && ex.grades[s.id] != null) grades.push({ name: ex.name, subject: ex.subject || '', date: ex.date, score: ex.grades[s.id], max: ex.max });
    });
    grades.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var pay = {};
    Object.keys(DB.pay || {}).forEach(function (mk) {
      var r = DB.pay[mk][s.id];
      pay[mk] = r ? { paid: !!r.paid, amount: r.amount || 0 } : { paid: false, amount: 0 };
    });
    var ups = [];
    Object.keys(DB.sessions || {}).forEach(function (gid) {
      var g = DB.sessions[gid];
      if ((g.studentIds || []).indexOf(s.id) >= 0) ups.push({ name: g.name, days: g.days, time: g.time });
    });
    out.push({
      id: s.id,
      doc: { name: s.name, grade: s.grade || '', teacherName: tname, subject: DB.settings.subject || '', att: att, grades: grades, pay: pay, upcoming: ups, updatedAt: Date.now() }
    });
  });
  return out;
}

/* ---------- account tab cloud card ---------- */
function cloudCard() {
  if (!cloudOn()) return '';
  var h = '<div class="card"><h2>☁️ المزامنة السحابية</h2>';
  if (!CLOUD.user) {
    h += '<p class="mute" style="font-size:13px">احفظ بياناتك في السحابة واشتغل من أي جهاز. مجانًا.</p>' +
      '<button class="btn" style="margin-top:8px" onclick="drawAuth(\'signup\')">إنشاء حساب مدرس ✨</button>' +
      '<button class="btn out" style="margin-top:8px" onclick="drawAuth(\'login\')">تسجيل الدخول</button>';
  } else {
    var phone = (CLOUD.user.email || '').split('@')[0];
    h += '<p><span class="pill ok">متصل ✅</span> <small class="mute">' + esc(phone) + '</small></p>' +
      '<p class="mute" style="font-size:13px" id="cloudStatus">' + cloudStatusText() + '</p>' +
      '<button class="btn" style="margin-top:8px" onclick="cloudPushNow(true)">🔄 زامن دلوقتي</button>' +
      '<button class="btn out" style="margin-top:8px" onclick="cloudLogout()">تسجيل الخروج</button>';
  }
  return h + '</div>';
}
function cloudStatusText() {
  if (CLOUD.err) return '⚠️ ' + CLOUD.err;
  if (CLOUD.pushing) return '⏳ بيزامن…';
  if (CLOUD.lastPush) return 'آخر مزامنة: ' + new Date(CLOUD.lastPush).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  return 'جاهز للمزامنة';
}
function cloudBadge() { var e = $('cloudStatus'); if (e) e.textContent = cloudStatusText(); }

/* hook: every local save schedules a cloud push */
var _tmSave = save;
save = function () { _tmSave(); cloudSchedulePush(); };

cloudInit();
