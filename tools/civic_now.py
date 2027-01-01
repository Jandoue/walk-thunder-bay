"""The City's newest public tree list and bus stops -> raw/civic/now/. Run before tools/civic.py.   python3 tools/civic_now.py
The list in raw/civic/trees (Dec 2024) has addresses; this one says which trees still stand and which were planted since."""
import json,os,requests
from concurrent.futures import ThreadPoolExecutor
U='https://services5.arcgis.com/h9xShea49ZANgOtx/arcgis/rest/services/City_of_Thunder_Bay_Trees_view_Public/FeatureServer';O='raw/civic/now/';os.makedirs(O,exist_ok=True)
get=lambda u,**p:requests.get(u,params=dict(f='json',**p),timeout=60).json()
l=f"{U}/{get(U)['layers'][0]['id']}";n=get(l+'/query',where='1=1',returnCountOnly='true')['count'];at=get(l)['editingInfo']['dataLastEditDate']
page=lambda o:get(l+'/query',where='1=1',outFields='*',outSR=4326,resultOffset=o,resultRecordCount=1000,orderByFields='OBJECTID')['features']
with ThreadPoolExecutor(4) as p: F=[f for q in p.map(page,range(0,n,1000)) for f in q]
assert len(F)==n,(len(F),n)
json.dump(dict(edited=at,trees=[dict(common=a['COMMON'],botanical=a['BOTANICAL'],unitid=a['UNITID'],objectid=a['OBJECTID'],globalid=a['GlobalID'],lat=round(f['geometry']['y'],6),lon=round(f['geometry']['x'],6)) for f in F if f.get('geometry') for a in [f['attributes']]]),open(O+'trees.json','w'))
open(O+'gtfs.zip','wb').write(requests.get('http://api.nextlift.ca/gtfs.zip',timeout=60).content);print(n,'trees, list edited',at)
