"""Open a native masked prompt; return status only to the invoking process."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from fcntl import flock, LOCK_EX

DIALOG = '''
on run argv
    set titleText to item 1 of argv
    set bodyText to item 2 of argv
    activate
    try
        set entered to display dialog bodyText default answer "" with hidden answer buttons {"取消", "从剪贴板保存", "保存输入内容"} default button "保存输入内容" cancel button "取消" with title titleText
        if button returned of entered is "从剪贴板保存" then return "clipboard"
        return "typed:" & (text returned of entered)
    on error number -128
        return ""
    end try
end run
'''

def update_file(config, name, secret):
    lock_file = config.parent / '.model-key.lock'
    with open(lock_file, 'a') as lock:
        flock(lock, LOCK_EX)
        data = config.read_bytes()
        lines = data.splitlines(keepends=True)
        newline = b'\r\n' if b'\r\n' in data else b'\n'
        pattern = re.compile(rb'^[ \t]*' + name.encode('ascii') + rb'[ \t]*=')
        setting = name.encode('ascii') + b'=' + secret.encode('ascii') + newline
        updated = []
        replaced = False
        for line in lines:
            if pattern.match(line):
                if not replaced:
                    updated.append(setting)
                    replaced = True
            else:
                updated.append(line)
        if not replaced:
            if updated and not updated[-1].endswith(b'\n'):
                updated.append(newline)
            updated.append(setting)
        descriptor, tmpname = tempfile.mkstemp(prefix='.bd-key-',dir=config.parent)
        try:
            with os.fdopen(descriptor,'wb') as out:
                out.writelines(updated)
                out.flush()
                os.fsync(out.fileno())
            os.replace(tmpname,config)
        finally:
            if os.path.exists(tmpname):
                os.unlink(tmpname)

def main():
    title = 'BD 工作台 · 豆包 Seed 2.1 Lite'
    instructions = '请从火山方舟控制台的「API Key 管理」复制完整密钥，再点「从剪贴板保存」。这里需要密钥原文，请勿使用密钥名称、模型 ID 或已遮挡的文字。'
    prompt = instructions
    name = 'ARK_API_KEY'
    config = Path(__file__).resolve().parents[2] / 'outputs' / 'BD监控-0.9.45' / '.env'
    if not config.is_file() or config.is_symlink():
        print('CONFIG_NOT_FOUND')
        return 1
    while True:
        dialog = subprocess.run(['/usr/bin/osascript','-e',DIALOG,'--',title,prompt],
                                capture_output=True,check=False)
        if dialog.returncode:
            print('DIALOG_FAILED')
            return 1
        choice = dialog.stdout.decode('utf-8').rstrip('\r\n')
        if not choice:
            print('CANCELLED')
            return 0
        if choice == 'clipboard':
            copied = subprocess.run(['/usr/bin/pbpaste', '-Prefer', 'txt'], capture_output=True)
            key = copied.stdout.decode('utf-8', errors='replace').strip() if copied.returncode == 0 else ''
        elif choice.startswith('typed:'):
            key = choice[len('typed:'):].strip()
        else:
            return 1
        if re.fullmatch(r'[A-Za-z0-9._~+/=:-]{12,4096}', key) and '://' not in key:
            break
        prompt = '没有读到完整的密钥。' + instructions
    update_file(config,name,key)
    print('SAVED', flush=True)
    subprocess.run(['/usr/bin/osascript','-e',
                    'display notification "火山方舟 API Key 已保存到当前 Mac。" with title "BD 工作台"'],
                   capture_output=True)
    return 0

if __name__=='__main__':
    try:
        sys.exit(main())
    except (OSError,UnicodeError):
        print('LOCAL_CONFIGURATION_FAILED')
        sys.exit(1)
