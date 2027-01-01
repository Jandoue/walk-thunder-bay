#!/bin/sh
# Run a data script inside the tools container: tools/py.sh tools/build.py
cd "$(dirname "$0")/.." && exec docker run --rm --cpus 3 --cpu-shares 128 -m 4g --memory-swap 4g -e GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR -e GDAL_HTTP_MAX_RETRY=4 -e GDAL_HTTP_TIMEOUT=60 -e PYTHONDONTWRITEBYTECODE=1 -e OPENBLAS_NUM_THREADS=1 -u "$(id -u):$(id -g)" -v "$PWD:/w" -w /w tbay-walk-tools python "$@"
