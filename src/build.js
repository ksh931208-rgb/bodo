// data/와 site/를 합쳐 dist/에 올릴 사이트를 만듭니다.
'use strict';
const fs = require('fs'), path = require('path');
const { readConfig, readData, group } = require('./collect.js');
const T = require('./text.js');

/** 화면에 올리기 전에 요약을 다듬습니다. 앞에 붙은 [언론사 기자] 표시와 부제를 떼고, 한글 문서에서 벌어진 띄어쓰기를 붙입니다. */
const lead = t => t.replace(/^\(?사진\s?[\/=:]\s?\S+\s+/, '').replace(/^(\[[^\]]{2,24}\]|\S{2,12}=[가-힣]{2,4}\s?기자\s?[|｜>]?)\s*/, '')
  .replace(/([가-힣](?:청|부|원|회|관)) (은|는|이|가|을|를|과|와|의|에서)(?=\s)/g, '$1$2')
  .replace(/(\d) (년|월|일|명|시|개월|여|학년도|년생|년간)(?=[\s,~.에의은는이가을를부까여])/g, '$1$2')
  .replace(/([‘“]) (?=\S)/g, '$1').replace(/ ([’”])/g, '$1').replace(/([’”]) (은|는|이|가|을|를|과|와|의|에서|로|으로)(?=\s)/g, '$1$2').replace(/ · /g, '·')
  .replace(/^.{8,80}?(?:마련|개최|추진|운영|수렴|강화|확대|진행) (?:- )?(?=[가-힣]{2,12}(?:교육청|교육지원청)(?:은|이) )/, '');

/** 국회·감사원 같은 곳은 기사 옆의 다른 기사 제목에서 딸려 오기도 해, 제목이나 요약에 실제로 나올 때만 씁니다. */
const SIDE = ['국회', '감사원', '청와대', '행정안전부', '기획예산처', '성평등가족부'];
const orgs = a => a.orgs.filter(n => !SIDE.includes(n) || (a.title + a.a + a.b).includes(n));

function payload(cfg, data, now, build) {
  const floor = T.ymd_(new Date(now.getTime() - 190 * 864e5)), set = cfg.settings, st = data.state;
  const skip = set.skipTitles || [], flat = x => x.replace(/\s/g, '');
  group(data.articles, [].concat(...cfg.keywords.map(k => k.terms)));         // 묶는 방법을 고치면 지난 보도에도 바로 반영되게 화면을 만들 때마다 다시 묶습니다
  const rows = data.articles.filter(a => a.at >= floor && cfg.overrides[a.id] !== '숨김' && !skip.some(w => flat(a.title).includes(flat(w)))).map(a => {
    const rel = {}; cfg.keywords.forEach((k, i) => { if (a.rel[k.name]) rel[i] = a.rel[k.name]; });
    return [a.id, a.at, a.type, a.title, (set.press || {})[a.press] || a.press, lead(a.a), lead(a.b), a.region, orgs(a).join(', '), a.url, rel, a.group, cfg.overrides[a.id] || ''];
  }).filter(r => Object.keys(r[10]).length);
  const names = ['네이버 뉴스'].concat(cfg.sources.filter(s => s.use).map(s => s.name));
  return { build, title: set.title, own: set.own, updated: st.last, empty: !st.last, keywords: cfg.keywords.map(k => ({ name: k.name, terms: k.terms })),
    sources: names.map(n => { const s = st.sources[n]; return { name: n, ok: !!(s && s.ok), why: s && !s.ok ? s.why : '', wait: !s }; }), rows };
}
module.exports = { payload, lead };

if (require.main === module) {
  const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), build = (process.env.GITHUB_SHA || 'local').slice(0, 12);
  const cfg = readConfig(path.join(root, 'config')), out = payload(cfg, readData(path.join(root, 'data')), new Date(), build);
  fs.rmSync(dist, { recursive: true, force: true }); fs.cpSync(path.join(root, 'site'), dist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'data.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(dist, 'index.html'), fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace('__BUILD__', build).replace('<title>보도 모아보기</title>', () => '<title>' + String(cfg.settings.title).replace(/[<&]/g, '') + '</title>'));
  console.log('화면에 올린 보도 ' + out.rows.length + '건');
}
