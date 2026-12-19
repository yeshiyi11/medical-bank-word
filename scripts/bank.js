'use strict';
const Bank = (() => {
  const banks = [
    '中医临床“三基”习题集（江苏省中医药局）',
    '中医临床“三基”训练医师分册',
    '中医执业医师-精品题库（新）',
  ];
  const single = '单选',
    multi = '多选',
    indeterminate = '不定项选择',
    judge = '判断',
    fill = '填空',
    match = '配伍',
    term = '名词解释',
    shortQa = '简答',
    qa = '问答',
    essay = '论述',
    caseQa = '病例分析';

  const CANONICAL_ORDER = [
    single,
    multi,
    indeterminate,
    judge,
    fill,
    match,
    'A1型',
    'A2型',
    'A3型',
    'A4型',
    term,
    shortQa,
    qa,
    essay,
    caseQa,
  ];

  const TYPE_TITLES = {
    单选: '单项选择题',
    多选: '多项选择题',
    不定项选择: '不定项选择题',
    判断: '判断题',
    填空: '填空题',
    配伍: '配伍选择题',
    A1型: 'A1型题',
    A2型: 'A2型题',
    A3型: 'A3型题',
    A4型: 'A4型题',
    名词解释: '名词解释题',
    简答: '简答题',
    问答: '问答题',
    论述: '论述题',
    病例分析: '病例分析题',
  };

  function normalizeType(raw) {
    if (typeof raw !== 'string') return '';
    const t = raw.trim().replace(/\s+/g, '');
    if (!t || t.length > 24 || /[\\/:*?"<>|\x00-\x1f]/.test(t) || /^\d+$/.test(t)) return '';
    if (t === '自动' || t === '目录') return t;
    if (/^单(?:项)?选(?:择)?题?$/.test(t)) return single;
    if (/^(?:多(?:项)?选(?:择)?|X型)题?$/i.test(t)) return multi;
    if (/^不定项(?:选择)?题?$/.test(t)) return indeterminate;
    if (/^(?:判断|是非)题?$/.test(t)) return judge;
    if (/^填空题?$/.test(t)) return fill;
    if (/^(?:配伍(?:选择)?|B1?型)题?$/i.test(t)) return match;
    if (/^A[1-4]型题?$/i.test(t)) return t.toUpperCase().replace(/题$/, '');
    if (/^名词解释题?$/.test(t)) return term;
    if (/^简答题?$/.test(t)) return shortQa;
    if (/^问答题?$/.test(t)) return qa;
    if (/^论述题?$/.test(t)) return essay;
    if (/^(?:病例|案例)分析题?$/.test(t)) return caseQa;
    return t.length > 2 && t.endsWith('题') && !t.endsWith('型题') ? t.slice(0, -1) : t;
  }

  function titleOf(type) {
    const c = normalizeType(type) || String(type || '').trim();
    return TYPE_TITLES[c] || (c.endsWith('题') ? c : c + '题');
  }

  function orderTypes(list) {
    const uniq = [...new Set(list.map(normalizeType).filter((t) => t && t !== '自动' && t !== '目录'))];
    return uniq.sort((a, b) => {
      const ia = CANONICAL_ORDER.indexOf(a),
        ib = CANONICAL_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return 0;
    });
  }

  const JUDGE_TRUE = /^(?:正确|对|是|√|✓|✔|T|TRUE|Y|YES)$/i;
  const JUDGE_FALSE = /^(?:错误|错|否|×|✕|✖|✗|X|F|FALSE|N|NO)$/i;

  function parseJudgeToken(s) {
    const t = String(s || '')
      .trim()
      .replace(/^[（(【\[]\s*|\s*[)）】\]。.．]$/g, '')
      .trim();
    if (JUDGE_TRUE.test(t)) return '正确';
    if (JUDGE_FALSE.test(t)) return '错误';
    return '';
  }

  function isJudgeOptions(o) {
    const keys = Object.keys(o);
    if (keys.length !== 2 || keys[0] !== 'A' || keys[1] !== 'B') return false;
    return Boolean(parseJudgeToken(o.A) && parseJudgeToken(o.B) && parseJudgeToken(o.A) !== parseJudgeToken(o.B));
  }

  function familyOf(type, optsCount = 0, q = '', ans = '') {
    if ([single, match, 'A1型', 'A2型', 'A3型', 'A4型'].includes(type)) return 'single';
    if (type === multi || type === indeterminate) return 'multi';
    if (type === judge) return 'judge';
    if (type === fill) return 'fill';
    if ([term, shortQa, qa, essay, caseQa].includes(type)) return 'qa';
    if (optsCount >= 2) {
      const letters = extractChoiceLetters(ans);
      return letters.length > 1 ? 'multi' : 'single';
    }
    if (parseJudgeToken(ans) && !q.includes('____')) return 'judge';
    if (q.includes('____')) return 'fill';
    return 'qa';
  }

  function extractChoiceLetters(ans) {
    const t = String(ans || '')
      .trim()
      .replace(/^[（(【\[]\s*|\s*[)）】\]。.．]$/g, '')
      .trim();
    if (!t || !/^[A-Ha-h](?:[\s,，、/;；|｜]*[A-Ha-h])*$/.test(t)) return '';
    return t.replace(/[^A-Ha-h]/g, '').toUpperCase();
  }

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
  const flatLines = (s) =>
    s
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');

  function normalize(s) {
    return clean(s)
      .replace(/(?:参考答案|正确答案|标准答案|答案)\s*[:：]/g, '答案：')
      .replace(/(?:答案解析|试题解析|解析)\s*[:：]/g, '解析：')
      .replace(/(?:^|\n)\s*(?:\(?[○◯●◎◉◦□☐]\)?\s*)?(?=[A-H][.．、:：])/g, '\n')
      .replace(/(?:[_＿][ \t]*)+/g, '____')
      .replace(/[（(]\s*[）)]/g, '（）')
      .trim();
  }

  const HEADER_TYPE_RE =
    /((?:不定项(?:选择)?|多(?:项)?选(?:择)?|单(?:项)?选(?:择)?|判断|是非|填空|名词解释|简答|问答|论述|(?:病例|案例)分析|配伍(?:选择)?|[ABX][1-4]?型)题?)\s*$/i;

  const SECTION_LINE_RE =
    /^[ \t]*(?:[一二三四五六七八九十]+|[（(][一二三四五六七八九十]+[)）])?[、.．\s]*[【\[]?((?:不定项(?:选择)?|多(?:项)?选(?:择)?|单(?:项)?选(?:择)?|判断|是非|填空|名词解释|简答|问答|论述|(?:病例|案例)分析|配伍(?:选择)?|[ABX][1-4]?型)题)(?:[】\]]|\s*(?:（[^）\n]*）|\([^)\n]*\)))?[ \t]*$/gim;

  const OPT_RE = /(?:^|[ \n　○◯●◎◉◦□☐]|(?<=[\u3400-\u9fff]))([A-H])[ \t]*[.．、:：][ \t]*/g;

  function parseOptions(lead) {
    const opts = [...lead.matchAll(OPT_RE)];
    const o = {};
    for (let i = 0; i < opts.length; i++) {
      const m = opts[i];
      o[m[1]] = flat(lead.slice(m.index + m[0].length, opts[i + 1]?.index ?? lead.length))
        .replace(/[○◯●◎◉◦□☐]$/, '')
        .trim();
    }
    return { opts, o };
  }

  function filterQuestionMarkers(s, rawMarkers) {
    if (rawMarkers.length <= 1) return rawMarkers;
    const kept = [rawMarkers[0]];
    let inAnsList = false,
      ansSubNo = 0,
      inStemList = false,
      stemSubNo = 0;
    for (let k = 1; k < rawMarkers.length; k++) {
      const m = rawMarkers[k];
      const no = Number(m[1]);
      const prevStart = kept[kept.length - 1].index;
      const accChunk = s.slice(prevStart, m.index);
      const ownChunk = s.slice(m.index, rawMarkers[k + 1]?.index ?? s.length);
      const ownHasAns = ownChunk.includes('答案：');
      const isParenMarker = /[)）]\s*$/.test(m[0]);

      if (!accChunk.includes('答案：')) {
        if (!inStemList && no === 1 && isParenMarker) {
          inStemList = true;
          stemSubNo = 1;
          continue;
        }
        if (inStemList && no === stemSubNo + 1 && isParenMarker) {
          stemSubNo = no;
          continue;
        }
      }
      inStemList = false;

      if (accChunk.includes('答案：') && !ownHasAns) {
        const afterAns = accChunk.slice(accChunk.lastIndexOf('答案：') + 3);
        const inlineSub = afterAns.match(/^\s*1\s*([.．、:：)）])/);
        if (!inAnsList && !afterAns.trim() && no === 1) {
          inAnsList = true;
          ansSubNo = 1;
          continue;
        }
        if (
          !inAnsList &&
          inlineSub &&
          no === 2 &&
          (/[)）]/.test(inlineSub[1]) === isParenMarker)
        ) {
          inAnsList = true;
          ansSubNo = 2;
          continue;
        }
        if (inAnsList && no === ansSubNo + 1) {
          ansSubNo = no;
          continue;
        }
      }
      inAnsList = false;
      kept.push(m);
    }
    return kept;
  }

  function parse(text, start = 0, mode = '自动') {
    const normMode = normalizeType(mode) || '自动';
    let s = text
      .replace(/\r/g, '')
      .replace(/面色\ufffc白/g, '面色㿠白')
      .replace(/(口眼|口角)[\ue81f\ufffc]斜/g, '$1喎斜')
      .replace(/∶/g, ':')
      .replace(/\ufffc(?=[\s\u00a0]*(?:[A-H][.．、]|参考答案|答案|解析))/g, ' ')
      .replace(/([^\s])\ufffc(?=[\u3400-\u9fff])/g, '$1\ufffd');

    const head = s.match(/共\s*[:：]?\s*(\d+)\s*题/);
    const expected = head ? +head[1] : 0;
    let headerType = '';
    if (head) {
      const pre = clean(s.slice(0, head.index));
      const hm = pre.match(HEADER_TYPE_RE);
      if (hm) headerType = normalizeType(hm[1]);
      s = s.slice(head.index + head[0].length);
    }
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
    s = normalize(s).replace(
      /(答案：\s*(?:[A-H](?:[,，、 ]*[A-H])*|正确|错误|对|错|[√×✓✕]))(?=\d+[.．、])/g,
      '$1\n',
    );

    const sections = [];
    if (normMode === '自动') {
      s = s.replace(SECTION_LINE_RE, (full, rawLabel, offset) => {
        const st = normalizeType(rawLabel);
        if (st) sections.push({ index: offset, type: st });
        return ' '.repeat(full.length);
      });
    }

    const rx = /^[ \t]*(?:第\s*)?(\d{1,5})\s*(?:[.．、。:：)）]|题[、.：:]?)(?!\d)[ \t]*/gm;
    let markers = filterQuestionMarkers(s, [...s.matchAll(rx)]);
    if (!markers.length && /答案：|[AB][.．、]|____/.test(s))
      markers = [{ index: 0, 0: '', 1: '1' }];

    let sharedOpts = null;
    if (markers.length && markers[0].index > 0) {
      const preText = s.slice(0, markers[0].index).trim();
      const preParsed = parseOptions(preText);
      if (
        preParsed.opts.length >= 2 &&
        /^AB(C(D(E(F(GH?)?)?)?)?)?$/.test(preParsed.opts.map((v) => v[1]).join(''))
      ) {
        sharedOpts = preParsed;
      }
    }

    const sectionAt = (idx) => {
      let found = '';
      for (const sec of sections) {
        if (sec.index <= idx) found = sec.type;
      }
      return found;
    };

    const items = markers.map((m, j) => {
      const body = s.slice(m.index + m[0].length, markers[j + 1]?.index ?? s.length).trim();
      const [leadRaw = '', ansPart = '', ...extra] = body.split('答案：');
      const lead = leadRaw.split(/\n?\s*解析：/)[0];
      const ansRaw = ansPart.split(/\n?\s*解析：/)[0];

      const effectiveHint =
        normMode !== '自动' ? normMode : sectionAt(m.index) || headerType || '自动';

      let { opts, o } = parseOptions(lead);
      const ansFlat = flat(ansRaw);
      const choiceAns = extractChoiceLetters(ansFlat);

      if (effectiveHint === '自动') {
        const looksLikeOptions =
          (opts.length >= 2 && opts[0][1] === 'A') ||
          (opts.length === 1 && opts[0][1] === 'A' && Boolean(choiceAns));
        if (!looksLikeOptions) {
          opts = [];
          o = {};
        }
      } else if ([term, shortQa, qa, essay, caseQa].includes(effectiveHint)) {
        opts = [];
        o = {};
      }

      if (
        !opts.length &&
        sharedOpts &&
        (choiceAns || [single, multi, indeterminate, match].includes(effectiveHint))
      ) {
        opts = sharedOpts.opts;
        o = { ...sharedOpts.o };
      }

      let type = effectiveHint;
      if (type === '自动') {
        if (opts.length) {
          if (isJudgeOptions(o)) type = judge;
          else if (choiceAns.length > 1) type = multi;
          else type = single;
        } else if (parseJudgeToken(ansFlat) && !lead.includes('____') && !ansFlat.includes('|') && !ansFlat.includes('｜')) {
          type = judge;
        } else if (lead.includes('____') || (lead.includes('（）') && !choiceAns)) {
          type = fill;
        } else if (choiceAns.length === 1) {
          type = single;
        } else if (choiceAns.length > 1) {
          type = multi;
        } else {
          type = shortQa;
        }
      }

      const fam = familyOf(type, opts.length, lead, ansFlat);
      const stemSlice =
        fam === 'qa' || (fam === 'judge' && !isJudgeOptions(o)) || !opts.length
          ? lead
          : sharedOpts && opts === sharedOpts.opts
            ? lead
            : lead.slice(0, opts[0]?.index ?? lead.length);

      let q = fam === 'qa' ? flatLines(stemSlice) : flat(stemSlice);
      let ans = fam === 'qa' ? flatLines(ansRaw) : ansFlat;
      const errors = [];

      if (!q) errors.push('缺题干');
      if (/[\ue000-\uf8ff\ufffd]/.test(q + Object.values(o).join('') + ans))
        errors.push('有无法显示的字形，请对照原图补全');
      if (extra.length) errors.push('一道题出现多个答案标签，请检查题号或换行');
      if (!ans) errors.push('缺答案');

      if (fam === 'single') {
        ans = ans.replace(/^[（(]?\s*([a-hA-H])\s*[)）.。．]?$/, '$1').toUpperCase();
        const keys = opts.map((v) => v[1]).join('');
        if (!/^AB(C(D(E(F(GH?)?)?)?)?)?$/.test(keys) || Object.values(o).some((v) => !v))
          errors.push('选项缺失或顺序异常');
        if (ans && (!/^[A-H]$/.test(ans) || !o[ans])) errors.push('答案与选项不符');
      } else if (fam === 'multi') {
        const keys = opts.map((v) => v[1]).join('');
        if (!/^AB(C(D(E(F(GH?)?)?)?)?)?$/.test(keys) || Object.values(o).some((v) => !v))
          errors.push('选项缺失或顺序异常');
        const letters = extractChoiceLetters(ans);
        if (ans) {
          const uniq = [...new Set(letters.split(''))].sort();
          if (!letters || uniq.length !== letters.length || uniq.some((ch) => !o[ch])) {
            errors.push('答案与选项不符');
          } else {
            ans = uniq.join('');
            if (type === multi && uniq.length < 2)
              errors.push('多选题答案少于 2 项，若为单选或不定项请核对题型');
          }
        }
      } else if (fam === 'judge') {
        let jv = parseJudgeToken(ans);
        if (!jv && isJudgeOptions(o)) {
          const ch = ans.replace(/^[（(]?\s*([a-bA-B])\s*[)）.。．]?$/, '$1').toUpperCase();
          if (o[ch]) jv = parseJudgeToken(o[ch]);
        }
        o = {};
        if (ans && !jv) errors.push('判断题答案须为“正确/错误”（或 对/错、√/×）');
        if (jv) ans = jv;
      } else if (fam === 'fill') {
        if (opts.length) errors.push('填空题中检测到选项');
        q = q.replace(/（）/g, '____');
        const n = (q.match(/_+/g) || []).length;
        ans = ans.split(/\s*[\x60|｜]\s*/).map((x) => x.trim());
        if (!n) errors.push('未找到填空位置，请用 ____ 标明');
        else if (n !== ans.length || ans.some((x) => !x))
          errors.push(n + ' 空与答案不匹配，请用 | 分隔各空');
      } else {
        o = {};
      }

      return { no: +start > 0 ? Number(start) + j : Number(m[1]), type, family: fam, q, o, a: ans, errors };
    });
    return { items, expected };
  }

  const headPlatformSingle = (text) => /自主练习\s*单[项选择]*题/.test(text);

  function review(pages) {
    const rows = [],
      issues = [],
      groups = new Map(),
      seen = new Map(),
      similar = new Map();
    let duplicates = 0;
    pages.forEach((pg, idx) => {
      if (pg.skip || pg.kind === '目录') return;
      const bank = (pg.bank || '').trim() || '未命名题库';
      const kind = pg.kind === undefined ? '自动' : normalizeType(pg.kind);
      if (!kind) {
        issues.push({ idx, msg: '题型无效：' + pg.kind });
        return;
      }
      const { items, expected } = parse(pg.text, pg.start, kind);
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
        const mark = JSON.stringify([it.q, it.o, it.a]),
          prev = seen.get(key);
        if (prev === mark && !it.errors.length) {
          duplicates++;
          continue;
        }
        if (prev) warn(bank + ' · ' + it.type + ' 第 ' + it.no + ' 题编号冲突，请修正起始号或答案');
        if (headPlatformSingle(pg.text) && it.type === single && Object.keys(it.o).length !== 5)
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
    const types = orderTypes(rows.map((r) => r.type));
    return { rows, issues, duplicates, gaps, groups: [...groups.values()], types };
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

  return {
    banks,
    parse,
    review,
    format,
    clean,
    normalizeType,
    titleOf,
    orderTypes,
    familyOf,
    single,
    multi,
    indeterminate,
    judge,
    fill,
    match,
    term,
    shortQa,
    qa,
    essay,
    caseQa,
  };
})();
if (typeof module !== 'undefined') module.exports = Bank;
