# Dibuja las mismas zonas con el constructor 12 y con el 13 y cuenta lo que cambia.
import importlib.util,io,json,math,subprocess,sys,base64,time
from PIL import Image,ImageChops
def carga(n,p):
    sp=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(sp);sys.modules[n]=m;sp.loader.exec_module(m);return m
A=carga('v12','scripts/build-map-pack.py');B=carga('v13','pruebas/ecured/constructor13.py')
Z=json.load(open('pruebas/ecured/zonas.json')); solo=sys.argv[1]
bb=tuple(Z[solo]); a=subprocess.run
a(['osmium','extract','-b',','.join(map(str,bb)),'--strategy','smart','-o','a.pbf','c.pbf'],check=True)
f=open('.github/workflows/map-pack.yml').read(); 
i=f.index('osmium tags-filter'); j=f.index('osmium export',i)
a(['bash','-c','W=.; mkdir -p w; cp a.pbf w/area.osm.pbf; W=w; '+f[i:j].replace('$W','w')],check=True)
a(['osmium','export','-f','geojsonseq','-o','a.geojsonseq','w/filtered.osm.pbf'],check=True)
def pinta(m):
    t=time.time(); F=m.load_features('a.geojsonseq',bb); I=m.GridIndex(F); z=14; n=2**z
    x0,y0=m.project(bb[0],bb[3]); x1,y1=m.project(bb[2],bb[1]); R={}
    for x in range(int(x0*n),int(x1*n)+1):
        for y in range(int(y0*n),int(y1*n)+1): R[x,y]=Image.open(io.BytesIO(m.render_tile(z,x,y,F,I,[],''))).convert('RGB')
    return R,time.time()-t,F
R1,t1,F1=pinta(A);R2,t2,F2=pinta(B)
agua=lambda p:abs(p[0]-170)<9 and abs(p[1]-211)<9 and abs(p[2]-223)<9
mas=menos=0;dist={}
for k in R1:
    if R1[k].tobytes()==R2[k].tobytes(): continue
    q=sum(1 for u,v in zip(R1[k].getdata(),R2[k].getdata()) if not agua(u) and agua(v)); r=sum(1 for u,v in zip(R1[k].getdata(),R2[k].getdata()) if agua(u) and not agua(v)); mas+=q;menos+=r;dist[k]=q+r
lat=math.radians((bb[1]+bb[3])/2); km=(40075.017*math.cos(lat)/2**14/512)**2
print(f'::notice::{solo}: teselas z14 {len(R1)}, distintas {len(dist)}; agua recuperada {mas*km:.2f} km2; tierra recuperada {menos*km:.2f} km2; tiempo {t1:.0f} s y {t2:.0f} s')
if dist:
    x,y=max(dist,key=dist.get); im=Image.new('RGB',(1548,768))
    for n,R in ((0,R1),(1,R2)):
        for dx in range(3):
            for dy in range(3):
                t=R.get((x-1+dx,y-1+dy))
                if t: im.paste(t.resize((256,256)),(n*780+dx*256,dy*256))
    o=io.BytesIO(); im.save(o,'JPEG',quality=70); print('IMG',solo,x,y); d=base64.b64encode(o.getvalue()).decode()
    for i in range(0,len(d),3000): print('B64'+d[i:i+3000])
