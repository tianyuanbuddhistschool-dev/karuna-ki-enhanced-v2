import os, hashlib, json, sys

def build(root, out):
    files = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('.wrangler', '.firebase', 'cprofile1', 'cprofile2', 'cprofile3', 'cprofile4')]
        for fn in filenames:
            if not fn.lower().endswith(('.mp3', '.wav', '.m4a')):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, '/')
            h = hashlib.sha256()
            with open(full, 'rb') as f:
                for chunk in iter(lambda: f.read(1 << 20), b''):
                    h.update(chunk)
            files.append({'path': rel, 'size': os.path.getsize(full), 'sha256': h.hexdigest()})
    files.sort(key=lambda x: x['path'])
    total = sum(f['size'] for f in files)
    data = {
        'root': os.path.basename(root),
        'count': len(files),
        'total_bytes': total,
        'files': files,
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f'{out}: {len(files)} files, {total/1048576:.1f} MB')

for root, out in [('audio-aimee', 'manifest-aimee.json'),
                  ('audio-vincent', 'manifest-vincent.json'),
                  ('audio-assets', 'manifest-assets.json')]:
    if os.path.isdir(root):
        build(root, out)
    else:
        print('skip', root)
