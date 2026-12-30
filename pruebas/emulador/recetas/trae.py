"""Trae los resultados nuevos de los aparatos a /tmp/r6/<aparato>/<orden>/."""
import subprocess,json,os,base64,sys
SHA=sys.argv[1]; vis='/tmp/r6/vistos.json'; os.makedirs('/tmp/r6',exist_ok=True); V=set(json.load(open(vis))) if os.path.exists(vis) else set()
new=[]
for p in range(1,30):
    r=subprocess.run(['gh','api',f'repos/nido007-cmyk/nido/commits/{SHA}/check-runs?per_page=50&filter=all&page={p}'],capture_output=True,text=True)
    if r.returncode: print(r.stderr[-200:]); break
    L=json.loads(r.stdout)['check_runs']
    n=0
    for c in L:
        if ':' not in c['name'] or c['id'] in V: continue
        n+=1; V.add(c['id']); ap,res=c['name'].split(':',1); o,_,f=res.partition('#'); d=f'/tmp/r6/{ap}/{o}'; os.makedirs(d,exist_ok=True)
        if f: open(f'{d}/{f}.webp','wb').write(base64.b64decode(c['output']['text'] or ''))
        else: open(f'{d}/sale.txt','w').write(c['output']['summary']); new.append(f'{ap}/{o}')
    if len(L)<50 or n==0: break
json.dump(sorted(V),open(vis,'w')); print('nuevos:',new)
