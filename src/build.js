// data/와 site/를 합쳐 dist/에 올릴 사이트를 만듭니다.
'use strict';
const fs = require('fs'), path = require('path');
const { readConfig, readData } = require('./collect.js');
const T = require('./text.js');

function payload(cfg, data, now, build) {
  const floor = T.ymd_(new Date(now.getTime() - 190 * 864e5)), set = cfg.settings, st = data.state;
  const skip = set.skipTitles || [], flat = x => x.replace(/\s/g, '');
  const rows = data.articles.filter(a => a.at >= floor && cfg.overrides[a.id] !== '숨김' && !skip.some(w => flat(a.title).includes(flat(w)))).map(a => {
    const rel = {}; cfg.keywords.forEach((k, i) => { if (a.rel[k.name]) rel[i] = a.rel[k.name]; });
    return [a.id, a.at, a.type, a.title, (set.press || {})[a.press] || a.press, a.a, a.b, a.region, a.orgs.join(', '), a.url, rel, a.group, cfg.overrides[a.id] || ''];
  }).filter(r => Object.keys(r[10]).length);
  const names = ['네이버 뉴스'].concat(cfg.sources.filter(s => s.use).map(s => s.name));
  return { build, title: set.title, own: set.own, updated: st.last, empty: !st.last, keywords: cfg.keywords.map(k => ({ name: k.name, terms: k.terms })),
    sources: names.map(n => { const s = st.sources[n]; return { name: n, ok: !!(s && s.ok), why: s && !s.ok ? s.why : '', wait: !s }; }), rows };
}
module.exports = { payload };

if (require.main === module) {
  const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), build = (process.env.GITHUB_SHA || 'local').slice(0, 12);
  const cfg = readConfig(path.join(root, 'config')), out = payload(cfg, readData(path.join(root, 'data')), new Date(), build);
  fs.rmSync(dist, { recursive: true, force: true }); fs.cpSync(path.join(root, 'site'), dist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'data.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(dist, 'index.html'), fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace('__BUILD__', build).replace('<title>보도 모아보기</title>', () => '<title>' + String(cfg.settings.title).replace(/[<&]/g, '') + '</title>'));
  console.log('화면에 올린 보도 ' + out.rows.length + '건');
}
