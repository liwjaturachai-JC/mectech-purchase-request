/**
 * MecTech Purchase Request (PR) app
 * Backend: Google Apps Script, database: Google Sheet in your Drive.
 *
 * First run: open the Apps Script editor and run `setup()` once.
 */

const APP_NAME = 'MecTech PR';
const TZ = 'Asia/Bangkok';

const SH = {
  REQ: 'Requests',
  ITEMS: 'Items',
  USERS: 'Users',
  CONFIG: 'Config',
  LOG: 'Log',
  STMT: 'Statement',
  SUMMARY: 'Monthly Summary',
  CATALOG: 'Catalog',
};

const HEADERS = {
  Requests: ['pr_no', 'created_at', 'requester_email', 'requester_name', 'title', 'supplier', 'reason',
    'needed_by', 'total', 'status', 'lead_email', 'lead_at', 'manager_email', 'manager_at',
    'reject_reason', 'po_no', 'ordered_at', 'received_at', 'attachments', 'updated_at', 'payment_slips', 'paid_at', 'job_id', 'department'],
  Items: ['pr_no', 'line', 'item', 'spec', 'qty', 'unit', 'unit_price', 'amount'],
  Users: ['email', 'name', 'role', 'pin', 'active'],
  Log: ['time', 'pr_no', 'actor', 'action', 'from_status', 'to_status', 'note'],
  Config: ['key', 'value', 'note'],
  Catalog: ['category', 'item', 'unit', 'active'],
};

const STATUS = {
  DRAFT: 'draft',
  PENDING_LEAD: 'pending_lead',
  PENDING_MGR: 'pending_manager',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  ORDERED: 'ordered',
  RECEIVED: 'received',
  CANCELLED: 'cancelled',
};

const STATUS_TH = {
  draft: 'ฉบับร่าง',
  pending_lead: 'รอหัวหน้าทีมอนุมัติ',
  pending_manager: 'รอผู้จัดการอนุมัติ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ไม่อนุมัติ',
  ordered: 'สั่งซื้อแล้ว',
  received: 'รับของแล้ว',
  cancelled: 'ยกเลิก',
  paid: 'กำลังใช้จ่าย',
  clearing: 'รอตรวจเคลียร์',
  cleared: 'เคลียร์แล้ว',
};

const STATUS_EN = {
  draft: 'Draft', pending_lead: 'Waiting for team lead', pending_manager: 'Waiting for manager',
  approved: 'Approved', rejected: 'Rejected', ordered: 'Ordered', received: 'Received', cancelled: 'Cancelled',
  paid: 'Spending', clearing: 'Waiting for clearance', cleared: 'Cleared',
};

/** "ไทย / English" status label for emails and the Statement sheet. */
function stBi_(s) { return (STATUS_TH[s] || s) + ' / ' + (STATUS_EN[s] || s); }

const DEFAULT_DEPARTMENTS = ['Overhead Office', 'Marketing', 'Engineering', 'Material', 'QA QC', 'Safety',
  'Construction', 'Transportation', 'Accounting'];

/** Department list: Config key DEPARTMENTS (comma separated) if set, otherwise the default list. */
function departments_(cfg) {
  const v = String((cfg || getConfig_()).DEPARTMENTS || '').trim();
  return v ? v.split(',').map(function (x) { return x.trim(); }).filter(String) : DEFAULT_DEPARTMENTS;
}

/** Common purchase items for the item dropdown. Editable later in the Catalog tab of the Sheet. */
const DEFAULT_CATALOG = [
  ['สำนักงาน / Office', 'กระดาษ A4 / A4 paper', 'รีม'],
  ['สำนักงาน / Office', 'หมึกพิมพ์ / โทนเนอร์ / Printer ink & toner', 'ตลับ'],
  ['สำนักงาน / Office', 'เครื่องเขียน / Stationery', 'ชุด'],
  ['สำนักงาน / Office', 'แฟ้มเอกสาร / Document files', 'ชิ้น'],
  ['สำนักงาน / Office', 'น้ำดื่ม / Drinking water', 'แพ็ค'],
  ['สำนักงาน / Office', 'อุปกรณ์ทำความสะอาด / Cleaning supplies', 'ชุด'],
  ['IT', 'คอมพิวเตอร์ / โน้ตบุ๊ก / Computer & laptop', 'เครื่อง'],
  ['IT', 'อุปกรณ์คอมพิวเตอร์ (เมาส์ คีย์บอร์ด จอ) / Computer accessories', 'ชิ้น'],
  ['IT', 'โทรศัพท์มือถือ / Mobile phone', 'เครื่อง'],
  ['IT', 'ซอฟต์แวร์ / ไลเซนส์ / Software & license', 'ไลเซนส์'],
  ['ความปลอดภัย / Safety (PPE)', 'หมวกนิรภัย / Safety helmet', 'ใบ'],
  ['ความปลอดภัย / Safety (PPE)', 'รองเท้าเซฟตี้ / Safety shoes', 'คู่'],
  ['ความปลอดภัย / Safety (PPE)', 'ถุงมือ / Gloves', 'คู่'],
  ['ความปลอดภัย / Safety (PPE)', 'แว่นตานิรภัย / Safety glasses', 'อัน'],
  ['ความปลอดภัย / Safety (PPE)', 'หน้ากาก / ที่อุดหู / Mask & ear plugs', 'กล่อง'],
  ['ความปลอดภัย / Safety (PPE)', 'ชุดหมี / เสื้อสะท้อนแสง / Coverall & vest', 'ชุด'],
  ['ความปลอดภัย / Safety (PPE)', 'เข็มขัดนิรภัย / Full body harness', 'ชุด'],
  ['ความปลอดภัย / Safety (PPE)', 'ถังดับเพลิง / Fire extinguisher', 'ถัง'],
  ['งานเชื่อม / Welding', 'ลวดเชื่อมไฟฟ้า / Welding electrode', 'กล่อง'],
  ['งานเชื่อม / Welding', 'ลวดเชื่อม TIG / MIG / Filler wire', 'กก.'],
  ['งานเชื่อม / Welding', 'แก๊สอาร์กอน / Argon gas', 'ถัง'],
  ['งานเชื่อม / Welding', 'แก๊สออกซิเจน / อะเซทิลีน / Oxygen & acetylene', 'ถัง'],
  ['งานเชื่อม / Welding', 'ใบตัด / ใบเจียร / Cutting & grinding disc', 'ใบ'],
  ['งานเชื่อม / Welding', 'หน้ากากเชื่อม / Welding mask', 'อัน'],
  ['วัสดุ / Material', 'เหล็กแผ่น / Steel plate', 'แผ่น'],
  ['วัสดุ / Material', 'ท่อเหล็ก / Steel pipe', 'เส้น'],
  ['วัสดุ / Material', 'ข้อต่อ / หน้าแปลน / Fittings & flanges', 'ชิ้น'],
  ['วัสดุ / Material', 'น็อต สกรู แหวน / Bolts, nuts & washers', 'ชุด'],
  ['วัสดุ / Material', 'ปะเก็น / Gasket', 'ชิ้น'],
  ['วัสดุ / Material', 'วาล์ว / Valve', 'ตัว'],
  ['วัสดุ / Material', 'สี / ทินเนอร์ / Paint & thinner', 'แกลลอน'],
  ['เครื่องมือ / Tools', 'เครื่องมือช่าง / Hand tools', 'ชิ้น'],
  ['เครื่องมือ / Tools', 'เครื่องมือไฟฟ้า / Power tools', 'เครื่อง'],
  ['เครื่องมือ / Tools', 'เครื่องมือวัด / เกจ / Measuring tools & gauges', 'ชิ้น'],
  ['QA QC', 'น้ำยาตรวจรอยร้าว PT / Penetrant test kit', 'ชุด'],
  ['QA QC', 'ผงแม่เหล็ก MT / Magnetic particle', 'กระป๋อง'],
  ['QA QC', 'เจล UT / Ultrasonic couplant', 'ขวด'],
  ['QA QC', 'สอบเทียบเครื่องมือ / Calibration service', 'งาน'],
  ['ขนส่ง / Transportation', 'น้ำมันเชื้อเพลิง / Fuel', 'ลิตร'],
  ['ขนส่ง / Transportation', 'ซ่อมบำรุงรถ / Vehicle maintenance', 'งาน'],
  ['ขนส่ง / Transportation', 'ค่าขนส่ง / Freight & delivery', 'เที่ยว'],
  ['บริการ / Services', 'เช่าเครื่องจักร / เครน / Equipment & crane rental', 'วัน'],
  ['บริการ / Services', 'ผู้รับเหมาช่วง / Subcontractor', 'งาน'],
  ['บริการ / Services', 'ค่าอบรม / Training', 'คน'],
  ['บริการ / Services', 'ที่พัก / เดินทาง / Accommodation & travel', 'คืน'],
];

/** Active catalog rows. Creates and fills the Catalog tab the first time. */
function catalog_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SH.CATALOG);
  if (!sh) {
    sh = ss.insertSheet(SH.CATALOG);
    sh.getRange(1, 1, 1, HEADERS.Catalog.length).setValues([HEADERS.Catalog]).setFontWeight('bold').setBackground('#e8eefc');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, DEFAULT_CATALOG.length, 4).setValues(DEFAULT_CATALOG.map(function (r) { return r.concat(['TRUE']); }));
  }
  return readTable_(sh)
    .filter(function (r) { return String(r.active).toUpperCase() !== 'FALSE' && String(r.item || '').trim(); })
    .map(function (r) { return { category: String(r.category || ''), item: String(r.item).trim(), unit: String(r.unit || '') }; });
}

const DEFAULT_CONFIG = [
  ['COMPANY', 'MecTech', 'ชื่อทีม/บริษัท แสดงบนหัวแอป'],
  ['THRESHOLD', 5000, 'ยอดรวม (บาท) ตั้งแต่เท่านี้ขึ้นไป ต้องให้ผู้จัดการอนุมัติต่อจากหัวหน้าทีม'],
  ['PR_PREFIX', 'PR', 'ตัวหน้าเลขที่ใบขอซื้อ เช่น PR-2612-0001'],
  ['AUTO_REGISTER', 'TRUE', 'TRUE = คนในองค์กรที่เปิดแอปครั้งแรกจะถูกเพิ่มเป็น requester อัตโนมัติ / auto-add new users as requester'],
  ['NOTIFY_EMAIL', 'TRUE', 'TRUE = ส่งอีเมลแจ้งเตือน'],
  ['ATTACH_SHARING', 'link', 'การแชร์ไฟล์แนบ: link = ใครมีลิงก์ดูได้, domain = เฉพาะในองค์กร, private = เจ้าของเท่านั้น'],
  ['ATTACH_FOLDER_ID', '', 'สร้างอัตโนมัติตอน setup'],
  ['EXPORT_FOLDER_ID', '', 'สร้างอัตโนมัติตอน setup (โฟลเดอร์เก็บไฟล์ Excel อัตโนมัติ)'],
];

// ---------------------------------------------------------------- web entry

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-capable', 'yes');
}

/** Single entry point for the front end. Always returns {ok, data} or {ok:false, error}. */
/** Attach the refreshed detail view so the page doesn't have to ask for it separately. */
function withDetail_(data, getDetail) {
  const out = (data && typeof data === 'object' && !Array.isArray(data)) ? data : { result: data };
  out.detail = getDetail(out);
  return out;
}

/** A change plus the refreshed home data, so the page needs one round trip instead of two. */
function okBoot_(user, data) {
  resetMemo_();
  const out = (data && typeof data === 'object' && !Array.isArray(data)) ? data : { result: data };
  out.boot = bootstrap_(user);
  return ok_(out);
}

function api(action, payload, token) {
  try {
    payload = payload || {};
    if (action === 'login') return ok_(login_(payload.email, payload.pin));
    if (action === 'register') return ok_(register_(payload));
    const user = currentUser_(token);
    if (!user) return { ok: false, error: 'AUTH', message: 'กรุณาเข้าสู่ระบบ' };
    switch (action) {
      case 'bootstrap': return ok_(bootstrap_(user));
      case 'get': return ok_(getRequest_(user, payload.pr_no));
      case 'save': return okBoot_(user, saveRequest_(user, payload));
      case 'act': return okBoot_(user, act_(user, payload));
      case 'slip': return okBoot_(user, withDetail_(saveSlips_(user, payload), function () { return getRequest_(user, payload.pr_no); }));
      case 'advList': return ok_(advList_(user));
      case 'advGet': return ok_(advGet_(user, payload.adv_no));
      case 'advSave': return okBoot_(user, withDetail_(advSave_(user, payload), function (r) { return advGet_(user, r.adv_no); }));
      case 'advAct': return okBoot_(user, advAct_(user, payload));
      case 'advItem': return okBoot_(user, withDetail_(advItem_(user, payload), function () { return advGet_(user, payload.adv_no); }));
      case 'member': return okBoot_(user, decideMember_(user, payload));
      case 'exportXlsx':
        if (!canSeeAll_(user)) throw new Error('ไม่มีสิทธิ์ดาวน์โหลด / Not allowed to download');
        return ok_(exportXlsx_(true));
      case 'logout': CacheService.getScriptCache().remove('tok_' + token); return ok_(true);
      default: throw new Error('Unknown action: ' + action);
    }
  } catch (e) {
    console.error(e && e.stack || e);
    return { ok: false, error: 'ERR', message: String(e && e.message || e) };
  }
}

function ok_(data) { return { ok: true, data: JSON.parse(JSON.stringify(data)) }; }

function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

// ---------------------------------------------------------------- setup

/** Run once from the editor. Creates the Sheet, folders, tabs and daily trigger. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('MecTech PR – Purchase Requests');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  ss.setSpreadsheetTimeZone(TZ);

  Object.keys(HEADERS).filter(function (n) { return n !== SH.CATALOG; }).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const h = HEADERS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8eefc');
    sh.setFrozenRows(1);
  });
  [SH.STMT, SH.SUMMARY].forEach(function (n) { if (!ss.getSheetByName(n)) ss.insertSheet(n); });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('แผ่นที่1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);

  // Config defaults
  const cfgSh = ss.getSheetByName(SH.CONFIG);
  const existing = readTable_(cfgSh).map(function (r) { return r.key; });
  DEFAULT_CONFIG.forEach(function (row) {
    if (existing.indexOf(row[0]) === -1) cfgSh.appendRow(row);
  });

  // Folders
  const parent = DriveApp.getFileById(ss.getId()).getParents();
  const root = parent.hasNext() ? parent.next() : DriveApp.getRootFolder();
  let appFolder = findOrCreateFolder_(root, 'MecTech PR');
  DriveApp.getFileById(ss.getId()).moveTo(appFolder);
  const cfg = getConfig_();
  if (!cfg.ATTACH_FOLDER_ID) setConfig_('ATTACH_FOLDER_ID', findOrCreateFolder_(appFolder, 'Attachments').getId());
  if (!cfg.EXPORT_FOLDER_ID) setConfig_('EXPORT_FOLDER_ID', findOrCreateFolder_(appFolder, 'Excel Statements').getId());

  // Owner becomes admin
  const usersSh = ss.getSheetByName(SH.USERS);
  if (usersSh.getLastRow() < 2) {
    const me = Session.getEffectiveUser().getEmail();
    usersSh.appendRow([me, 'Admin', 'admin', '', 'TRUE']);
  }
  usersSh.getRange('D:D').setNumberFormat('@'); // keep PIN leading zeros

  // Daily Excel snapshot at ~18:00
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyExport') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyExport').timeBased().everyDays(1).atHour(18).inTimezone(TZ).create();

  rebuildReports_();
  Logger.log('Setup done. Sheet: ' + ss.getUrl());
  return ss.getUrl();
}

function dailyExport() { exportXlsx_(); }

// The Statement / Monthly Summary / Advance Statement tabs used to be rebuilt inside every save, which
// was the slowest part of each tap. Now a save only sets a flag, and a 1-minute trigger rebuilds the
// tabs in the background, so the Sheet catches up within about a minute.
function markReportsDirty_() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('REPORTS_DIRTY', String(Date.now()));
  if (props.getProperty('FLUSH_TRIGGER') !== '1') {
    try {
      ScriptApp.getProjectTriggers().forEach(function (t) {
        if (t.getHandlerFunction() === 'flushReports') ScriptApp.deleteTrigger(t);
      });
      ScriptApp.newTrigger('flushReports').timeBased().everyMinutes(1).create();
      props.setProperty('FLUSH_TRIGGER', '1');
    } catch (e) { // no trigger permission: fall back to rebuilding now
      console.warn('trigger failed, rebuilding inline', e);
      flushReports(true);
    }
  }
}

/** Trigger handler (and manual run): rebuild the report tabs if something changed. */
function flushReports(force) {
  const props = PropertiesService.getScriptProperties();
  if (force !== true && !props.getProperty('REPORTS_DIRTY')) return;
  props.deleteProperty('REPORTS_DIRTY');
  rebuildReports_();
  rebuildAdvStatement_();
}

function findOrCreateFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

// ---------------------------------------------------------------- sheet helpers

// Per-execution memo. Every google.script.run call is a fresh execution, so this never goes stale
// across requests; within one request it saves re-opening the spreadsheet and re-reading
// Users/Config, which were each read 3+ times per save.
const MEMO_ = { sheets: {} };
function resetMemo_() { delete MEMO_.users; delete MEMO_.config; }

function ss_() {
  if (MEMO_.ss) return MEMO_.ss;
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('ยังไม่ได้รัน setup() / Run setup() in the Apps Script editor first');
  return (MEMO_.ss = SpreadsheetApp.openById(id));
}

function sheet_(name) {
  return MEMO_.sheets[name] || (MEMO_.sheets[name] = ss_().getSheetByName(name));
}

function readTable_(sh) {
  const values = sh.getDataRange().getValues();
  const head = values.shift() || [];
  return values.map(function (r, i) {
    const o = { _row: i + 2, _blank: r.join('') === '' };
    head.forEach(function (h, j) { o[h] = r[j] instanceof Date ? fmtDate_(r[j], true) : r[j]; });
    return o;
  }).filter(function (o) { return !o._blank; });
}

function writeRow_(sh, rowNum, obj) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const row = head.map(function (h) { return obj[h] === undefined ? '' : obj[h]; });
  if (rowNum) sh.getRange(rowNum, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}

function getConfig_() {
  if (MEMO_.config) return MEMO_.config;
  const cfg = MEMO_.config = {};
  readTable_(sheet_(SH.CONFIG)).forEach(function (r) { cfg[r.key] = r.value; });
  cfg.THRESHOLD = Number(cfg.THRESHOLD) || 5000;
  cfg.NOTIFY_EMAIL = String(cfg.NOTIFY_EMAIL).toUpperCase() === 'TRUE';
  cfg.AUTO_REGISTER = String(cfg.AUTO_REGISTER === undefined ? 'TRUE' : cfg.AUTO_REGISTER).toUpperCase() !== 'FALSE';
  return cfg;
}

function setConfig_(key, value) {
  resetMemo_();
  const sh = sheet_(SH.CONFIG);
  const rows = readTable_(sh);
  const r = rows.filter(function (x) { return x.key === key; })[0];
  if (r) sh.getRange(r._row, 2).setValue(value);
  else sh.appendRow([key, value, '']);
}

function fmtDate_(d, withTime) {
  if (!d) return '';
  return Utilities.formatDate(new Date(d), TZ, withTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
}

function now_() { return fmtDate_(new Date(), true); }

// ---------------------------------------------------------------- auth

function getUsers_() {
  if (MEMO_.users) return MEMO_.users;
  return MEMO_.users = readTable_(sheet_(SH.USERS))
    .filter(function (u) {
      const a = String(u.active).trim().toUpperCase();
      return a !== 'FALSE' && a !== 'PENDING' && u.email;
    })
    .map(function (u) {
      return {
        email: String(u.email).trim().toLowerCase(),
        name: u.name || u.email,
        roles: String(u.role || 'requester').toLowerCase().split(/[,\s]+/).filter(String),
        pin: String(u.pin || ''),
      };
    });
}

function findUser_(email) {
  email = String(email || '').trim().toLowerCase();
  return getUsers_().filter(function (u) { return u.email === email; })[0] || null;
}

function publicUser_(u) {
  return { email: u.email, name: u.name, roles: u.roles };
}

/**
 * In Google Workspace (same domain) the signed-in Google account is detected automatically.
 * Otherwise (personal Gmail) users log in with email + PIN from the Users tab.
 */
function currentUser_(token) {
  let email = '';
  try { email = Session.getActiveUser().getEmail(); } catch (e) { /* ignore */ }
  let u = email ? findUser_(email) : null;
  if (!u && email && getConfig_().AUTO_REGISTER) u = autoRegister_(email);
  if (!u && token) {
    const cached = CacheService.getScriptCache().get('tok_' + token);
    if (cached) u = findUser_(cached);
  }
  return u;
}

/**
 * Anyone who can reach the web app (same Workspace domain) and isn't in Users yet is added
 * as a requester, so the team can start right away. Admins can change roles in the Users tab.
 * A user switched off (active = FALSE) is never re-added.
 */
function autoRegister_(email) {
  resetMemo_();
  email = String(email).trim().toLowerCase();
  const sh = sheet_(SH.USERS);
  const all = readTable_(sh).map(function (r) { return String(r.email).trim().toLowerCase(); });
  if (all.indexOf(email) !== -1) return null; // exists but inactive
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!findUser_(email)) sh.appendRow([email, email.split('@')[0], 'requester', '', 'TRUE']);
  } finally { lock.releaseLock(); }
  return findUser_(email);
}

/**
 * Self sign-up: the member picks their own name + PIN. The row is saved with active = PENDING
 * and nobody can log in with it until an admin changes it to TRUE in the Users tab.
 */
function register_(p) {
  resetMemo_();
  const email = String(p.email || '').trim().toLowerCase();
  const name = String(p.name || '').trim();
  const pin = String(p.pin || '').trim();
  if (!name) throw new Error('กรุณากรอกชื่อ / Please enter your name');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('อีเมลไม่ถูกต้อง / Invalid email');
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN ต้องเป็นตัวเลข 4-6 หลัก / PIN must be 4-6 digits');
  const sh = sheet_(SH.USERS);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const exists = readTable_(sh).some(function (r) { return String(r.email).trim().toLowerCase() === email; });
    if (exists) throw new Error('อีเมลนี้สมัครไว้แล้ว ติดต่อแอดมิน / This email is already registered, please contact an admin');
    sh.appendRow([email, name, 'requester', pin, 'PENDING']);
  } finally { lock.releaseLock(); }
  try {
    const admins = getUsers_().filter(function (u) { return u.roles.indexOf('admin') !== -1; }).map(function (u) { return u.email; });
    if (admins.length) {
      MailApp.sendEmail({
        to: admins.join(','),
        subject: '[' + getConfig_().COMPANY + ' PR] สมาชิกใหม่รออนุมัติ / New member waiting: ' + name,
        htmlBody: '<p><b>' + name + '</b> (' + email + ') สมัครใช้งานระบบขอซื้อ / signed up.</p>' +
          '<p>อนุมัติ: เปิดแท็บ Users แล้วเปลี่ยนช่อง active จาก PENDING เป็น TRUE (และแก้ role ถ้าต้องการ)<br>' +
          'To approve: in the Users tab change active from PENDING to TRUE (and adjust role if needed).</p>' +
          '<p><a href="' + ss_().getUrl() + '">Open Google Sheet</a></p>',
      });
    }
  } catch (e) { /* mail quota etc. — sign-up still saved */ }
  return { pending: true };
}

function login_(email, pin) {
  const pend = readTable_(sheet_(SH.USERS)).some(function (r) {
    return String(r.email).trim().toLowerCase() === String(email || '').trim().toLowerCase() &&
      String(r.active).trim().toUpperCase() === 'PENDING';
  });
  if (pend) throw new Error('บัญชีนี้รอแอดมินอนุมัติ / Your account is waiting for admin approval');
  const u = findUser_(email);
  if (!u || !u.pin || String(pin) !== u.pin) throw new Error('อีเมลหรือ PIN ไม่ถูกต้อง / Wrong email or PIN');
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('tok_' + token, u.email, 21600); // 6 hours
  return { token: token, user: publicUser_(u) };
}

function has_(u, role) {
  if (u.roles.indexOf('admin') !== -1) return true;
  if (role === 'lead' && u.roles.indexOf('manager') !== -1) return true;
  return u.roles.indexOf(role) !== -1;
}

function canSeeAll_(u) {
  return has_(u, 'lead') || has_(u, 'manager') || has_(u, 'purchasing');
}

// ---------------------------------------------------------------- read

function bootstrap_(user) {
  const cfg = getConfig_();
  const reqs = readTable_(sheet_(SH.REQ)).filter(function (r) {
    return canSeeAll_(user) || String(r.requester_email).toLowerCase() === user.email;
  }).map(slimReq_).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });

  const month = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  const spent = ['approved', 'ordered', 'received'];
  const stats = {
    pending: reqs.filter(function (r) { return r.status.indexOf('pending') === 0; }).length,
    approvedThisMonth: reqs.filter(function (r) { return spent.indexOf(r.status) !== -1 && String(r.created_at).indexOf(month) === 0; }).length,
    spendThisMonth: reqs.filter(function (r) { return spent.indexOf(r.status) !== -1 && String(r.created_at).indexOf(month) === 0; })
      .reduce(function (s, r) { return s + Number(r.total || 0); }, 0),
    waitingReceive: reqs.filter(function (r) { return r.status === 'ordered'; }).length,
    myQueue: reqs.filter(function (r) { return canAct_(user, r).length > 0 && r.status !== 'draft'; }).length,
  };
  reqs.forEach(function (r) { r.actions = canAct_(user, r); });

  return {
    user: publicUser_(user),
    company: cfg.COMPANY || 'MecTech',
    threshold: cfg.THRESHOLD,
    departments: departments_(cfg),
    catalog: catalog_(),
    sheetUrl: ss_().getUrl(),
    statusLabels: STATUS_TH,
    requests: reqs,
    stats: stats,
    advQueue: advQueueCount_(user),
    advances: advList_(user),
    pendingUsers: has_(user, 'admin') ? pendingUsers_() : [],
    members: has_(user, 'admin') ? getUsers_().map(publicUser_) : [],
  };
}

function pendingUsers_() {
  return readTable_(sheet_(SH.USERS))
    .filter(function (r) { return String(r.active).trim().toUpperCase() === 'PENDING'; })
    .map(function (r) { return { email: String(r.email).trim().toLowerCase(), name: r.name || r.email }; });
}

const MEMBER_ROLES = ['requester', 'lead', 'manager', 'purchasing', 'admin'];

/** Admin approves or rejects a self sign-up from inside the app. */
function decideMember_(user, p) {
  resetMemo_();
  if (!has_(user, 'admin')) throw new Error('เฉพาะแอดมิน / Admins only');
  const email = String(p.email || '').trim().toLowerCase();
  const role = MEMBER_ROLES.indexOf(p.role) !== -1 ? p.role : 'requester';
  const sh = sheet_(SH.USERS);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let name = email;
  try {
    const values = sh.getDataRange().getValues();
    const head = values[0];
    const cE = head.indexOf('email'), cR = head.indexOf('role'), cA = head.indexOf('active'), cN = head.indexOf('name');
    let row = -1;
    for (let i = 1; i < values.length; i++) {
      const st = String(values[i][cA]).trim().toUpperCase();
      const want = (p.decision === 'approve' || p.decision === 'reject') ? st === 'PENDING' : (st !== 'PENDING' && st !== 'FALSE');
      if (String(values[i][cE]).trim().toLowerCase() === email && want) { row = i + 1; name = values[i][cN] || email; break; }
    }
    if (row < 0) throw new Error('ไม่พบสมาชิกนี้ / Member not found');
    if (p.decision === 'update') {
      if (email === user.email && role !== 'admin') throw new Error('เปลี่ยนสิทธิ์แอดมินของตัวเองไม่ได้ / You cannot remove your own admin role');
      sh.getRange(row, cR + 1).setValue(role);
    } else if (p.decision === 'remove') {
      if (email === user.email) throw new Error('ลบตัวเองไม่ได้ / You cannot remove yourself');
      sh.getRange(row, cA + 1).setValue('FALSE');
    } else if (p.decision === 'approve') {
      sh.getRange(row, cR + 1).setValue(role);
      sh.getRange(row, cA + 1).setValue('TRUE');
    } else {
      sh.getRange(row, cA + 1).setValue('FALSE');
    }
  } finally { lock.releaseLock(); }
  if (p.decision === 'approve') {
    try {
      const url = ScriptApp.getService().getUrl().replace(/\/a\/macros\/[^/]+\//, '/macros/');
      MailApp.sendEmail({
        to: email,
        subject: '[' + getConfig_().COMPANY + ' PR] บัญชีของคุณได้รับอนุมัติแล้ว / Your account is approved',
        htmlBody: '<p>สวัสดี ' + name + ',</p><p>บัญชีของคุณได้รับอนุมัติแล้ว เข้าสู่ระบบด้วยอีเมลนี้และ PIN ที่ตั้งไว้<br>' +
          'Your account is approved. Sign in with this email and the PIN you chose.</p><p><a href="' + url + '">' + url + '</a></p>',
      });
    } catch (e) { /* ignore mail errors */ }
  }
  return { email: email, decision: p.decision };
}

function slimReq_(r) {
  return {
    pr_no: r.pr_no, created_at: String(r.created_at), requester_email: r.requester_email,
    requester_name: r.requester_name, title: r.title, supplier: r.supplier, total: Number(r.total || 0),
    status: r.status, needed_by: r.needed_by ? String(r.needed_by).slice(0, 10) : '',
    job_id: String(r.job_id || ''), department: String(r.department || ''),
  };
}

function parseList_(v) {
  try { const a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

/** Add any header in HEADERS that an older sheet does not have yet (new columns go at the end). */
function ensureCols_(name) {
  const sh = sheet_(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  HEADERS[name].forEach(function (h) {
    if (head.indexOf(h) === -1) { head.push(h); sh.getRange(1, head.length).setValue(h); }
  });
}

const SLIP_STATUSES = ['approved', 'ordered', 'received'];
/** Payment slips can be added once a PR is approved, by purchasing/admin or the requester. */
function canSlip_(u, r) {
  if (SLIP_STATUSES.indexOf(r.status) === -1) return false;
  return has_(u, 'purchasing') || String(r.requester_email).toLowerCase() === u.email;
}

function saveSlips_(user, p) {
  ensureCols_(SH.REQ);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = findReq_(p.pr_no);
    if (!canSlip_(user, r)) throw new Error('แนบสลิปได้หลังอนุมัติแล้วเท่านั้น โดยฝ่ายจัดซื้อหรือผู้ขอ / Slips can be added after approval by purchasing or the requester');
    let slips = parseList_(r.payment_slips);
    if (p.remove && p.remove.length) slips = slips.filter(function (x) { return p.remove.indexOf(x.id) === -1; });
    const added = (p.files || []).map(function (f) {
      const a = saveAttachment_(r.pr_no, { name: 'SLIP_' + f.name, mimeType: f.mimeType, data: f.data });
      a.by = user.email; a.at = now_();
      return a;
    });
    slips = slips.concat(added);
    r.payment_slips = JSON.stringify(slips);
    if (slips.length && !r.paid_at) r.paid_at = now_();
    if (!slips.length) r.paid_at = '';
    r.updated_at = now_();
    writeRow_(sheet_(SH.REQ), r._row, r);
    if (added.length) log_(r.pr_no, user.email, 'แนบสลิปโอนจ่าย', r.status, r.status, added.map(function (a) { return a.name; }).join(', '));
    if (p.remove && p.remove.length) log_(r.pr_no, user.email, 'ลบสลิปโอนจ่าย', r.status, r.status, '');
    return { pr_no: r.pr_no, payment_slips: slips };
  } finally {
    lock.releaseLock();
  }
}

function findReq_(prNo) {
  const sh = sheet_(SH.REQ);
  const r = readTable_(sh).filter(function (x) { return x.pr_no === prNo; })[0];
  if (!r) throw new Error('ไม่พบใบขอซื้อ / PR not found: ' + prNo);
  return r;
}

function getRequest_(user, prNo) {
  const r = findReq_(prNo);
  if (!canSeeAll_(user) && String(r.requester_email).toLowerCase() !== user.email) throw new Error('ไม่มีสิทธิ์ดูรายการนี้ / Not allowed to view this PR');
  const items = readTable_(sheet_(SH.ITEMS)).filter(function (i) { return i.pr_no === prNo; })
    .sort(function (a, b) { return a.line - b.line; });
  const log = readTable_(sheet_(SH.LOG)).filter(function (l) { return l.pr_no === prNo; });
  let attachments = [];
  try { attachments = r.attachments ? JSON.parse(r.attachments) : []; } catch (e) { /* ignore */ }
  const out = slimReq_(r);
  Object.assign(out, {
    reason: r.reason, lead_email: r.lead_email, lead_at: String(r.lead_at || ''),
    manager_email: r.manager_email, manager_at: String(r.manager_at || ''),
    reject_reason: r.reject_reason, po_no: r.po_no, ordered_at: String(r.ordered_at || ''),
    received_at: String(r.received_at || ''), attachments: attachments,
    payment_slips: parseList_(r.payment_slips), paid_at: String(r.paid_at || ''), canSlip: canSlip_(user, r),
    items: items.map(function (i) {
      return { item: i.item, spec: i.spec, qty: Number(i.qty), unit: i.unit, unit_price: Number(i.unit_price), amount: Number(i.amount) };
    }),
    log: log.map(function (l) { return { time: String(l.time), actor: l.actor, action: l.action, to_status: l.to_status, note: l.note }; }),
    actions: canAct_(user, r),
    needsManager: Number(r.total) >= getConfig_().THRESHOLD,
  });
  return out;
}

// ---------------------------------------------------------------- write

function nextPrNo_() {
  const cfg = getConfig_();
  const ym = Utilities.formatDate(new Date(), TZ, 'yyMM');
  const prefix = (cfg.PR_PREFIX || 'PR') + '-' + ym + '-';
  const nums = readTable_(sheet_(SH.REQ)).map(function (r) { return String(r.pr_no); })
    .filter(function (n) { return n.indexOf(prefix) === 0; })
    .map(function (n) { return Number(n.slice(prefix.length)) || 0; });
  const next = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
  return prefix + ('000' + next).slice(-4);
}

/** Create or update a draft; optionally submit it for approval. */
function saveRequest_(user, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const items = (p.items || []).filter(function (i) { return String(i.item || '').trim(); }).map(function (i, idx) {
      const qty = Number(i.qty) || 0, price = Number(i.unit_price) || 0;
      return { line: idx + 1, item: String(i.item).trim(), spec: i.spec || '', qty: qty, unit: i.unit || '', unit_price: price, amount: Math.round(qty * price * 100) / 100 };
    });
    if (!items.length) throw new Error('กรุณาใส่รายการอย่างน้อย 1 รายการ / Add at least one item');
    if (!String(p.title || '').trim()) throw new Error('กรุณาใส่หัวข้อ / Please enter a title');
    const dept = String(p.department || '').trim();
    if (!dept) throw new Error('กรุณาเลือกแผนก / Please choose a department');
    if (departments_().indexOf(dept) === -1) throw new Error('แผนกไม่ถูกต้อง / Unknown department');
    ensureCols_(SH.REQ);
    const total = items.reduce(function (s, i) { return s + i.amount; }, 0);

    const reqSh = sheet_(SH.REQ);
    let rec, rowNum = null, fromStatus = '';
    if (p.pr_no) {
      rec = findReq_(p.pr_no);
      rowNum = rec._row;
      fromStatus = rec.status;
      if (String(rec.requester_email).toLowerCase() !== user.email) throw new Error('แก้ไขได้เฉพาะใบขอซื้อของตัวเอง / You can only edit your own PRs');
      if ([STATUS.DRAFT, STATUS.REJECTED].indexOf(rec.status) === -1) throw new Error('แก้ไขได้เฉพาะฉบับร่างหรือที่ถูกตีกลับ / Only drafts or rejected PRs can be edited');
    } else {
      rec = { pr_no: nextPrNo_(), created_at: now_(), requester_email: user.email, requester_name: user.name, status: STATUS.DRAFT, attachments: '[]' };
    }

    let attachments = [];
    try { attachments = JSON.parse(rec.attachments || '[]'); } catch (e) { attachments = []; }
    if (p.removeAttachments) attachments = attachments.filter(function (a) { return p.removeAttachments.indexOf(a.id) === -1; });
    (p.newFiles || []).forEach(function (f) { attachments.push(saveAttachment_(rec.pr_no, f)); });

    Object.assign(rec, {
      title: String(p.title).trim(), supplier: p.supplier || '', reason: p.reason || '',
      job_id: String(p.job_id || '').trim(), department: dept,
      needed_by: p.needed_by || '', total: total, attachments: JSON.stringify(attachments),
      reject_reason: '', lead_email: '', lead_at: '', manager_email: '', manager_at: '', updated_at: now_(),
    });

    let action = rowNum ? 'แก้ไข' : 'สร้าง';
    if (p.submit) {
      // a lead can't approve their own request, so it goes straight to a manager
      rec.status = has_(user, 'lead') ? STATUS.PENDING_MGR : STATUS.PENDING_LEAD;
      action = 'ส่งขออนุมัติ';
    } else {
      rec.status = STATUS.DRAFT;
    }

    writeRow_(reqSh, rowNum, rec);
    replaceItems_(rec.pr_no, items);
    log_(rec.pr_no, user.email, action, fromStatus, rec.status, '');
    if (p.submit) notify_(rec, 'submitted');
    markReportsDirty_();
    return { pr_no: rec.pr_no, status: rec.status };
  } finally {
    lock.releaseLock();
  }
}

function replaceItems_(prNo, items) {
  const sh = sheet_(SH.ITEMS);
  const values = sh.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (values[i][0] === prNo) sh.deleteRow(i + 1);
  }
  const rows = items.map(function (i) { return [prNo, i.line, i.item, i.spec, i.qty, i.unit, i.unit_price, i.amount]; });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function saveAttachment_(prNo, f) {
  const cfg = getConfig_();
  const folder = DriveApp.getFolderById(cfg.ATTACH_FOLDER_ID);
  const bytes = Utilities.base64Decode(f.data);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('ไฟล์ใหญ่เกิน 8MB / File larger than 8MB: ' + f.name);
  const file = folder.createFile(Utilities.newBlob(bytes, f.mimeType || 'application/octet-stream', prNo + '_' + f.name));
  try {
    if (cfg.ATTACH_SHARING === 'link') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    else if (cfg.ATTACH_SHARING === 'domain') file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { console.warn('sharing failed', e); }
  return { id: file.getId(), name: f.name, url: file.getUrl(), mimeType: f.mimeType };
}

/** Which actions this user can take on this request right now. */
function canAct_(u, r) {
  const mine = String(r.requester_email).toLowerCase() === u.email;
  const a = [];
  switch (r.status) {
    case STATUS.DRAFT:
      if (mine) a.push('edit', 'submit', 'cancel');
      break;
    case STATUS.REJECTED:
      if (mine) a.push('edit', 'cancel');
      break;
    case STATUS.PENDING_LEAD:
      if (!mine && has_(u, 'lead')) a.push('approve', 'reject');
      if (mine) a.push('cancel');
      break;
    case STATUS.PENDING_MGR:
      if (!mine && has_(u, 'manager')) a.push('approve', 'reject');
      if (mine) a.push('cancel');
      break;
    case STATUS.APPROVED:
      if (has_(u, 'purchasing')) a.push('order');
      break;
    case STATUS.ORDERED:
      if (has_(u, 'purchasing') || mine) a.push('receive');
      break;
  }
  return a;
}

function act_(user, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = findReq_(p.pr_no);
    const allowed = canAct_(user, r);
    if (p.action === 'submit') {
      lock.releaseLock();
      const full = getRequest_(user, p.pr_no);
      return saveRequest_(user, { pr_no: p.pr_no, title: full.title, supplier: full.supplier, reason: full.reason, needed_by: full.needed_by, department: full.department, job_id: full.job_id, items: full.items, submit: true });
    }
    if (allowed.indexOf(p.action) === -1) throw new Error('ไม่สามารถทำรายการนี้ได้ / Action not allowed (' + stBi_(r.status) + ')');
    const from = r.status;
    const cfg = getConfig_();
    let event = '', label = '';

    if (p.action === 'approve') {
      if (r.status === STATUS.PENDING_LEAD) {
        r.lead_email = user.email; r.lead_at = now_();
        // a manager approving at the lead step covers both steps
        const mgrToo = has_(user, 'manager');
        if (Number(r.total) >= cfg.THRESHOLD && !mgrToo) {
          r.status = STATUS.PENDING_MGR; event = 'submitted';
        } else {
          if (Number(r.total) >= cfg.THRESHOLD) { r.manager_email = user.email; r.manager_at = now_(); }
          r.status = STATUS.APPROVED; event = 'approved';
        }
      } else {
        r.manager_email = user.email; r.manager_at = now_();
        r.status = STATUS.APPROVED; event = 'approved';
      }
      label = 'อนุมัติ';
    } else if (p.action === 'reject') {
      if (!String(p.note || '').trim()) throw new Error('กรุณาระบุเหตุผลที่ไม่อนุมัติ / Please give a reason for rejecting');
      r.status = STATUS.REJECTED; r.reject_reason = p.note; event = 'rejected'; label = 'ไม่อนุมัติ';
    } else if (p.action === 'order') {
      r.status = STATUS.ORDERED; r.po_no = p.po_no || ''; r.ordered_at = now_(); event = 'ordered'; label = 'สั่งซื้อ';
    } else if (p.action === 'receive') {
      r.status = STATUS.RECEIVED; r.received_at = p.date ? p.date : now_(); event = 'received'; label = 'รับของ';
    } else if (p.action === 'cancel') {
      r.status = STATUS.CANCELLED; label = 'ยกเลิก';
    }
    r.updated_at = now_();
    writeRow_(sheet_(SH.REQ), r._row, r);
    log_(r.pr_no, user.email, label, from, r.status, p.note || p.po_no || '');
    if (event) notify_(r, event, p.note);
    markReportsDirty_();
    return { pr_no: r.pr_no, status: r.status };
  } finally {
    try { lock.releaseLock(); } catch (e) { /* already released */ }
  }
}

function log_(prNo, actor, action, from, to, note) {
  sheet_(SH.LOG).appendRow([now_(), prNo, actor, action, from || '', to || '', note || '']);
}

// ---------------------------------------------------------------- notifications

function notify_(r, event, note) {
  const cfg = getConfig_();
  if (!cfg.NOTIFY_EMAIL) return;
  const users = getUsers_();
  const url = ScriptApp.getService().getUrl() || '';
  const money = fmtMoney_(r.total);
  let to = [], subject = '', body = '';

  if (event === 'submitted') {
    const role = r.status === STATUS.PENDING_MGR ? 'manager' : 'lead';
    to = users.filter(function (u) { return u.roles.indexOf(role) !== -1 && u.email !== String(r.requester_email).toLowerCase(); })
      .map(function (u) { return u.email; });
    subject = '[' + APP_NAME + '] รออนุมัติ / Approval needed ' + r.pr_no + ' – ' + r.title + ' (' + money + ' THB)';
    body = esc_(r.requester_name) + ' ขออนุมัติซื้อ <b>' + esc_(r.title) + '</b> ยอดรวม <b>' + money + ' บาท</b>' +
      '<br><span style="color:#667">' + esc_(r.requester_name) + ' requests approval for <b>' + esc_(r.title) + '</b>, total <b>' + money + ' THB</b></span>';
  } else if (event === 'approved' || event === 'rejected') {
    to = [r.requester_email];
    subject = '[' + APP_NAME + '] ' + r.pr_no + ' ' + stBi_(r.status);
    body = 'ใบขอซื้อ / PR <b>' + esc_(r.title) + '</b>: ' + stBi_(r.status) + (note ? '<br>หมายเหตุ / Note: ' + esc_(note) : '');
    if (event === 'approved') {
      const buyers = users.filter(function (u) { return u.roles.indexOf('purchasing') !== -1; }).map(function (u) { return u.email; });
      to = to.concat(buyers);
      body += '<br>ฝ่ายจัดซื้อดำเนินการสั่งซื้อได้เลย / Purchasing can now place the order';
    }
  } else if (event === 'ordered' || event === 'received') {
    to = [r.requester_email];
    subject = '[' + APP_NAME + '] ' + r.pr_no + ' ' + stBi_(r.status);
    body = 'ใบขอซื้อ / PR <b>' + esc_(r.title) + '</b>: ' + stBi_(r.status) + (r.po_no ? ' (PO: ' + esc_(r.po_no) + ')' : '');
  }
  to = to.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
  if (!to.length) return;
  try {
    MailApp.sendEmail({
      to: to.join(','),
      subject: subject,
      htmlBody: '<div style="font-family:sans-serif;font-size:14px">' + body +
        (url ? '<p><a href="' + url + '" style="background:#2f5bea;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">เปิดแอป / Open ' + APP_NAME + '</a></p>' : '') + '</div>',
      name: APP_NAME,
    });
  } catch (e) { console.warn('mail failed', e); }
}

function esc_(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmtMoney_(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// ---------------------------------------------------------------- reports (Statement + Monthly Summary)

/** Rebuilds the human-readable Statement and Monthly Summary tabs. Called after every change. */
function rebuildReports_() {
  const ss = ss_();
  const reqs = readTable_(ss.getSheetByName(SH.REQ));
  const items = readTable_(ss.getSheetByName(SH.ITEMS));
  const users = getUsers_();
  const nameOf = function (e) { const u = users.filter(function (x) { return x.email === String(e).toLowerCase(); })[0]; return u ? u.name : (e || ''); };
  const byNo = {};
  reqs.forEach(function (r) { byNo[r.pr_no] = r; });

  // Statement: one line per item
  const head = ['เลขที่ PR / PR No.', 'วันที่ขอ / Date', 'ผู้ขอ / Requester', 'แผนก / Department', 'Job ID', 'หัวข้อ / Title', 'รายการ / Item',
    'รายละเอียด / Details', 'จำนวน / Qty', 'หน่วย / Unit', 'ราคา/หน่วย / Unit price', 'เป็นเงิน / Amount',
    'ยอดรวม PR / PR total', 'ผู้ขาย / Supplier', 'หัวหน้าทีมอนุมัติ / Lead approver', 'ผู้จัดการอนุมัติ / Manager approver',
    'สถานะ / Status', 'เลขที่ PO / PO No.', 'วันที่สั่งซื้อ / Ordered', 'วันที่รับของ / Received'];
  const rows = items.filter(function (i) { return byNo[i.pr_no] && byNo[i.pr_no].status !== STATUS.DRAFT; })
    .sort(function (a, b) { return a.pr_no === b.pr_no ? a.line - b.line : (a.pr_no < b.pr_no ? 1 : -1); })
    .map(function (i) {
      const r = byNo[i.pr_no];
      return [r.pr_no, String(r.created_at).slice(0, 10), r.requester_name, r.department || '', String(r.job_id || ''), r.title, i.item, i.spec, Number(i.qty), i.unit,
        Number(i.unit_price), Number(i.amount), Number(r.total), r.supplier, nameOf(r.lead_email), nameOf(r.manager_email),
        stBi_(r.status), r.po_no, String(r.ordered_at || '').slice(0, 10), String(r.received_at || '').slice(0, 10)];
    });
  writeReport_(ss.getSheetByName(SH.STMT), head, rows, [9, 11, 12, 13]);

  // Monthly summary
  const months = {};
  const spent = ['approved', 'ordered', 'received'];
  reqs.filter(function (r) { return r.status !== STATUS.DRAFT; }).forEach(function (r) {
    const m = String(r.created_at).slice(0, 7);
    const o = months[m] = months[m] || { n: 0, ok: 0, rej: 0, pend: 0, req: 0, appr: 0, recv: 0 };
    o.n++; o.req += Number(r.total || 0);
    if (spent.indexOf(r.status) !== -1) { o.ok++; o.appr += Number(r.total || 0); }
    if (r.status === STATUS.RECEIVED) o.recv += Number(r.total || 0);
    if (r.status === STATUS.REJECTED) o.rej++;
    if (String(r.status).indexOf('pending') === 0) o.pend++;
  });
  const sHead = ['เดือน / Month', 'จำนวน PR / PRs', 'อนุมัติ / Approved', 'ไม่อนุมัติ / Rejected', 'รออนุมัติ / Pending',
    'ยอดขอซื้อ / Requested (THB)', 'ยอดอนุมัติ / Approved (THB)', 'ยอดรับของแล้ว / Received (THB)'];
  const sRows = Object.keys(months).sort().reverse().map(function (m) {
    const o = months[m];
    return [m, o.n, o.ok, o.rej, o.pend, o.req, o.appr, o.recv];
  });
  writeReport_(ss.getSheetByName(SH.SUMMARY), sHead, sRows, [6, 7, 8]);
}

function writeReport_(sh, head, rows, moneyCols) {
  sh.clearContents();
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#2f5bea').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  if (rows.length) {
    sh.getRange(2, 1, rows.length, head.length).setValues(rows);
    moneyCols.forEach(function (c) { sh.getRange(2, c, rows.length, 1).setNumberFormat('#,##0.00'); });
  }
}

// ---------------------------------------------------------------- Excel export

/** Saves the whole Sheet as .xlsx into the "Excel Statements" folder (one file per month, overwritten daily). */
function exportXlsx_(withData) {
  flushReports();
  SpreadsheetApp.flush();
  const ss = ss_();
  const cfg = getConfig_();
  const url = 'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx';
  const blob = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getBlob();
  const name = 'MecTech-PR-Statement-' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM') + '.xlsx';
  blob.setName(name);
  const folder = DriveApp.getFolderById(cfg.EXPORT_FOLDER_ID);
  const old = folder.getFilesByName(name);
  while (old.hasNext()) old.next().setTrashed(true);
  const file = folder.createFile(blob);
  const out = { name: name, url: file.getUrl() };
  if (withData) out.data = Utilities.base64Encode(blob.getBytes());
  return out;
}

// ================================================================ Cash advance (เงิน Advance)
//
// Flow (no approval step): the requester records the advance received → reviewers (purchasing/admin,
// plus Config ADV_REVIEWERS emails) get a notice → the requester records each expense with a product/
// progress photo and a payment slip (reviewers notified) → submits for clearance → a reviewer marks it
// cleared or returns it for fixes. Old pending/approved records still work through canAdvAct_.

const ADV = { MAIN: 'Advances', ITEMS: 'Advance Items', STMT: 'Advance Statement' };
const ADV_HEADERS = {
  'Advances': ['adv_no', 'created_at', 'requester_email', 'requester_name', 'department', 'job_id', 'purpose',
    'needed_by', 'amount', 'status', 'lead_email', 'lead_at', 'manager_email', 'manager_at', 'paid_by', 'paid_at',
    'pay_slips', 'spent', 'balance', 'submitted_at', 'cleared_by', 'cleared_at', 'note', 'updated_at'],
  'Advance Items': ['adv_no', 'line', 'date', 'description', 'category', 'amount', 'receipts', 'created_at', 'photos', 'slips', 'billable'],
};
const ADV_CATEGORIES = ['ค่าเดินทาง / Travel', 'ค่าน้ำมัน / Fuel', 'ค่าที่พัก / Accommodation', 'ค่าอาหาร / Meals',
  'วัสดุอุปกรณ์ / Materials', 'ค่าขนส่ง / Freight', 'ค่าบริการ / Services', 'อื่นๆ / Other'];

function advSheet_(name) {
  const key = 'adv:' + name;
  if (MEMO_.sheets[key]) return MEMO_.sheets[key];
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (ADV_HEADERS[name]) {
      sh.getRange(1, 1, 1, ADV_HEADERS[name].length).setValues([ADV_HEADERS[name]]).setFontWeight('bold').setBackground('#e8eefc');
      sh.setFrozenRows(1);
    }
  } else if (ADV_HEADERS[name] && sh.getLastColumn() > 0) {
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    ADV_HEADERS[name].forEach(function (h) {
      if (head.indexOf(h) === -1) { head.push(h); sh.getRange(1, head.length).setValue(h).setFontWeight('bold'); }
    });
  }
  return (MEMO_.sheets[key] = sh);
}

function nextAdvNo_() {
  const ym = Utilities.formatDate(new Date(), TZ, 'yyMM');
  const prefix = 'ADV-' + ym + '-';
  const nums = readTable_(advSheet_(ADV.MAIN)).map(function (r) { return String(r.adv_no); })
    .filter(function (n) { return n.indexOf(prefix) === 0; })
    .map(function (n) { return Number(n.slice(prefix.length)) || 0; });
  return prefix + ('000' + ((nums.length ? Math.max.apply(null, nums) : 0) + 1)).slice(-4);
}

function findAdv_(no) {
  const r = readTable_(advSheet_(ADV.MAIN)).filter(function (x) { return x.adv_no === no; })[0];
  if (!r) throw new Error('ไม่พบใบเบิก / Advance not found: ' + no);
  return r;
}

function advItems_(no) {
  return readTable_(advSheet_(ADV.ITEMS)).filter(function (i) { return i.adv_no === no; })
    .sort(function (a, b) { return Number(a.line) - Number(b.line); });
}

function canAdvAct_(u, r) {
  const mine = String(r.requester_email).toLowerCase() === u.email;
  const a = [];
  switch (r.status) {
    case STATUS.PENDING_LEAD:
      if (!mine && has_(u, 'lead')) a.push('approve', 'reject');
      if (mine) a.push('cancel');
      break;
    case STATUS.PENDING_MGR:
      if (!mine && has_(u, 'manager')) a.push('approve', 'reject');
      if (mine) a.push('cancel');
      break;
    case 'approved':
      if (has_(u, 'purchasing')) a.push('pay');
      if (mine) a.push('cancel');
      break;
    case 'paid':
      if (mine) a.push('addItem', 'submitClear');
      if (mine && !Number(r.spent || 0)) a.push('cancel');
      break;
    case 'clearing':
      if (has_(u, 'purchasing') && !mine) a.push('clear', 'return');
      if (has_(u, 'admin')) { if (a.indexOf('clear') === -1) a.push('clear', 'return'); }
      break;
  }
  return a;
}

function slimAdv_(r) {
  return {
    adv_no: r.adv_no, created_at: String(r.created_at), requester_email: r.requester_email, requester_name: r.requester_name,
    department: String(r.department || ''), job_id: String(r.job_id || ''), purpose: r.purpose,
    amount: Number(r.amount || 0), spent: Number(r.spent || 0), balance: Number(r.balance || 0), status: r.status,
  };
}

function advQueueCount_(user) {
  try {
    return readTable_(advSheet_(ADV.MAIN)).filter(function (r) {
      return canAdvAct_(user, r).some(function (a) { return ['approve', 'pay', 'clear'].indexOf(a) !== -1; });
    }).length;
  } catch (e) { return 0; }
}

function advList_(user) {
  return readTable_(advSheet_(ADV.MAIN))
    .filter(function (r) { return canSeeAll_(user) || String(r.requester_email).toLowerCase() === user.email; })
    .map(function (r) { const o = slimAdv_(r); o.actions = canAdvAct_(user, r); return o; })
    .sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
}

function advGet_(user, no) {
  const r = findAdv_(no);
  if (!canSeeAll_(user) && String(r.requester_email).toLowerCase() !== user.email) throw new Error('ไม่มีสิทธิ์ดูรายการนี้ / Not allowed');
  const out = slimAdv_(r);
  Object.assign(out, {
    needed_by: r.needed_by ? String(r.needed_by).slice(0, 10) : '', note: r.note || '',
    lead_email: r.lead_email, lead_at: String(r.lead_at || ''), manager_email: r.manager_email, manager_at: String(r.manager_at || ''),
    paid_by: r.paid_by, paid_at: String(r.paid_at || ''), pay_slips: parseList_(r.pay_slips),
    submitted_at: String(r.submitted_at || ''), cleared_by: r.cleared_by, cleared_at: String(r.cleared_at || ''),
    actions: canAdvAct_(user, r), categories: ADV_CATEGORIES,
    items: advItems_(no).map(function (i) {
      return { line: Number(i.line), date: String(i.date || '').slice(0, 10), description: i.description, category: i.category,
        amount: Number(i.amount || 0), receipts: parseList_(i.receipts), photos: parseList_(i.photos), slips: parseList_(i.slips),
        billable: String(i.billable).toUpperCase() === 'TRUE' };
    }),
    log: readTable_(sheet_(SH.LOG)).filter(function (l) { return l.pr_no === no; })
      .map(function (l) { return { time: String(l.time), actor: l.actor, action: l.action, note: l.note }; }),
  });
  return out;
}

/** Record an advance. No approval: it opens straight away and the reviewers get a notice. */
function advSave_(user, p) {
  const amount = Math.round((Number(p.amount) || 0) * 100) / 100;
  if (amount <= 0) throw new Error('กรุณาใส่จำนวนเงิน / Please enter the amount');
  if (!String(p.purpose || '').trim()) throw new Error('กรุณาใส่วัตถุประสงค์ / Please enter the purpose');
  const dept = String(p.department || '').trim();
  if (departments_().indexOf(dept) === -1) throw new Error('กรุณาเลือกแผนก / Please choose a department');
  const cfg = getConfig_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = {
      adv_no: nextAdvNo_(), created_at: now_(), requester_email: user.email, requester_name: user.name,
      department: dept, job_id: String(p.job_id || '').trim(), purpose: String(p.purpose).trim(), needed_by: p.needed_by || '',
      amount: amount, spent: 0, balance: amount, pay_slips: '[]', updated_at: now_(),
      status: 'paid', paid_by: user.email, paid_at: now_(),
    };
    writeRow_(advSheet_(ADV.MAIN), null, r);
    log_(r.adv_no, user.email, 'เปิดรายการเงิน Advance (แจ้งผู้ตรวจสอบ)', '', r.status, fmtMoney_(amount));
    advNotify_(r, 'opened');
    markReportsDirty_();
    return { adv_no: r.adv_no, status: r.status };
  } finally { lock.releaseLock(); }
}

function advAct_(user, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = findAdv_(p.adv_no);
    const allowed = canAdvAct_(user, r);
    if (allowed.indexOf(p.action) === -1) throw new Error('ไม่สามารถทำรายการนี้ได้ / Action not allowed (' + stBi_(r.status) + ')');
    const from = r.status, cfg = getConfig_();
    let label = '', event = '';
    if (p.action === 'approve') {
      if (r.status === STATUS.PENDING_LEAD) {
        r.lead_email = user.email; r.lead_at = now_();
        if (Number(r.amount) >= cfg.THRESHOLD && !has_(user, 'manager')) { r.status = STATUS.PENDING_MGR; event = 'submitted'; }
        else { r.status = 'approved'; event = 'approved'; }
      } else { r.manager_email = user.email; r.manager_at = now_(); r.status = 'approved'; event = 'approved'; }
      label = 'อนุมัติ';
    } else if (p.action === 'reject') {
      if (!String(p.note || '').trim()) throw new Error('กรุณาระบุเหตุผล / Please give a reason');
      r.status = STATUS.REJECTED; r.note = p.note; label = 'ไม่อนุมัติ'; event = 'rejected';
    } else if (p.action === 'cancel') {
      r.status = STATUS.CANCELLED; label = 'ยกเลิก';
    } else if (p.action === 'pay') {
      const slips = parseList_(r.pay_slips).concat((p.files || []).map(function (f) {
        return saveAttachment_(r.adv_no, { name: 'PAY_' + f.name, mimeType: f.mimeType, data: f.data });
      }));
      r.pay_slips = JSON.stringify(slips);
      r.paid_by = user.email; r.paid_at = now_(); r.status = 'paid'; label = 'จ่ายเงิน Advance'; event = 'paid';
    } else if (p.action === 'submitClear') {
      if (!advItems_(r.adv_no).length) throw new Error('กรุณาบันทึกค่าใช้จ่ายอย่างน้อย 1 รายการ / Add at least one expense');
      r.status = 'clearing'; r.submitted_at = now_(); label = 'ส่งเคลียร์เงิน Advance'; event = 'clearing';
    } else if (p.action === 'clear') {
      r.status = 'cleared'; r.cleared_by = user.email; r.cleared_at = now_(); r.note = p.note || r.note || '';
      label = 'เคลียร์แล้ว'; event = 'cleared';
    } else if (p.action === 'return') {
      if (!String(p.note || '').trim()) throw new Error('กรุณาระบุสิ่งที่ต้องแก้ / Please say what to fix');
      r.status = 'paid'; r.note = p.note; label = 'ตีกลับให้แก้ไข'; event = 'returned';
    }
    r.updated_at = now_();
    writeRow_(advSheet_(ADV.MAIN), r._row, r);
    log_(r.adv_no, user.email, label, from, r.status, p.note || '');
    if (event) advNotify_(r, event, p.note);
    markReportsDirty_();
    return { adv_no: r.adv_no, status: r.status };
  } finally { lock.releaseLock(); }
}

/** Add or remove one expense line (with receipt photos) while the advance is being spent. */
function advItem_(user, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = findAdv_(p.adv_no);
    if (canAdvAct_(user, r).indexOf('addItem') === -1) throw new Error('บันทึกค่าใช้จ่ายได้เฉพาะผู้เบิก หลังได้รับเงินแล้ว / Only the requester can add expenses after payment');
    const sh = advSheet_(ADV.ITEMS);
    let newLine = null;
    if (p.removeLine) {
      const row = advItems_(r.adv_no).filter(function (i) { return Number(i.line) === Number(p.removeLine); })[0];
      if (row) sh.deleteRow(row._row);
      log_(r.adv_no, user.email, 'ลบค่าใช้จ่าย', r.status, r.status, 'line ' + p.removeLine);
    } else {
      const amount = Math.round((Number(p.amount) || 0) * 100) / 100;
      if (amount <= 0) throw new Error('กรุณาใส่จำนวนเงิน / Please enter the amount');
      if (!String(p.description || '').trim()) throw new Error('กรุณาใส่รายละเอียด / Please enter a description');
      const lines = advItems_(r.adv_no).map(function (i) { return Number(i.line); });
      const save = function (list, prefix) {
        return (list || []).map(function (f) {
          return saveAttachment_(r.adv_no, { name: prefix + f.name, mimeType: f.mimeType, data: f.data });
        });
      };
      const receipts = save(p.files, 'RCPT_'), photos = save(p.photos, 'PHOTO_'), slips = save(p.slips, 'SLIP_');
      writeRow_(sh, null, {
        adv_no: r.adv_no, line: (lines.length ? Math.max.apply(null, lines) : 0) + 1, date: p.date || fmtDate_(new Date()),
        description: String(p.description).trim(), category: p.category || '', amount: amount,
        receipts: JSON.stringify(receipts), photos: JSON.stringify(photos), slips: JSON.stringify(slips), created_at: now_(),
        billable: p.billable ? 'TRUE' : 'FALSE',
      });
      log_(r.adv_no, user.email, 'บันทึกค่าใช้จ่าย', r.status, r.status, String(p.description).trim() + ' ' + fmtMoney_(amount) + (p.billable ? ' (ออกบิลได้)' : ''));
      newLine = { description: String(p.description).trim(), amount: amount, billable: !!p.billable, photos: photos.length, slips: slips.length };
    }
    const spent = advItems_(r.adv_no).reduce(function (s, i) { return s + Number(i.amount || 0); }, 0);
    r.spent = Math.round(spent * 100) / 100;
    r.balance = Math.round((Number(r.amount) - spent) * 100) / 100;
    r.updated_at = now_();
    writeRow_(advSheet_(ADV.MAIN), r._row, r);
    if (newLine) advNotify_(r, 'expense', '', newLine);
    markReportsDirty_();
    return { adv_no: r.adv_no, spent: r.spent, balance: r.balance };
  } finally { lock.releaseLock(); }
}

/** One line per expense, plus a line for advances with no expenses yet. */
function rebuildAdvStatement_() {
  const advs = readTable_(advSheet_(ADV.MAIN)).filter(function (r) {
    return ['paid', 'clearing', 'cleared', 'approved'].indexOf(r.status) !== -1;
  });
  const items = readTable_(advSheet_(ADV.ITEMS));
  const head = ['เลขที่ใบเบิก / Advance No.', 'วันที่ขอ / Date', 'ผู้เบิก / Requester', 'แผนก / Department', 'Job ID',
    'วัตถุประสงค์ / Purpose', 'ยอดเบิก / Advance', 'วันที่จ่าย / Expense date', 'รายละเอียด / Description',
    'หมวด / Category', 'จำนวนเงิน / Amount', 'ออกบิลได้ / Billable', 'รูปสินค้า-อัปเดต / Photos', 'สลิปจ่ายเงิน / Payment slips',
    'ใช้ไปรวม / Spent', 'คงเหลือ / Balance', 'สถานะ / Status'];
  const rows = [];
  const mainSh = advSheet_(ADV.MAIN), gid = mainSh.getSheetId();
  const link = function (r) { // clickable Advance No. that jumps to its row in the Advances tab
    return '=HYPERLINK("#gid=' + gid + '&range=A' + r._row + '","' + String(r.adv_no).replace(/"/g, '') + '")';
  };
  advs.sort(function (a, b) { return a.adv_no < b.adv_no ? 1 : -1; }).forEach(function (r) {
    const its = items.filter(function (i) { return i.adv_no === r.adv_no; }).sort(function (a, b) { return a.line - b.line; });
    const base = [link(r), String(r.created_at).slice(0, 10), r.requester_name, r.department || '', String(r.job_id || ''), r.purpose, Number(r.amount)];
    const tail = [Number(r.spent || 0), Number(r.balance || 0), stBi_(r.status)];
    if (!its.length) rows.push(base.concat(['', '', '', '', '', '', '']).concat(tail));
    its.forEach(function (i) {
      const urls = function (v) { return parseList_(v).map(function (x) { return x.url; }); };
      const ph = urls(i.photos).concat(urls(i.receipts)).join('\n');
      rows.push(base.concat([String(i.date).slice(0, 10), i.description, i.category, Number(i.amount),
        String(i.billable).toUpperCase() === 'TRUE' ? '✓ ได้' : '✗ ไม่ได้', ph, urls(i.slips).join('\n')]).concat(tail));
    });
  });
  writeReport_(advSheet_(ADV.STMT), head, rows, [7, 11, 15, 16]);
}

/** People who get advance notices: purchasing + admin roles, plus Config ADV_REVIEWERS (comma list). */
function advReviewers_(users, cfg) {
  const extra = String(cfg.ADV_REVIEWERS || '').split(/[,;\s]+/).map(function (e) { return e.trim().toLowerCase(); }).filter(String);
  return users.filter(function (u) { return u.roles.indexOf('purchasing') !== -1 || u.roles.indexOf('admin') !== -1; })
    .map(function (u) { return u.email; }).concat(extra);
}

function advNotify_(r, event, note, line) {
  const cfg = getConfig_();
  if (!cfg.NOTIFY_EMAIL) return;
  const users = getUsers_();
  const byRole = function (role) { return users.filter(function (u) { return u.roles.indexOf(role) !== -1; }).map(function (u) { return u.email; }); };
  const url = ScriptApp.getService().getUrl() || '';
  const m = fmtMoney_(r.amount);
  let to = [], th = '', en = '';
  const me = String(r.requester_email).toLowerCase();
  if (event === 'opened') {
    to = advReviewers_(users, cfg).filter(function (e) { return e !== me; });
    th = 'แจ้งเพื่อทราบ: ' + esc_(r.requester_name) + ' (' + esc_(r.department || '') + (r.job_id ? ' / Job ' + esc_(r.job_id) : '') +
      ') เบิกเงิน Advance <b>' + m + ' บาท</b> สำหรับ ' + esc_(r.purpose);
    en = 'Notice: ' + esc_(r.requester_name) + ' took a cash advance of <b>' + m + ' THB</b> for ' + esc_(r.purpose);
  } else if (event === 'expense') {
    to = advReviewers_(users, cfg).filter(function (e) { return e !== me; });
    th = 'อัปเดต: ' + esc_(r.requester_name) + ' บันทึกค่าใช้จ่าย "' + esc_(line.description) + '" ' + fmtMoney_(line.amount) +
      ' บาท (' + (line.billable ? 'ออกบิลได้' : 'ออกบิลไม่ได้') + ', รูป ' + line.photos + ', สลิป ' + line.slips + ') ใช้ไปรวม ' + fmtMoney_(r.spent) + ' / คงเหลือ ' + fmtMoney_(r.balance) + ' บาท';
    en = 'Update: ' + esc_(r.requester_name) + ' added "' + esc_(line.description) + '" ' + fmtMoney_(line.amount) +
      ' THB. Spent ' + fmtMoney_(r.spent) + ', balance ' + fmtMoney_(r.balance) + ' THB';
  } else if (event === 'submitted') {
    to = byRole(r.status === STATUS.PENDING_MGR ? 'manager' : 'lead').filter(function (e) { return e !== String(r.requester_email).toLowerCase(); });
    th = esc_(r.requester_name) + ' ขอเบิกเงิน Advance <b>' + m + ' บาท</b> (' + esc_(r.purpose) + ') รออนุมัติ';
    en = esc_(r.requester_name) + ' requests a cash advance of <b>' + m + ' THB</b>, waiting for approval';
  } else if (event === 'approved') {
    to = [r.requester_email].concat(byRole('purchasing'));
    th = 'อนุมัติเงิน Advance ' + m + ' บาทแล้ว ฝ่ายจัดซื้อ/บัญชีโอนเงินและแนบสลิปได้เลย';
    en = 'Advance of ' + m + ' THB approved. Purchasing/accounting can now pay and attach the slip';
  } else if (event === 'rejected' || event === 'returned') {
    to = [r.requester_email];
    th = (event === 'rejected' ? 'ไม่อนุมัติเงิน Advance' : 'ตีกลับให้แก้ไขการเคลียร์เงิน Advance') + (note ? ': ' + esc_(note) : '');
    en = (event === 'rejected' ? 'Advance rejected' : 'Clearance returned for fixes') + (note ? ': ' + esc_(note) : '');
  } else if (event === 'paid') {
    to = [r.requester_email];
    th = 'โอนเงิน Advance ' + m + ' บาทแล้ว ใช้จ่ายแล้วบันทึกค่าใช้จ่ายพร้อมใบเสร็จในแอป';
    en = 'Your advance of ' + m + ' THB has been paid. Record each expense with its receipt in the app';
  } else if (event === 'clearing') {
    to = advReviewers_(users, cfg).filter(function (e) { return e !== me; });
    th = esc_(r.requester_name) + ' ส่งเคลียร์เงิน Advance ใช้ไป ' + fmtMoney_(r.spent) + ' / คงเหลือ ' + fmtMoney_(r.balance) + ' บาท';
    en = esc_(r.requester_name) + ' submitted the advance for clearance: spent ' + fmtMoney_(r.spent) + ', balance ' + fmtMoney_(r.balance) + ' THB';
  } else if (event === 'cleared') {
    to = [r.requester_email];
    th = 'เคลียร์เงิน Advanceเรียบร้อย ใช้ไป ' + fmtMoney_(r.spent) + ' / คงเหลือ ' + fmtMoney_(r.balance) + ' บาท';
    en = 'Advance cleared: spent ' + fmtMoney_(r.spent) + ', balance ' + fmtMoney_(r.balance) + ' THB';
  }
  to = to.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  if (!to.length) return;
  try {
    MailApp.sendEmail({
      to: to.join(','), name: APP_NAME,
      subject: '[' + APP_NAME + '] ' + r.adv_no + ' ' + (event === 'opened' ? 'แจ้งเบิกเงิน Advance / Advance notice'
        : event === 'expense' ? 'อัปเดตค่าใช้จ่าย / Expense update' : stBi_(r.status)),
      htmlBody: '<div style="font-family:sans-serif;font-size:14px"><p>' + th + '<br><span style="color:#667">' + en + '</span></p>' +
        (url ? '<p><a href="' + url + '" style="background:#2f5bea;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">เปิดแอป / Open ' + APP_NAME + '</a></p>' : '') + '</div>',
    });
  } catch (e) { console.warn('mail failed', e); }
}
