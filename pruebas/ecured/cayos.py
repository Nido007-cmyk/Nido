import json,math,importlib.util
sp=importlib.util.spec_from_file_location('b','scripts/build-map-pack.py');b=importlib.util.module_from_spec(sp);sp.loader.exec_module(b)
BB={'batabano':(-82.855,22.073,-81.661,22.55),'cienfuegos':(-81.721,21.935,-80.321,22.655),'cayo-largo':(-82.45,21.5,-80.95,21.92),'isla':(-83.24,21.4,-82.4,22.12),'santiago':(-77.232,19.855,-75.612,20.496),'granma':(-78.02,19.796,-77.172,20.45)}
P=[((-81.66961669921875,22.07291409937338),'batabano','cienfuegos'),((-81.7218017578125,22.111088065307705),'batabano','cienfuegos'),((-82.43316650390625,21.69214063964045),'cayo-largo','isla'),((-77.22015380859375,20.3575026368582),'santiago','granma')]
for l in open('areas.geojsonseq'):
    f=json.loads(l.strip('\x1e\n')); g=f['geometry']; t=f['properties']
    if g['type'] not in('Polygon','MultiPolygon'): continue
    c=b.classify(t,g['type']) or (b.landuse_kind(t) and ('landuse',b.landuse_kind(t)))
    for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
        for p,k1,k2 in P:
            if b._point_in_ring(p,poly[0]):
                o=poly[0]; d=any(b._point_in_ring(p,h) for h in poly[1:])
                inb=lambda k:any(BB[k][0]<=x<=BB[k][2] and BB[k][1]<=y<=BB[k][3] for r in poly for x,y in r)
                print('AREA',p,f.get('id'),c,'hueco' if d else 'pinta',len(poly)-1,'huecos',{k1:inb(k1),k2:inb(k2)},{k:v for k,v in t.items() if k in('natural','landuse','place','name','boundary','leisure','wetland','type','water')})
