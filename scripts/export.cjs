'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const Catalog = require('./catalog.js');
const B = require('./bank.js'),
  W = require('./word.js');
(async () => {
  const [input, out] = process.argv.slice(2);
  if (!input || !out) throw Error('用法 node scripts/export.cjs 校对稿.json 输出目录');
  const { subject, pages } = JSON.parse(fs.readFileSync(input, 'utf8'));
  if (typeof subject !== 'string' || !subject.trim() || !Array.isArray(pages))
    throw Error('缺少 subject 或 pages');
  const r = B.review(
    pages.map((pg, i) => {
      if (!pg || typeof pg.text !== 'string') throw Error('第 ' + (i + 1) + ' 批缺少题目文字');
      if (pg.bank !== undefined && typeof pg.bank !== 'string') throw Error('请核对题库名称');
      if (pg.kind !== undefined && !['自动', '目录', '单选', '填空'].includes(pg.kind))
        throw Error('题型无效');
      return Catalog.checkedPage({ start: 0, kind: '自动', bank: '', ...pg });
    }),
  );
  console.log(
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
  const files = [];
  for (const type of ['单选', '填空'])
    if (r.rows.some((x) => x.type === type)) files.push(await W.build(subject, type, r.rows));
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
