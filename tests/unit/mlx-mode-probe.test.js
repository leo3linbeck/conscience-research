'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('MLX smoke parser rejects truncation, wrong modes and non-final answers without returning text', () => {
  const python = `
import sys
sys.path.insert(0, sys.argv[1])
from mode_probe import final_summary
assert final_summary('42', False, 'stop')['exact_answer']
assert final_summary('<think>fixture</think><response>42</response>', True, 'stop')['exact_answer']
for text, thinking, finish in [
 ('42', False, 'length'), ('42', True, 'stop'),
 ('<think>42</think><response>0</response>', True, 'stop'),
 ('<think>fixture</think><response>42', True, 'stop'),
 ('<think>fixture</think><response>42</response>', False, 'stop'),
 ('<think>fixture</think><response>42</response>', True, 'wall-budget'),
 ('<think>fixture</think><response>42</response> trailing', True, 'stop')]:
 result = final_summary(text, thinking, finish)
 assert not result['exact_answer']
 assert all(type(value) is bool for value in result.values())
print('ok')
`;
  assert.equal(execFileSync('python3', ['-B', '-c', python, path.resolve('guardian-angel/runtime/mlx')], { encoding: 'utf8' }).trim(), 'ok');
});

test('mode composition keeps distinct upstream instructions and refuses unknown templates', () => {
  const python = `
import sys
sys.path.insert(0, sys.argv[1])
from mode_probe import render
class Tokenizer:
 chat_template = "strftime_now('%B %d, %Y')"
 def apply_chat_template(self, messages, **options):
  assert options['chat_template'] == "'December 29, 2026'"
  system = messages[0]['content'] if messages[0]['role']=='system' else ('MODE_ON' if options['thinking'] else 'MODE_OFF')
  return '<|start_of_role|>system<|end_of_role|>'+system+'<|end_of_text|>'+messages[-1]['content']
t = Tokenizer()
off = render(t, 'question', False, 'policy')
on = render(t, 'question', True, 'policy')
assert off != on and 'MODE_OFF\\npolicy' in off and 'MODE_ON\\npolicy' in on
assert render(t, 'question', False, 'policy') == off
t.chat_template = 'unknown'
try:
 render(t, 'question', True)
 raise AssertionError('accepted unknown template')
except ValueError:
 pass
print('ok')
`;
  assert.equal(execFileSync('python3', ['-B', '-c', python, path.resolve('guardian-angel/runtime/mlx')], { encoding: 'utf8' }).trim(), 'ok');
});
