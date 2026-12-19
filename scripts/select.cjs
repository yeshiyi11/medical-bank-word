'use strict';
const fs = require('node:fs');
const readline = require('node:readline');
const C = require('./catalog.js');

// The selected path is the only stdout record, so it can be redirected into a JSON file.
async function main() {
  const [file] = process.argv.slice(2);
  const raw = !file
    ? C.builtIn
    : fs
        .readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .filter((s) => s.trim());
  if (raw.some((p) => !C.parse(p).length)) throw Error('目录格式无效，每行一条，请用 > 分层。');
  const choices = C.unique(raw);
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stderr,
    terminal: !!process.stdin.isTTY,
  });
  const input = rl[Symbol.asyncIterator]();
  let path = [];
  const log = (msg) => process.stderr.write(msg + '\n');
  try {
    for (;;) {
      const labels = C.children(choices, path);
      log('\n当前路径　' + (C.label(path) || '根目录'));
      labels.forEach((s, i) => log(i + 1 + '. ' + s));
      log(
        '输入编号选择第 ' +
          (path.length + 1) +
          ' 级，或输入 +名称 补充下一级。b 返回，r 重选，q 取消。' +
          (path.length ? ' 输入 ok 确认当前路径。' : ''),
      );
      const answer = await input.next();
      if (answer.done) throw Error('未确认最终题库，未写入路径。');
      const s = answer.value.trim();
      if (s === 'q') return;
      if (s === 'b') {
        path.pop();
        continue;
      }
      if (s === 'r') {
        path = [];
        continue;
      }
      if (s === 'ok' && path.length) {
        console.log(JSON.stringify({ bank: C.label(path), bankPath: path }, null, 2));
        return;
      }
      const name = s.startsWith('+')
        ? C.level(s.slice(1))
        : /^[1-9]\d*$/.test(s)
          ? labels[Number(s) - 1]
          : '';
      if (!name || path.length >= 32) {
        log('请检查级别、名称或编号。');
        continue;
      }
      path = path.concat(name);
      if (!labels.includes(name)) choices.push(path.slice());
    }
  } finally {
    rl.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
