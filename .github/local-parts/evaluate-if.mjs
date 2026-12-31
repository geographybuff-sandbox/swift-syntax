// node evaluate-if.mjs WORKFLOW EXPECTED_TICKED EXPECTED_NOT_TICKED
// Takes the "if:" of the job create_release out of the workflow file and evaluates it with GitHub's expression library.
import {readFileSync} from 'fs';
import {createRequire} from 'module';
import {pathToFileURL} from 'url';
const require = createRequire(process.cwd() + '/');
const {Lexer, Parser, Evaluator, data} = await import(pathToFileURL(process.cwd() + '/node_modules/@actions/expressions/dist/index.js'));
const {parse} = require('yaml');
const [, , file, ...expected] = process.argv;
const jobs = Object.values(parse(readFileSync(file, 'utf8')).jobs).filter(j => JSON.stringify(j.steps ?? []).includes('--prerelease'));
if (jobs.length !== 1) throw new Error('expected one job that creates the prerelease, found ' + jobs.length);
const text = jobs[0].if;
const expr = text.replace(/^\$\{\{\s*/, '').replace(/\s*\}\}$/, '');
const conv = v => {
  if (typeof v === 'string') return new data.StringData(v);
  if (typeof v === 'boolean') return new data.BooleanData(v);
  const o = new data.Dictionary();
  for (const [k, x] of Object.entries(v)) o.add(k, conv(x));
  return o;
};
const runs = ctx => {
  const tokens = new Lexer(expr).lex().tokens;
  const r = new Evaluator(new Parser(tokens, Object.keys(ctx), []).parse(), conv(ctx)).evaluate();
  const falsy = r.kind === data.Kind.Null || ((r.kind === data.Kind.Boolean || r.kind === data.Kind.Number) && !r.value)
    || (r.kind === data.Kind.String && r.value === '');
  return falsy ? 'skipped' : 'runs';
};
console.log(`job "${jobs[0].name}", if: ${text}`);
let bad = 0;
[true, false].forEach((ticked, i) => {
  // GitHub gives the inputs as strings in github.event.inputs, and with their type in inputs
  const got = runs({github: {event: {inputs: {prerelease: String(ticked)}}}, inputs: {prerelease: ticked}});
  console.log(`RESULT "Prerelease" ${ticked ? 'ticked' : 'not ticked'}: ${got} (expected: ${expected[i]})`);
  if (got !== expected[i]) bad++;
});
process.exit(bad ? 1 : 0);
