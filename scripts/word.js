'use strict';
const Word = (() => {
  const Zip = typeof module === 'undefined' ? JSZip : require('./jszip.min.js');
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
  function question(it) {
    const choice = it.type === '单选';
    let h = run(String(it.no).padStart(3, '0') + '　', teal, true, 20);
    if (!choice) {
      const ss = it.q.split(/_+/);
      if (ss.length !== it.a.length + 1) throw Error('第 ' + it.no + ' 题空数不符');
      ss.forEach((s, i) => {
        h += run(s, ink, false, 24);
        if (i < it.a.length) h += run(it.a[i], red, true, 24);
      });
      return para(h, 80, 0, 70);
    }
    if (!it.o[it.a]) throw Error('选项中未找到答案');
    let out = para(h + run(it.q.replace(/[（(]\s*[）)]\s*$/, '')), 80, 0, 25);
    let group = '',
      w = 0;
    const flush = () => {
      if (group) out += para(group, 0, 560);
      group = '';
      w = 0;
    };
    for (const [k, v] of Object.entries(it.o)) {
      const width = Array.from(v).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.57 : 1), 2.6);
      if (w + width > 39) flush();
      group +=
        (group ? run('　', ink, false, 22) : '') +
        run(k + '.' + v, k === it.a ? red : '394A57', k === it.a, 22);
      w += width;
    }
    flush();
    return out;
  }
  async function build(subject, type, all) {
    const rows = all.filter((t) => t.type === type);
    if (!rows.length || rows.some((t) => t.errors?.length)) throw Error('请先校对题目');
    const z = new Zip();
    const add = (k, v) => z.file(k, xml + v);
    const name =
      (subject.trim() || '题库').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').slice(0, 70) +
      '-' +
      type +
      '-' +
      rows.length +
      '题.docx';
    let body =
      para(
        run(subject + ' · ' + (type === '单选' ? '单项选择题' : '填空题'), ink, true, 40),
        0,
        0,
        60,
      ) +
      para(
        run('共 ' + rows.length + ' 题　', teal, true, 21) +
          run(type === '单选' ? '红色粗体为参考选项' : '红色粗体为各空答案', red, true, 20),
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
    const rels = (type, target) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' +
      rel +
      type +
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
        run(subject + '   /   ' + type + '　　 ', teal, false, 18) +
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
    return { name, bytes: await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) };
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = Word;
