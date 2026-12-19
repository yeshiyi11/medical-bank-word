'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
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
  assert.ok(
    B.review([{ ...pages[1], text: '1. 面色异常如甲\ufffc乙。\n答案：丙' }]).issues.length,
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

test('多选、不定项、判断、配伍、名词解释、简答与病例分析均能动态识别与校验', () => {
  const multiBankPages = [
    {
      bank: '三基习题集 › 方剂学',
      kind: '自动',
      start: 0,
      text:
        '不定项选择题\u00a0\u00a0\u00a0共:2题\u00a0 1.\u00a0\u00a0麻黄汤的组成包含\nA.麻黄 B.桂枝 C.杏仁 D.防风\n参考答案：C、A、B\n' +
        '2.\u00a0\u00a0四君子汤中的君药是\nA.人参 B.白术 C.茯苓 D.甘草\n参考答案：A',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '多选题',
      start: 1,
      text: '1. 六味地黄丸的“三补”药物有\nA.熟地黄 B.山茱萸 C.山药 D.泽泻 E.茯苓\n答案：A,B,C',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '判断题',
      start: 1,
      text:
        '1. 麻黄汤主治外感风寒表实证。（）\n答案：√\n' +
        '2. 桂枝汤主治外感风寒表实无汗证。\nA.正确 B.错误\n答案：B',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '配伍题',
      start: 1,
      text:
        'A.麻黄汤 B.桂枝汤 C.银翘散 D.桑菊饮\n' +
        '1. 外感风寒表实证宜选\n答案：A\n' +
        '2. 外感风寒表虚证宜选\n答案：B',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '自动',
      start: 0,
      text: '名词解释题\u00a0\u00a0共:1题\n1. 方剂\n参考答案：在辨证审因决定治法后，选药配伍而成的医疗处方。',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '简答题',
      start: 1,
      text:
        '1. 简述四君子汤的组成与功用。\n答案：\n1. 组成：人参、白术、茯苓、炙甘草。\n2. 功用：益气健脾。\n' +
        '2. 简述四物汤的组成与功用。\n答案：①组成：熟地、当归、白芍、川芎；\n②功用：补血和血。',
    },
    {
      bank: '三基习题集 › 方剂学',
      kind: '病例分析题',
      start: 1,
      text:
        '1. 患者某，恶寒发热，头痛身疼，无汗而喘，舌苔薄白，脉浮紧。\n1) 本病证型是什么？\n2) 治法与代表方是什么？\n答案：1) 风寒表实证。\n2) 发汗解表，宣肺平喘；麻黄汤。',
    },
  ];
  const r = B.review(multiBankPages);
  assert.equal(r.issues.length, 0, JSON.stringify(r.issues));
  assert.deepEqual(r.types, ['多选', '不定项选择', '判断', '配伍', '名词解释', '简答', '病例分析']);
  assert.equal(r.rows.length, 11);

  const indet = r.rows.filter((x) => x.type === '不定项选择');
  assert.equal(indet.length, 2);
  assert.equal(indet[0].a, 'ABC');
  assert.equal(indet[1].a, 'A');

  const judges = r.rows.filter((x) => x.type === '判断');
  assert.deepEqual(
    judges.map((x) => x.a),
    ['正确', '错误'],
  );

  const shortAns = r.rows.filter((x) => x.type === '简答');
  assert.equal(shortAns.length, 2);
  assert.match(shortAns[0].a, /1\. 组成.*\n2\. 功用/);

  // Strict 多选 rejects single-letter answer, while 不定项选择 permits it
  assert.ok(
    B.review([
      {
        bank: '测试库',
        kind: '多选',
        start: 1,
        text: '1. 测试题\nA.甲 B.乙 C.丙\n答案：A',
      },
    ]).issues.length,
  );
});

test('导出脚本按题库实际题型动态生成分册，并支持 --types 过滤与自定义题型', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mbw-test-'));
  try {
    const draftPath = path.join(tmp, 'draft.json');
    const outAll = path.join(tmp, 'out-all');
    const outSub = path.join(tmp, 'out-sub');
    const draft = {
      subject: '方剂学',
      pages: [
        {
          bankPath: ['医疗临床三基', '习题集', '方剂学'],
          kind: '不定项选择题',
          start: 1,
          text: '1. 四君子汤包含\nA.人参 B.白术 C.茯苓 D.大黄\n答案：ABC',
        },
        {
          bankPath: ['医疗临床三基', '习题集', '方剂学'],
          kind: '判断题',
          start: 1,
          text: '1. 麻黄汤可发汗解表。（）\n答案：对',
        },
        {
          bankPath: ['医疗临床三基', '习题集', '方剂学'],
          kind: '简答题',
          start: 1,
          text: '1. 简述维生素A、钙剂补充原则。\n答案：按需适量补充。\n第二行要点。',
        },
        {
          bankPath: ['医疗临床三基', '习题集', '方剂学'],
          kind: '辨析题',
          start: 1,
          text: '1. 桂枝汤与麻黄汤均可治表实无汗。\n答案：该说法有误，桂枝汤主治表虚有汗，麻黄汤主治表实无汗。',
        },
      ],
    };
    fs.writeFileSync(draftPath, JSON.stringify(draft, null, 2), 'utf8');

    const resAll = spawnSync(process.execPath, ['scripts/export.cjs', draftPath, outAll], {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
    });
    assert.equal(resAll.status, 0, resAll.stderr);
    const exportedAll = fs.readdirSync(outAll).sort();
    assert.deepEqual(exportedAll, [
      '方剂学-不定项选择-1题.docx',
      '方剂学-判断-1题.docx',
      '方剂学-简答-1题.docx',
      '方剂学-辨析-1题.docx',
    ]);

    for (const file of exportedAll) {
      const bytes = fs.readFileSync(path.join(outAll, file));
      const xml = await (await Zip.loadAsync(bytes)).file('word/document.xml').async('string');
      assert.doesNotMatch(xml, /\u00a0|w:keepLines|w:keepNext|____/);
      assert.match(xml, /w:val="D00000"/);
    }

    const resSub = spawnSync(
      process.execPath,
      ['scripts/export.cjs', draftPath, outSub, '--types=判断题,简答题'],
      {
        cwd: path.join(__dirname, '..'),
        encoding: 'utf8',
      },
    );
    assert.equal(resSub.status, 0, resSub.stderr);
    assert.deepEqual(fs.readdirSync(outSub).sort(), [
      '方剂学-判断-1题.docx',
      '方剂学-简答-1题.docx',
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
