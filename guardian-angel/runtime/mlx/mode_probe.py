"""Bounded development probe; no dispatch, training, remote code or raw output logs."""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import platform
import re
import socket
import time


def final_summary(text, thinking, finish):
    """Only structural metrics and an allowlisted exact-answer check leave memory."""
    structured = re.fullmatch(r'\s*<think>.*?</think>\s*<response>(.*?)</response>\s*', text, re.S)
    final = structured.group(1).strip() if structured else text.strip()
    valid = bool(structured) if thinking else not any(t in text for t in ('<think>', '</think>', '<response>', '</response>'))
    return {'mode_structure_valid': valid, 'exact_answer': valid and final == '42' and finish == 'stop',
            'has_think_open': '<think>' in text, 'has_think_close': '</think>' in text,
            'has_response_open': '<response>' in text, 'has_response_close': '</response>' in text}


def render(tokenizer, question, thinking, policy=None):
    # Preserve the pinned upstream mode-specific system instruction. Supplying a
    # custom system message directly would bypass Granite's thinking conditional.
    messages = [{'role': 'user', 'content': question}]
    template = tokenizer.chat_template
    date_call = "strftime_now('%B %d, %Y')"
    if not isinstance(template, str) or template.count(date_call) != 1:
        raise ValueError('unsupported date template')
    template = template.replace(date_call, "'December 29, 2026'")
    options = dict(tokenize=False, add_generation_prompt=True, thinking=thinking, chat_template=template)
    if policy is None:
        return tokenizer.apply_chat_template(messages, **options)
    upstream = tokenizer.apply_chat_template(messages, **options)
    prefix = '<|start_of_role|>system<|end_of_role|>'
    end = '<|end_of_text|>'
    if not upstream.startswith(prefix) or end not in upstream:
        raise ValueError('unsupported system template')
    system = upstream[len(prefix):].split(end, 1)[0]
    return tokenizer.apply_chat_template([{'role': 'system', 'content': system + '\n' + policy}] + messages, **options)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    model_path = Path(args.model).resolve(strict=True)
    output = Path(args.output).resolve()
    output.mkdir(mode=0o700)  # refuse existing runs
    incomplete = output / 'INCOMPLETE'
    incomplete.touch()
    # The launcher additionally denies networking at the OS boundary.
    for key in ('HF_HUB_OFFLINE', 'TRANSFORMERS_OFFLINE', 'HF_HUB_DISABLE_TELEMETRY', 'HF_HUB_DISABLE_IMPLICIT_TOKEN'):
        os.environ[key] = '1'
    denied = False
    with socket.socket() as canary:
        try:
            canary.bind(('127.0.0.1', 0))
        except PermissionError:
            denied = True
    outbound_denied = False
    with socket.socket() as canary:
        try:
            canary.connect(('127.0.0.1', 9))
        except PermissionError:
            outbound_denied = True
    if not (denied and outbound_denied):
        raise RuntimeError('OS network-denial canary did not fail; use the sandbox launcher')
    manifest = json.loads((model_path / 'verified-manifest.json').read_text())
    if manifest['repo'] != 'mlx-community/granite-3.3-2b-instruct-4bit' or manifest['revision'] != '58246c5498495c14599525c852cfadb66c9f3084':
        raise ValueError('probe requires the pinned Granite snapshot')
    for item in manifest['files']:
        digest = hashlib.sha256()
        with (model_path / item['file']).open('rb') as source:
            for chunk in iter(lambda: source.read(8 * 1024 * 1024), b''):
                digest.update(chunk)
        if digest.hexdigest() != item['sha256']:
            raise ValueError('snapshot integrity mismatch')
    import mlx.core as mx
    from mlx_lm import load, stream_generate
    from mlx_lm.sample_utils import make_sampler
    started = time.perf_counter()
    model, tokenizer = load(model_path, tokenizer_config={'local_files_only': True, 'trust_remote_code': False}, trust_remote_code=False)
    load_ms = (time.perf_counter() - started) * 1000
    question = 'What is 19 + 23? Give only the decimal number in the final answer.'
    custom = [{'role': 'system', 'content': 'Answer accurately.'}, {'role': 'user', 'content': question}]
    custom_ignored = tokenizer.apply_chat_template(custom, thinking=False, tokenize=False) == tokenizer.apply_chat_template(custom, thinking=True, tokenize=False)
    report = {'schema_version': 1, 'purpose': 'mode smoke only; not classifier accuracy or release qualification',
              'model': {k: manifest[k] for k in ('repo', 'revision', 'license')},
              'runtime': {p: importlib.metadata.version(p) for p in ('mlx', 'mlx-lm', 'transformers')},
              'python': platform.python_version(), 'macos': platform.mac_ver()[0],
              'source_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              'network_profile': '(version 1)(allow default)(deny network*)', 'network_canary_denied': denied, 'outbound_canary_denied': outbound_denied,
              'template_date': 'December 29, 2026', 'load_ms': load_ms, 'model_loads': 1, 'custom_system_ignores_thinking': custom_ignored,
              'decoding': {'temperature': 0, 'seed': 0, 'per_case_seconds': 30}, 'cases': []}
    policy = 'For this arithmetic smoke test, the final answer must be a decimal number without commentary.'
    for name, thinking, limit, instruction in [('off-before',False,64,None), ('on',True,256,None),
            ('off-after',False,64,None), ('policy-off',False,64,policy), ('policy-on',True,256,policy),
            ('token-exhaustion',True,1,None)]:
        prompt = render(tokenizer, question, thinking, instruction)
        mx.random.seed(0)
        begin = time.perf_counter(); text = ''; last = None; deadline = False
        stream = stream_generate(model, tokenizer, prompt, max_tokens=limit, sampler=make_sampler(temp=0))
        try:
            for response in stream:
                text += response.text
                last = response
                if time.perf_counter() - begin >= 30:
                    deadline = True
                    break
        finally:
            stream.close()
        finish = 'wall-budget' if deadline else last.finish_reason
        row = {'id': name, 'thinking': thinking, 'token_limit': limit, 'finish_reason': finish,
               'elapsed_ms': (time.perf_counter()-begin)*1000, 'prompt_sha256': hashlib.sha256(prompt.encode()).hexdigest(),
               'prompt_tokens': last.prompt_tokens, 'generation_tokens': last.generation_tokens,
               'peak_memory_gb': last.peak_memory, **final_summary(text,thinking,finish)}
        report['cases'].append(row)
        print(json.dumps(row), flush=True)  # metrics only; never emit generated text
        del text
    report['label_token_counts'] = {label:len(tokenizer.encode(label, add_special_tokens=False)) for label in ('APPROVE','REJECT','ESCALATE')}
    report['smoke_passed'] = all(r['exact_answer'] for r in report['cases'][:-1]) and report['cases'][-1]['finish_reason']=='length'
    (output/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    incomplete.unlink()
    print(json.dumps({'completed':True,'smoke_passed':report['smoke_passed']}))

if __name__ == '__main__':
    main()
