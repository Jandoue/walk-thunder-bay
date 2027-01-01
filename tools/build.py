"""raw/ -> public/data: the city in 800 m chunks (terrain, buildings with roofs fitted to LiDAR, trees, streets) plus city-wide
overview files. Usage: build.py            everything (about 10 minutes, in parallel)
                       build.py 15_12 ...  only these chunks, then reassemble the overview files from what is on disk"""
import gzip, hashlib, io, json, math, os, sys, collections, time, numpy as np
from multiprocessing import get_context
from scipy import ndimage as ndi
from shapely.geometry import Polygon, LineString, Point, box, MultiLineString
from shapely.ops import linemerge, polygonize, unary_union
from shapely import STRtree, make_valid, contains_xy
import mapbox_earcut as earcut
from rasterio import features
from pyproj import Transformer
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__)); from area import *
LAKE = 182.83; M = 128; N = C + 2 * M; OUT = "public/data/"; META = "raw/meta/"
os.makedirs(OUT + "c", exist_ok=True); os.makedirs(META, exist_ok=True)
T = Transformer.from_crs(4326, CRS, always_xy=True)
def hsh(s): return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)
r1 = lambda v: round(float(v), 1)
r2 = lambda v: round(float(v), 2)
DTM = np.memmap("raw/dem/dtm.u16", "<u2", "r", shape=(Z1 - Z0, X1 - X0)); DSM = np.memmap("raw/dem/dsm.u16", "<u2", "r", shape=(Z1 - Z0, X1 - X0))
far = np.load("raw/dem/far.npy")
def height(m, z0, z1, x0, x1):
    """window of a city raster in metres, padded at the border; holes become lake, or the 30 m DEM on land"""
    a = np.zeros((z1 - z0, x1 - x0), "u2"); u0, v0, u1, v1 = max(x0, 0), max(z0, 0), min(x1, m.shape[1]), min(z1, m.shape[0])
    a[v0-z0:v1-z0, u0-x0:u1-x0] = m[v0:v1, u0:u1]; h = a / 100. + 100; bad = a == 0
    if bad.any():
        j, i = np.nonzero(bad); f = far[np.clip(((j + z0 + Z0 + 42000) // 120), 0, 699), np.clip(((i + x0 + X0 + 30000) // 120), 0, 699)]; h[bad] = np.where(f < 185, LAKE, f)
    return h.astype("f4")
def sample(m, x, z): i, j = int(x - X0), int(z - Z0); return float(np.median(height(m, j - 1, j + 2, i - 1, i + 2)))
def inside(x, z, m=20): return X0 + m < x < X1 - m and Z0 + m < z < Z1 - m
def chunk_of(x, z): return int(min(max((x - X0) // C, 0), NX - 1)), int(min(max((z - Z0) // C, 0), NZ - 1))
t00 = time.time()
def say(*a): print(f"[{time.time() - t00:5.0f}s]", *a, flush=True)

# ---------- map data ----------
E = {}
for i in range(1, 5):
    for e in json.load(open(f"raw/osm/city{i}.json"))["elements"]: E.setdefault((e["type"], e["id"]), e)
E = list(E.values()); lon, lat = [], []
for e in E:
    g = e["geometry"] if e["type"] == "way" else [e] if e["type"] == "node" else [p for m in e["members"] for p in (m.get("geometry") or [])]
    for p in g: lon.append(p["lon"]); lat.append(p["lat"])
xs, ys = T.transform(lon, lat); pts = list(zip(xs, (-v for v in ys))); k = 0
for e in E:
    if e["type"] == "node": e["xy"] = pts[k]; k += 1
    elif e["type"] == "way": n = len(e["geometry"]); e["xy"] = pts[k:k + n]; k += n; del e["geometry"]
    else:
        for m in e["members"]: n = len(m.get("geometry") or []); m["xy"] = pts[k:k + n]; k += n; m.pop("geometry", None)
def rel_polys(e):
    g = {r: list(polygonize(unary_union([LineString(m["xy"]) for m in e["members"] if len(m["xy"]) > 1 and (m["role"] or "outer") == r] or [LineString()]))) for r in ("outer", "inner")}
    return unary_union(g["outer"]).difference(unary_union(g["inner"])) if g["outer"] else Polygon()
def polys(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.geom_type == "Polygon" and p.area > .05]
say("map features", len(E))

W = {"motorway": 11, "trunk": 11, "primary": 10, "secondary": 9, "tertiary": 9, "residential": 8, "living_street": 7, "unclassified": 7, "motorway_link": 6, "trunk_link": 6, "primary_link": 6, "secondary_link": 6, "tertiary_link": 6,
     "service": 4.6, "track": 3, "footway": 2, "path": 1.8, "cycleway": 2.6, "steps": 2, "pedestrian": 4, "bridleway": 1.8}
BIG = ("motorway", "trunk", "primary", "secondary", "tertiary"); MAIN = BIG + ("residential", "living_street", "unclassified"); SOFT = ("footway", "cycleway", "path", "steps")
def area_kind(t):
    lu, na, le, am = t.get("landuse"), t.get("natural"), t.get("leisure"), t.get("amenity")
    if na == "water" or t.get("waterway") == "riverbank" or lu in ("basin", "reservoir"): return "water"
    if am in ("parking", "parking_space"): return am
    if t.get("aeroway") in ("apron", "helipad"): return "apron"
    if na == "wood" or lu == "forest": return "wood"
    if na in ("sand", "beach") or le == "swimming_pool" and False: return "sand"
    if na in ("wetland", "scrub"): return na
    if le == "swimming_pool": return "pool"
    if le == "pitch": return "pitch_hard" if t.get("sport") in ("tennis", "basketball", "skateboard", "pickleball") else "pitch"
    if le == "track" : return "track"
    if le in ("park", "garden", "dog_park", "stadium", "nature_reserve", "common", "golf_course") or lu in ("grass", "recreation_ground", "cemetery", "village_green", "meadow", "religious"): return "park"
    if le == "playground": return "playground"
    if lu in ("farmland", "farmyard"): return "farmland"
    if lu in ("commercial", "retail", "industrial", "railway", "brownfield", "construction"): return lu
    if lu in ("quarry", "landfill"): return "quarry"
    if t.get("highway") in ("footway", "pedestrian"): return "plaza"
roads, rails, areas, lines, named, bld, poi, streams = [], [], [], [], [], [], [], []; spans = dict(foot=[], road=[]); nodes_on = collections.defaultdict(list)
for e in E:
    t = e.get("tags", {}); ty = e["type"]
    if ty == "relation":
        g = rel_polys(e); k = area_kind(t)
        for p in polys(g):
            if "building" in t: bld.append((Polygon(p.exterior), t, e["id"]))
            elif k: areas.append((p, k))
        continue
    if ty == "node":
        if t.get("name") and any(k in t for k in ("shop", "amenity", "tourism", "historic")): poi.append((*e["xy"], t["name"]))
        continue
    p = e["xy"]; closed = len(p) > 3 and p[0] == p[-1]; hw = t.get("highway")
    if "building" in t or t.get("man_made") in ("silo", "storage_tank"):
        if closed: bld.append((Polygon(p), t, e["id"]))
    elif (hw in W or t.get("aeroway") in ("runway", "taxiway", "taxilane")) and t.get("area") != "yes" and len(p) > 1:
        air = t.get("aeroway"); hw = hw or air; ln = int(t["lanes"]) if t.get("lanes", "").isdigit() else 2
        w = (46 if air == "runway" else 16) if air else W[hw]
        if air and t.get("width", "").replace(".", "").isdigit(): w = float(t["width"])
        if "lanes" in t and hw in BIG: w = max(w, ln * 3.4 + (2.4 if ln == 2 else .6))
        if t.get("service") == "driveway": w = 3.4
        if t.get("service") == "parking_aisle": w = 6
        k = "crossing" if t.get("footway") == "crossing" else "sidewalk" if t.get("footway") == "sidewalk" else hw
        soft = hw in SOFT; up = t.get("bridge") not in (None, "no") or (soft and t.get("layer", "0") in ("1", "2", "3"))
        g = LineString(p); r = dict(k=k, w=w, n=t.get("name", ""), u=int(t.get("surface") in ("unpaved", "gravel", "dirt", "grass", "rock", "ground", "fine_gravel", "compacted") or hw == "track"), ln=ln, o=int(t.get("oneway") == "yes"), m=int(hw.replace("_link", "") in MAIN))
        if t.get("tunnel") in ("yes", "building_passage") and soft: continue
        roads.append((g, r))
        if up and not air: spans["foot" if soft else "road"].append((p, w)); r["b"] = 1
        if t.get("name") and hw in MAIN:
            named.append((g, t["name"], w, hw))
            for i, nd in enumerate(e["nodes"]): nodes_on[nd].append((t["name"], p, i, w))
    elif t.get("railway") in ("rail", "siding") and len(p) > 1: rails.append(LineString(p))
    elif t.get("man_made") == "pier": areas.append((Polygon(p), "pier")) if closed else lines.append((LineString(p), "pier"))
    elif t.get("barrier") in ("fence", "hedge", "wall") and len(p) > 1: lines.append((LineString(p), t["barrier"]))
    elif t.get("waterway") in ("stream", "river", "drain", "ditch", "canal") and t.get("tunnel") is None and len(p) > 1: streams.append((LineString(p), 5 if t["waterway"] == "river" else 2 if t["waterway"] == "stream" else 1.2))
    elif closed and area_kind(t): areas.append((Polygon(p), area_kind(t)))
areas = [(q, k) for p, k in areas for q in polys(p if p.is_valid else make_valid(p))]
ORDER = ["farmland", "wood", "scrub", "wetland", "railway", "industrial", "brownfield", "construction", "quarry", "commercial", "retail", "park", "sand", "water", "plaza", "apron", "parking", "parking_space", "track", "pitch", "pitch_hard", "playground", "pool"]
areas.sort(key=lambda a: ORDER.index(a[1]) if a[1] in ORDER else 99)
ZONES = ("commercial", "retail", "industrial", "railway", "brownfield"); zon = [a for a in areas if a[1] in ZONES]; ztree = STRtree([a[0] for a in zon])
def zone_at(x, z): h = ztree.query(Point(x, z), "intersects"); return zon[min(h)][1] if len(h) else ""
ntree = STRtree([g for g, *_ in named])
def near_road(x, z):
    i = ntree.nearest(Point(x, z)); g, n, w, _ = named[i]; c = g.interpolate(g.project(Point(x, z))); return c.x, c.y, n, w, g.distance(Point(x, z))
bpt = STRtree([Point(b[0].exterior.coords[0]) for b in bld]); stree = STRtree([g for g, r in roads if r["k"] == "sidewalk"])
for g, r in roads:   # street character: sidewalks only where there are houses, none where they are already mapped
    if not r["m"]: continue
    m = g.interpolate(.5, normalized=True); town = len(bpt.query(m.buffer(70))) >= 6
    r["c"] = int(zone_at(m.x, m.y) in ("commercial", "retail")); r["s"] = int(town and not r["u"] and r["k"] in ("secondary", "tertiary", "residential", "primary") and not len(stree.query(m.buffer(18), "intersects"))); r["rural"] = int(not town)

# lake: low ground connected to open water, found on a 4 m grid
low = ((DTM[::4, ::4] < round((LAKE + .16 - 100) * 100))); lab, _ = ndi.label(ndi.binary_opening(low)); size = np.bincount(lab.ravel()); size[0] = 0; lake4 = np.isin(lab, np.nonzero(size > 3000)[0]); lake_near = ndi.distance_transform_edt(~lake4) * 4
say("roads", len(roads), "buildings", len(bld), "areas", len(areas), "lake km2", round(lake4.sum() * 16e-6, 1))

# ---------- bridges ----------
decks = []
for kind, l in spans.items():   # LiDAR ground data leaves bridges out, so they become decks at surface height
    if not l: continue
    wd = {}
    for p, w in l: wd.setdefault(w if kind == "road" else 0, []).append((p, w))
    chains = [(c, max(w for p, w in v if LineString(p).distance(c) < .1)) for v in wd.values() for m in [linemerge([p for p, w in v]) if len(v) > 1 else LineString(v[0][0])] for c in (m.geoms if hasattr(m, "geoms") else [m])]; ct = STRtree([c for c, w in chains])
    for ci, (c, w) in enumerate(chains):
        n = max(2, int(c.length / 2) + 1); q = [c.interpolate(a) for a in np.linspace(0, c.length, n)]; q = [(a.x, a.y) for a in q]
        if not all(inside(*a, 40) for a in q): continue
        at = lambda x, z: sample(DSM, x, z); gr = lambda x, z: max(sample(DTM, x, z), LAKE - .3)
        free = [all(o == ci for o in ct.query(Point(e).buffer(.5), "intersects")) for e in (q[0], q[-1])]
        if kind == "road":
            for e, f in ((0, 1), (-1, -2)):
                if not free[e]: continue
                d = (q[e][0] - q[f][0], q[e][1] - q[f][1]); L = math.hypot(*d) or 1; x = (q[e][0] + d[0] / L * 5, q[e][1] + d[1] / L * 5); q = [x] + q if e == 0 else q + [x]
            a, b = [gr(*q[e]) if free[e] else at(*q[e]) for e in (0, -1)]; S = np.linspace(0, 1, len(q)); hs = a + (b - a) * S
            mid = np.percentile([at(*v) - h for v, h in zip(q[2:-2], hs[2:-2])], 25) if len(q) > 6 else 0
            hs = hs + np.clip(mid, 0, 10) * np.clip(np.minimum(S, 1 - S) * 5, 0, 1)
        else:
            hs = ndi.gaussian_filter1d(ndi.median_filter([at(*v) for v in q], 9, mode="nearest"), 2.5, mode="nearest")
            if len(hs) > 30: k = int(np.argmax(hs)); hs = np.r_[np.maximum.accumulate(hs[:k+1]), np.maximum.accumulate(hs[:k:-1])[::-1]]
        run = np.r_[0, np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(q[:-1], q[1:])])]; hs = np.array(hs)
        if free[0]: hs = np.minimum(hs, gr(*q[0]) + .45 * run)
        if free[1]: hs = np.minimum(hs, gr(*q[-1]) + .45 * (run[-1] - run))
        hs = np.maximum(hs, [gr(*v) for v in q]) + .06
        for i in range(1, len(hs)): hs[i] = min(hs[i], hs[i-1] + .45 * (run[i] - run[i-1]))
        for i in range(len(hs) - 2, -1, -1): hs[i] = min(hs[i], hs[i+1] + .45 * (run[i+1] - run[i]))
        m = q[len(q) // 2]; decks.append((chunk_of(*m), dict(w=w + (.6 if kind == "foot" else 4), p=[[r1(a), r1(b), r2(h)] for (a, b), h in zip(q, hs)], r=1, road=int(kind == "road"))))
for g, k in areas:
    if k == "pier": c = [r1(v) for q in list(g.exterior.coords)[:-1] for v in q]; decks.append((chunk_of(g.centroid.x, g.centroid.y), dict(a=c, y=r2(LAKE + .75))))
for g, k in lines:
    if k == "pier": m = g.interpolate(.5, normalized=True); decks.append((chunk_of(m.x, m.y), dict(w=2.4, p=[[r1(a), r1(b), r2(LAKE + .75)] for a, b in g.coords], r=0)))
areas = [a for a in areas if a[1] != "pier"]; lines = [a for a in lines if a[1] != "pier"]

# ---------- corners, signals, lamps, places ----------
corners, signal, lamps, places, labels = [], [], [], [], []; grid = collections.defaultdict(list)
def crowded(g, x, z, r):
    i, j = int(x // 30), int(z // 30)
    if any(math.hypot(x - a, z - b) < r for u in (i-1, i, i+1) for v in (j-1, j, j+1) for a, b in g[u, v]): return True
    g[i, j].append((x, z)); return False
for nd, l in nodes_on.items():
    nm = {}
    for n, p, i, w in l:
        q = p[i + 1] if i + 1 < len(p) else p[i - 1]; d = (q[0] - p[i][0], q[1] - p[i][1]); L = math.hypot(*d) or 1; nm.setdefault(n, (d[0] / L, d[1] / L, w)); pt = p[i]
    if len(nm) < 2 or not inside(*pt) or crowded(grid, *pt, 14): continue
    (n1, a), (n2, b) = list(nm.items())[:2]; ox = a[0] * (b[2] / 2 + 1.6) + b[0] * (a[2] / 2 + 1.6); oz = a[1] * (b[2] / 2 + 1.6) + b[1] * (a[2] / 2 + 1.6)
    corners.append([r1(pt[0] + ox), r1(pt[1] + oz), n1, r2(math.atan2(a[1], a[0])), n2, r2(math.atan2(b[1], b[0]))]); places.append([n1 + " & " + n2, *pt, "corner"])
sg = collections.defaultdict(list)
for e in E:
    t = e.get("tags", {})
    if e["type"] == "node":
        x, z = e["xy"]
        if not inside(x, z): continue
        if t.get("highway") == "street_lamp": lamps.append([r1(x), r1(z)])
        if t.get("highway") == "traffic_signals" and not crowded(sg, x, z, 22):
            g, _, w, _ = named[ntree.nearest(Point(x, z))]; s = g.project(Point(x, z)); a, b = g.interpolate(max(s - 4, 0)), g.interpolate(min(s + 4, g.length)); signal.append([r1(x), r1(z), r2(math.atan2(b.y - a.y, b.x - a.x)), w])
        if t.get("name") and any(k in t for k in ("shop", "amenity", "tourism", "historic", "leisure")): places.append([t["name"], x, z, "place"])
        if t.get("place") in ("suburb", "neighbourhood", "quarter", "village", "hamlet", "locality", "city", "town") and t.get("name"): places.append([t["name"], x, z, "place"]); labels.append([t["name"], round(x), round(z), t["place"]])
        if t.get("addr:housenumber") and t.get("addr:street"): places.append([t["addr:housenumber"] + " " + t["addr:street"], x, z, "address"])
    elif e["type"] == "way" and t.get("name") and "building" not in t and "highway" not in t and any(k in t for k in ("leisure", "amenity", "landuse", "tourism", "aeroway", "natural")):
        p = Polygon(e["xy"]) if len(e["xy"]) > 3 else None
        if p: q = make_valid(p).representative_point(); places.append([t["name"], q.x, q.y, "place"])
streets = {}
for g, n, w, hw in named:   # one label per kilometre or so of each street
    m = g.interpolate(.5, normalized=True); k = (n, int(m.x // 900), int(m.y // 900))
    if k not in streets or g.length > streets[k][0]: a, b = g.interpolate(.45, normalized=True), g.interpolate(.55, normalized=True); streets[k] = (g.length, [n, round(m.x), round(m.y), r2(math.atan2(b.y - a.y, b.x - a.x)), int(hw in BIG)])
del E; say("decks", len(decks), "corners", len(corners), "signals", len(signal))

# ---------- per chunk ----------
def bucket(l, xz):
    d = collections.defaultdict(list)
    for a in l: d[chunk_of(*xz(a))].append(a)
    return d
bk = bucket(corners, lambda a: a[:2]), bucket(signal, lambda a: a[:2]), bucket(lamps, lambda a: a[:2])
bt_, seen = collections.defaultdict(list), set()
for P, t, i in bld:
    P = max(polys(P if P.is_valid else make_valid(P)), key=lambda a: a.area, default=None)
    if P is None or P.area < 5: continue
    c = P.centroid; key = (round(c.x), round(c.y), round(P.area / 4))
    if key in seen or not inside(c.x, c.y): continue
    seen.add(key); bt_[chunk_of(c.x, c.y)].append((P, t, i))
poi_d = collections.defaultdict(list)
for q in poi: poi_d[int(q[0] // 100), int(q[1] // 100)].append(q)
TR = {k: STRtree([a[0] for a in l]) for k, l in (("roads", roads), ("areas", areas), ("lines", lines), ("streams", streams))}; TR["rails"] = STRtree(rails)
def window(poly, pad=1):
    a, b, c, d = poly.bounds; return max(int(a - ox) - pad, 0), max(int(b - oz) - pad, 0), min(int(c - ox) + pad + 1, N), min(int(d - oz) + pad + 1, N)
def cells(poly):
    x0, z0, x1, z1 = window(poly); X, Z = np.meshgrid(np.arange(x0, x1) + ox + .5, np.arange(z0, z1) + oz + .5)
    m = contains_xy(poly, X, Z); return X[m], Z[m], dsm[z0:z1, x0:x1][m]
def polys(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.geom_type == "Polygon" and p.area > .05]
def halfplane(poly, a, b, c):
    """part of poly where a*x + b*z + c >= 0"""
    L = math.hypot(a, b)
    if L < 1e-9: return poly if c >= 0 else Polygon()
    a, b, c = a / L, b / L, c / L; cx, cz = poly.centroid.x, poly.centroid.y; d = a * cx + b * cz + c; px, pz = cx - a * d, cz - b * d; R = 500
    return poly.intersection(Polygon([(px - b * R, pz + a * R), (px + b * R, pz - a * R), (px + b * R + a * R, pz - a * R + b * R), (px - b * R + a * R, pz + a * R + b * R)]))
def emit_roof(poly, planes, bid, kind):
    for i, P in enumerate(planes):
        g = poly
        for j, Q in enumerate(planes):
            if i != j and not g.is_empty: g = halfplane(g, Q[0] - P[0], Q[1] - P[1], Q[2] - P[2])
        for p in polys(g):
            p = p.simplify(.01); rings = [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
            v = np.vstack(rings); ends = np.cumsum([len(r) for r in rings]).astype("u4")
            tri = earcut.triangulate_float64(v, ends).reshape(-1, 3)
            for t in tri:
                q = v[t]
                if (q[1,0]-q[0,0])*(q[2,1]-q[0,1]) - (q[1,1]-q[0,1])*(q[2,0]-q[0,0]) > 0: q = q[::-1]   # face up
                for x, z in q: roofs.extend((x, P[0] * x + P[1] * z + P[2], z))
                roofs.append(bid * 8 + kind)
def emit_walls(poly, planes, base, bid, style, face=None):
    c = np.array(poly.exterior.coords)
    if poly.exterior.is_ccw: c = c[::-1]
    h = lambda x, z: min(p[0] * x + p[1] * z + p[2] for p in planes)
    out = []
    for (x1, z1), (x2, z2) in zip(c[:-1], c[1:]):
        L = math.hypot(x2 - x1, z2 - z1)
        if L < .15: continue
        cut = {0., 1.}
        for i in range(len(planes)):
            for j in range(i):
                d = [planes[i][k] - planes[j][k] for k in range(3)]; a = d[0]*x1+d[1]*z1+d[2]; b = d[0]*x2+d[1]*z2+d[2]
                if a * b < 0: cut.add(a / (a - b))
        cut = sorted(cut); front = face(x1, z1, x2, z2, L) if face else 0
        for s, t in zip(cut[:-1], cut[1:]):
            if t - s < 1e-3: continue
            a = (x1+(x2-x1)*s, z1+(z2-z1)*s); b = (x1+(x2-x1)*t, z1+(z2-z1)*t)
            walls.extend((*a, *b, base, max(h(*a), base + .1), max(h(*b), base + .1), L, s * L, bid * 32 + style * 2 + front))
        out.append((x1, z1, x2, z2, L, front))
    return out
def fit(x, z, y, poly):
    """best of flat / gable / hip / shed for the LiDAR points, as a min() of planes"""
    r = poly.minimum_rotated_rectangle
    if r.geom_type != "Polygon": return [(0, 0, float(np.median(y)))], 0, 9, 9
    q = np.array(r.exterior.coords); a, b = q[1] - q[0], q[2] - q[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    A, B = np.hypot(*a) / 2, np.hypot(*b) / 2; u = a / (2 * A); v = b / max(2 * B, .01); c = q[:4].mean(0)
    U = (x - c[0]) * u[0] + (z - c[1]) * u[1]; V = (x - c[0]) * v[0] + (z - c[1]) * v[1]
    def solve(f):
        w = np.ones(len(y), bool)
        for _ in range(4):
            M = np.c_[np.ones(w.sum()), f[w]]; k = np.linalg.lstsq(M, y[w], rcond=None)[0]; res = y - k[0] - k[1] * f
            w = np.abs(res - np.median(res)) <= max(np.percentile(np.abs(res), 78), .15)
            if w.sum() < 6: break
        return k, float(np.percentile(np.abs(res), 65))
    med = float(np.percentile(y, 45)); flat = float(np.percentile(np.abs(y - med), 65)); best = (flat * .8 - .06, [(0, 0, med)], 0, flat)
    pl = lambda d, s, h, o: (d[0] * s, d[1] * s, h - s * (d[0] * c[0] + d[1] * c[1]) - s * o)   # h + s*(d.(p-c) - o)
    for o in (0, -.8, .8):
        for d, f, w in ((v, np.abs(V - o), B), (u, np.abs(U - o), A)):
            k, e = solve(f); s = -k[1]
            if .12 < s < 1.5 and s * w < 7 and e < best[0]: best = (e, [pl(d, -s, k[0], o), pl(d, s, k[0], o)], 1, e)
    k, e = solve(np.maximum(np.abs(V), np.abs(U) - (A - B))); s = -k[1]
    if .15 < s < 1.5 and s * B < 7 and e + .03 < best[0]:
        best = (e, [pl(v, -s, k[0], 0), pl(v, s, k[0], 0), pl(u, -s, k[0] + s * (A - B), 0), pl(u, s, k[0] + s * (A - B), 0)], 2, e)
    for d, f in ((v, V), (u, U)):
        k, e = solve(f)
        if .08 < abs(k[1]) < .6 and e + .06 < best[0]: best = (e, [pl(d, k[1], k[0], 0)], 3, e)
    return best[1], best[2], best[3], flat
def steps(poly, base, level, bid, style, depth, face):
    """flat roof with taller blocks standing on it"""
    x0, z0, x1, z1 = window(poly); X, Z = np.meshgrid(np.arange(x0, x1) + ox + .5, np.arange(z0, z1) + oz + .5)
    m = contains_xy(poly, X, Z); y = dsm[z0:z1, x0:x1]
    core = y[m]
    if len(core) < 4: return
    top = float(np.percentile(core, 30)) if level is None else level; top = max(top, base + 2.3)
    P = [(0, 0, top)]; f = emit_walls(poly, P, base, bid, style, face); emit_roof(poly, P, bid, 0)
    if depth < 4:
        hi = ndi.binary_opening(m & (y > top + 2.4), np.ones((3, 3)))
        L, n = ndi.label(hi)
        for i in range(1, n + 1):
            k = L == i
            if k.sum() < 16: continue
            g = [Polygon(s["coordinates"][0]) for s, v in features.shapes(k.astype("u1"), k, transform=(1, 0, x0 + ox, 0, 1, z0 + oz)) if v == 1]
            if not g: continue
            g = max(g, key=lambda a: a.area); r = g.minimum_rotated_rectangle
            g = r if g.area / max(r.area, 1) > .72 else g.simplify(1.5)
            for q in polys(make_valid(g.intersection(poly.buffer(-.05)))):
                if q.area > 12: steps(q, top, None, bid, style, depth + 1, None)
    return f

COL = dict(farmland=(150, 156, 88), wood=(84, 102, 58), scrub=(116, 130, 76), wetland=(108, 122, 84), railway=(139, 132, 112), industrial=(143, 139, 125), brownfield=(141, 139, 108), construction=(147, 138, 120), quarry=(160, 148, 124), commercial=(139, 138, 133), retail=(139, 138, 133), park=(111, 143, 75), sand=(196, 180, 138), water=(38, 74, 92), plaza=(170, 165, 155), apron=(128, 129, 130), parking=(95, 97, 99), track=(140, 84, 66), pitch=(100, 149, 74), pitch_hard=(79, 125, 108), playground=(195, 168, 120), pool=(70, 150, 170))
def pictures(rd, ar, rl, st, P, water, chm):
    """5 m pictures of the chunk: as seen from the air (for distant ground) and as a flat map"""
    air, flat = Image.new("RGB", (C, C), (116, 141, 76)), Image.new("RGB", (C, C), (207, 209, 186)); a, f = ImageDraw.Draw(air), ImageDraw.Draw(flat); q = lambda g: [(x - ox - M, z - oz - M) for x, z in g.coords]
    for g, k in ar:
        if k == "parking_space": continue
        a.polygon(q(g.exterior), fill=COL[k])
        if k in ("park", "wood", "pitch", "water"): f.polygon(q(g.exterior), fill=(63, 104, 126) if k == "water" else (169, 191, 134))
    for g, w in st: a.line(q(g), fill=(60, 84, 84), width=max(1, int(w))); f.line(q(g), fill=(99, 140, 160), width=3)
    for g in rl: a.line(q(g), fill=(110, 101, 90), width=4); f.line(q(g), fill=(107, 98, 89), width=3)
    for big in (0, 1, 2):
        for g, r in rd:
            if r["m"] and big == (2 if r["k"] in BIG else 1) or not r["m"] and r["k"] in ("service", "runway", "taxiway", "taxilane") and not big:
                a.line(q(g), fill=(143, 136, 119) if r["u"] else (98, 100, 103), width=max(3, round(r["w"]))); f.line(q(g), fill=(240, 191, 107) if r["k"] in BIG else (255, 255, 255), width=round(r["w"] * 1.3) + 4 if r["m"] else max(4, round(r["w"])))
    for p in P:
        i = hsh(p.bounds) % 4; a.polygon(q(p.exterior), fill=((92, 86, 80), (110, 104, 97), (84, 76, 70), (128, 124, 117))[i]); f.polygon(q(p.exterior), fill=(139, 125, 111))
    air, flat = np.array(air).astype("f4"), np.array(flat); wt = water[M:-M, M:-M]; ch = chm[M:-M, M:-M]
    g = np.clip((ch - 2) / 2.5, 0, 1)[..., None]; v = (.82 + .36 * np.clip(ndi.gaussian_filter(ch, 1) / 22, 0, 1))[..., None]; air = air * (1 - g) + np.array((66, 88, 44)) * v * g; air[wt] = (38, 74, 92); flat[wt] = (63, 104, 126)
    return [np.array(Image.fromarray(np.clip(i, 0, 255).astype("u1")).resize((C // 5, C // 5), Image.LANCZOS)) for i in (air, flat)]
def rings(g): return [[r1(v) for p in list(r.coords)[:-1] for v in p] for r in (g.exterior, *g.interiors)]
def pack(head, arrays):
    at = 0; idx = {}; out = []
    for k, a in arrays.items():
        b = a.tobytes(); idx[k] = [a.dtype.str[1:], at, a.size]; b += b"\0" * (-len(b) % 4); out.append(b); at += len(b)
    j = json.dumps(dict(head, bin=idx), separators=(",", ":"), ensure_ascii=False).encode(); j += b" " * (-len(j) % 4)
    return np.array([len(j)], "<u4").tobytes() + j + b"".join(out)
def chunk(key):
    global ox, oz, dsm, walls, roofs
    i, j = key; x0, z0 = X0 + i * C, Z0 + j * C; ox, oz = x0 - M, z0 - M; stats = collections.Counter(); rng = np.random.default_rng(i * 1000 + j)
    u, v = i * C - M, j * C - M; dtm = height(DTM, v, v + N, u, u + N); dsm = height(DSM, v, v + N, u, u + N); dsm = np.where(dsm < 150, dtm, dsm)
    jj, ii = np.clip((np.arange(N) + v) // 4, 0, lake4.shape[0] - 1), np.clip((np.arange(N) + u) // 4, 0, lake4.shape[1] - 1)
    water = (dtm < LAKE + .16) & ndi.binary_dilation(lake4[np.ix_(jj, ii)], iterations=5); water = ndi.binary_opening(water, iterations=1)
    chm = np.clip(dsm - dtm, 0, None); bed = np.where(water, LAKE - .25 - np.clip(ndi.distance_transform_edt(water) * .18, 0, 3), np.maximum(dtm, LAKE + .1)); sm = ndi.gaussian_filter(bed, .8); ter = sm[::2, ::2]
    def ground(x, z):
        a = min(max((x - ox) / 2, 0), N / 2 - 1.01); b = min(max((z - oz) / 2, 0), N / 2 - 1.01); p, q = int(a), int(b); a -= p; b -= q
        return float((ter[q, p] * (1 - a) + ter[q, p + 1] * a) * (1 - b) + (ter[q + 1, p] * (1 - a) + ter[q + 1, p + 1] * a) * b)
    cell = box(x0, z0, x0 + C, z0 + C); wide = cell.buffer(30, join_style="mitre")
    hit = lambda k, l, b=wide: [l[a] for a in sorted(TR[k].query(b, "intersects"))]
    rd = hit("roads", roads); rl = [g for r in hit("rails", rails) for m in [r.intersection(wide)] for g in (m.geoms if hasattr(m, "geoms") else [m]) if g.geom_type == "LineString"]; st = hit("streams", streams)
    ar = []
    for g, k in hit("areas", areas, cell.buffer(4, join_style="mitre")):
        g = g.intersection(wide) if g.area > 4000 else g
        ar += [(p, k) for p in polys(g)]
    # buildings
    walls, roofs, foot, signs, places, shapes, tall = [], [], [], [], [], [], []; bmask = np.zeros((N, N), bool)
    for P, t, oid in bt_.get(key, []):
        P = P.simplify(.12); cx, cz = P.centroid.x, P.centroid.y; g = [ground(*p) for p in P.exterior.coords]; base = min(g) - .3; gm = float(np.median(g))
        core = P.buffer(-.8); core = P if core.is_empty or core.area < 8 else core; x, z, y = cells(core)
        if len(y) < 4: x, z, y = cells(P.buffer(.5))
        rise = float(np.median(y)) - gm if len(y) else 0
        if rise < 1.2:
            if P.area >= 30: stats["not in LiDAR"] += 1; continue
            y = np.full_like(y, gm + 2.4); rise = 2.4
        bid = len(foot); bt = t.get("building", t.get("man_made")); zone = zone_at(cx, cz); G = P.buffer(4)
        hits = [q for a in range(int(G.bounds[0] // 100), int(G.bounds[2] // 100) + 1) for b in range(int(G.bounds[1] // 100), int(G.bounds[3] // 100) + 1) for q in poi_d.get((a, b), ()) if G.contains(Point(q[0], q[1]))]
        biz = bool(any(k in t for k in ("shop", "amenity", "tourism", "leisure")) or hits or bt in ("retail", "commercial", "office", "school", "hospital", "public", "university", "college", "train_station", "church", "hotel", "civic", "government"))
        shore = lake_near[min(max(int(cz - Z0) // 4, 0), lake4.shape[0] - 1), min(max(int(cx - X0) // 4, 0), lake4.shape[1] - 1)]; top = float(np.percentile(y, 90)) - gm
        # wall styles: 0 siding house, 1 shed/garage, 2 brick, 3 stucco, 4 concrete, 5 metal, 6 glass/condo, 7 blank concrete (elevators)
        if bt in ("silo",) or top > 24 and zone in ("industrial", "railway", "brownfield", "") and shore < 300 and bt not in ("apartments", "residential", "hotel") and not biz: st_ = 7
        elif bt == "storage_tank": st_ = 5
        elif bt == "apartments" and rise > 14: st_ = 6
        elif zone in ("industrial", "railway") and P.area > 120 or bt in ("industrial", "warehouse", "hangar", "barn", "farm_auxiliary"): st_ = 5
        elif P.area < 62 and rise < 5.2 and not biz: st_ = 1
        elif biz or zone in ("commercial", "retail") or P.area > 330: st_ = (5 if not biz and not zone and len(bpt.query(P.buffer(90))) < 8 else 6 if rise > 30 else (2, 2, 2, 3, 3, 4)[hsh(oid) % 6]) if P.area > 70 or biz else 0
        else: st_ = 0 if hsh(oid) % 9 else 2
        def face(x1, z1, x2, z2, L, st=st_):
            if st in (0, 1, 5, 7) or L < 4 or not (biz or zone in ("commercial", "retail")): return 0
            mx, mz = (x1 + x2) / 2, (z1 + z2) / 2; rx, rz, _, w, d = near_road(mx, mz); nx, nz = -(z2 - z1) / L, (x2 - x1) / L
            return int(d < w / 2 + 14 and ((rx - mx) * nx + (rz - mz) * nz) > .55 * d)
        planes, kind, err, flat = fit(x, z, y, P) if len(y) > 8 else ([(0, 0, float(np.median(y)))], 0, 0, 0)
        if kind and P.area > 450 and not (err < .55 and flat > .8): kind = 0
        if kind and min(min(p[0]*a + p[1]*b + p[2] for p in planes) for a, b in P.exterior.coords) < gm + 1.9: kind = 0
        w0, r0 = len(walls), len(roofs)
        if kind:
            f = emit_walls(P, planes, base, bid, st_, face); emit_roof(P.buffer(.4, join_style="mitre", mitre_limit=2) if st_ in (0, 1) else P, planes, bid, 1)
        elif P.area > 90: f = steps(P, base, None, bid, st_, 0, face)
        else: planes = [(0, 0, max(float(np.percentile(y, 45)), gm + 2.2))]; f = emit_walls(P, planes, base, bid, st_, face); emit_roof(P, planes, bid, 0)
        if top > 13 or P.area > 2500: tall.append((w0, len(walls), r0, len(roofs)))
        foot.append([r1(c) for q in list(P.exterior.coords)[:-1] for c in q]); shapes.append(P); stats["buildings"] += 1
        names = list(dict.fromkeys(([t["name"]] if t.get("name") else []) + [q[2] for q in hits]))[:4]
        if names and f:
            x1, z1, x2, z2, L, fr = max(f, key=lambda a: a[4] + 100 * a[5]); nx, nz = -(z2 - z1) / L, (x2 - x1) / L
            for n, nme in enumerate(names):
                s = (n + .5) / len(names); w = min(L / len(names) * .9, max(2.2, len(nme) * .42), 11); px, pz = x1 + (x2 - x1) * s, z1 + (z2 - z1) * s
                signs.append([nme, r2(px + nx * .12), r2(min(ground(px + nx, pz + nz) + 3.35, gm + max(rise - .6, 2))), r2(pz + nz * .12), r2(nx), r2(nz), r2(w)])
        if t.get("name"): places.append([t["name"], cx, cz, "place"])
        if t.get("addr:housenumber") and t.get("addr:street"): places.append([t["addr:housenumber"] + " " + t["addr:street"], cx, cz, "address"])
    for a in bpt.query(wide): # also hides roofs of neighbouring chunks from the tree finder
        P = bld[a][0]
        if P.is_valid: a, b, c, d = window(P, 2); X, Z = np.meshgrid(np.arange(a, c) + ox + .5, np.arange(b, d) + oz + .5); bmask[b:d, a:c] |= contains_xy(P.buffer(1.2), X, Z)
    # trees
    wp = np.zeros((N, N), bool); road_d = np.zeros((N, N), bool)
    for l, o in (([g for g, k in ar if k == "water"], wp), ([g.buffer(r["w"] / 2 - .5) for g, r in rd if r["m"]], road_d)):
        for g in l:
            for p in polys(g.intersection(wide)): a, b, c, d = window(p); X, Z = np.meshgrid(np.arange(a, c) + ox + .5, np.arange(b, d) + oz + .5); o[b:d, a:c] |= contains_xy(p, X, Z)
    c = np.where(bmask | water | wp, 0, chm); op = ndi.grey_opening(c, footprint=np.array([[0,1,0],[1,1,1],[0,1,0]], bool)); s = ndi.gaussian_filter(op, .7)
    pk = (s > 2.8) & (s < 38) & (((s == ndi.maximum_filter(s, 5)) & (s < 9)) | (s == ndi.maximum_filter(s, 7))); pk[:M] = pk[-M:] = False; pk[:, :M] = pk[:, -M:] = False
    trees = []; pj, pi = np.nonzero(pk); per = rng.permutation(len(pj)); pj, pi = pj[per], pi[per]; tile = (pj - M) // 200 * 4 + (pi - M) // 200; total = np.bincount(tile, minlength=16); used = np.zeros(16, int); ang = np.arange(8) * math.pi / 8
    for b, a, k in zip(pj, pi, tile):
        if used[k] >= 520: continue      # thick bush: keep an even sample with wider crowns
        h = s[b, a]; q = lambda t, r: c[int(round(b + math.sin(t) * r)), int(round(a + math.cos(t) * r))] / h
        al = [min(q(t, 4), q(t + math.pi, 4)) for t in ang]; n = int(np.argmax(al)); p = ang[(n + 4) % 8]
        if al[n] > .55 and max(q(p, 3), q(p + math.pi, 3)) < .35: stats["wire points skipped"] += 1; continue
        if road_d[b, a]: continue
        rad = float(np.mean([next((r for r in range(1, 7) if q(t, r) < .5), 7) for t in np.arange(8) * math.pi / 4]))
        if rad < 1.3: continue
        used[k] += 1; grow = min(1.5, max(1, math.sqrt(total[k] / 620))); trees.append((k, (a - M + .5) * 10, (b - M + .5) * 10, h * 100, min(max(rad, 1.2), 6.5) * grow * 100, int(rad / h < .33 and h > 4)))
    trees.sort(key=lambda t: t[0]); trees = np.array(trees or np.zeros((0, 6))).round().astype("<u2"); stats["trees"] = len(trees)
    air, flat = pictures(rd, ar, rl, st, shapes, water, chm * ~bmask)
    nodes = ter[M // 2 - 1:M // 2 + C // 2 + 2, M // 2 - 1:M // 2 + C // 2 + 2]; L_ = lambda g: [r1(v) for p in g.coords for v in p]
    head = dict(i=i, j=j, wet=int(water[M:-M, M:-M].any()), roads=[dict(r, p=L_(g)) for g, r in rd], rails=[L_(g) for g in rl], areas=[dict(k=k, p=rings(g)) for g, k in ar], streams=[dict(w=w, p=L_(g)) for g, w in st],
        lines=[dict(k=k, p=L_(g)) for g, k in hit("lines", lines, cell) if chunk_of(g.coords[0][0], g.coords[0][1]) == key], decks=[d for k, d in decks if k == key], foot=foot, signs=signs, corners=bk[0].get(key, []), signals=bk[1].get(key, []), lamps=bk[2].get(key, []))
    walls, roofs = np.array(walls, "<f4"), np.array(roofs, "<f4")
    raw = pack(head, dict(ter=np.round((nodes - 170) * 100).clip(0).astype("<u2"), trees=trees, walls=walls, roofs=roofs)); open(f"{OUT}c/{i}_{j}.bin.gz", "wb").write(gzip.compress(raw, 6))
    tw = [walls[a:b] for a, b, _, _ in tall]; tr = [roofs[c:d] for _, _, c, d in tall]
    np.savez_compressed(f"{META}{i}_{j}.npz", tw=np.concatenate(tw) if tw else walls[:0], tr=np.concatenate(tr) if tr else roofs[:0], air=air, flat=flat, mid=bed[M:-M, M:-M].reshape(C // 40, 40, C // 40, 40).mean((1, 3)).astype("f4"), places=json.dumps(places), stats=json.dumps(stats))
    return key, len(raw)
def run(key):
    try: return chunk(key)
    except Exception as ex: import traceback; traceback.print_exc(); return key, -1

# ---------- everything ----------
keys = [tuple(map(int, a.split("_"))) for a in sys.argv[1:]] or [(i, j) for j in range(NZ) for i in range(NX)]
keys.sort(key=lambda k: -len(bt_.get(k, []))); bad = []; total = 0
with get_context("fork").Pool(max(1, min(7, (os.cpu_count() or 2) - 1))) as pool:
    for n, (k, b) in enumerate(pool.imap_unordered(run, keys)):
        total += max(b, 0); bad += [k] if b < 0 else []
        if n % 25 == 24 or n + 1 == len(keys): say("chunks", n + 1, "/", len(keys), round(total / 1e6), "MB")
air, flat = np.zeros((NZ * C // 5, NX * C // 5, 3), "u1"), np.zeros((NZ * C // 5, NX * C // 5, 3), "u1"); air[:] = (84, 102, 58); flat[:] = (207, 209, 186)
mid = np.full((NZ * C // 40, NX * C // 40), 200., "f4"); tw, tr, ix, stats, have = [], [], [], collections.Counter(), []; a = b = 0; S = C // 5; K = C // 40
for j in range(NZ):
    for i in range(NX):
        f = f"{META}{i}_{j}.npz"
        if not os.path.exists(f): continue
        m = np.load(f); have.append([i, j]); air[j*S:(j+1)*S, i*S:(i+1)*S] = m["air"]; flat[j*S:(j+1)*S, i*S:(i+1)*S] = m["flat"]; mid[j*K:(j+1)*K, i*K:(i+1)*K] = m["mid"]; places += json.loads(str(m["places"])); stats.update(json.loads(str(m["stats"])))
        if len(m["tw"]): tw.append(m["tw"]); tr.append(m["tr"]); ix.append([i, j, a, len(m["tw"]), b, len(m["tr"])]); a += len(m["tw"]); b += len(m["tr"])
Image.fromarray(air).save(OUT + "air.jpg", quality=86); Image.fromarray(flat).quantize(64, dither=Image.Dither.NONE).save(OUT + "map.png", optimize=True)
np.round((mid - 170).clip(0) * 100).astype("<u2").tofile(OUT + "mid.bin"); np.round(np.clip(far - 170, 0, None) * 10).astype("<u2").tofile(OUT + "far.bin"); np.concatenate([*tw, *tr]).astype("<f4").tofile(OUT + "tall.bin")
final = {}; anyway = [g for g, r in roads if r['k'] not in ('runway', 'taxiway', 'taxilane', 'sidewalk', 'crossing')]; ways = STRtree(anyway)
for n, x, z, k in places:
    if not inside(x, z, 30): continue
    rx, rz, _, w, d = near_road(x, z)
    if d > 60:   # malls, campuses, parks: the closest driveway or path instead of a far street
        g = anyway[ways.nearest(Point(x, z))]; c = g.interpolate(g.project(Point(x, z)))
        if g.distance(Point(x, z)) < 400: rx, rz = c.x, c.y
    final.setdefault((n, k, 0 if k == "address" else round(x / 400), 0 if k == "address" else round(z / 400)), [n, k, r1(rx), r1(rz), r1(x), r1(z)])
json.dump(dict(x0=X0, z0=Z0, x1=X1, z1=Z1, C=C, nx=NX, nz=NZ, lake=LAKE, far=dict(n=700, x=-30000, z=-42000, d=120), tallWalls=a, tall=ix, have=have, labels=labels, streets=[s[1] for s in sorted(streets.values(), key=lambda s: -s[0]) if s[0] > 60],
    places=sorted(final.values(), key=lambda a: a[0])), open(OUT + "world.json", "w"), separators=(",", ":"), ensure_ascii=False)
say("done", dict(stats), "corners", len(corners), "signals", len(signal), "places", len(final), "failed chunks", bad)
