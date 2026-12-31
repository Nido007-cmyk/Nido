import json,sys,importlib.util
sp=importlib.util.spec_from_file_location('b','scripts/build-map-pack.py');b=importlib.util.module_from_spec(sp);sp.loader.exec_module(b)
M={'golfo-de-batabano':(-82.855,22.073,-81.661,22.55),'cienfuegos':(-81.721,21.935,-80.321,22.655),'cayo-largo':(-82.45,21.5,-80.95,21.92),'isla':(-83.24,21.4,-82.4,22.12),'santiago':(-77.232,19.855,-75.612,20.496),'granma':(-78.02,19.796,-77.172,20.45),'holguin':(-76.43,20.436,-75.51,21.308),'moa':(-75.57,20.436,-74.555,20.822),'villa-clara':(-80.381,22.196,-79.301,23.176)}
W=[]
for l in open('costa.geojsonseq'):
    f=json.loads(l.strip('\x1e\n')); g=f['geometry']
    if g['type']=='LineString': W.append((f.get('id'),g['coordinates']))
print(len(W),'vías de costa')
for k,(w,s,e,n) in M.items():
    r=[]
    for i,c in W:
        if tuple(c[0])!=tuple(c[-1]) or len(c)<4: continue
        d=[w<x<e and s<y<n for x,y in c]
        if any(d) and not all(d): r.append((i,'BIEN' if b._signed_area(c)>0 else 'AL REVÉS',[round(v,4) for v in c[0]],len(c)))
    abiertas=[i for i,c in W if tuple(c[0])!=tuple(c[-1]) and any(w<x<e and s<y<n for x,y in c) and not all(w<x<e and s<y<n for x,y in c)]
    print('::notice::',k,'cayos cortados por el borde:',len(r),'al revés:',[x for x in r if x[1]!='BIEN'],'| abiertas que cruzan:',len(abiertas))
