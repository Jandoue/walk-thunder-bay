"""The mapped area. World axes: x = east, z = south, metres. Origin 48.436 N, 89.2175 W."""
CRS = "+proj=tmerc +lat_0=48.436 +lon_0=-89.2175 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m"
X0, Z0, X1, Z1 = -12800, -9600, 6400, 12800
C = 800                                   # chunk size
NX, NZ = (X1 - X0) // C, (Z1 - Z0) // C   # 24 x 28
