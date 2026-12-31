# CC0 scans from Poly Haven: python3 fetch.py <dir> m:<model>[@1k] t:<texture>[@2k] ...
import sys, os, json, urllib.request, concurrent.futures as cf
D = sys.argv[1]; H = {'User-Agent': 'Mozilla/5.0'}
def get(u, p):
    if os.path.exists(p) and os.path.getsize(p): return
    os.makedirs(os.path.dirname(p), exist_ok=True); b = urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=90).read(); open(p + '.part', 'wb').write(b); os.replace(p + '.part', p)
def one(a):
    k, n = a.split(':'); n, _, r = n.partition('@'); r = r or ('1k' if k == 'm' else '2k')
    try:
        f = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + n, headers=H), timeout=60))
        if k == 'm':
            g = f['gltf'][r]['gltf']; get(g['url'], f'{D}/m/{n}/{n}.gltf')
            for p, q in g['include'].items(): get(q['url'], f'{D}/m/{n}/{p}')
        else:
            for m, o in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
                if m in f and r in f[m]: get(f[m][r]['jpg']['url'], f'{D}/t/{n}/{o}.jpg')
        return 'ok ' + n
    except Exception as e: return f'FAIL {n} {e}'
with cf.ThreadPoolExecutor(8) as ex:
    for r in ex.map(one, sys.argv[2:]): print(r) if r.startswith('F') else None
print('done')
