'use strict';
const Bank = (() => {
  const banks = [
    '中医临床“三基”习题集（江苏省中医药局）',
    '中医临床“三基”训练医师分册',
    '中医执业医师-精品题库（新）',
  ];
  const single = '单选',
    fill = '填空';
  const clean = (s) =>
    s
      .replace(/\r/g, '')
      .replace(/[\u200b\ufffc]/g, '')
      .replace(/[\uFF01-\uFF5E]/g, (c) =>
        /[Ａ-Ｚａ-ｚ０-９＿]/.test(c) ? String.fromCharCode(c.charCodeAt(0) - 65248) : c,
      )
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
  const flat = (s) => s.trim().replace(/ *\n */g, '');
  function normalize(s) {
    return clean(s)
      .replace(/(?:参考答案|正确答案|标准答案|答案)\s*[:：]/g, '答案：')
      .replace(/(?:答案解析|试题解析|解析)\s*[:：]/g, '解析：')
      .replace(/(?:^|\n)\s*(?:\(?[○◯●◎◉◦□☐]\)?\s*)?(?=[A-H][.．、:：])/g, '\n')
      .replace(/(?:[_＿][ \t]*)+/g, '____')
      .replace(/[（(]\s*[）)]/g, '（）')
      .trim();
  }
  function parse(text, start = 0, mode = '自动') {
    let s = text
      .replace(/\r/g, '')
      .replace(/面色\ufffc白/g, '面色㿠白')
      .replace(/(口眼|口角)[\ue81f\ufffc]斜/g, '$1喎斜')
      .replace(/∶/g, ':')
      .replace(/\ufffc(?=[\s\u00a0]*(?:[A-H][.．、]|参考答案|答案|解析))/g, ' ')
      .replace(/([^\s])\ufffc(?=[\u3400-\u9fff])/g, '$1�');
    const head = s.match(/共\s*[:：]?\s*(\d+)\s*题/);
    const expected = head ? +head[1] : 0;
    if (head) s = s.slice(head.index + head[0].length);
    if (head && s.includes('\u00a0\u00a0')) {
      let pos = 0;
      for (let i = 1; i <= Math.min(500, expected); i++) {
        const needle = i + '.\u00a0\u00a0',
          at = s.indexOf(needle, pos);
        if (at < 0) break;
        s = s.slice(0, at) + '\n' + s.slice(at);
        pos = at + 1 + needle.length;
      }
    }
    s = normalize(s).replace(/(答案：\s*[A-H])(?=\d+[.．、])/g, '$1\n');
    const rx = /^[ \t]*(?:第\s*)?(\d{1,5})\s*(?:[.．、。:：)）]|题[、.：:]?)(?!\d)[ \t]*/gm;
    let markers = [...s.matchAll(rx)];
    if (!markers.length && /答案：|[AB][.．、]|____/.test(s))
      markers = [{ index: 0, 0: '', 1: '1' }];
    let items = markers.map((m, j) => {
      let body = s.slice(m.index + m[0].length, markers[j + 1]?.index ?? s.length).trim();
      let [lead = '', ans = '', ...extra] = body.split('答案：');
      ans = flat(ans.split('解析：')[0]);
      lead = lead.split('解析：')[0];
      const opts = [
        ...lead.matchAll(
          /(?:^|[ \n　○◯●◎◉◦□☐]|(?<=[\u3400-\u9fff]))([A-H])[ \t]*[.．、:：][ \t]*/g,
        ),
      ];
      let q = flat(lead.slice(0, opts[0]?.index ?? lead.length)),
        o = {};
      for (let i = 0; i < opts.length; i++) {
        let m = opts[i];
        o[m[1]] = flat(lead.slice(m.index + m[0].length, opts[i + 1]?.index ?? lead.length))
          .replace(/[○◯●◎◉◦□☐]$/, '')
          .trim();
      }
      const type =
        mode === '自动'
          ? opts.length || (!q.includes('____') && /^[A-H]$/i.test(ans))
            ? single
            : fill
          : mode;
      let errors = [];
      if (!q) errors.push('缺题干');
      if (/[\ue000-\uf8ff\ufffd]/.test(q + Object.values(o).join('') + ans))
        errors.push('有无法显示的字形，请对照原图补全');
      if (extra.length) errors.push('一道题出现多个答案标签，请检查题号或换行');
      if (!ans) errors.push('缺答案');
      if (type === single) {
        ans = ans.replace(/^[（(]?\s*([a-hA-H])\s*[)）.。．]?$/, '$1').toUpperCase();
        const keys = opts.map((v) => v[1]).join('');
        if (!/^AB(C(D(E(F(GH?)?)?)?)?)?$/.test(keys) || Object.values(o).some((v) => !v))
          errors.push('选项缺失或顺序异常');
        if (ans && (!/^[A-H]$/.test(ans) || !o[ans])) errors.push('答案与选项不符');
      } else {
        if (opts.length) errors.push('填空题中检测到选项');
        q = q.replace(/（）/g, '____');
        const n = (q.match(/_+/g) || []).length;
        ans = ans.split(/\s*[\x60|｜]\s*/).map((x) => x.trim());
        if (!n) errors.push('未找到填空位置，请用 ____ 标明');
        else if (n !== ans.length || ans.some((x) => !x))
          errors.push(n + ' 空与答案不匹配，请用 | 分隔各空');
      }
      return { no: +start > 0 ? Number(start) + j : Number(m[1]), type, q, o, a: ans, errors };
    });
    return { items, expected };
  }
  const headPlatform = (text) => /自主练习\s*单[项选择]*题/.test(text);
  function review(pages) {
    const rows = [],
      issues = [],
      groups = new Map(),
      seen = new Map(),
      similar = new Map();
    let duplicates = 0;
    pages.forEach((pg, idx) => {
      if (pg.skip || pg.kind === '目录') return;
      const bank = pg.bank.trim() || '未命名题库',
        { items, expected } = parse(pg.text, pg.start, pg.kind);
      const warn = (msg) => issues.push({ idx, msg });
      if (pg.ocr && !pg.verified) warn('对照原图校对后请勾选确认');
      if (Number(pg.start) < 0 || !Number.isInteger(Number(pg.start || 0)))
        warn('起始号须为正整数或留空');
      if (!items.length) warn('未识别到题目，请检查原文或设为目录');
      if (expected && expected !== items.length)
        warn('本批标示 ' + expected + ' 题，解析出 ' + items.length + ' 题');
      for (const it of items) {
        const group = JSON.stringify([bank, it.type]),
          key = group + '#' + it.no;
        if (!groups.has(group)) groups.set(group, { bank, type: it.type, nums: [], idx });
        let mark = JSON.stringify([it.q, it.o, it.a]),
          prev = seen.get(key);
        if (prev === mark && !it.errors.length) {
          duplicates++;
          continue;
        }
        if (prev) warn(bank + ' 第 ' + it.no + ' 题编号冲突，请修正起始号或答案');
        if (headPlatform(pg.text) && it.type === single && Object.keys(it.o).length !== 5)
          warn(
            '第 ' +
              it.no +
              ' 题不满或超过 5 个选项，请对照平台。如原文确实如此，请移除“自主练习”页眉',
          );
        if (!Number.isSafeInteger(it.no) || it.no < 1) warn('题号必须为正整数');
        if (it.errors.length) warn('第 ' + it.no + ' 题 · ' + it.errors.join('，'));
        const stem = group + JSON.stringify([it.q, it.o]);
        if (similar.has(stem) && similar.get(stem) !== JSON.stringify(it.a))
          warn('第 ' + it.no + ' 题与同库相同试题答案冲突');
        similar.set(stem, JSON.stringify(it.a));
        seen.set(key, mark);
        groups.get(group).nums.push(it.no);
        rows.push({ ...it, bank, idx });
      }
    });
    const gaps = [];
    for (const g of groups.values()) {
      const n = g.nums.sort((a, b) => a - b);
      for (let j = 1; j < n.length; j++)
        if (n[j] - n[j - 1] > 1)
          gaps.push(g.bank + ' · ' + g.type + ' 缺 ' + (n[j - 1] + 1) + '–' + (n[j] - 1) + ' 题');
    }
    return { rows, issues, duplicates, gaps, groups: [...groups.values()] };
  }
  function format(items) {
    return items
      .map(
        (it) =>
          it.no +
          '. ' +
          it.q +
          '\n' +
          Object.entries(it.o || {})
            .map(([k, v]) => k + '. ' + v + '\n')
            .join('') +
          '答案：' +
          (Array.isArray(it.a) ? it.a.join('|') : it.a),
      )
      .join('\n\n');
  }
  return { banks, parse, review, format, clean, single, fill };
})();
if (typeof module !== 'undefined') module.exports = Bank;
