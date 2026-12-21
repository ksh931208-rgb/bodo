// 보도를 읽고 줄이고 나누는 함수 모음. 네트워크나 파일을 쓰지 않아 따로 시험할 수 있습니다.
'use strict';
const crypto = require('crypto');

// ── 글자 다루기 ──

function decode_(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', bull: '•', times: '×', rarr: '→' };
  return String(s || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, c) => {
    if (c[0] !== '#') return named[c.toLowerCase()] === undefined ? m : named[c.toLowerCase()];
    const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });
}

function text_(h, loose) {
  const s = String(h || '');
  return decode_(decode_((loose ? s : s.replace(/<\/?(span|b|strong|em|font|i|u|mark|a|sup|sub)\b[^>]*>/gi, '')).replace(/<[^>]*>/g, ' '))).replace(/<\/?b>/g, '').replace(/[\s\u00a0\u200b]+/g, ' ').replace(/ ([,.”’)])/g, '$1').trim();
}

function flat_(s) { return String(s || '').replace(/[\s·ㆍ∙\-‘’'"“”]/g, '').toLowerCase(); }

function has_(s, w) { return flat_(s).indexOf(flat_(w)) >= 0; }

function split_(s) { return String(s || '').split(',').map(x => x.trim()).filter(x => x); }

function host_(u) { return ((/^https?:\/\/([^\/?#:]+)/i.exec(u) || [])[1] || '').toLowerCase(); }

function query_(u) { const o = {}; (String(u).split('?')[1] || '').split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }); return o; }

function cleanUrl_(u) { return decode_(String(u)).trim().replace(/[?&](utm_\w+|fbclid|gclid|ref)=[^&#]*/g, '').replace(/#.*$/, ''); }

function encodeUrl_(u) { return u.replace(/[^\x21-\x7e]+/g, encodeURIComponent).replace(/[\[\]{}|\\^`<>"]/g, encodeURIComponent); }

function absUrl_(h, base) {
  const m = /^(https?:\/\/[^\/?#]+)([^?#]*)/.exec(base);
  if (/^https?:/i.test(h)) return h;
  if (/^\/\//.test(h)) return 'https:' + h;
  if (h[0] === '/') return m[1] + h;
  if (h[0] === '?') return m[1] + m[2] + h;
  const dir = m[2].replace(/[^\/]*$/, '').split('/').filter(x => x);
  h.split('?')[0].split('/').forEach(p => { if (p === '..') dir.pop(); else if (p !== '.' && p) dir.push(p); });
  return m[1] + '/' + dir.join('/') + (h.indexOf('?') >= 0 ? h.slice(h.indexOf('?')) : '');
}

function anchors_(html) {
  const out = [], re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html))) {
    const attr = {}, r = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g; let x;
    while ((x = r.exec(m[1]))) attr[x[1].toLowerCase()] = decode_(x[3] !== undefined ? x[3] : x[4] !== undefined ? x[4] : x[5]);
    out.push({ attr: attr, inner: m[2], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

function dateIn_(h) {
  const t = text_(h, true);
  let m = /(20\d{2})\s?[.\-\/년]\s?(\d{1,2})\s?[.\-\/월]\s?(\d{1,2})/.exec(t);
  if (m && m[2] >= 1 && m[2] <= 12 && m[3] >= 1 && m[3] <= 31) return iso_(m[1], m[2], m[3]);
  m = /(?:^|[^\d.])(2\d)[.\-\/](\d{2})[.\-\/](\d{2})(?!\d)/.exec(t);
  return m && m[2] >= 1 && m[2] <= 12 && m[3] >= 1 && m[3] <= 31 ? iso_('20' + m[1], m[2], m[3]) : '';
}

function iso_(y, m, d) { return y + '-' + ('0' + Number(m)).slice(-2) + '-' + ('0' + Number(d)).slice(-2); }

// ── 누리집 규칙과 본문 ──

function robotsParse_(txt) {
  const groups = []; let cur = null, open = false;
  txt.split(/\r?\n/).forEach(line => {
    const m = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line); if (!m) return;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!open) { cur = { ua: [], list: [] }; groups.push(cur); open = true; } cur.ua.push(v.toLowerCase()); }
    else if (cur && (k === 'allow' || k === 'disallow')) { open = false; if (v) cur.list.push({ a: k === 'allow' ? 1 : 0, p: v }); }
  });
  const mine = groups.filter(g => g.ua.some(u => u !== '*' && u && 'bodo-dashboard'.indexOf(u) >= 0));
  const use = mine.length ? mine : groups.filter(g => g.ua.indexOf('*') >= 0);
  return [].concat.apply([], use.map(g => g.list));
}

/** 기사 페이지에서 제목과 본문 글을 뽑습니다. */
function article_(html) {
  const meta = n => { const m = new RegExp('<meta[^>]+(?:property|name)=["\']' + n + '["\'][^>]*>', 'i').exec(html); return m ? text_(decode_((/content=(["'])([\s\S]*?)\1/i.exec(m[0]) || [])[2] || '')) : ''; };
  const h = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|iframe|figure|figcaption|header|footer|nav|aside|button|select)\b[\s\S]*?<\/\1>/gi, ' ');
  const marks = [/id=["']txt["']/i, /id=["']article-view-content-div["']/i, /itemprop=["']articleBody["']/i, /id=["']dic_area["']/i, /class=["'][^"']*(bbsV_cont|bd-view__vcontent|board-content-inner|article_body|articleBody|article-body|article_txt|news_body|view_cont|bo_con|bbs_con|bdvCntWrap|viewBox|newsct_article|story-news|article_view)[^"']*["']/i, /<article\b/i];
  let text = '';
  for (const re of marks) {
    const m = re.exec(h); if (!m) continue;
    const from = h.indexOf('>', m.index) + 1;
    text = lines_(h.slice(from, from + 20000).replace(/<[^>]*$/, ''));
    if (text.length > 120) break;
  }
  if (text.length <= 120) {
    const ps = (h.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []).map(text_).filter(t => t.length > 40 && /다[.”"']?$/.test(t));
    if (ps.join(' ').length > 120) text = ps.join('\n');
  }
  if (text.length <= 120) text = meta('og:description').length > 80 ? meta('og:description') : text;
  return { title: meta('og:title'), site: meta('og:site_name'), text: cut_(text).slice(0, 2600) };
}

function lines_(h) { return h.replace(/<ins\b[\s\S]*?<\/ins>/gi, ' ').replace(/\s+/g, ' ').replace(/<\/(p|div|li|tr|h\d|dd)>|<br[^>]*>/gi, '\n').split('\n').map(text_).filter(t => t).join('\n'); }

/** 본문 뒤에 붙는 저작권·관련 기사 줄부터 잘라 냅니다. */
function cut_(t) {
  const out = [];
  for (const line of t.split('\n')) {
    if (/무단\s?전재|재배포\s?금지|저작권자|관련\s?기사|많이 본|다른 기사|댓글|콘텐츠 만족도|첨부파일|이전글|다음글|목록보기/.test(line)) { if (out.join('').length > 120) break; else continue; }
    if (/^(사진|제공|▲|△|◀|▶|\[?사진)|기자\s*$|@[\w.]+\.\w+|^\(?[가-힣·\s]{1,12}=\s?(연합뉴스|뉴시스|뉴스1)\)?$/.test(line) && line.length < 60) continue;
    out.push(line);
  }
  return out.join('\n');
}

// ── 기관 게시판 읽기 ──

function parseKorea_(html) {
  const out = [], seen = {};
  anchors_(html).forEach(a => {
    const m = /pressReleaseView\.do\?[^"]*newsId=(\d+)/.exec(a.attr.href || '');
    if (!m || seen[m[1]]) return;
    const strong = /<strong[^>]*>([\s\S]*?)<\/strong>/i.exec(a.inner);
    if (!strong) return;
    const rest = text_(a.inner.slice(strong.index + strong[0].length));
    const d = /(20\d{2})[.\-](\d{1,2})[.\-](\d{1,2})\s*([가-힣A-Za-z· ]{2,24})?\s*$/.exec(rest);
    if (!d) return;
    seen[m[1]] = 1;
    out.push({ title: text_(strong[1]), lead: rest.slice(0, d.index).trim(), date: iso_(d[1], d[2], d[3]), org: (d[4] || '중앙부처').trim(),
      url: 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=' + m[1] });
  });
  return out;
}

function pageUrl_(url, n) {
  const name = /selectNttList/.test(url) ? 'currPage' : /BD_selectBbsList/.test(url) ? 'q_currPage' : /list\.(jbe|jje)/.test(url) ? 'startPage' : /boardCnts|cne\.go\.kr/.test(url) ? 'page' : 'pageIndex';
  const re = new RegExp('([?&]' + name + '=)\\d+');
  return re.test(url) ? url.replace(re, '$1' + n) : url + '&' + name + '=' + n;
}

function parseBoard_(html, s) {
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  const out = [], seen = {};
  const q = query_(s.url);
  anchors_(body).forEach(a => {
    const href = a.attr.href || '', click = a.attr.onclick || '';
    let url = '', key = '';
    if (s.kind === 'ntt') {
      if (/nttInfoBtn/.test(a.attr['class'] || '')) key = a.attr['data-id'] || '';
      if (!key && a.attr['data-nm'] === 'nttSn') key = a.attr['data-param'] || '';
      if (!key) { const m = /nttSn=(\d+)/.exec(href); if (m && /selectNttInfo/.test(href)) key = m[1]; }
      if (!/^\d+$/.test(key)) return;
      url = s.url.split('?')[0].replace('selectNttList', 'selectNttInfo') + '?nttSn=' + key + ['bbsId', 'mi', 'searchCate'].filter(n => q[n]).map(n => '&' + n + '=' + q[n]).join('');
    } else if (s.kind === 'board') {
      const m = /goView\(\s*['"](\d+)['"]\s*,\s*['"](\d+)['"]/.exec(click + ' ' + href) || /boardID=(\d+)&(?:amp;)?boardSeq=(\d+)/.exec(href);
      if (!m) return;
      key = m[2];
      url = s.url.split('?')[0].replace('list', 'view') + '?boardID=' + m[1] + '&boardSeq=' + key + '&lev=0&searchType=null&statusYN=W&page=1&s=' + q.s + '&m=' + q.m + '&opType=N';
    } else {                                                       // link:주소 조각:글번호 이름
      const p = s.kind.split(':'), want = decode_(href);
      if (want.indexOf(p[1]) < 0 || want.indexOf(p[2] + '=') < 0) return;
      key = (new RegExp('[?&]' + p[2] + '=([^&#]+)').exec(want) || [])[1] || '';
      url = absUrl_(want, s.url);
    }
    if (!key || seen[key]) return;
    const title = boardTitle_(a);
    if (title.length < 5) return;                                  // 사진이나 첨부만 걸린 링크
    seen[key] = 1;
    const row = rowAround_(body, a);
    out.push({ url: url, title: title, date: postDate_(row, a, body) });
  });
  return out;
}

function boardTitle_(a) {
  const inner = a.inner.replace(/<(span|em|i|p)[^>]*class="[^"]*(new|ico|file|date|blind|sr-only|hidden|num)[^"]*"[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const m = /<(strong|h\d|p|span|dt|div)[^>]*class="[^"]*(tit|subject|sbj)[^"]*"[^>]*>([\s\S]*?)<\/\1>/i.exec(inner);
  let t = text_(m ? m[3] : inner);
  const attr = text_(a.attr.title || '').replace(/\s*(새\s?창|자세히 보기|상세보기|바로가기|페이지 이동).*$/, '');
  if (attr.length >= 8 && (t.length > 120 || t.length < 5)) t = attr;
  return t.replace(/\s+20\d{2}[.\-]\d{1,2}[.\-]\d{1,2}\.?$/, '').replace(/^\[?(새\s?글|NEW|N)\]?\s+/i, '').replace(/^\[[가-힣·]{1,14}(과|관|실|원|청|단|국|센터)\]\s*/, '').replace(/\s+(새\s?글|NEW|N)$/i, '').slice(0, 160).trim();
}

/** 게시일을 찾습니다. 제목에 적힌 날짜(1월 1일자 인사 등)를 먼저 집지 않도록 링크 밖을 먼저 봅니다. */
function postDate_(row, a, body) {
  const link = body.slice(a.start, a.end), today = ymd_(new Date(Date.now() + 864e5));
  return [row.split(link).join(' '), link.replace(/<(strong|h\d)[^>]*>[\s\S]*?<\/\1>/gi, ' '), row].map(dateIn_).find(d => d && d <= today) || '';
}

/** 링크를 둘러싼 한 줄(tr·li·div)을 잘라 냅니다. 날짜는 보통 이 안에 있습니다. */
function rowAround_(html, a) {
  for (const tag of ['tr', 'li', 'dl']) {
    const s = html.lastIndexOf('<' + tag, a.start), e = html.indexOf('</' + tag + '>', a.end);
    if (s < 0 || e < 0 || e - s > 6000) continue;
    if (html.slice(s, a.start).indexOf('</' + tag + '>') >= 0) continue;
    return html.slice(s, e);
  }
  return html.slice(Math.max(0, a.start - 200), a.end + 600);
}

function parseRss_(xml) {
  const out = [], pick = (b, t) => { const m = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i').exec(b); return m ? m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '') : ''; };
  (xml.match(/<item\b[\s\S]*?<\/item>/gi) || []).forEach(b => {
    const url = decode_(pick(b, 'link')).trim(), title = text_(pick(b, 'title'));
    if (!/^https?:/.test(url) || !title) return;
    const raw = pick(b, 'pubDate'), d = new Date(raw);
    out.push({ url: url, title: title, date: dateIn_(raw) || (isNaN(d) ? '' : ymd_(d)), lead: text_(pick(b, 'description')).slice(0, 300) });
  });
  return out;
}

// ── 2줄 요약 ──

/** AI 없이 만드는 2줄 요약: 핵심 문장 두 개를 골라 '~함' 꼴로 줄입니다. */
function summarize_(title, text, kws, broken) {
  const terms = [].concat.apply([], kws.map(k => k.terms));
  const list = sentences_(text, broken);
  if (!list.length) return ['', ''];
  const tk = groupKey_(title, []);
  const score = list.map((s, i) => {
    let p = Math.max(0, 5 - i) * 1.4 + (i === 0 ? 2 : 0) + similar_(groupKey_(s, []), tk) * 6;
    if (terms.some(t => has_(s, t))) p += 3;
    if (/\d/.test(s)) p += 1.2;
    if (/예정|계획|방침|추진|운영|개최|지원|확대|마련|선정|발표|통과|협약/.test(s)) p += 1;
    if (/[“"”]|교육감은|위원장은|장관은|의원은|원장은|교육장은/.test(s) && /말했다|강조했다|전했다|당부했다|밝혔다$|덧붙였다/.test(s)) p -= 4;
    if (/(하고|고) 있다\.?$|모습이다|기념\s?촬영|앵커 ?:|밝혀주시기/.test(s) && /인사말|발언|모습|촬영|참석해|앵커|인용/.test(s)) p -= 30;     // 사진 설명과 방송 안내
    if (s.length < 25) p -= 3;
    if (s.length > 170) p -= 1.5;
    return { i: i, s: s, p: p };
  }).sort((a, b) => b.p - a.p);
  const a = score[0];
  const b = score.slice(1).filter(x => similar_(groupKey_(x.s, []), groupKey_(a.s, [])) < 0.6 && x.p > 0)[0];
  const two = (b && b.i < a.i ? [b, a] : [a, b]).filter(x => x).map(x => short_(nounEnd_(x.s)));
  return [two[0] || '', two[1] || ''];
}

function sentences_(text, broken) {
  const t = String(text).replace(/\(\s*https?:[^)]*\)/g, '').replace(/https?:\/\/[^\s)]+/g, ' ').replace(/(^|\n)\s*(\/\S{2,12}\s|\S{2,12}=[가-힣]{2,4}\s?기자\s?[>\])]\s*)/g, '$1').replace(/\s[-–](?=[가-힣])|\s(?=[□▢■○◦❍▣]\s?[가-힣‘“「])/g, '\n').replace(/\([^()]{0,14}=[^()]{0,14}\)\s*[가-힣]{2,4}\s*기자\s*=?/g, ' ').replace(/\[[^\[\]]{1,20}=[^\[\]]{1,30}\]/g, ' ').replace(/[가-힣]{2,4}\s기자\s*=/g, ' ');
  const tidy = x => broken ? x.replace(/([가-힣](?:청|부|원|회|관)) (은|는|이|가|을|를|과|와|의|에서)(?=\s)/g, '$1$2').replace(/(\d) (년|월|일|명|층|건|시|곳|개)(?=[\s,~.에의은는이가을를부까여])/g, '$1$2').replace(/ · /g, '·') : x;
  const out = [], bullet = /^[\s]*[◇◆■□▢▣○●❍△▲▶▷ㅇ※*◦▪•\-–]/, joined = [];
  t.split('\n').map(x => x.trim()).filter(x => x).forEach(line => {          // 줄바꿈으로 끊긴 문장을 잇습니다
    const prev = broken ? joined[joined.length - 1] : '';                  // 기관 누리집의 한글 문서만 한 문장이 여러 줄로 끊깁니다
    if (prev && /^(은|는|이|가|을|를|에|의|와|과|로|으로|에서|개|명|월|일|년|곳)\s/.test(line) && /[가-힣\d)’”'"]$/.test(prev)) joined[joined.length - 1] = prev + line;
    else if (prev && prev.length > 12 && !/[.!?…”’"'」』)]$|[다임음함됨]$/.test(prev) && !bullet.test(line)) joined[joined.length - 1] = prev + ' ' + line;
    else joined.push(line);
  });
  joined.forEach(line => {
    line.replace(/([다요음함됨임])\.(?=\s|$|[가-힣“"‘'△▲○])/g, '$1.\u0001').split('\u0001').forEach(s => {
      s = s.replace(/^[\s|◇◆■□▢▣○●❍△▲▶▷◦▪•\-–·ㅇ※*①-⑳]+/, '').replace(/^[)\]』」][은는이가을를의]?\s+/, '').replace(/\s+/g, ' ').trim();
      if (s.length < 12 || /^(\.\.\.|…)/.test(s) && s.length < 30) return;
      if (!/다[.”"’']*$/.test(s)) { if (!/(\.\.\.|…)$/.test(s) && s.length < 40) return; }
      out.push(tidy(s.replace(/^(\.\.\.|…)\s*/, '')));
    });
  });
  const full = out.filter(s => /다[.”"’']*$/.test(s));
  return (full.length ? full : out).slice(0, 14);
}

/** 긴 문장은 앞쪽의 '~위해,' '~가운데,' 같은 꾸밈 절을 덜어 내고, 그래도 길면 끝을 줄입니다. */
function short_(s) {
  s = s.replace(/^(이번|한편,?|또한,?|특히,?|이에 따라,?|이에,?|이와 함께,?|아울러,?|이어,?|이날,?)\s+/, '').replace(/\s*\([^()]{1,24}\)/g, '');
  const LIMIT = 100;
  while (s.length > LIMIT) {
    const m = /^.{10,}?(위해|위한|따라|통해|맞아|가운데|계기로|바탕으로|했으며|하며|으며|했고|하고|이고),\s+(?=[가-힣A-Za-z0-9‘“「])/.exec(s);
    if (!m || s.length - m[0].length < 36) break;
    s = s.slice(m[0].length);
  }
  return s.length <= LIMIT + 15 ? s : s.slice(0, LIMIT).replace(/\s\S*$/, '').replace(/[,·]$/, '') + '…';
}

/** '~했다.'를 '~함'처럼 명사형으로 바꿉니다. */
function nounEnd_(s) {
  s = plain_(s.replace(/[.\s]+$/, ''));
  s = s.replace(/[.\s]+$/, '').replace(/(이라고|라고|다고)\s?(\d{1,2}일\s?)?(밝혔다|전했다|설명했다|말했다|덧붙였다)$/, (m, a) => a === '이라고' ? '이다' : '다').replace(/하겠다$/, '할 계획');
  s = s.replace(/(예정|계획|방침|전망|상황|수준|셈|것)이다$/, '$1').replace(/것$/, '것임').replace(/(할|될) 것임$/, (m, a) => a === '할' ? '할 예정' : '될 전망');
  if (!/다$/.test(s)) return s.replace(/(\.\.\.|…)$/, '…');
  if (/[”"’']$/.test(s)) return s;
  const b = s.slice(0, -1), ch = b.slice(-1), prev = b.slice(0, -1), n = ch.charCodeAt(0) - 0xAC00;
  if (n < 0 || n > 11171) return s;
  const cho = Math.floor(n / 588), jung = Math.floor((n % 588) / 28), jong = n % 28;
  const make = (c, v, f) => String.fromCharCode(0xAC00 + c * 588 + v * 28 + f);
  const MIEUM = 16;
  if (ch === '했') return prev + '함';
  if (ch === '됐') return prev + '됨';
  if (ch === '겠' || ch === '있' || ch === '없') return b + '음';
  if (jong === 20) {                                                  // 과거형(받침 ㅆ)
    if (ch === '았' || ch === '었') return (/되$/.test(prev) ? prev.slice(0, -1) + '됨' : /이$/.test(prev) && ch === '었' ? prev.slice(0, -1) + '이었음' : /하$/.test(prev) ? prev.slice(0, -1) + '함' : stem_(prev));
    if (ch === '였') return /하$/.test(prev) ? prev.slice(0, -1) + '함' : prev + '임';
    if (ch === '랐' || ch === '렀') {
      const p = prev.slice(-1), pn = p.charCodeAt(0) - 0xAC00;
      if (pn >= 0 && pn % 28 === 8) return prev.slice(0, -1) + String.fromCharCode(0xAC00 + pn - 8) + '름';
      return prev + (ch === '랐' ? '람' : '름');
    }
    if (ch === '썼' || ch === '컸' || ch === '떴' || ch === '껐') return prev + make(cho, 18, MIEUM);
    const back = { 6: 20, 14: 13, 9: 8, 10: 11 }[jung];               // ㅕ→ㅣ, ㅝ→ㅜ, ㅘ→ㅗ, ㅙ→ㅚ
    return prev + make(cho, back === undefined ? jung : back, MIEUM);
  }
  if (ch === '는') return prev + '음';                                // 받는다 → 받음
  if (ch === '든') return prev + '듦';
  if (jong === 4) return prev + make(cho, jung, MIEUM);               // 한다 → 함, 펼친다 → 펼침
  if (jong === 0) return /[이크르쓰트프뜨하되시히기리우]/.test(ch) ? prev + make(cho, jung, MIEUM) : b;   // 이다 → 임, 크다 → 큼, 유아다 → 유아
  return b + '음';
}

/** '했습니다'를 '했다'로, '어렵다'를 '어려움'으로 맞춥니다. */
function plain_(s) {
  s = s.replace(/습니다$/, '다').replace(/입니다$/, '이다').replace(/([가-힣])니다$/, (m, c) => { const n = c.charCodeAt(0) - 0xAC00; return n % 28 === 17 ? String.fromCharCode(0xAC00 + n - 13) + '다' : m; });
  return s.replace(/([렵롭깝답럽쉽겁볍맵춥덥갑])다$/, (m, c) => String.fromCharCode(c.charCodeAt(0) - 17) + '움');
}

/** 어간을 명사형으로: 만들었다 → 만듦, 두었다 → 둠, 받았다 → 받음 */
function stem_(p) {
  const n = p.slice(-1).charCodeAt(0) - 0xAC00, last = n >= 0 && n <= 11171 ? n % 28 : -1;
  if (/[모지쏘]$/.test(p)) return p + '음';                           // 모았다 → 모음, 지었다 → 지음
  return last === 8 ? p.slice(0, -1) + String.fromCharCode(0xAC00 + n + 2) : last === 0 ? p.slice(0, -1) + String.fromCharCode(0xAC00 + n + 16) : p + '음';
}

/** 긴 본문에서 키워드 둘레만 남깁니다. 본문 전체는 시트에 저장하지 않습니다. */
function around_(body, kws, rel) {
  const s = sentences_(body), hit = kws.filter(k => rel[k.name]);
  const at = s.findIndex(x => hit.some(k => k.terms.some(t => has_(x, t))));
  const pick = at > 2 ? [s[0], s[at], s[at + 1]] : s.slice(0, 3);
  return pick.filter(x => x).join(' ').slice(0, 380);
}

// ── 지역과 기관 ──

const SIDO = {
  '서울': ['서울특별시', '서울시', '서울'], '부산': ['부산광역시', '부산시', '부산'], '대구': ['대구광역시', '대구시', '대구'], '인천': ['인천광역시', '인천시', '인천'],
  '대전': ['대전광역시', '대전시', '대전'], '울산': ['울산광역시', '울산시', '울산'], '세종': ['세종특별자치시', '세종시', '세종'], '경기': ['경기도', '경기'],
  '강원': ['강원특별자치도', '강원도', '강원'], '충북': ['충청북도', '충북도', '충북'], '충남': ['충청남도', '충남도', '충남'], '전북': ['전북특별자치도', '전라북도', '전북도', '전북'],
  '전남광주': ['전남광주통합특별시', '전남광주특별시', '전남광주시', '전남광주', '광주특별시', '광주광역시', '전라남도', '전남도', '전남', '광주'],
  '경북': ['경상북도', '경북도', '경북'], '경남': ['경상남도', '경남도', '경남'], '제주': ['제주특별자치도', '제주도', '제주']
};
// 앞은 이름만으로 알 수 있는 곳, 뒤는 다른 뜻으로도 쓰여 '시·군·교육지원청' 등이 붙어야 세는 곳
const CITY = {
  '충남': ['천안 아산 서산 당진 논산 홍성 청양 태안 보령 서천 계룡 금산', '공주 예산 부여'],
  '충북': ['청주 충주 제천 진천 괴산 증평 단양 옥천', '음성 보은 영동'],
  '경기': ['수원 성남 용인 고양 부천 안산 안양 평택 시흥 김포 파주 의정부 광명 군포 오산 하남 양주 구리 안성 포천 의왕 여주 동두천 과천 가평 연천 양평 남양주', '화성 이천'],
  '강원': ['춘천 원주 강릉 속초 삼척 태백 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 양양', '동해'],
  '전북': ['전주 군산 익산 정읍 남원 김제 완주 진안 무주 장수군 임실 순창 고창 부안', ''],
  '전남광주': ['목포 여수 순천 나주 광양 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안', ''],
  '경북': ['포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 의성 청송 영양군 영덕 청도 성주 칠곡 예천 봉화 울진 울릉', '고령'],
  '경남': ['창원 진주 통영 사천 김해 밀양 거제 양산시 의령 함안 창녕 하동 산청 함양 거창 합천', '남해'],
  '인천': ['연수구 남동구 부평 계양 강화군 옹진', ''], '부산': ['해운대 사하구 금정구 연제구 수영구 사상구 기장군', ''], '대구': ['수성구 달서구 달성군 군위', ''],
  '서울': ['강남(?!교육지원청) 서초 송파 노원 마포 관악 동작 성북 은평 종로 용산 영등포 구로 금천 양천 강북구 도봉 중랑 광진 동대문 서대문', ''], '제주': ['서귀포', ''], '울산': ['울주 강남교육지원청 강북교육지원청', ''], '대전': ['유성구 대덕구', ''], '세종': ['', '']
};

const CENTRAL = [['교육부', /(?<![가-힣])(?:교육부(?!장))/g], ['보건복지부', /(?<![가-힣])(?:보건복지부|복지부)/g], ['국가교육위원회', /(?<![가-힣])(?:국가교육위원회|국교위)/g], ['국회', /(?<![가-힣])(?:국회)/g], ['감사원', /(?<![가-힣])(?:감사원)/g], ['청와대', /(?<![가-힣])(?:청와대|대통령실)/g],
  ['성평등가족부', /(?<![가-힣])(?:성평등가족부|여성가족부)/g], ['기획예산처', /(?<![가-힣])(?:기획예산처)/g], ['행정안전부', /(?<![가-힣])(?:행정안전부|행안부)/g], ['인구전략위원회', /(?<![가-힣])(?:인구전략위원회|저출산고령사회위원회|저출산위)/g],
  ['교육감협의회', /(?<![가-힣])(?:교육감협의회)/g], ['육아정책연구소', /(?<![가-힣])(?:육아정책연구소)/g], ['한국보육진흥원', /(?<![가-힣])(?:보육진흥원)/g], ['어린이집총연합회', /(?<![가-힣])(?:어린이집총연합회|한어총)/g],
  ['유치원총연합회', /(?<![가-힣])(?:유치원총연합회|한유총)/g], ['국공립유치원교원연합회', /(?<![가-힣])(?:국공립유치원교원연합회)/g], ['교총', /(?<![가-힣])(?:교원단체총연합회|교총)/g], ['전교조', /(?<![가-힣])(?:전국교직원노동조합|전교조)/g], ['교사노조', /(?<![가-힣])(?:교사노동조합|교사노조)/g]];

let placeRe_ = null;
function placeRules_() {
  if (placeRe_) return placeRe_;
  placeRe_ = Object.keys(SIDO).map(s => {
    const own = SIDO[s].map(n => n === '경기' ? '경기(?=교육|도|지역| [가-힣]+[시군])' : n === '세종' ? n + '(?!대|청사|정부|로 )' : n === '대전' || n === '광주' ? n + '(?!대)' : n);
    const a = CITY[s][0].split(' ').filter(x => x), b = CITY[s][1].split(' ').filter(x => x).map(x => x + '(?:시|군|구|교육지원청|교육장)');
    return { s: s, sido: new RegExp('(^|[^가-힣])(' + own.join('|') + ')', 'g'), city: a.concat(b).length ? new RegExp('(^|[^가-힣])(' + a.concat(b).join('|') + ')', 'g') : null };
  });
  return placeRe_;
}

/** 어느 시도의 소식인지 고릅니다. 제목에 나온 이름을 본문보다 무겁게 봅니다. */
function place_(title, text) {
  const count = (re, t) => { if (!re) return 0; re.lastIndex = 0; return (t.match(re) || []).length; };
  let best = '', top = 0;
  const body = String(text || '').replace(/[\[(]?\s?(세종|서울)\s?=\s?[가-힣A-Z0-9\s]{2,14}[\])]?/g, ' ').slice(0, 900);          // (세종=연합뉴스) 같은 발신지는 빼고 봅니다
  placeRules_().forEach(p => {
    const v = count(p.sido, title) * 6 + count(p.city, title) * 5 + Math.min(4, count(p.sido, body)) * 1.2 + Math.min(4, count(p.city, body));
    if (v > top + 0.01) { top = v; best = p.s; }
  });
  if (top < 5 && /교육부|국회|정부|전국|청와대|국가교육위원회|국교위/.test(title)) return '전국';
  return best || '전국';
}

function sidoIn_(title) { let hit = '', n = 0; placeRules_().forEach(p => { p.sido.lastIndex = 0; if (p.sido.test(title)) { hit = p.s; n++; } }); return n === 1 ? hit : ''; }

/** 관련 기관을 최대 3곳 고릅니다. */
function orgs_(title, text) {
  const body = String(text || '').slice(0, 1500), got = {};
  const add = (n, v) => { got[n] = (got[n] || 0) + v; };
  CENTRAL.forEach(c => { const a = (title.match(c[1]) || []).length, b = (body.match(c[1]) || []).length; if (a + b) add(c[0], a * 5 + Math.min(b, 4)); });
  Object.keys(SIDO).forEach(s => {
    const names = SIDO[s].join('|');
    const edu = new RegExp('(^|[^가-힣])(' + names + ')\\s?(시|도)?\\s?교육청', 'g'), con = new RegExp('(^|[^가-힣])(' + names + ')\\s?(시|도)?\\s?의회', 'g');
    const e = (title.match(edu) || []).length * 5 + Math.min(4, (body.match(edu) || []).length);
    const c = (title.match(con) || []).length * 5 + Math.min(4, (body.match(con) || []).length);
    if (e) add(s + '교육청', e);
    if (c) add(s + (/^(서울|부산|대구|인천|대전|울산|세종)$/.test(s) ? '시의회' : s === '전남광주' ? '특별시의회' : '도의회'), c);
  });
  ((title + ' ' + title + ' ' + body).match(/(?:^|[^가-힣])[가-힣]{2,6}교육지원청/g) || []).forEach(m => {
    const n = m.replace(/^[^가-힣]/, '').replace(/^(경기도|강원도|충청북도|충청남도|충남도|충북도|전라남도|경상북도|경상남도|서울시|서울특별시)(?=[가-힣]{2})/, '');
    add(n, 1.4);
  });
  return Object.keys(got).sort((a, b) => got[b] - got[a]).slice(0, 3);
}

// ── 묶기와 관련도 ──

/** 제목에서 비교에 쓸 두 글자 조각을 만듭니다. 키워드와 교육청 이름은 어느 기사에나 있어 뺍니다. */
function groupKey_(title, kwWords) {
  let t = String(title).replace(/\[[^\]]*\]|【[^】]*】|<[^>]*>/g, ' ').replace(/\([^)]*\)/g, ' ');
  const sido = sidoIn_(t);
  kwWords.forEach(w => { t = t.split(w).join(' '); });
  const bare = t.replace(/[가-힣]{0,8}(교육지원청|교육청|도의회|시의회)/g, ' ');
  const clean = s => s.replace(/[^가-힣A-Za-z0-9]/g, '');
  t = clean(bare).length >= 6 ? clean(bare) : clean(String(title));
  const g = {}; for (let i = 0; i < t.length - 1; i++) g[t.substr(i, 2)] = 1;
  return { grams: Object.keys(g), set: g, sido: sido };
}

function similar_(a, b) {
  const la = a.grams.length, lb = b.grams.length, small = Math.min(la, lb);
  if (!small) return 0;
  let n = 0;
  for (let i = 0; i < la; i++) if (b.set[a.grams[i]]) n++;
  return Math.max(n / (la + lb - n), small >= 7 ? n / small * 0.75 : 0);
}

/**
 * 같은 소식을 다룬 보도를 묶습니다. 제목만 보면 언론사마다 뽑는 방식이 달라 놓치기 쉬워, 요약문의 낱말·행사 이름·날짜까지 함께 봅니다.
 * items: [{ title, a, b, at, region }]  →  묶음마다 items의 번호 배열
 * - 4일 안에 나온 같은 지역(또는 전국) 보도끼리만 비교합니다.
 * - 요약에 적힌 행사 날짜(8일, 11일)가 서로 다르면 다른 행사로 보고 점수를 반으로 줄입니다.
 * - 전국 보도와 지역 보도는 비슷한 말을 많이 써서 0.6배로 엄격하게 봅니다.
 * - 평균 연결 방식이라, 두 소식을 함께 다룬 기사 하나 때문에 서로 다른 묶음이 이어지지 않습니다.
 * 기준값은 2026년 12월 보도 120건에 정답을 달아 맞췄습니다(test/stories.json).
 */
const STORY = { days: 4, span: 6, th: 0.22, pair: 0.45, title: 0.25, body: 0.75, quote: 0.1, otherDay: 0.5, otherRegion: 0.6 };
const STORY_STOP = ['유보통합', '교육청', '교육지원청', '유치원', '어린이집', '교육', '보육', '영유아', '유아'];
function storyText_(s) {
  return String(s || '').replace(/\[[^\]]*\]|【[^】]*】|\(종합\)|\(사진\)/g, ' ')
    .replace(/\S{2,14}\s?=\s?[가-힣]{2,4}\s?기자\s?[|｜]?|[가-힣]{2,4}\s?(기자|특파원|CP)(?=\s|$|[|｜,])/g, ' ');       // 기자 이름은 비교하지 않습니다
}
function storyKey_(x, stop) {
  let t = storyText_(x.title + ' ' + x.title + ' ' + (x.a || '') + ' ' + (x.b || ''));
  stop.forEach(w => { t = t.split(w).join(' '); });
  const g = {};
  (t.match(/[가-힣A-Za-z0-9]+/g) || []).forEach(w => { if (/^\d+$/.test(w)) return; for (let i = 0; i < w.length - 1; i++) { const k = w.substr(i, 2); g[k] = (g[k] || 0) + 1; } });
  const all = x.title + ' ' + (x.a || '') + ' ' + (x.b || ''), q = [], dd = new Set();
  all.replace(/[‘'“"「『<]([^’'”"」』>]{4,40})[’'”"」』>]/g, (m, v) => { const k = v.replace(/20\d\d|[^가-힣A-Za-z0-9]/g, ''); if (k.length >= 4) q.push(k); });   // 따옴표 속 행사 이름
  all.replace(/(?:^|[^\d.])(\d{1,2})일(?![간째차])/g, (m, v) => { if (+v >= 1 && +v <= 31) dd.add(+v); });                                           // 행사 날짜
  return { tk: groupKey_(storyText_(x.title), stop.slice(0, 1)), g, q, dd, day: Math.floor(Date.parse(String(x.at).slice(0, 10)) / 864e5), reg: x.region || '' };
}
function stories_(items, keywords, opt) {
  const O = Object.assign({}, STORY, opt), stop = (keywords || []).concat(STORY_STOP), N = items.length;
  const d = items.map(x => storyKey_(x, stop)), df = {};
  d.forEach(k => { for (const w in k.g) df[w] = (df[w] || 0) + 1; });
  d.forEach(k => { let n = 0; k.w = {}; for (const w in k.g) { const v = Math.sqrt(k.g[w]) * Math.log(N / df[w]); if (v > 0) { k.w[w] = v; n += v * v; } } k.n = Math.sqrt(n) || 1; });
  const cos = (x, y) => { let s = 0; const [p, q] = Object.keys(x.w).length < Object.keys(y.w).length ? [x, y] : [y, x]; for (const w in p.w) if (q.w[w]) s += p.w[w] * q.w[w]; return s / (x.n * y.n); };
  const sim = (x, y) => {
    const t = similar_(x.tk, y.tk), quote = x.q.some(a => y.q.some(b => a === b || (a.length >= 6 && b.length >= 6 && (a.includes(b) || b.includes(a))))) ? O.quote : 0;
    const apart = x.dd.size && y.dd.size && ![...x.dd].some(v => y.dd.has(v));
    return (Math.max(t, O.title * t + O.body * cos(x, y)) + quote) * (apart ? O.otherDay : 1) * (x.reg !== y.reg ? O.otherRegion : 1);
  };
  const order = items.map((x, i) => i).sort((i, j) => d[i].day - d[j].day), adj = items.map(() => new Map());
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N && d[order[b]].day - d[order[a]].day <= O.days; b++) {
    const i = order[a], j = order[b], x = d[i], y = d[j];
    if (x.reg !== y.reg && x.reg !== '전국' && y.reg !== '전국') continue;                                 // 다른 시도의 소식은 묶지 않습니다
    const s = sim(x, y); if (s > 0.05) { adj[i].set(j, [s, s]); adj[j].set(i, [s, s]); }
  }
  const size = items.map(() => 1), lo = d.map(k => k.day), hi = lo.slice(), members = items.map((x, i) => [i]), alive = items.map(() => true);
  for (;;) {                                                                                                   // 평균 점수가 가장 높은 두 묶음부터 합칩니다
    let bi = -1, bj = -1, best = O.th;
    for (let i = 0; i < N; i++) if (alive[i]) for (const [j, [s, top]] of adj[i]) {
      if (j <= i) continue; const v = Math.max(s / (size[i] * size[j]), top >= O.pair ? O.th + 0.001 : 0);   // 평균이 낮아도 아주 닮은 한 쌍이 있으면 합칩니다
      if (v > best && Math.max(hi[i], hi[j]) - Math.min(lo[i], lo[j]) <= O.span) { best = v; bi = i; bj = j; }
    }
    if (bi < 0) break;
    for (const [k, [s, top]] of adj[bj]) {
      if (k === bi) continue; const o = adj[bi].get(k) || [0, 0], v = [o[0] + s, Math.max(o[1], top)];
      adj[bi].set(k, v); adj[k].set(bi, v.slice()); adj[k].delete(bj);
    }
    adj[bi].delete(bj); adj[bj] = new Map(); alive[bj] = false;
    size[bi] += size[bj]; lo[bi] = Math.min(lo[bi], lo[bj]); hi[bi] = Math.max(hi[bi], hi[bj]); members[bi] = members[bi].concat(members[bj]);
  }
  return members.filter((m, i) => alive[i]);
}

/** 키워드마다 관련도를 매깁니다. 3 제목에 있음, 2 본문에서 중심 내용, 1 본문에 잠깐 나옴 */
function relevance_(kws, title, text) {
  const out = {}, t = flat_(title), b = flat_(text);
  kws.forEach(k => {
    if (k.minus.some(w => t.indexOf(flat_(w)) >= 0 || b.indexOf(flat_(w)) >= 0)) return;
    let v = 0;
    k.terms.forEach(w => {
      const f = flat_(w); if (!f) return;
      if (t.indexOf(f) >= 0) v = 3;
      else { const n = b.split(f).length - 1; if (n) v = Math.max(v, n >= 3 || (b.length < 500 && n >= 2) ? 2 : 1); }
    });
    if (v) out[k.name] = v;
  });
  return out;
}

// ── 언론사 이름 ──

const PRESS = {
  'mhns.co.kr': 'MHN', 'tvchosun.com': 'TV조선', 'cstimes.com': '컨슈머타임스', 'dkilbo.com': '대경일보', 'jibs.co.kr': 'JIBS', 'jejumaeil.net': '제주매일', 'ujeil.com': '울산제일일보', 'straightnews.co.kr': '스트레이트뉴스', 'lghellovision.net': 'LG헬로비전', 'asiatime.co.kr': '아시아타임즈', 'vegannews.co.kr': '비건뉴스', 'newsclaim.co.kr': '뉴스클레임', 'ddanzi.com': '딴지일보', 'queen.co.kr': '퀸', 'dhnews.co.kr': '대학저널', 'gjdream.com': '광주드림', 'bzeronews.com': '불교공뉴스', 'sentv.co.kr': '서울경제TV', 'skbroadband.com': 'B tv 뉴스',
  'enewstoday.co.kr': '이뉴스투데이', 'daily.hankooki.com': '데일리한국', 'weekly.hankooki.com': '주간한국', 'newsworker.co.kr': '뉴스워커', 'ccdn.co.kr': '충청매일', 'newstnt.com': '뉴스티앤티', 'weeklytoday.com': '위클리오늘', 'megaeconomy.co.kr': '메가경제', 'newsgn.com': '뉴스경남', 'cnbnews.com': 'CNB뉴스', 'tf.co.kr': '더팩트', 'dnews.co.kr': '대한경제', 'kmaeil.com': '경인매일', 'hansbiz.co.kr': '한스경제', 'metroseoul.co.kr': '메트로신문', 'ekn.kr': '에너지경제', 'gndomin.com': '경남도민신문', 'jeonmae.co.kr': '전국매일신문', 'chungnamilbo.co.kr': '충남일보', 'lecturernews.com': '한국강사신문', 'kgnews.co.kr': '경기신문', 'gnmaeil.com': '경남매일', 'bizwnews.com': '비즈월드', 'newsfreezone.co.kr': '뉴스프리존', 'newscj.com': '천지일보', 'lawissue.co.kr': '로이슈', 'industrynews.co.kr': '인더스트리뉴스', 'ziksir.com': '직썰', 'g-enews.com': '글로벌이코노믹', 'safetimes.co.kr': '세이프타임즈', 'greened.kr': '녹색경제신문', 'todaykorea.co.kr': '투데이코리아', 'hidomin.com': '경북도민일보', 'businesspost.co.kr': '비즈니스포스트', 'jndn.com': '전남매일', 'newstomato.com': '뉴스토마토', 'sjbnews.com': '새전북신문', 'mediaus.co.kr': '미디어스', 'sisafocus.co.kr': '시사포커스', 'news2day.co.kr': '뉴스투데이', 'sisajournal.com': '시사저널', 'n.news.naver.com': '네이버 뉴스',
  'yna.co.kr': '연합뉴스', 'newsis.com': '뉴시스', 'news1.kr': '뉴스1', 'chosun.com': '조선일보', 'joongang.co.kr': '중앙일보', 'donga.com': '동아일보', 'hani.co.kr': '한겨레', 'khan.co.kr': '경향신문',
  'hankookilbo.com': '한국일보', 'seoul.co.kr': '서울신문', 'segye.com': '세계일보', 'kmib.co.kr': '국민일보', 'munhwa.com': '문화일보', 'naeil.com': '내일신문', 'mk.co.kr': '매일경제', 'hankyung.com': '한국경제', 'sedaily.com': '서울경제',
  'mt.co.kr': '머니투데이', 'edaily.co.kr': '이데일리', 'fnnews.com': '파이낸셜뉴스', 'asiae.co.kr': '아시아경제', 'heraldcorp.com': '헤럴드경제', 'ajunews.com': '아주경제', 'etnews.com': '전자신문', 'newspim.com': '뉴스핌', 'etoday.co.kr': '이투데이',
  'kbs.co.kr': 'KBS', 'imbc.com': 'MBC', 'sbs.co.kr': 'SBS', 'ebs.co.kr': 'EBS', 'ytn.co.kr': 'YTN', 'jtbc.co.kr': 'JTBC', 'mbn.co.kr': 'MBN', 'ichannela.com': '채널A', 'yonhapnewstv.co.kr': '연합뉴스TV', 'nocutnews.co.kr': '노컷뉴스', 'bbsi.co.kr': 'BBS불교방송',
  'ohmynews.com': '오마이뉴스', 'pressian.com': '프레시안', 'kukinews.com': '쿠키뉴스', 'dailian.co.kr': '데일리안', 'newdaily.co.kr': '뉴데일리', 'inews24.com': '아이뉴스24', 'wikitree.co.kr': '위키트리', 'mediatoday.co.kr': '미디어오늘', 'viva100.com': '브릿지경제', 'breaknews.com': '브레이크뉴스',
  'hangyo.com': '한국교육신문', 'eduhope.net': '교육희망', 'edupress.kr': '에듀프레스', 'eduinnews.co.kr': '에듀인뉴스', 'educhang.co.kr': '교육언론창', 'veritas-a.com': '베리타스알파', 'unn.net': '한국대학신문', 'kyosu.net': '교수신문', 'edujin.co.kr': '에듀진', 'ibabynews.com': '베이비뉴스', 'kidd.co.kr': '키즈경제', 'welfarenews.net': '웰페어뉴스', 'ablenews.co.kr': '에이블뉴스', 'bokjitimes.com': '복지타임즈',
  'daejonilbo.com': '대전일보', 'cctoday.co.kr': '충청투데이', 'joongdo.co.kr': '중도일보', 'ccdailynews.com': '충청일보', 'cctimes.kr': '충청타임즈', 'ggilbo.com': '금강일보', 'dynews.co.kr': '동양일보', 'inews365.com': '충북일보', 'ccnnews.co.kr': '충청뉴스', 'goodmorningcc.com': '굿모닝충청', 'dtnews24.com': '디트뉴스24', 'jbnews.com': '중부매일', 'ccreview.co.kr': '충북인뉴스', 'cnnews.co.kr': '충남신문', 'daejeontoday.com': '대전투데이',
  'kyeongin.com': '경인일보', 'kyeonggi.com': '경기일보', 'joongboo.com': '중부일보', 'incheonilbo.com': '인천일보', 'kihoilbo.co.kr': '기호일보', 'kwnews.co.kr': '강원일보', 'kado.net': '강원도민일보', 'busan.com': '부산일보', 'kookje.co.kr': '국제신문', 'knnews.co.kr': '경남신문', 'idomin.com': '경남도민일보', 'gnnews.co.kr': '경남일보', 'iusm.co.kr': '울산매일', 'ksilbo.co.kr': '경상일보',
  'imaeil.com': '매일신문', 'yeongnam.com': '영남일보', 'kbmaeil.com': '경북매일', 'kyongbuk.co.kr': '경북일보', 'idaegu.co.kr': '대구신문', 'idaegu.com': '대구일보', 'jjan.kr': '전북일보', 'domin.co.kr': '전북도민일보', 'jjn.co.kr': '전북중앙', 'jeollailbo.com': '전라일보', 'kwangju.co.kr': '광주일보', 'jnilbo.com': '전남일보', 'mdilbo.com': '무등일보', 'kjdaily.com': '광주매일신문', 'namdonews.com': '남도일보', 'jejunews.com': '제주일보', 'ihalla.com': '한라일보', 'jemin.com': '제민일보', 'jejusori.net': '제주의소리', 'headlinejeju.co.kr': '헤드라인제주',
  'asiatoday.co.kr': '아시아투데이', 'shinailbo.co.kr': '신아일보', 'dailydgnews.com': '데일리대구경북뉴스', 'kbsn.kr': '한방통신사', 'dtoday.co.kr': '일간투데이', 'gukjenews.com': '국제뉴스', 'kmunews.co.kr': '한국미디어뉴스통신', 'webeconomy.co.kr': '웹이코노미', 'naewoeilbo.com': '내외일보', 'gnnnews.kr': 'GNN뉴스통신', 'sisamirae.com': '시사미래신문', 'edpl.co.kr': '교육플러스', 'newsjeju.net': '뉴스제주', 'ghtimes.kr': '광흥타임즈', 'pressna.com': '프레스뉴스', 'kbsm.net': '경북신문', 'newsgb.co.kr': '뉴스경북', 'eroun.net': '이로운넷', 'andongdaily.com': '안동데일리', 'koreasisailbo.com': '시사일보', 'koreatimenews.com': '코리아타임뉴스', 'hkilbo.kr': '한경일보', 'gecpo.org': '그린뉴스', 'skbnews.kr': '신경북뉴스', 'koreatopnews.net': '한국탑뉴스', 'gndnews1.com': '경남도민뉴스', 'm-i.kr': '매일일보', 'seoulcity.co.kr': '서울시티', 'newsworks.co.kr': '뉴스웍스'
};

/** 주소에서 언론사 이름을 찾습니다. 모르는 곳은 도메인을 그대로 씁니다. */
function pressName_(url, given) {
  const h = host_(url), parts = h.split('.');
  for (let i = 0; i < parts.length - 1; i++) { const d = parts.slice(i).join('.'); if ((given || {})[d]) return given[d]; if (PRESS[d]) return PRESS[d]; }
  return h.replace(/^(www|m|news|mobile)\./, '');
}

/** robots.txt 규칙으로 이 경로를 읽어도 되는지 봅니다. */
function allowed_(list, path) {
  let best = null;
  list.forEach(r => {
    const re = new RegExp('^' + r.p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '§').replace(/\$/g, '\\$').replace('§', '$'));
    if (re.test(path) && (!best || r.p.length > best.p.length || (r.p.length === best.p.length && r.a))) best = r;
  });
  return !best || !!best.a;
}

// ── 날짜와 글번호 (한국 시간) ──

const part_ = d => new Date(d.getTime() + 9 * 36e5).toISOString();
const ymd_ = d => part_(d).slice(0, 10);
const stamp_ = d => part_(d).slice(0, 16).replace('T', ' ');
const id_ = s => crypto.createHash('md5').update(String(s), 'utf8').digest('hex').slice(0, 16);

module.exports = { stories_, storyKey_, plain_, postDate_, decode_, text_, flat_, has_, split_, host_, query_, cleanUrl_, encodeUrl_, absUrl_, anchors_, dateIn_, iso_, robotsParse_, article_, lines_, cut_, parseKorea_, pageUrl_, parseBoard_, boardTitle_, rowAround_, parseRss_, summarize_, sentences_, short_, nounEnd_, stem_, around_, placeRules_, place_, sidoIn_, orgs_, groupKey_, similar_, relevance_, pressName_, allowed_, ymd_, stamp_, id_ };
