'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const Catalog = require('./catalog.js');
const B = require('./bank.js'),
  W = require('./word.js');
(async () => {
  const args = process.argv.slice(2);
  let onlyRaw = '';
  const positional = [];
  for (const a of args) {
    if (a.startsWith('--types=')) onlyRaw = a.slice('--types='.length);
    else positional.push(a);
  }
  const [input, out, third] = positional;
  if (!onlyRaw && third) onlyRaw = third;
  if (!input || !out) throw Error('用法 node scripts/export.cjs 校对稿.json 输出目录 [--types=题型1,题型2]');
  const { subject, pages, exportTypes } = JSON.parse(fs.readFileSync(input, 'utf8'));
  if (typeof subject !== 'string' || !subject.trim() || !Array.isArray(pages))
    throw Error('缺少 subject 或 pages');
  const r = B.review(
    pages.map((pg, i) => {
      if (!pg || typeof pg.text !== 'string') throw Error('第 ' + (i + 1) + ' 批缺少题目文字');
      if (pg.bank !== undefined && typeof pg.bank !== 'string') throw Error('请核对题库名称');
      const kind = pg.kind === undefined ? '自动' : B.normalizeType(pg.kind);
      if (!kind) throw Error('题型无效: ' + pg.kind);
      return Catalog.checkedPage({ start: 0, ...pg, kind, bank: pg.bank || '' });
    }),
  );
  console.log(
    '识别题型',
    r.types,
    '重叠记录',
    r.duplicates,
    '缺号',
    r.gaps,
    '各库题量',
    r.groups.map((g) => [g.bank, g.type, g.nums.length]),
  );
  if (!r.rows.length) throw Error('无可导出的题目');
  if (r.issues.length) {
    for (const issue of r.issues) console.error('第', issue.idx + 1, '批', issue.msg);
    throw Error('请校对后重新运行');
  }
  const filterTypes = onlyRaw
    ? onlyRaw.split(/[,，、]/).filter((s) => s.trim())
    : Array.isArray(exportTypes)
      ? exportTypes
      : null;
  const files = await W.buildAll(subject, r.rows, filterTypes);
  fs.mkdirSync(out, { recursive: true });
  for (const f of files)
    if (fs.existsSync(path.join(out, f.name))) throw Error('已有同名文件，请另选目录 ' + f.name);
  for (const f of files) {
    fs.writeFileSync(path.join(out, f.name), f.bytes, { flag: 'wx' });
    console.log(f.name);
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
