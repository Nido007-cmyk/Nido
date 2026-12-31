import json,math,importlib.util
sp=importlib.util.spec_from_file_location('b','scripts/build-map-pack.py');b=importlib.util.module_from_spec(sp);sp.loader.exec_module(b)
class F:
    def __init__(s,l,k,r,c,**q): s.r=r
b.Feature=F; b._ring=lambda c:list(c)
W=[]
for l in open('costa.geojsonseq'):
    f=json.loads(l.strip('\x1e\n')); g=f['geometry']
    if g['type']=='LineString': W.append((f.get('id'),[tuple(p) for p in g['coordinates']]))
    else: print('otra',g['type'],f.get('id'))
L=lambda z,x,y:(x/(1<<z)*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*y/(1<<z))))))
BB={'batabano':(-82.855,22.073,-81.661,22.55),'cienfuegos':(-81.721,21.935,-80.321,22.655),'cayo-largo':(-82.45,21.5,-80.95,21.92),'isla':(-83.24,21.4,-82.4,22.12),'santiago':(-77.232,19.855,-75.612,20.496),'granma':(-78.02,19.796,-77.172,20.45)}
for ks,t in ((('batabano','cienfuegos'),(16,17900.5,28646.5)),(('batabano','cienfuegos'),(15,8945.5,14319.5)),(('cayo-largo','isla'),(16,17761.5,28721.2)),(('santiago','granma'),(16,18710.5,28981.5))):
    p=L(*t); de=[(i,len(c),c[0]==c[-1],round(b._signed_area(c)*1e6,2),min(x for x,_ in c),max(x for x,_ in c),min(y for _,y in c),max(y for _,y in c)) for i,c in W if len(c)>3 and c[0]==c[-1] and b._point_in_ring(p,c)]
    print('PUNTO',p,'dentro de',de)
    for k in ks:
        w,s,e,n=BB[k]; A=b.sea_features([c for _,c in W],BB[k])
        for j,f in enumerate(A):
            q=f.r[0]
            if b._point_in_ring(p,q[0]): print('  ',k,'cara',j,'puntos',len(q[0]),'huecos',len(q)-1,'la tapa un hueco:',any(b._point_in_ring(p,h) for h in q[1:]))
        ls=[x for _,c in W for x in b._clip_line(c,w,s,e,n)]; ch=b._stitch_chains(ls)
        ab=[(len(c),b._boundary_t(c[0],w,s,e,n),b._boundary_t(c[-1],w,s,e,n),round(v,4)) for c,v in ch if c[0]!=c[-1]]
        print('  ',k,'abiertas',sorted(ab,key=lambda z:(z[1] is None,z[1] or 0)))
