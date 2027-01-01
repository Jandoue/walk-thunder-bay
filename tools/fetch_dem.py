"""Clip NRCan LiDAR (1 m ground + surface) to city-wide rasters raw/dem/{dtm,dsm}.u16: uint16, (height - 100 m) * 100, 0 = no data.
Resumable: finished blocks are listed in raw/dem/done.txt. 'fetch_dem.py far' fetches the regional backdrop instead."""
import os, sys, numpy as np, rasterio
from concurrent.futures import ProcessPoolExecutor, as_completed
from rasterio.vrt import WarpedVRT
from rasterio.transform import from_origin
from rasterio.enums import Resampling
sys.path.insert(0, os.path.dirname(__file__)); from area import *
S = "/vsicurl/https://canelevation-dem.s3.ca-central-1.amazonaws.com/"
D = "raw/dem/"; W, Hh, B = X1 - X0, Z1 - Z0, 1600
def read(url, x, z, w, h, res, rs):
    with rasterio.open(S + url) as s, WarpedVRT(s, crs=CRS, transform=from_origin(x, -z, res, res), width=w, height=h, resampling=rs, nodata=-32767) as v: return v.read(1)
def block(job):
    k, i, j = job
    for attempt in range(4):
        try: a = read(f"hrdem-lidar/ON-ThunderBay_UTM16_2024-1m-{k}.tif", X0 + i * B, Z0 + j * B, B, B, 1, Resampling.bilinear); break
        except Exception:
            if attempt == 3: raise
    m = np.memmap(D + k + ".u16", "<u2", "r+", shape=(Hh, W)); m[j*B:(j+1)*B, i*B:(i+1)*B] = np.where(a < 101, 0, np.clip((a - 100) * 100, 1, 65535)).astype("u2"); m.flush(); return job, float((a < 101).mean())
if __name__ == "__main__":
    if sys.argv[1:] == ["far"]:
        a = read("mrdem-30/mrdem-30-dtm.tif", -30000, -42000, 700, 700, 120, Resampling.average); np.save(D + "far", a.astype("f4")); sys.exit()
    for k in ("dtm", "dsm"):
        if not os.path.exists(D + k + ".u16"): np.memmap(D + k + ".u16", "<u2", "w+", shape=(Hh, W)).flush()
    log = D + "done.txt"; done = set(open(log).read().split("\n")) if os.path.exists(log) else set()
    jobs = [(k, i, j) for j in range(Hh // B) for i in range(W // B) for k in ("dtm", "dsm") if f"{k} {i} {j}" not in done]
    with ProcessPoolExecutor(10) as ex, open(log, "a") as f:
        for n, r in enumerate(as_completed([ex.submit(block, j) for j in jobs])):
            (k, i, j), nan = r.result(); f.write(f"{k} {i} {j}\n"); f.flush(); print(n + 1, "/", len(jobs), k, i, j, f"no data {nan:.0%}", flush=True)
