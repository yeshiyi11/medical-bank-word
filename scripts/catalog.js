'use strict';
// A path is an array. Never index only by the last label: subjects recur in different books.
const Catalog = (() => {
  const divider = ' › ';
  const clinic = ['医疗临床三基', '中医临床三基题库'];
  const physician = ['执业医师题库', '执业医师'];
  const course = [...physician, '中医执业医师-精品题库（新）'];
  const builtIn = [
    [...clinic, '中医临床“三基”习题集（江苏省中医药局）', '方剂学'],
    [...clinic, '中医临床“三基”训练医师分册', '方剂学'],
    ...['方剂学', '中医基础理论', '中医诊断学', '中药学'].map((name) => [...course, name]),
  ];
  function level(s) {
    if (typeof s !== 'string') return '';
    const t = s.trim().replace(/[ \t]+/g, ' ');
    return !t || t.length > 160 || /[\x00-\x1f›→＞>]/.test(t) ? '' : t;
  }
  function parse(path) {
    const a = typeof path === 'string' ? path.split(/\s*(?:›|→|＞|>)\s*/) : path;
    if (!Array.isArray(a) || !a.length || a.length > 32) return [];
    const names = a.map(level);
    return names.every(Boolean) ? names : [];
  }
  const label = (p) => parse(p).join(divider);
  function unique(paths) {
    const m = new Map();
    for (const raw of paths) {
      const p = parse(raw);
      if (p.length) m.set(label(p), p);
    }
    return [...m.values()];
  }
  function children(paths, prefix) {
    return [
      ...new Set(
        paths
          .filter((p) => p.length > prefix.length && prefix.every((v, i) => p[i] === v))
          .map((p) => p[prefix.length]),
      ),
    ];
  }
  function checkedPage(pg) {
    if (!pg.bankPath) return pg;
    const bank = label(pg.bankPath);
    if (!bank) throw Error('题库路径不完整，请逐层重选');
    if (pg.bank && pg.bank.trim() !== bank) throw Error('题库名称和已选路径不一致，请重新确认题库');
    return { ...pg, bank };
  }
  return { builtIn, parse, label, level, unique, children, checkedPage, divider };
})();
if (typeof module !== 'undefined') module.exports = Catalog;
