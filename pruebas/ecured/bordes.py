# Antes de construir: las teselas que comparten dos mapas vecinos, dibujadas con los datos de cada uno.
import importlib.util,io,json,math,subprocess,sys,base64
from PIL import Image,ImageChops,ImageStat
sp=importlib.util.spec_from_file_location('v13','pruebas/ecured/constructor13.py');m=importlib.util.module_from_spec(sp);sys.modules['v13']=m;sp.loader.exec_module(m)
Z=json.load(open('pruebas/ecured/zonas.json')); a=subprocess.run
f=open('.github/workflows/map-pack.yml').read(); i=f.index('osmium tags-filter'); j=f.index('osmium export',i); FILTRO=f[i:j].replace('$W','w')
hechos={}
def datos(k):
    if k in hechos: return hechos[k]
    bb=tuple(Z[k]); a('rm -rf w a.*; mkdir w',shell=True)
    a(['osmium','extract','-b',','.join(map(str,bb)),'--strategy','smart','-o','w/area.osm.pbf','c.pbf'],check=True)
    a(['bash','-c',FILTRO],check=True); a(['osmium','export','-f','geojsonseq','-o','a.geojsonseq','w/filtered.osm.pbf'],check=True)
    F=m.load_features('a.geojsonseq',bb); hechos.clear(); hechos[k]=(F,m.GridIndex(F)); return hechos[k]
z=14;n=2**z
for par in sys.argv[1].split():
    A,B=par.split('|'); p,q=Z[A],Z[B]; w,s,e,t=max(p[0],q[0]),max(p[1],q[1]),min(p[2],q[2]),min(p[3],q[3])
    if w>=e or s>=t: print(f'::notice::{par}: sin zona común'); continue
    x0,y0=m.project(w,t);x1,y1=m.project(e,s); T=[(x,y) for x in range(int(x0*n),int(x1*n)+1) for y in range(int(y0*n),int(y1*n)+1)]
    R=[]
    for k in (A,B):
        F,I=datos(k); R.append({c:Image.open(io.BytesIO(m.render_tile(z,*c,F,I,[],''))).convert('RGB') for c in T})
    malas=[]; pix=0
    for c in T:
        # solo lo que cae dentro de los dos mapas
        caja=(max(0,math.ceil((x0*n-c[0])*512)+2),max(0,math.ceil((y0*n-c[1])*512)+2),min(512,int((x1*n-c[0])*512)-2),min(512,int((y1*n-c[1])*512)-2))
        if caja[0]>=caja[2] or caja[1]>=caja[3]: continue
        u,v=R[0][c].crop(caja),R[1][c].crop(caja)
        g=ImageChops.difference(u,v).convert('L').point(lambda x:255 if x>12 else 0); d=int(ImageStat.Stat(g).sum[0]/255)
        if d>40: malas.append((d,c)); pix+=d
    malas.sort(reverse=True); print(f'::notice::{par}: {len(T)} teselas z14, distintas dentro de los dos {len(malas)}, píxeles {pix}, peores {malas[:3]}')
    if malas:
        im=Image.new('RGB',(1036,512*min(2,len(malas))))
        for r,(d,c) in enumerate(malas[:2]): im.paste(R[0][c],(0,512*r)); im.paste(R[1][c],(524,512*r))
        o=io.BytesIO(); im.save(o,'JPEG',quality=75); h=base64.b64encode(o.getvalue()).decode(); print('IMG',par)
        for i in range(0,len(h),3000): print('B64'+h[i:i+3000])
