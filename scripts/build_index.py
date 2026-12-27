# python -I scripts/build_index.py <folder with r2000.json ...> <out.json.gz>
# Turns the CPSC's yearly recall files into one compact file the agent can search.
import json, glob, gzip, sys, re
names = lambda xs: '; '.join(x['Name'].strip() for x in xs or [] if x.get('Name'))
sq = lambda s: re.sub(r'\s+', ' ', s or '').strip()
out = []
for f in sorted(glob.glob(sys.argv[1] + '/r*.json')):
    for r in json.load(open(f)):
        out.append({k: v for k, v in {
            'n': r['RecallNumber'], 'd': r['RecallDate'][:10], 't': sq(r['Title']), 's': sq(r['Description']),
            'p': sq('; '.join(x['Name'] for x in r['Products'])), 'q': sq('; '.join(x.get('NumberOfUnits') or '' for x in r['Products'])),
            'm': sq('; '.join(filter(None, [names(r['Manufacturers']), names(r['Importers']), names(r['Distributors'])]))),
            'h': sq(names(r['Hazards'])), 'r': sq(names(r['Remedies'])), 'o': ', '.join(x['Option'] for x in r['RemedyOptions'] if x.get('Option')),
            'c': sq(r['ConsumerContact']), 'x': sq(names(r['Retailers'])), 'u': r['URL'],
            'k': sq('; '.join(dict.fromkeys(i.get('Caption') or '' for i in r['Images']))), 'i': r['Images'][0]['URL'] if r['Images'] else '',
        }.items() if v})
# One record on each line, so the Worker can read it as a stream.
raw = ('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in out) + '\n]\n').encode()
with open(sys.argv[2], 'wb') as fh, gzip.GzipFile(fileobj=fh, mode='wb', mtime=0, compresslevel=9) as g: g.write(raw)
print(len(out), 'recalls', len(raw) >> 10, 'KB raw')
