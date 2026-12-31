import sqlite3,sys,json,random,subprocess,time,re,hashlib,urllib.parse
A,B=[sqlite3.connect(f'file:{p}?mode=ro',uri=True) for p in ('ecured-cuba.sqlite','ecured-cuba-e5.sqlite')]; R={}
note=lambda s:print('::notice::'+s,flush=True)
for n,d in (('bge',A),('e5',B)):
    note(f"{n}: quick_check {d.execute('pragma quick_check').fetchone()[0]}, integrity_check {d.execute('pragma integrity_check').fetchone()[0]}, artículos distintos {d.execute('select count(distinct source) from chunks').fetchone()[0]}, trozos {d.execute('select count(*) from chunks').fetchone()[0]}, vectores de 384 {d.execute('select count(*) from chunks where length(vec)=384').fetchone()[0]}, vacíos {d.execute('select count(*) from chunks where trim(body)=char(0) or length(trim(body))=0').fetchone()[0]}, dicen Wikipedia en meta {d.execute(chr(115)+'elect count(*) from meta where value like ?',('%ikipedia%',)).fetchone()[0]}")
dif=sum(1 for x,y in zip(A.execute('select id,title,body,source from chunks order by id'),B.execute('select id,title,body,source from chunks order by id')) if x!=y); note(f'bge y e5: filas de texto distintas {dif}')
esc=lambda q:' OR '.join('"'+w+'"' for w in re.findall(r'\w{3,}',q) if w.lower() not in ('que','quién','quien','fue','los','las','del','una','por','con','para','the'))
for f in ('ecured-cuba-checks.json','wiki-cuba-completa-checks.json'):
    c=json.load(open(f)); ok=[]; no=[]
    for q in c:
        t=[r[0] for r in B.execute('select c.title from chunks_fts f join chunks c on c.id=f.rowid where chunks_fts match ? order by bm25(chunks_fts,10,1,1) limit 5',(esc(q['q']),))]; (ok if any(x.startswith(q['expect']) for x in t) else no).append(q['expect'])
    note(f'FTS sola, {f}: {len(ok)}/{len(c)} entre las 5 primeras; no: {no}')
for w in ('habana','Martí','caña de azúcar','Baracoa'): note(f"FTS «{w}»: {B.execute('select count(*) from chunks_fts where chunks_fts match ?',(chr(34)+w+chr(34),)).fetchone()[0]} trozos")
random.seed(20261231); src=[r[0] for r in A.execute('select distinct source from chunks order by source')]; mu=random.sample(src,60); N=lambda s:re.sub(r'\s+','',s); res={}
for s in mu:
    u=s.split(' — ',1)[1]; t=urllib.parse.unquote(u.split('.cu/',1)[1]).replace('_',' '); mio=N(''.join(r[0] for r in A.execute('select body from chunks where source=? order by id',(s,))))
    api='https://www.ecured.cu/api.php?'+urllib.parse.urlencode(dict(action='query',format='json',formatversion=2,prop='extracts',exintro=1,explaintext=1,redirects=1,maxlag=5,titles=t)); r=''
    for k in range(4):
        r=subprocess.run(['curl','-4','-sS','-m','40','-A','NIDO-Censo-Enciclopedia/1.0',api],capture_output=True,text=True).stdout
        try: e=json.loads(r)['query']['pages'][0].get('extract',''); break
        except Exception: e=None; time.sleep(4*(k+1))
    v='sin respuesta' if e is None else 'fuente sin extracto (vino del wikitexto)' if not e.strip() else 'idéntico' if N(e)==mio else 'distinto'
    res.setdefault(v,[]).append(t)
    if v=='distinto': print('DISTINTO',t,'\n  pack:',mio[:300],'\n  web :',N(e)[:300])
    time.sleep(1.2)
note('muestreo de 60 contra ecured.cu: '+', '.join(f'{k} {len(v)}' for k,v in res.items())+(' | distintos: '+'; '.join(res['distinto']) if 'distinto' in res else ''))
