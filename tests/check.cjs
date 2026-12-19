'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { spawnSync } = require('node:child_process');
const C = require('../scripts/catalog.js'),
  B = require('../scripts/bank.js'),
  W = require('../scripts/word.js'),
  Zip = require('../scripts/jszip.min.js');
const pages = require('../examples/reviewed.json').pages.map(C.checkedPage);
const paths = C.unique(
  fs.readFileSync(path.join(__dirname, '../examples/catalog.txt'), 'utf8').trim().split('\n'),
);
test('逐层返回直接子级，切换父级后不串目录', () => {
  assert.deepEqual(C.children(paths, []), ['练习材料']);
  assert.deepEqual(C.children(paths, ['练习材料', '基础篇']), ['顺序练习', '符号练习']);
  assert.deepEqual(C.children(paths, ['练习材料', '复习篇']), ['顺序练习']);
  assert.deepEqual(C.parse('甲 > > 乙'), []);
  assert.throws(() => C.checkedPage({ bank: '其他', bankPath: ['课程', '题库'] }), /不一致/);
});
test('手动选库可回退，确认后才写出路径', () => {
  const run = (input) =>
    spawnSync(process.execPath, ['scripts/select.cjs', 'examples/catalog.txt'], {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
      input,
    });
  const r = run('1\n1\nb\n2\n1\nok\n');
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout).bankPath, paths[2]);
  assert.equal(run('1\nq\n').stdout, '');
  assert.deepEqual(JSON.parse(run('+甲\n+乙\nok\n').stdout).bankPath, ['甲', '乙']);
});
test('同名章节跨库保留，同库同号重叠只计一次', () => {
  const r = B.review([...pages, pages[1]]);
  assert.equal(r.duplicates, 1);
  assert.equal(r.rows.length, 3);
  assert.equal(r.issues.length, 0);
  assert.notEqual(r.rows[1].bank, r.rows[2].bank);
});
test('错位答案、未校对图、同号冲突与缺号均能检出', () => {
  const p = pages[1];
  assert.ok(B.review([{ ...p, text: '1. 甲____和____。\n答案：乙' }]).issues.length);
  assert.ok(B.review([{ ...p, ocr: true, verified: false }]).issues.length);
  assert.ok(B.review([p, { ...p, text: p.text.replace('乙|丙', '甲|乙') }]).issues.length);
  assert.ok(B.review([p, { ...p, start: 3 }]).gaps.length);
  assert.ok(
    B.review([{ ...pages[0], text: pages[0].text.replace('答案：B', '答案：F') }]).issues.length,
  );
});
test('Word 保留完整路径，正确答案标红，填空答案嵌入句子', async () => {
  const r = B.review(pages);
  for (const type of ['单选', '填空']) {
    const doc = await W.build('示例', type, r.rows);
    const xml = await (await Zip.loadAsync(doc.bytes)).file('word/document.xml').async('string');
    assert.equal(doc.name, type === '单选' ? '示例-单选-1题.docx' : '示例-填空-2题.docx');
    assert.ok(xml.includes(pages[0].bank));
    assert.doesNotMatch(xml, /\u00a0|w:keepLines|w:keepNext|____/);
    const body = xml.slice(xml.indexOf('<w:tbl>'));
    assert.equal(body.match(/w:val="D00000"/g).length, type === '单选' ? 1 : 4);
    if (type === '填空') {
      assert.ok(xml.includes(pages[2].bank));
      assert.ok(xml.replace(/<[^>]*>/g, '').includes('甲之后是乙，乙之后是丙。'));
    } else assert.match(body, /D00000.*?B\.一/);
  }
});
