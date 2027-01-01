# public/buildings/*.json: buildings modelled from photos

One file per building, named after its address. Check with `node tools/buildings.js`. It replaces the generated building at load time, so a city rebuild never wipes it. Reload the page to see a change.
Metres everywhere. World axes: x east, z south. Compass: 0 north, 90 east. Colours are hex, as they look in daylight (not in shadow).

| Field | Meaning |
|---|---|
| `name`, `source` | address; where the picture came from, its date and viewpoint |
| `at` | [x, z] inside the footprint (from `tools/site.py`) |
| `also` | optional [[x, z]]: a point in the other half of a semi-detached house, to model both halves as one building |
| `footprint` | [[x,z],...] only when the map has no building there |
| `floor` | optional height above sea level of y = 0; default: ground along the first face |
| `walls` | `color`, `tex`, optional `foot` {`h`, `color`, `tex`} = different material up to height h |
| `roof` | `shape` gable, hip, shed, flat; `eave` height, `rise` to the ridge, `over` overhang, `color`, `tex`, `trim`; `across: true` turns the ridge, `flip` the shed, `parapet` for flat. **Leave `shape` out to keep the LiDAR walls and roof and only repaint them** (best for complicated buildings) |
| `faces` | named facades: `from` and `to` = footprint corners at the LEFT and RIGHT end seen from outside, and `items` |
| `paving` | `{k:"parking", p:[[x,z]...]}`; `top: true` also covers the grass strip beside the road; `{k:"stripes", from, to, n, len}` = stall lines, drawn to the left of from -> to |
| `objects` | free-standing posts and pylons: `at`, `size` [w,h,d], `facing` (degrees), `y`, `color`, `tex`, `signs` [{`s`,`y`,text...}], `solid: false` to walk through |

## The plot
`plot`: `from`, `to` = left and right corner of the front; `area` = [left, right, back, front] of the plot; `items`. It overrides the city's own trees, driveways, hydrants and poles inside `area`: what is not listed is gone. Without `plot` the city's best guess stays. A file with only `plot` and no `walls` keeps the generated house and just moves things around it.
Positions are [right, out] in metres: right from the front-left corner as seen from the street, out from the front wall towards the street (behind it is negative).
- `driveway`, `path`, `patio`, `garden`, `lawn`: `p` outline, `color`. Driveways and paths that reach the curb cross the grass strip; a driveway lowers the curb. `garden` has small plants: `flowers` colour, `plants: false` for none.
- `deck`: `p`, `h` above ground. `fence`: `p` line, `h`, `style` boards, picket, rail, chainlink. `hedge`: `p` line, `h`, `w`.
- `tree`: `at`, `h`, `r`, `type` leafy, conifer, birch, purple. `bush`: `at`, `h`, `r`. `hydrant`: `at`. `pole`: `at`, `type` wood or light, `turn` in degrees.

`tex`: plain, brick, siding, shingle, metal, glass, block, boards, concrete.

Items on a face: `s` [left, right] metres from the face's left end, `y` [bottom, top] above the floor, `out` distance off the wall, `repeat` {n, step}.
- `window`: `panes`, `frame`; `color` only for blinds or frosted glass. `door`: `frame`, `color`, `glass: false`.
- `sign`: `text` (string or list of lines), `sub` (smaller second line), `bg`, `fg`, `border`, `font`, `weight`.
- `gable`: small roofed entry; y top = its eave, `rise`, `out`, `back`, `roof`, `over` (front overhang), `trim` (colour of the sloped roof edge).
- anything else (`panel`, `mansard`, `canopy`, `lamp`, `pier`): a block with `color`, `tex`; `outTop` makes it slope.

Limits: tall or very large buildings (over 13 m or 2,500 m2) still show their generated shape from more than 1.5 km away.

## Doors you can enter
A door item with `"enter":"<room>","label":"<name>"` shows an "enter" prompt (E, click or tap). Rooms are functions in `builders` in `public/rooms.js`; `dominos` exists. Interiors are typical layouts: say so when the real inside is unknown.

## Example
A made-up bungalow. `from` and `to` are wall corners as the studio lists them in its prompt.
```json
{
 "name": "1 Example Street",
 "source": "Own photo, January 2027",
 "at": [-4400, 4000],
 "walls": { "color": "#d3d6df", "tex": "siding", "foot": { "h": 0.4, "color": "#9a978f", "tex": "concrete" } },
 "roof": { "color": "#4b3730", "tex": "shingle" },
 "faces": {
  "front": { "from": [-4406, 4005], "to": [-4394, 4005], "items": [
   { "k": "door", "s": [5, 6], "y": [0.4, 2.5], "color": "#2f6b46", "frame": "#ffffff" },
   { "k": "window", "s": [1.5, 3.5], "y": [1.1, 2.4], "panes": 2, "frame": "#ffffff" }
  ] }
 }
}
```
