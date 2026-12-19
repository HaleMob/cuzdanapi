/**
 * CÜZDAN — Kişisel harcama & bakiye takip sistemi
 * Google Apps Script arka ucu (Google Sheets'e bağlı script)
 *
 * Kurulum: README.md'deki adımları izleyin.
 *   1) Bu kodu Sheets > Uzantılar > Apps Script'e yapıştırın
 *   2) "kurulum" fonksiyonunu bir kez çalıştırın (sayfaları oluşturur, PIN ve Dot anahtarını üretir)
 *   3) Dağıt > Yeni dağıtım > Web uygulaması  (Yürüten: Ben, Erişim: Herkes)
 */

const TZ = 'Europe/Istanbul';
const ILK_PIN = '1234'; // kurulumdan sonra uygulamadaki Ayarlar'dan değiştirin

const SCHEMA = {
  Hesaplar: [
    ['id', 'ID'], ['ad', 'Ad'], ['tur', 'Tür'], ['acilis', 'Açılış Bakiyesi'],
    ['limit', 'Kart Limiti'], ['kesimGunu', 'Hesap Kesim Günü'], ['odemeGunu', 'Ödeme Günü'],
    ['taksit', 'Taksit Tutarı'], ['ikon', 'İkon'], ['renk', 'Renk'], ['sira', 'Sıra'],
    ['aktif', 'Aktif'], ['not', 'Not']
  ],
  Kategoriler: [
    ['id', 'ID'], ['ad', 'Ad'], ['tur', 'Tür'], ['ikon', 'İkon'], ['renk', 'Renk'],
    ['butce', 'Aylık Bütçe'], ['sira', 'Sıra'], ['aktif', 'Aktif']
  ],
  Islemler: [
    ['id', 'ID'], ['tarih', 'Tarih'], ['tur', 'Tür'], ['tutar', 'Tutar'], ['hesap', 'Hesap'],
    ['hedef', 'Hedef Hesap'], ['kategori', 'Kategori'], ['aciklama', 'Açıklama'],
    ['kaynak', 'Kaynak'], ['eklenme', 'Eklenme']
  ],
  Duzenli: [
    ['id', 'ID'], ['ad', 'Ad'], ['tur', 'Tür'], ['tutar', 'Tutar'], ['kategori', 'Kategori'],
    ['hesap', 'Hesap'], ['gun', 'Gün'], ['periyot', 'Periyot'], ['ay', 'Ay'],
    ['sonDonem', 'Son Ödenen Dönem'], ['aktif', 'Aktif'], ['not', 'Not']
  ]
};
const SHEET_NAMES = { Hesaplar: 'Hesaplar', Kategoriler: 'Kategoriler', Islemler: 'İşlemler', Duzenli: 'Düzenli Ödemeler' };
const NUMERIC = { acilis: 1, limit: 1, kesimGunu: 1, odemeGunu: 1, taksit: 1, sira: 1, butce: 1, tutar: 1, gun: 1, ay: 1 };
const HESAP_TURLERI = ['Nakit', 'Banka', 'Kredi Kartı', 'Birikim', 'Kredi'];

const VARSAYILAN_KATEGORILER = [
  // ad, tür, ikon, renk
  ['Market', 'Gider', '🛒', '#257de0'], ['Yemek & Kafe', 'Gider', '🍽️', '#f47230'],
  ['Akaryakıt', 'Gider', '⛽', '#00b894'], ['Ulaşım', 'Gider', '🚌', '#f2a600'],
  ['Faturalar', 'Gider', '💡', '#ee7fac'], ['Ev & Kira', 'Gider', '🏠', '#008a17'],
  ['Giyim', 'Gider', '👕', '#6a4ce2'], ['Sağlık', 'Gider', '💊', '#ec4647'],
  ['Eğlence', 'Gider', '🎬', '#257de0'], ['Abonelikler', 'Gider', '📺', '#f47230'],
  ['Alışveriş', 'Gider', '🛍️', '#00b894'], ['Hediye', 'Gider', '🎁', '#f2a600'],
  ['Evcil Hayvan', 'Gider', '🐾', '#ee7fac'], ['Eğitim', 'Gider', '📚', '#008a17'],
  ['Banka & Faiz', 'Gider', '🏦', '#6a4ce2'], ['Diğer', 'Gider', '📦', '#8a8f98'],
  ['Maaş', 'Gelir', '💼', '#008a17'], ['Prim', 'Gelir', '🏆', '#00b894'],
  ['Ek Gelir', 'Gelir', '💰', '#257de0'], ['Yatırım Getirisi', 'Gelir', '📈', '#6a4ce2'],
  ['Diğer Gelir', 'Gelir', '➕', '#8a8f98']
];

/* ============================ KURULUM ============================ */

function kurulum() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SCHEMA).forEach(t => {
    let sh = ss.getSheetByName(SHEET_NAMES[t]);
    if (!sh) sh = ss.insertSheet(SHEET_NAMES[t]);
    const headers = SCHEMA[t].map(x => x[1]);
    const existing = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    headers.forEach(h => {
      if (existing.indexOf(h) < 0) { existing.push(h); sh.getRange(1, existing.length).setValue(h); }
    });
    sh.getRange(1, 1, 1, existing.length).setFontWeight('bold').setBackground('#18446B').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const isl = ss.getSheetByName(SHEET_NAMES.Islemler);
  const map = headerMap_(isl, 'Islemler');
  isl.getRange(2, map.tarih + 1, isl.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
  isl.getRange(2, map.tutar + 1, isl.getMaxRows() - 1, 1).setNumberFormat('#,##0.00');

  if (readTable_('Kategoriler').length === 0) {
    VARSAYILAN_KATEGORILER.forEach((k, i) => upsert_('Kategoriler', { ad: k[0], tur: k[1], ikon: k[2], renk: k[3], butce: 0, sira: i + 1, aktif: true }));
  }
  if (readTable_('Hesaplar').length === 0) {
    upsert_('Hesaplar', { ad: 'Nakit', tur: 'Nakit', acilis: 0, ikon: '💵', renk: '#00b894', sira: 1, aktif: true });
  }
  const sf = ss.getSheetByName('Sayfa1') || ss.getSheetByName('Sheet1');
  if (sf && sf.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sf);

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PIN')) p.setProperty('PIN', ILK_PIN);
  if (!p.getProperty('DOT_ANAHTAR')) p.setProperty('DOT_ANAHTAR', rastgele_(28));
  if (!p.getProperty('VARSAYILAN_HESAP')) p.setProperty('VARSAYILAN_HESAP', 'Nakit');
  Logger.log('Kurulum tamam. PIN: ' + p.getProperty('PIN') + '  |  Dot anahtarı: ' + p.getProperty('DOT_ANAHTAR'));
}

/* ============================ HTTP ============================ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.key) return json_(dotIstek_(p));
    if (p.action === 'ping') return json_({ ok: true, mesaj: 'Cüzdan API çalışıyor' });
    return json_({ ok: false, hata: 'Geçersiz istek' });
  } catch (err) { return json_({ ok: false, hata: String(err.message || err) }); }
}

function doPost(e) {
  let req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return json_({ ok: false, hata: 'JSON okunamadı' }); }
  try {
    if (req.key) return json_(dotIstek_(req));
    pinKontrol_(req.pin);
    return json_(uygulamaIstek_(req));
  } catch (err) { return json_({ ok: false, hata: String(err.message || err) }); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function pinKontrol_(pin) {
  const cache = CacheService.getScriptCache();
  const hatali = Number(cache.get('hataliPin') || 0);
  if (hatali >= 8) throw new Error('Çok fazla hatalı PIN denemesi. 10 dakika sonra tekrar deneyin.');
  const dogru = PropertiesService.getScriptProperties().getProperty('PIN') || ILK_PIN;
  if (String(pin || '') !== String(dogru)) {
    cache.put('hataliPin', String(hatali + 1), 600);
    throw new Error('PIN hatalı');
  }
}

/* ======================= UYGULAMA (PIN) API ======================= */

function uygulamaIstek_(req) {
  const p = PropertiesService.getScriptProperties();
  switch (req.action) {
    case 'ping':
      return { ok: true };
    case 'hepsi':
      return { ok: true, veri: hepsi_(), ayar: { varsayilanHesap: p.getProperty('VARSAYILAN_HESAP') || '' } };
    case 'toplu':
      return kilitle_(() => {
        const sonuc = (req.islemler || []).map(op => {
          if (op.op === 'kaydet') return kaydet_(op.tablo, op.kayit);
          if (op.op === 'sil') return sil_(op.tablo, op.id);
          throw new Error('Bilinmeyen işlem: ' + op.op);
        });
        return { ok: true, sonuc: sonuc, veri: hepsi_() };
      });
    case 'kaydet':
      return kilitle_(() => ({ ok: true, kayit: kaydet_(req.tablo, req.kayit), veri: hepsi_() }));
    case 'sil':
      return kilitle_(() => { sil_(req.tablo, req.id); return { ok: true, veri: hepsi_() }; });
    case 'ayarKaydet':
      if (req.varsayilanHesap !== undefined) p.setProperty('VARSAYILAN_HESAP', String(req.varsayilanHesap));
      return { ok: true };
    case 'pinDegistir':
      if (!/^\d{4,8}$/.test(String(req.yeniPin || ''))) throw new Error('PIN 4-8 haneli rakam olmalı');
      p.setProperty('PIN', String(req.yeniPin));
      return { ok: true };
    case 'dotBilgi':
      return { ok: true, anahtar: p.getProperty('DOT_ANAHTAR') || '', url: ScriptApp.getService().getUrl() || '' };
    case 'anahtarYenile':
      p.setProperty('DOT_ANAHTAR', rastgele_(28));
      return { ok: true, anahtar: p.getProperty('DOT_ANAHTAR') };
    default:
      throw new Error('Bilinmeyen istek: ' + req.action);
  }
}

function kilitle_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function hepsi_() {
  const o = {};
  Object.keys(SCHEMA).forEach(t => { o[t] = readTable_(t).map(r => { delete r._row; return r; }); });
  return o;
}

function kaydet_(tablo, kayit) {
  if (!SCHEMA[tablo]) throw new Error('Geçersiz tablo');
  kayit = Object.assign({}, kayit);
  if (tablo === 'Hesaplar' || tablo === 'Kategoriler') {
    kayit.ad = String(kayit.ad || '').trim();
    if (!kayit.ad) throw new Error('Ad boş olamaz');
    const liste = readTable_(tablo);
    if (liste.some(x => x.id !== kayit.id && trNorm_(x.ad) === trNorm_(kayit.ad))) throw new Error('"' + kayit.ad + '" adı zaten var');
    const eski = kayit.id ? liste.find(x => x.id === kayit.id) : null;
    if (eski && eski.ad !== kayit.ad) adDegistir_(tablo, eski.ad, kayit.ad);
  }
  if (tablo === 'Islemler') {
    kayit.tur = turNorm_(kayit.tur);
    kayit.tutar = num_(kayit.tutar);
    if (kayit.tur !== 'Düzeltme') kayit.tutar = Math.abs(kayit.tutar);
    if (!kayit.tutar) throw new Error('Tutar 0 olamaz');
    if (!kayit.hesap) throw new Error('Hesap seçilmedi');
    if (kayit.tur === 'Transfer' && !kayit.hedef) throw new Error('Transfer için hedef hesap seçin');
    kayit.tarih = fmtDate_(kayit.tarih);
    if (!kayit.eklenme) kayit.eklenme = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
    if (!kayit.kaynak) kayit.kaynak = 'Uygulama';
  }
  return upsert_(tablo, kayit);
}

function sil_(tablo, id) {
  if (!SCHEMA[tablo]) throw new Error('Geçersiz tablo');
  const liste = readTable_(tablo);
  const r = liste.find(x => x.id === id);
  if (!r) throw new Error('Kayıt bulunamadı');
  if (tablo === 'Hesaplar' || tablo === 'Kategoriler') {
    const isl = readTable_('Islemler');
    const n = trNorm_(r.ad);
    const kullanimda = isl.some(t => tablo === 'Hesaplar' ? (trNorm_(t.hesap) === n || trNorm_(t.hedef) === n) : trNorm_(t.kategori) === n);
    if (kullanimda) throw new Error('"' + r.ad + '" işlemlerde kullanılıyor. Silmek yerine pasif yapın.');
  }
  sheet_(tablo).deleteRow(r._row);
  return { silindi: id };
}

function adDegistir_(tablo, eski, yeni) {
  const hedefler = tablo === 'Hesaplar'
    ? [['Islemler', 'hesap'], ['Islemler', 'hedef'], ['Duzenli', 'hesap']]
    : [['Islemler', 'kategori'], ['Duzenli', 'kategori']];
  hedefler.forEach(([t, k]) => {
    const sh = sheet_(t);
    const map = headerMap_(sh, t);
    const last = sh.getLastRow();
    if (last < 2 || map[k] === undefined) return;
    const rng = sh.getRange(2, map[k] + 1, last - 1, 1);
    const vals = rng.getValues();
    let degisti = false;
    vals.forEach(r => { if (String(r[0]) === eski) { r[0] = yeni; degisti = true; } });
    if (degisti) rng.setValues(vals);
  });
  const p = PropertiesService.getScriptProperties();
  if (tablo === 'Hesaplar' && p.getProperty('VARSAYILAN_HESAP') === eski) p.setProperty('VARSAYILAN_HESAP', yeni);
}

/* ========================= DOT (ANAHTAR) API ========================= */

function dotIstek_(p) {
  const anahtar = PropertiesService.getScriptProperties().getProperty('DOT_ANAHTAR');
  if (!anahtar || String(p.key) !== anahtar) throw new Error('Anahtar geçersiz');
  const action = String(p.action || 'ozet').toLowerCase();
  if (action === 'ekle') return kilitle_(() => dotEkle_(p));
  if (action === 'ozet') return ozet_(p.ay);
  if (action === 'son') return sonIslemler_(Number(p.n) || 10);
  if (action === 'meta') return meta_();
  if (action === 'sil') return kilitle_(() => { sil_('Islemler', String(p.id || '')); return { ok: true, mesaj: 'İşlem silindi' }; });
  throw new Error('Bilinmeyen action. Kullanılabilir: ekle, ozet, son, meta, sil');
}

function dotEkle_(p) {
  const uyarilar = [];
  const tur = turNorm_(p.tur);
  const tutar = Math.abs(num_(p.tutar));
  if (!tutar) throw new Error('tutar gerekli (ör. 250 veya 1.250,50)');
  const hesaplar = readTable_('Hesaplar').filter(h => h.aktif);
  const kategoriler = readTable_('Kategoriler').filter(k => k.aktif);

  let hesap = p.hesap ? match_(p.hesap, hesaplar) : null;
  if (p.hesap && !hesap) throw new Error('Hesap bulunamadı: "' + p.hesap + '". Mevcut hesaplar: ' + hesaplar.map(h => h.ad).join(', '));
  if (!hesap) {
    const vars = PropertiesService.getScriptProperties().getProperty('VARSAYILAN_HESAP');
    hesap = match_(vars, hesaplar) || hesaplar[0];
    uyarilar.push('Hesap belirtilmedi, varsayılan kullanıldı: ' + hesap.ad);
  }
  let hedef = null;
  if (tur === 'Transfer') {
    hedef = match_(p.hedef, hesaplar);
    if (!hedef) throw new Error('Transfer için hedef hesap gerekli. Mevcut hesaplar: ' + hesaplar.map(h => h.ad).join(', '));
  }
  let kategori = '';
  if (tur === 'Gider' || tur === 'Gelir') {
    const uygun = kategoriler.filter(k => k.tur === tur);
    const k = p.kategori ? match_(p.kategori, uygun) : null;
    if (k) kategori = k.ad;
    else {
      const yedek = uygun.find(x => /^diger/.test(trNorm_(x.ad))) || uygun[uygun.length - 1];
      kategori = yedek ? yedek.ad : '';
      uyarilar.push((p.kategori ? 'Kategori "' + p.kategori + '" bulunamadı' : 'Kategori belirtilmedi') + ', "' + kategori + '" kullanıldı');
    }
  }
  const kayit = kaydet_('Islemler', {
    tarih: p.tarih || '', tur: tur, tutar: tutar, hesap: hesap.ad, hedef: hedef ? hedef.ad : '',
    kategori: kategori, aciklama: String(p.aciklama || ''), kaynak: 'Dot'
  });
  const bakiyeler = bakiyeler_(readTable_('Hesaplar'), readTable_('Islemler'));
  const cevap = { ok: true, mesaj: tur + ' kaydedildi', islem: kayit, hesapBakiyesi: yuvarla_(bakiyeler[hesap.ad] || 0), uyarilar: uyarilar };
  if (kategori && tur === 'Gider') {
    const k = kategoriler.find(x => x.ad === kategori);
    if (k && k.butce > 0) {
      const ay = kayit.tarih.slice(0, 7);
      const harcanan = readTable_('Islemler').filter(t => t.tur === 'Gider' && t.kategori === kategori && t.tarih.slice(0, 7) === ay).reduce((s, t) => s + t.tutar, 0);
      cevap.butce = { kategori: kategori, limit: k.butce, harcanan: yuvarla_(harcanan), kalan: yuvarla_(k.butce - harcanan), yuzde: Math.round(harcanan / k.butce * 100) };
      if (harcanan > k.butce) uyarilar.push(kategori + ' bütçesi aşıldı (%' + cevap.butce.yuzde + ')');
      else if (harcanan > k.butce * 0.8) uyarilar.push(kategori + ' bütçesinin %' + cevap.butce.yuzde + '\'i kullanıldı');
    }
  }
  return cevap;
}

function ozet_(ay) {
  const hesaplar = readTable_('Hesaplar');
  const isl = readTable_('Islemler');
  const kategoriler = readTable_('Kategoriler');
  const duzenli = readTable_('Duzenli');
  ay = /^\d{4}-\d{2}$/.test(String(ay || '')) ? String(ay) : Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  const b = bakiyeler_(hesaplar, isl);
  const hesapListe = hesaplar.filter(h => h.aktif).map(h => {
    const o = { ad: h.ad, tur: h.tur, bakiye: yuvarla_(b[h.ad] || 0) };
    if (h.tur === 'Kredi Kartı') { o.borc = yuvarla_(Math.max(0, -o.bakiye)); if (h.limit) o.kullanilabilirLimit = yuvarla_(h.limit + o.bakiye); }
    if (h.tur === 'Kredi') { o.kalanBorc = yuvarla_(Math.max(0, -o.bakiye)); if (h.taksit) o.kalanTaksit = Math.ceil(o.kalanBorc / h.taksit); }
    return o;
  });
  const varlik = hesapListe.filter(h => h.bakiye > 0).reduce((s, h) => s + h.bakiye, 0);
  const borc = hesapListe.filter(h => h.bakiye < 0).reduce((s, h) => s - h.bakiye, 0);
  const ayIsl = isl.filter(t => t.tarih.slice(0, 7) === ay);
  const gelir = ayIsl.filter(t => t.tur === 'Gelir').reduce((s, t) => s + t.tutar, 0);
  const gider = ayIsl.filter(t => t.tur === 'Gider').reduce((s, t) => s + t.tutar, 0);
  const katToplam = {};
  ayIsl.filter(t => t.tur === 'Gider').forEach(t => { katToplam[t.kategori] = (katToplam[t.kategori] || 0) + t.tutar; });
  const kategoriHarcama = Object.keys(katToplam).map(k => ({ kategori: k, tutar: yuvarla_(katToplam[k]) })).sort((a, b2) => b2.tutar - a.tutar);
  const butceler = kategoriler.filter(k => k.aktif && k.butce > 0 && k.tur === 'Gider').map(k => {
    const h = katToplam[k.ad] || 0;
    return { kategori: k.ad, limit: k.butce, harcanan: yuvarla_(h), kalan: yuvarla_(k.butce - h), yuzde: Math.round(h / k.butce * 100) };
  });
  const donem = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  const bekleyen = duzenli.filter(d => d.aktif && d.sonDonem !== (d.periyot === 'Yıllık' ? donem.slice(0, 4) : donem))
    .filter(d => d.periyot !== 'Yıllık' || Number(d.ay) === Number(donem.slice(5, 7)))
    .map(d => ({ ad: d.ad, tur: d.tur, tutar: d.tutar, gun: d.gun, hesap: d.hesap }));
  return {
    ok: true, ay: ay,
    netVarlik: yuvarla_(varlik - borc), toplamVarlik: yuvarla_(varlik), toplamBorc: yuvarla_(borc),
    hesaplar: hesapListe,
    buAy: { gelir: yuvarla_(gelir), gider: yuvarla_(gider), fark: yuvarla_(gelir - gider) },
    kategoriHarcama: kategoriHarcama, butceler: butceler, buAyBekleyenDuzenliOdemeler: bekleyen
  };
}

function sonIslemler_(n) {
  const isl = readTable_('Islemler').sort((a, b) => (b.tarih + b.eklenme).localeCompare(a.tarih + a.eklenme)).slice(0, Math.min(n, 50));
  return { ok: true, islemler: isl.map(t => { delete t._row; return t; }) };
}

function meta_() {
  return {
    ok: true,
    hesaplar: readTable_('Hesaplar').filter(h => h.aktif).map(h => ({ ad: h.ad, tur: h.tur })),
    giderKategorileri: readTable_('Kategoriler').filter(k => k.aktif && k.tur === 'Gider').map(k => k.ad),
    gelirKategorileri: readTable_('Kategoriler').filter(k => k.aktif && k.tur === 'Gelir').map(k => k.ad),
    varsayilanHesap: PropertiesService.getScriptProperties().getProperty('VARSAYILAN_HESAP') || ''
  };
}

/* ============================ HESAPLAMA ============================ */

function bakiyeler_(hesaplar, isl) {
  const b = {};
  hesaplar.forEach(h => { b[h.ad] = h.acilis || 0; });
  const ekle = (ad, x) => { if (!ad) return; b[ad] = (b[ad] || 0) + x; };
  isl.forEach(t => {
    const a = t.tutar || 0;
    if (t.tur === 'Gider') ekle(t.hesap, -a);
    else if (t.tur === 'Gelir') ekle(t.hesap, a);
    else if (t.tur === 'Transfer') { ekle(t.hesap, -a); ekle(t.hedef, a); }
    else if (t.tur === 'Düzeltme') ekle(t.hesap, a);
  });
  return b;
}

/* ============================ SHEET YARDIMCI ============================ */

function sheet_(t) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES[t]);
  if (!sh) throw new Error('"' + SHEET_NAMES[t] + '" sayfası yok. Önce kurulum fonksiyonunu çalıştırın.');
  return sh;
}

function headerMap_(sh, t) {
  const lc = sh.getLastColumn();
  if (!lc) return {};
  const hdr = sh.getRange(1, 1, 1, lc).getValues()[0].map(x => String(x).trim());
  const map = {};
  SCHEMA[t].forEach(([k, label]) => { const i = hdr.indexOf(label); if (i >= 0) map[k] = i; });
  return map;
}

function readTable_(t) {
  const sh = sheet_(t);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const map = headerMap_(sh, t);
  const vals = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
  const out = [];
  const eksikId = [];
  vals.forEach((r, i) => {
    if (r.every(v => v === '' || v === null)) return;
    const o = {};
    SCHEMA[t].forEach(([k]) => { o[k] = norm_(t, k, map[k] === undefined ? '' : r[map[k]]); });
    if (t === 'Islemler') {
      o.tur = turNorm_(o.tur);
      if (o.tur !== 'Düzeltme') o.tutar = Math.abs(o.tutar);
      if (!o.kaynak) o.kaynak = 'Sheets';
    }
    if (!o.id) { o.id = uid_(); eksikId.push([i + 2, o.id]); }
    o._row = i + 2;
    out.push(o);
  });
  if (eksikId.length && map.id !== undefined) eksikId.forEach(([row, id]) => sh.getRange(row, map.id + 1).setValue(id));
  return out;
}

function upsert_(t, obj) {
  const sh = sheet_(t);
  const map = headerMap_(sh, t);
  const width = sh.getLastColumn();
  if (!obj.id) obj.id = uid_();
  let rowIdx = 0;
  const last = sh.getLastRow();
  if (last >= 2) {
    const ids = sh.getRange(2, map.id + 1, last - 1, 1).getValues().map(r => String(r[0]));
    const i = ids.indexOf(String(obj.id));
    if (i >= 0) rowIdx = i + 2;
  }
  const row = rowIdx ? sh.getRange(rowIdx, 1, 1, width).getValues()[0] : new Array(width).fill('');
  Object.keys(map).forEach(k => { if (k in obj) row[map[k]] = toCell_(k, obj[k]); });
  if (rowIdx) sh.getRange(rowIdx, 1, 1, width).setValues([row]);
  else sh.appendRow(row);
  const out = {};
  SCHEMA[t].forEach(([k]) => { out[k] = norm_(t, k, k in obj ? obj[k] : ''); });
  return out;
}

function toCell_(k, v) {
  if (k === 'aktif') return v === false || v === 'Hayır' ? 'Hayır' : 'Evet';
  if (NUMERIC[k]) return v === '' || v === null || v === undefined ? '' : num_(v);
  if (v === null || v === undefined) return '';
  return v;
}

function norm_(t, k, v) {
  if (k === 'tarih') return fmtDate_(v);
  if (k === 'eklenme') return isDate_(v) ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : String(v || '');
  if (k === 'sonDonem') return isDate_(v) ? Utilities.formatDate(v, TZ, 'yyyy-MM') : String(v || '');
  if (k === 'aktif') {
    if (v === '' || v === null || v === undefined || v === true) return true;
    return !/^(hay[ıi]r|false|0|pasif|no)$/i.test(String(v).trim());
  }
  if (NUMERIC[k]) return v === '' || v === null || v === undefined ? 0 : num_(v);
  return v === null || v === undefined ? '' : String(v).trim();
}

/* ============================ GENEL YARDIMCI ============================ */

function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v || '').replace(/[₺\s]|TL|tl/g, '');
  if (!s) return 0;
  const neg = /^-/.test(s);
  s = s.replace(/^[-+]/, '');
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? (neg ? -n : n) : 0;
}

function fmtDate_(v) {
  if (isDate_(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  const bugun = new Date();
  const ns = trNorm_(s);
  if (ns === 'dun') { bugun.setDate(bugun.getDate() - 1); }
  return Utilities.formatDate(bugun, TZ, 'yyyy-MM-dd');
}

function turNorm_(v) {
  const s = trNorm_(v);
  if (!s || /^(gider|harcama|odeme|masraf)/.test(s)) return 'Gider';
  if (/^gelir/.test(s)) return 'Gelir';
  if (/^transfer|^aktar|^virman/.test(s)) return 'Transfer';
  if (/^duzelt/.test(s)) return 'Düzeltme';
  return 'Gider';
}

function trNorm_(s) {
  const m = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  return String(s || '').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
    .replace(/[çğıöşüâîû]/g, c => m[c]).replace(/[^a-z0-9]+/g, ' ').trim();
}

function match_(ad, liste) {
  const n = trNorm_(ad);
  if (!n) return null;
  const ln = liste.map(x => [x, trNorm_(x.ad)]);
  let f = ln.find(([, a]) => a === n)
    || ln.find(([, a]) => a.startsWith(n) || n.startsWith(a))
    || ln.find(([, a]) => a.indexOf(n) >= 0 || n.indexOf(a) >= 0)
    || ln.find(([, a]) => n.split(' ').some(w => w.length >= 3 && a.split(' ').some(aw => aw.startsWith(w))));
  return f ? f[0] : null;
}

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }
function uid_() { return Utilities.getUuid().slice(0, 8) + Date.now().toString(36).slice(-4); }
function rastgele_(n) {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += c.charAt(Math.floor(Math.random() * c.length));
  return s;
}
function yuvarla_(x) { return Math.round(x * 100) / 100; }
