# python -I scripts/build_samples.py : the eight products on the belt, with the real recorded runs of the first and the last version.
import json, gzip, shutil, os
here = os.path.dirname(os.path.abspath(__file__)); app = here + '/..'; runs = app + '/runs/'
P = [('26755-1', 'Fire spray'), ('26399-1', 'Pink power bank'), ('26399-2', 'Blue power bank'), ('26250-1', 'Mini steamer'),
     ('26283-trap-out', 'Steam cleaner'), ('26112-0_3', 'Baby lounger'), ('26244-0', 'Air purifier'), ('26375-0_1', 'Hair serum')]
cases = {c['id']: c for c in json.load(open(app + '/eval/cases.json'))}
rec = {r['n']: r for r in json.load(gzip.open(app + '/public/data/recalls.json.gz'))}
allr = {}
for v, files in {'v1': ['v1-dev', 'v1-holdout'], 'v7': ['v7-dev', 'v7-holdout-spent']}.items():
    for f in files:
        for l in open(runs + f + '.jsonl'):
            r = json.loads(l); allr.setdefault((v, r['id']), []).append(r)
cost = lambda s: (5 if s['input'] > 1e5 else 1) * (s['input'] * .1 + s['output'] * .5) / 1e6
os.makedirs(app + '/public/items', exist_ok=True); out = []
for id, name in P:
    c = cases[id]; o = {'id': id, 'name': name, 'expect': c['expect'], 'why': c['why'], 'drawn': c['kind'] == 'drawn label', 'photos': [], 'runs': {}}
    for p in c['photos']: shutil.copy(app + '/eval/photos/' + p, app + '/public/items/' + p); o['photos'].append(p)
    for v in ('v1', 'v7'):
        rs = sorted(allr[(v, id)], key=lambda r: r['run']); right = [r['verdict'] == c['expect'] for r in rs]
        r = next((r for r, k in zip(rs, right) if not k), rs[0]) if v == 'v1' else rs[0]   # show the first version's wrong run when it had one, and say so
        for i, s in enumerate(r['steps']):
            if s['kind'] == 'model': s['calls'] = []; last = s
            else: last['calls'].append(s['name'])
            if s['kind'] == 'model': s['cost'] = cost(s)
            if s.get('name') == 'submit_verdict': s['args'] = {'verdict': s['args'].get('verdict')}
        o['runs'][v] = {k: r[k] for k in ('traceId', 'turns', 'verdict', 'answer', 'searches', 'tokens', 'ms', 'steps', 'run')} | {'cost': sum(s.get('cost', 0) for s in r['steps']), 'right': right}
        n = r['recallNumber']
    n = c['recall'] or o['runs']['v7']['answer'].get('recall_number')
    if n in rec: o['record'] = {k: rec[n].get(k) for k in 'ndtrhcuo'}
    out.append(o); print(id, c['expect'], o['runs']['v1']['verdict'], o['runs']['v1']['right'], o['runs']['v7']['verdict'], o['runs']['v7']['right'], n)
json.dump(out, open(app + '/public/samples.json', 'w'), ensure_ascii=False, separators=(',', ':'))
