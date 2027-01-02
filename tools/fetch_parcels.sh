#!/bin/sh
# The City's property lots (Open Data Licence - The Corporation of the City of Thunder Bay), 2000 at a time, into raw/parcels/. Only shapes and the kind of lot, nothing about owners.
cd "$(dirname "$0")/.." && mkdir -p raw/parcels
U=https://services5.arcgis.com/h9xShea49ZANgOtx/arcgis/rest/services/Property_Parcel_Feature_Layer/FeatureServer/0/query
i=0; while [ $i -lt 54000 ]; do f=raw/parcels/$i.json
  [ -s $f ] || curl -sf -m 90 --retry 3 "$U?where=1%3D1&outFields=OBJECTID,CTB_TYPE,ParcelClass&orderByFields=OBJECTID&resultOffset=$i&resultRecordCount=2000&outSR=4326&geometryPrecision=7&f=geojson" -o $f || { echo "failed at $i"; exit 1; }
  i=$((i+2000)); done; ls raw/parcels | wc -l
