#!/bin/sh
# City of Thunder Bay, Municipal Address layer (Open Data Licence 1.0) -> raw/civic/addresses/<n>.json. Then: tools/py.sh tools/addresses.py
cd "$(dirname "$0")/../raw/civic/addresses" || exit 1
U=https://services5.arcgis.com/h9xShea49ZANgOtx/arcgis/rest/services/Municipal_Address_Feature_Layer/FeatureServer/0/query
o=0; while :; do
  curl -sf -m 60 --retry 3 -A "thunder-bay-walk data build" -G "$U" -d where=1%3D1 -d outFields=ADDRESS,STREET,ROWTYPE,SPLITLOC,COMPLETE,CITY,TYPE -d orderByFields=OBJECTID -d resultOffset=$o -d resultRecordCount=2000 -d outSR=4326 -d f=geojson -o $o.json || exit 1
  grep -q '"Feature"' $o.json || { rm $o.json; break; }; o=$((o+2000)); done; ls | wc -l
