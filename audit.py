import os, sys, unicodedata, collections
root = sys.argv[1]
hits = collections.defaultdict(list)
def bad(ch):
    o = ord(ch)
    if o < 128: return False
    cat = unicodedata.category(ch)
    if 0x0600 <= o <= 0x06FF: return False          # Arabic
    if cat.startswith('L') or cat.startswith('M'): return False  # letters incl. accents
    if ch in '·—–’‘“”«»…°×₂²³€£ ': return False   # typography
    return True
for d, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith(('.js', '.jsx', '.css', '.html')): continue
        p = os.path.join(d, f)
        for i, line in enumerate(open(p, encoding='utf8'), 1):
            chars = [c for c in line if bad(c)]
            if chars: hits[p.replace(root, '')].append((i, ''.join(sorted(set(chars)))))
tot = 0
for p, l in sorted(hits.items()):
    print(p, len(l), ' '.join(f"{i}:{c}" for i, c in l[:40]))
    tot += len(l)
print('TOTAL lines', tot)
