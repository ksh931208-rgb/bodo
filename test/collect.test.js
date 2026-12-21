// 올릴 때마다 도는 빠른 시험. 가짜 누리집 응답으로 수집 전 과정을 확인합니다.
'use strict';
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const T = require('../src/text.js'), { collect, readConfig, needed } = require('../src/collect.js'), { payload } = require('../src/build.js');
const NOW = new Date('2026-12-18T09:30:00+09:00');
const cfg = over => Object.assign({ keywords: [{ name: '유보통합', terms: ['유보통합'], minus: ['채용'] }], overrides: {},
  settings: { title: '시험', own: { name: '충남교육청', region: '충남', words: ['충남교육청'] }, firstDays: 90, keepDays: 365, readMax: 50, press: {} },
  sources: [
    { name: '중앙부처', region: '전국', kind: 'korea', url: 'https://www.korea.kr/briefing/pressReleaseList.do', use: true },
    { name: '경기교육청', region: '경기', kind: 'ntt', url: 'https://g.example/goe/na/ntt/selectNttList.do?bbsId=1&mi=2', use: true },
    { name: '서울교육청', region: '서울', kind: 'link:/news/view.do:bbsSn', url: 'https://s.example/news/list.do?step1=3', use: true },
    { name: '전남광주교육청', region: '전남광주', kind: 'rss', url: 'https://j.example/rss/S1N1.xml', use: true },
    { name: '충남교육청', region: '충남', kind: 'link:/news/view.do:bbs_seq', url: 'https://c.example/news/list.do?a=1', use: true },
    { name: '먼 곳', region: '강원', kind: 'ntt', url: 'https://far.example/x/selectNttList.do?mi=1', use: true }] }, over);
const art = (t, b) => '<html><meta property="og:title" content="' + t + '"><div class="bbsV_cont">' + b + '</div></html>';
const long = '경기교육청은 17일 남부청사에서 유보통합 담당자 80여 명이 참석한 가운데 성과 공유회를 개최했다. 공유회에서는 시범기관 12곳의 운영 사례를 발표했다. 도교육청은 내년 3월까지 시범기관을 20곳으로 늘릴 계획이다. 참석자들은 현장의 어려움을 나눴다.';
const item = (title, url, at, d) => ({ title, originallink: url, link: url, description: d, pubDate: new Date(at + '+09:00').toUTCString() });
const NEWS = [item('충남교육청, <b>유보통합</b> 지역협의체 성과 공유', 'https://www.ibabynews.com/a?idxno=1&utm_source=x', '2026-12-17T10:00:00', '충남교육청은 16일 <b>유보통합</b> 업무 담당자 70여 명이 참석한 가운데 성과 나눔자리를 개최했다.'),
  item('충남교육청 유보통합 지역협의체 성과 공유회 개최', 'https://www.newsis.com/view/2', '2026-12-17T11:00:00', '충남교육청은 유보통합 성과 나눔자리를 열었다.'),
  item('유보통합 기간제 채용 공고', 'https://www.yna.co.kr/3', '2026-12-17T12:00:00', '유보통합 채용'), item('상관없는 기사', 'https://www.yna.co.kr/4', '2026-12-16T12:00:00', '다른 내용'),
  item('오래된 유보통합 기사', 'https://www.yna.co.kr/5', '2026-08-01T12:00:00', '유보통합')];
function site(log, o = {}) {
  return async (url, opt) => {
    log.push(url); const u = new URL(url), r = (b, code = 200, type = 'text/html; charset=utf-8') => new Response(b, { status: code, headers: { 'content-type': type } });
    if (u.host === 'far.example') throw new TypeError('fetch failed');
    if (u.pathname === '/robots.txt') return r(u.host === 'c.example' ? 'User-agent: Yeti\nAllow: /\n\nUser-agent: *\nDisallow: /' : u.host === 'www.newsis.com' ? 'User-agent: *\nDisallow: /view/' : 'User-agent: *\nDisallow: /search');
    if (u.host === 'openapi.naver.com') return opt.headers['X-Naver-Client-Id'] === 'ID' ? r(JSON.stringify({ items: u.searchParams.get('start') === '1' ? (o.news || NEWS) : [] }), 200, 'application/json') : r('{}', 401);
    if (u.host === 'www.korea.kr') return r('<ul><li><a href="/briefing/pressReleaseView.do?newsId=156785298&amp;pageIndex=1"><strong><span class="k">유보통합</span>포털 신청 더 편리해진다</strong><span>유보통합포털을 고쳤다.</span><span><span>2026-12-15</span><span>교육부</span></span></a></li><li><a href="/briefing/pressReleaseView.do?newsId=9"><strong>흙 속 보물</strong><span>어린이 체험</span><span><span>2026-12-01</span><span>농촌진흥청</span></span></a></li></ul>');
    if (u.host === 'g.example') return /List/.test(url) ? r('<table>' + (u.searchParams.get('currPage') ? '' : '<tr><td><a href="#n" class="nttInfoBtn" data-id="77">경기교육청, 성과 공유회 개최 <span class="new">N</span></a></td><td>2026.12.17</td></tr><tr><td><a class="nttInfoBtn" data-id="78" href="#">[교육과정과] 겨울방학 안내 자료</a></td><td>2026.12.16</td></tr>') + '</table>') : r(u.searchParams.get('nttSn') === '77' ? art('경기교육청, 성과 공유회 개최', long) : art('겨울방학', '겨울방학을 안내했다.'.repeat(20)));
    if (u.host === 's.example') return /list/.test(url) ? r(new Uint8Array([...Buffer.from('<meta charset="utf-8"><ul><li><a href="/news/view.do?bbsSn=5&amp;step1=3"><strong class="tit">서울교육청 유보통합 자료 배포</strong></a> 2026-12-14</li></ul>')])) : r('없음', 404);
    if (u.host === 'j.example') return /rss/.test(url) ? r('<rss><item><title><![CDATA[전남광주교육청, 유보통합 설명회]]></title><link>https://j.example/a?idxno=1</link><description>설명회를 열었다.</description><pubDate>2026-12-13 10:00:00</pubDate></item></rss>') : r(art('x', '짧음'));
    if (u.host === 'www.ibabynews.com') return r('<div id="article-view-content-div"><p>충남교육청은 16일 충남교육청국제교육원에서 유보통합 업무 담당자 70여 명이 참석한 가운데 성과 나눔자리를 개최했다.</p><p>교육청과 지자체 간 협업 사례를 공유하고 2027년 추진 방향을 안내했다.</p><p>참석자들은 갈등관리 방안을 함께 모색했으며 지역자원 지도도 나눠 받았다.</p><p>저작권자 무단전재 금지</p></div>');
    return r('', 404);
  };
}
const empty = () => ({ articles: [], state: { naver: {}, korea: {}, boardTerms: [], seen: {}, sources: {}, press: {}, log: [], last: '' } });
const env = { NAVER_ID: 'ID', NAVER_SECRET: 'S' }, wait = async () => {};

test('수집: 넣기, 거르기, 묶기, 요약, 상태', async () => {
  const data = empty(), log = [], r = await collect({ config: cfg(), data, env, now: NOW, wait, fetch: site(log) });
  const t = data.articles.map(a => a.title);
  assert.deepEqual(r.added, { news: 2, official: 4, ai: 0 });
  assert.ok(!t.some(x => /채용|상관없는|오래된|흙 속|겨울방학/.test(x)), t.join(' / '));
  const a = data.articles.find(x => x.press === '베이비뉴스'), b = data.articles.find(x => x.press === '뉴시스');
  assert.equal(a.group, b.group); assert.equal(a.url, 'https://www.ibabynews.com/a?idxno=1'); assert.equal(a.region, '충남'); assert.match(a.a, /개최함$/); assert.match(a.b, /안내함$/);
  const g = data.articles.find(x => x.press === '경기교육청'); assert.equal(g.rel['유보통합'], 2); assert.equal(g.title, '경기교육청, 성과 공유회 개최'); assert.match(g.a, /개최함$/);
  const s = data.state.sources; assert.ok(s['네이버 뉴스'].ok && s['중앙부처'].ok && s['서울교육청'].ok); assert.match(s['충남교육청'].why, /robots/); assert.match(s['먼 곳'].why, /접속하지 못/);
  assert.ok(!log.some(u => /c\.example\/news/.test(u)), '막힌 게시판을 읽으면 안 됨'); assert.ok(!log.some(u => /newsis\.com\/view/.test(u)), '막힌 기사를 읽으면 안 됨');
  assert.ok(!JSON.stringify(data).includes('저작권자') && !('desc' in data.articles[0]), '원문과 설명문은 저장하지 않음');
  const before = JSON.stringify(data.articles.map(x => x.id));
  const again = await collect({ config: cfg(), data, env, now: new Date(+NOW + 36e5), wait, fetch: site([]) });
  assert.deepEqual([again.added.news, again.added.official], [0, 0]); assert.equal(JSON.stringify(data.articles.map(x => x.id)), before);
});

test('키가 없거나 틀리면 알리고 나머지는 모은다', async () => {
  for (const e of [{}, { NAVER_ID: 'X', NAVER_SECRET: 'Y' }]) { const data = empty(), r = await collect({ config: cfg(), data, env: e, now: NOW, wait, fetch: site([]) }); assert.equal(r.added.news, 0); assert.equal(r.added.official, 4); assert.equal(r.notes.length, 1); assert.equal(data.state.sources['네이버 뉴스'].ok, false); assert.equal(needed('push', cfg(), data), true); }
});

test('화면 자료: 숨김과 중요도 고침, 키워드 순서', async () => {
  const data = empty(); await collect({ config: cfg(), data, env, now: NOW, wait, fetch: site([]) });
  const [x, y] = data.articles, p = payload(cfg({ overrides: { [x.id]: '숨김', [y.id]: '상' } }), data, NOW, 'b1');
  assert.equal(p.rows.length, data.articles.length - 1); assert.equal(p.rows.find(r => r[0] === y.id)[12], '상'); assert.equal(p.updated, '2026-12-18 09:30'); assert.equal(p.sources[0].name, '네이버 뉴스');
  assert.equal(needed('push', cfg(), data), false); assert.equal(needed('schedule', cfg(), data), true); assert.equal(needed('push', cfg({ keywords: [{ name: '늘봄', terms: ['늘봄'], minus: [] }] }), data), true);
});

test('설정 파일을 읽을 수 있다', () => {
  const c = readConfig(path.join(__dirname, '..', 'config')); assert.ok(c.keywords.length >= 1); assert.ok(c.sources.length >= 10); assert.ok(c.settings.title);
  c.sources.forEach(s => assert.match(s.url, /^https:\/\//));
});

test('명사형 끝맺음', () => {
  const t = { '개최했다': '개최함', '열렸다': '열림', '올랐다': '오름', '받았다': '받음', '만들었다': '만듦', '모았다': '모음', '확대할 계획이라고 밝혔다': '확대할 계획', '회의를 개최한다고 18일 밝혔다': '회의를 개최함' };
  for (const k in t) assert.equal(T.nounEnd_(k + '.'), t[k]);
});

test('실제 자료에서 나온 문제들', () => {
  for (const [a, b] of [['진행합니다', '진행함'], ['지원할 수 없습니다', '지원할 수 없음'], ['발표됐습니다', '발표됨'], ['유지가 어렵습니다', '유지가 어려움'], ['과제입니다', '과제임'], ['나섰습니다', '나섬'], ['만 3∼5세 유아다', '만 3∼5세 유아'], ['의미가 크다', '의미가 큼']]) assert.equal(T.nounEnd_(a + '.'), b);
  const html = '<div id="article-view-content-div"><ins class="ad"\n data-ad-slot="10207"></ins><div\n data-x="1"\n class="b">충남교육청이 11일 성과 나눔자리를 개최했다.</div><p>교육청과 지자체 협업 사례를 공유하고 내년 추진 방향을 안내했다.</p><p>참석자들은 소통 방안을 논의했으며 지역자원 안내지도를 함께 살펴보고 의견을 나눴다. 자료는 누리집에 올린다.</p></div>';
  const t = T.article_(html).text; assert.ok(!/data-|>/.test(t) && t.startsWith('충남교육청이'), t);
  assert.equal(T.summarize_('제목', '내년 1월 1일자 인사…역대 최대\n경남교육청이 승진 196명을 포함한 정기인사를 발표했다.\n신규임용은 163명이다.', [])[0], '경남교육청이 승진 196명을 포함한 정기인사를 발표함');
  assert.equal(T.summarize_('제목', '김 교육감이 16일 호텔에서 열린 행사에서 인사말을 하고 있다.\n/강원교육청 강원교육청은 16일 유보통합포털(https://enter.childinfo.go.kr)에서 우수사례 나눔회를 안내했다.', [])[0], '강원교육청은 16일 유보통합포털에서 우수사례 나눔회를 안내함');
  const b = T.parseBoard_('<table><tr><td><a class="nttInfoBtn" data-id="9">경남교육청, 2027년 1월 1일자 정기인사 단행</a></td><td>2026.12.17</td></tr></table>', { kind: 'ntt', url: 'https://x.example/a/selectNttList.do?mi=1' });
  assert.equal(b[0].date, '2026-12-17');
  const m = T.parseBoard_('<tr><td><a href="#c" onclick="javascript:goView(\'294\', \'108116\', \'0\', null, \'W\', \'1\', \'N\', \'\')">틈새돌봄 안내 강화</a></td><td>2026-10-19</td></tr>', { kind: 'board', url: 'https://www.moe.go.kr/boardCnts/listRenew.do?boardID=294&m=020402&s=moe' });
  assert.match(m[0].url, /viewRenew\.do\?boardID=294&boardSeq=108116/);
  assert.equal(T.place_('박홍근 "초과세수 검토"', '(세종=연합뉴스) 기획예산처 장관은 정부세종청사에서 예산 집행 계획을 밝혔다.'), '전국');
  assert.deepEqual(T.orgs_('충남 학생 한국회계 대회', '도민감사원 제도를 안내했다'), []);
});

test('쿠키를 주고 되돌려 보내는 누리집도 읽는다', async () => {
  const f = async (url, o) => { const ok = /sid=1/.test(o.headers.Cookie || ''); return /robots/.test(url) ? new Response('', { status: 404 }) : ok ? new Response('<tr><td><a class="nttInfoBtn" data-id="3">유보통합 추진 안내 자료</a></td><td>2026.12.17</td></tr>') : new Response('', { status: 302, headers: { location: url, 'set-cookie': 'sid=1; Path=/' } }); };
  const data = empty(); await collect({ config: cfg({ sources: [{ name: '대구교육청', region: '대구', kind: 'ntt', url: 'https://d.example/a/selectNttList.do?mi=1', use: true }] }), data, env: {}, now: NOW, wait, fetch: f });
  assert.ok(data.state.sources['대구교육청'].ok); assert.equal(data.articles.length, 1);
});

test('끊긴 연결은 다시 시도하고, 확인용 페이지를 거치는 누리집도 읽는다', async () => {
  let n = 0, sso = false;
  const f = async url => {
    if (/robots/.test(url)) return new Response('', { status: 404 });
    if (/sso/.test(url)) { sso = true; return new Response('확인'); }
    if (n++ < 2) throw new TypeError('reset');
    return new Response(sso ? '<tr><td><a class="nttInfoBtn" data-id="3">유보통합 추진 안내 자료 2026.12.17</a></td><td>2026.12.17</td></tr>' : '<script>location.href="/sso/index.jsp";</script>');
  };
  const data = empty(); await collect({ config: cfg({ sources: [{ name: '대구교육청', region: '대구', kind: 'ntt', url: 'https://d.example/a/selectNttList.do?mi=1', use: true }] }), data, env: {}, now: NOW, wait, fetch: f });
  assert.ok(data.state.sources['대구교육청'].ok, data.state.sources['대구교육청'].why); assert.equal(data.articles[0].title, '유보통합 추진 안내 자료');
});

test('화면에 올리기 전에 요약을 다듬는다', () => {
  const { lead } = require('../src/build.js');
  assert.equal(lead('[충청타임즈] 도교육청이 연수를 운영함'), '도교육청이 연수를 운영함');
  assert.equal(lead('민주신문=조경환 기자｜서울시가 시설을 엶'), '서울시가 시설을 엶');
  assert.equal(lead('유보통합 정책 추진 사항 공유 및 현장 의견 수렴 - 대구시교육청 은 200 여 명을 대상으로 ‘ 자문단 ’ 을 엶'), '대구시교육청은 200여 명을 대상으로 ‘자문단’을 엶');
  assert.equal(lead('사진/부산광역시교육청 부산광역시교육청은 연수를 엶'), '부산광역시교육청은 연수를 엶');
  assert.equal(lead('2026년 유보통합 추진 계획을 발표함'), '2026년 유보통합 추진 계획을 발표함');
});

test('같은 소식을 다룬 보도를 묶는다 (2026년 12월 정답 120건)', () => {
  const rows = require('./stories.json').rows, got = new Array(rows.length);
  T.stories_(rows, ['유보통합']).forEach((m, n) => m.forEach(i => { got[i] = n; }));
  let tp = 0, fp = 0, fn = 0; const wrong = [];
  const seen = rows.map((r, i) => i).filter(i => rows[i].rel >= 2 && rows[i].at >= '2026-12-07' && rows[i].gold !== '?');
  seen.forEach((i, x) => seen.slice(x + 1).forEach(j => {
    const same = rows[i].gold && rows[i].gold === rows[j].gold, put = got[i] === got[j];
    if (same && put) tp++; else if (put) { fp++; wrong.push(rows[i].title + ' + ' + rows[j].title); } else if (same) fn++;
  }));
  assert.deepEqual(wrong, [], '다른 소식을 묶었습니다');
  assert.ok(tp / (tp + fn) >= 0.9, '같은 소식을 ' + Math.round(tp / (tp + fn) * 100) + '%만 묶었습니다');
});

test('비슷한 말을 써도 다른 소식은 묶지 않는다', () => {
  const r = (at, region, title, a, b) => ({ at, region, title, a, b: b || '' });
  const rows = [
    r('2026-12-08', '경북', '경북교육청, 유보통합 추진 성과 공유회 개최…시범기관 만족도 94.6%', '경북교육청은 8일 구미 호텔금오산에서 유보통합 추진 성과 공유회를 개최함', '유치원·어린이집 관계자와 교육지원청 담당자가 참석함'),
    r('2026-12-08', '경북', '경북교육청, 유보통합 시범기관 만족도 94.6%…현장 성과 공유', '경북교육청은 8일 구미 호텔금오산에서 유보통합 성과 공유회를 열고 시범기관 만족도를 발표함', ''),
    r('2026-12-11', '경북', '경북교육청, 유치원·어린이집 교육 격차 줄인다…현장 맞춤형 수업컨설팅 성과 공유', '경북교육청은 11일 의성 인공지능교육관에서 유보통합 실행기반 컨설팅 성과 공유회를 개최함', '유치원·어린이집 관계자가 참석함'),
    r('2026-10-27', '전국', '유치원 입학 앞두고 ‘다문화 우선’ 역차별 논란', '전국 시·도 교육청은 28일 모집요강 발표를 시작으로 내달 2일부터 유보통합포털 ‘유치원입학’ 시스템을 통해 공·사립유치원 신입생 모집에 돌입함'),
    r('2026-10-27', '서울', '[교육 트렌드] 김호진 서울시의회 교육위원장, 안산초 노후 시설 점검', '서울시교육청은 2027학년도 서울 지역 공·사립유치원 신입생 모집을 11월 2일부터 유보통합포털의 ‘유치원입학’ 시스템을 통해 실시함'),
  ];
  const g = T.stories_(rows, ['유보통합']).map(m => m.sort().join(','));
  assert.ok(g.includes('0,1'), '같은 날 같은 행사는 묶어야 합니다: ' + g.join(' | '));
  assert.ok(g.includes('2'), '다른 날 열린 행사는 따로 둬야 합니다: ' + g.join(' | '));
  assert.ok(g.includes('3') && g.includes('4'), '전국 기사와 지역 기사를 잘못 묶었습니다: ' + g.join(' | '));
});
