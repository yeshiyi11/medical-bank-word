'use strict';
const Word = (() => {
  const Zip = typeof module === 'undefined' ? JSZip : require('./jszip.min.js');
  const BankRef = typeof module === 'undefined' ? (typeof Bank !== 'undefined' ? Bank : null) : require('./bank.js');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const esc = (s) =>
    String(s)
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\u00a0/g, ' ');
  const ink = '192F41',
    teal = '06685C',
    red = 'D00000';

  function resolveFamily(it) {
    if (it.family) return it.family;
    if (BankRef && BankRef.familyOf) {
      return BankRef.familyOf(
        it.type,
        Object.keys(it.o || {}).length,
        it.q,
        Array.isArray(it.a) ? it.a.join('|') : it.a,
      );
    }
    if (Array.isArray(it.a)) return 'fill';
    if (it.o && Object.keys(it.o).length) return String(it.a).length > 1 ? 'multi' : 'single';
    if (it.a === '正确' || it.a === '错误') return 'judge';
    return 'qa';
  }

  function resolveTitle(type) {
    if (BankRef && BankRef.titleOf) return BankRef.titleOf(type);
    return type.endsWith('题') ? type : type + '题';
  }

  function legendOf(fam) {
    if (fam === 'single' || fam === 'multi') return '红色粗体为参考选项';
    if (fam === 'fill') return '红色粗体为各空答案';
    if (fam === 'judge') return '红色粗体为参考答案';
    return '红色文字为参考答案';
  }

  function run(t, c = ink, b = false, size = 23) {
    return (
      '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei"/>' +
      (b ? '<w:b/>' : '') +
      '<w:color w:val="' +
      c +
      '"/><w:sz w:val="' +
      size +
      '"/></w:rPr><w:t xml:space="preserve">' +
      esc(t) +
      '</w:t></w:r>'
    );
  }
  function para(t, before = 0, left = 0, after = 0) {
    return (
      '<w:p><w:pPr><w:spacing w:before="' +
      before +
      '" w:after="' +
      after +
      '" w:line="274" w:lineRule="auto"/><w:ind w:left="' +
      left +
      '"/></w:pPr>' +
      t +
      '</w:p>'
    );
  }
  function row(t) {
    return (
      '<w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9860" w:type="dxa"/></w:tcPr>' +
      t +
      '</w:tc></w:tr>'
    );
  }

  function renderOptions(o, selectedSet) {
    let out = '',
      group = '',
      w = 0;
    const flush = () => {
      if (group) out += para(group, 0, 560);
      group = '';
      w = 0;
    };
    for (const [k, v] of Object.entries(o)) {
      const width = Array.from(v).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.57 : 1), 2.6);
      if (w + width > 39) flush();
      const hit = selectedSet.has(k);
      group +=
        (group ? run('　', ink, false, 22) : '') +
        run(k + '.' + v, hit ? red : '394A57', hit, 22);
      w += width;
    }
    flush();
    return out;
  }

  function question(it) {
    const fam = resolveFamily(it);
    let h = run(String(it.no).padStart(3, '0') + '　', teal, true, 20);

    if (fam === 'fill') {
      const ss = it.q.split(/_+/);
      if (!Array.isArray(it.a) || ss.length !== it.a.length + 1)
        throw Error('第 ' + it.no + ' 题空数不符');
      ss.forEach((s, i) => {
        h += run(s, ink, false, 24);
        if (i < it.a.length) h += run(it.a[i], red, true, 24);
      });
      return para(h, 80, 0, 70);
    }

    if (fam === 'single') {
      if (!it.o || !it.o[it.a]) throw Error('选项中未找到答案');
      const stem = para(h + run(it.q.replace(/[（(]\s*[）)]\s*$/, '')), 80, 0, 25);
      return stem + renderOptions(it.o, new Set([it.a]));
    }

    if (fam === 'multi') {
      const letters = String(it.a || '').split('');
      if (!letters.length || !it.o || letters.some((ch) => !it.o[ch]))
        throw Error('选项中未找到答案');
      const cleanQ = it.q.replace(/[（(]\s*[）)]\s*$/, '');
      const stem = para(
        h + run(cleanQ) + run(' （' + letters.join('') + '）', red, true, 22),
        80,
        0,
        25,
      );
      return stem + renderOptions(it.o, new Set(letters));
    }

    if (fam === 'judge') {
      if (it.a !== '正确' && it.a !== '错误') throw Error('判断题答案无效');
      const cleanQ = it.q.replace(/\s*[（(]\s*[）)]\s*$/, '');
      return para(h + run(cleanQ) + run(' （' + it.a + '）', red, true, 23), 80, 0, 70);
    }

    // Subjective / Q&A family (名词解释, 简答, 问答, 论述, 病例分析, etc.)
    const ansText = String(it.a || '').replace(/_+/g, ' ');
    if (!ansText.trim()) throw Error('第 ' + it.no + ' 题缺少答案');
    const qLines = String(it.q || '')
      .replace(/_+/g, ' ')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const aLines = ansText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let out = para(h + run(qLines[0] || '', ink, true, 23), 80, 0, qLines.length > 1 ? 15 : 25);
    for (let i = 1; i < qLines.length; i++) {
      out += para(run(qLines[i], ink, false, 22), 0, 420, i === qLines.length - 1 ? 25 : 15);
    }
    aLines.forEach((line, i) => {
      const prefix = i === 0 ? run('答：', red, true, 22) : '';
      out += para(prefix + run(line, red, false, 22), 0, 420, i === aLines.length - 1 ? 70 : 15);
    });
    return out;
  }

  async function build(subject, type, all) {
    const normType = BankRef && BankRef.normalizeType ? BankRef.normalizeType(type) || type : type;
    const rows = all.filter((t) => t.type === normType);
    if (!rows.length || rows.some((t) => t.errors?.length)) throw Error('请先校对题目');
    const fam = resolveFamily(rows[0]);
    const z = new Zip();
    const add = (k, v) => z.file(k, xml + v);
    const safe = (s) => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-');
    const name =
      safe(subject.trim() || '题库').slice(0, 70) +
      '-' +
      safe(normType).slice(0, 24) +
      '-' +
      rows.length +
      '题.docx';
    let body =
      para(run(subject + ' · ' + resolveTitle(normType), ink, true, 40), 0, 0, 60) +
      para(
        run('共 ' + rows.length + ' 题　', teal, true, 21) + run(legendOf(fam), red, true, 20),
        0,
        0,
        90,
      );
    const banks = new Map();
    for (const it of rows) {
      if (!banks.has(it.bank)) banks.set(it.bank, []);
      banks.get(it.bank).push(it);
    }
    for (const [bank, list] of banks) {
      list.sort((a, b) => a.no - b.no);
      body +=
        '<w:tbl><w:tblPr><w:tblW w:w="9860" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9860"/></w:tblGrid>';
      list.forEach((it, i) => {
        let h =
          i === 0
            ? para(
                run(bank, teal, true, 28) + run('　' + list.length + ' 题', teal, false, 21),
                100,
                0,
                40,
              )
            : '';
        if (list.length > 50 && i % 50 === 0)
          h += para(
            run(
              '第 ' + it.no + ' 至 ' + list[Math.min(i + 49, list.length - 1)].no + ' 题',
              teal,
              true,
              20,
            ),
            80,
          );
        body += row(h + question(it));
      });
      body += '</w:tbl>' + para(run('', ink, false, 4));
    }
    const rels = (rType, target) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
      rel +
      rType +
      '" Target="' +
      target +
      '"/></Relationships>';
    add(
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
    );
    add('_rels/.rels', rels('officeDocument', 'word/document.xml'));
    add('word/_rels/document.xml.rels', rels('footer', 'footer1.xml'));
    add(
      'word/footer1.xml',
      '<w:ftr xmlns:w="' +
        ns +
        '"><w:p><w:pPr><w:jc w:val="right"/></w:pPr>' +
        run(subject + '   /   ' + normType + '　　 ', teal, false, 18) +
        '<w:fldSimple w:instr="PAGE"/></w:p></w:ftr>',
    );
    add(
      'word/document.xml',
      '<w:document xmlns:w="' +
        ns +
        '" xmlns:r="' +
        rel.slice(0, -1) +
        '"><w:body>' +
        body +
        '<w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="960" w:right="1020" w:bottom="1030" w:left="1020" w:header="450" w:footer="460" w:gutter="0"/></w:sectPr></w:body></w:document>',
    );
    return { name, type: normType, count: rows.length, bytes: await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) };
  }

  async function buildAll(subject, all, requestedTypes) {
    const present = BankRef
      ? BankRef.orderTypes(all.map((x) => x.type))
      : [...new Set(all.map((x) => x.type))];
    let targets = present;
    if (requestedTypes && requestedTypes.length) {
      const wanted = new Set(
        requestedTypes.map((t) => {
          const n = BankRef ? BankRef.normalizeType(t) : t.trim();
          if (!n || n === '自动' || n === '目录') throw Error('指定导出题型无效: ' + t);
          return n;
        }),
      );
      targets = present.filter((t) => wanted.has(t));
      if (!targets.length) throw Error('校对稿中不含所指定的导出题型');
    }
    const docs = [];
    for (const type of targets) docs.push(await build(subject, type, all));
    return docs;
  }

  return { build, buildAll };
})();
if (typeof module !== 'undefined') module.exports = Word;
