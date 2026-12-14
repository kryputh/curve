"""Read design references through the configured Posts MCP; no model calls or keys."""
import base64
import json
import os
from pathlib import Path
import queue
import re
import subprocess
import sys
import threading
import time
import tomllib

sys.stdout.reconfigure(encoding='utf-8')

tool, arguments, destination = sys.argv[1:4]
payload = json.loads(Path(arguments[1:]).read_text(encoding='utf-8-sig') if arguments.startswith('@') else arguments)
if tool not in {'search_references', 'get_reference', 'get_my_access'}:
    raise ValueError('This design helper only permits reading references and access.')
config = tomllib.loads((Path.home()/'.codex/config.toml').read_text(encoding='utf-8'))
command = ['codex', 'app-server', '--stdio']
for name in config.get('mcp_servers', {}):
    if name != 'posts' and re.fullmatch(r'[A-Za-z0-9_-]+', name):
        command += ['-c', f'mcp_servers.{name}.enabled=false']
process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                           stderr=subprocess.DEVNULL, text=True, encoding='utf-8', bufsize=1)
messages = queue.Queue()

def read_messages():
    for line in process.stdout:
        try:
            messages.put(json.loads(line))
        except json.JSONDecodeError:
            pass
    messages.put(None)

threading.Thread(target=read_messages, daemon=True).start()

def call(identifier, method, params):
    process.stdin.write(json.dumps({'id': identifier, 'method': method, 'params': params})+'\n')
    process.stdin.flush()
    deadline = time.monotonic()+60
    while time.monotonic() < deadline:
        message = messages.get(timeout=max(1, deadline-time.monotonic()))
        if message is None:
            raise RuntimeError('Codex MCP connection closed')
        if message.get('id') == identifier:
            if 'error' in message:
                raise RuntimeError(json.dumps(message['error']))
            return message['result']
    raise TimeoutError(method)

try:
    call(0, 'initialize', {'clientInfo': {'name': 'curve-social-references', 'version': '1.0'},
                           'capabilities': {'experimentalApi': True}})
    process.stdin.write('{"method":"initialized"}\n'); process.stdin.flush()
    thread = call(1, 'thread/start', {'cwd': os.getcwd(), 'ephemeral': True})['thread']['id']
    result = call(2, 'mcpServer/tool/call', {'threadId': thread, 'server': 'posts',
                                          'tool': tool, 'arguments': payload})
    if result.get('isError'):
        raise RuntimeError('Posts returned a tool error: '+json.dumps(result.get('content', [])))
    output = Path(destination); output.parent.mkdir(parents=True, exist_ok=True)
    data = result.get('structuredContent')
    if data is None:
        data = next((json.loads(item['text']) for item in result.get('content', [])
                     if item.get('type') == 'text' and item['text'].lstrip().startswith('{')), {})
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    for index, item in enumerate(result.get('content', [])):
        if item.get('type') == 'image':
            suffix = '.png' if item.get('mimeType') == 'image/png' else '.jpg'
            image = output.with_name(output.stem+'-sheet-'+str(index)+suffix)
            image.write_bytes(base64.b64decode(item['data']))
            print('Contact sheet: '+str(image))
    print(json.dumps(data, ensure_ascii=False))
finally:
    process.stdin.close()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.terminate()
