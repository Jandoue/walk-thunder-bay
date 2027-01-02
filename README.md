# Thunder Bay Simulator

Thunder Bay, Ontario as a walkable 3D page in the browser, 19.2 x 22.4 km from Current River to Westfort, built on the fly from open data.
The look sits between realistic and cartoony: true places, heights and street rules, clean shapes, soft textures.

**Want to add your house, shop or school? See [CONTRIBUTING.md](CONTRIBUTING.md).** One small file per building.

**Play it: https://jandoue.github.io/ThunderBaySimulator/** (GitHub Pages; `.github/workflows/pages.yml` publishes it again after every merge).

Run your own copy: `node server.js` (Node 18+, nothing to install) and open http://localhost:8091/, or `docker compose up -d`. Files in `public/` are served live: edit, then reload the page (`server.js` changes need `docker restart thunder-bay-walk`).

## How it loads
The city is cut into 800 m chunks (`public/data/c/<i>_<j>.bin.gz`). The page loads chunks within 1.5 km of you and drops them past 2 km.
Further out you see `mid.bin` (40 m terrain) coloured by `air.jpg` (5 m picture), tall and very large buildings from `tall.bin`, and
`far.bin` for the hills, the Sleeping Giant and Pie Island. `world.json` holds the search list and map labels, `map.png` the M map.

## Add a building
Open `studio.html`, or press F in the city to fly: hold E and point at a house to see its JSON, click it (still holding E) to open it in the studio. E + click on anything else, such as a car, a person or a bus, keeps its card open until you click the x or pick something else. For a car or a person the card says where they came from and where they are going, and the whole way lights up (white post: start, red post: end).

While you fly, holding E and pointing at anything (tree, hydrant, sign, pole, bus stop, bus, street, house) shows its record and how we know it, guesses included (`public/inspect.js` finds it, `public/facts.js` words the card).

1. Type the address. The house loads on a small cutout of its surroundings; drag to look around it.
2. Press **Copy prompt** and give it to any AI that can see pictures, with your photo.
3. Paste the JSON it answers. Your model takes the place of the house at once, and problems are listed in plain words.

The model covers the whole plot: house, driveway, fences, trees, hedges, gardens, hydrants and poles. The prompt starts from what open data says is there, and your JSON overrides it.
Drag a tree or fire hydrant in the viewer to fine-tune it; the JSON follows.

Looks right? Press **Send to GitHub**.

### Reviewing what people send
In the city, **Pending** (R) lists the open pull requests (`public/pending.js`). Click one: the studio shows the house as it is now next to the proposed one, and lists problems: a failed check, other files changed, or a source that mentions Street View. **Merge on GitHub** opens the pull request. Anyone can look; only the project's owners can merge.

### Connecting the Send to GitHub button
1. Put the repository in `public/project.json`: `{ "repo": "owner/name", "branch": "main" }`.
2. On GitHub, make a fine-grained token for that one repository with **Contents** and **Pull requests** set to read and write. Put it in `.env` as `GITHUB_TOKEN=...` and run `docker compose up -d`.

The server (`tools/submit.js`) checks the model and opens the pull request in the name of the token's owner. It never merges. The token stays on the server; limits are 10 models an hour per visitor and 60 in total. On a host that only serves files, the button opens GitHub's own page with the file filled in instead.
Everything runs in your browser. Semi-detached houses, two buildings on the map, load as one.
Maintainers: `"repo": "owner/name"` in `public/project.json` makes the viewer link to the right place on GitHub.

## Data
| What | Source |
|---|---|
| Addresses (about 44,000) | City of Thunder Bay Municipal Address layer (Open Data Licence 1.0), `tools/fetch_addresses.sh` then `tools/py.sh tools/addresses.py` -> `public/data/city/addresses.json`; run `addresses.py` again after every `tools/build.py` |
| Streets, footprints, names, rivers, piers, rail | OpenStreetMap (ODbL), `raw/osm/city1-4.json` |
| Ground, building heights and roof shapes, trees, bridge heights | NRCan HRDEM LiDAR, Thunder Bay 2024, 1 m |
| Distant hills | NRCan MRDEM-30, averaged to 120 m |

The credits at the bottom of the page are required by both licences; keep them.

Invented, not data: wall colours and materials, windows, doors, storefronts, the species of trees that are not on the City's list (slim crowns = spruce),
road widths where only a lane count exists, sidewalks on built-up streets with none mapped.
Footprints with no height in the 2024 LiDAR are left out. Thick bush keeps at most 520 trees per 200 m square, with wider crowns.
Rivers and ponds above lake level are painted on the ground and cannot be walked into.

## Kept out of the repository
`public/local/` is read when it is there and is never committed: `shops.json` (restaurant names that may not be republished) and `buildings/` (models for your own copy only, for example made from Street View, whose terms do not allow it here). Without the folder everything works, with fewer shop signs.

## Rebuild
1. `docker build -t tbay-walk-tools - < tools/Dockerfile`
2. `raw/osm/fetch_city.sh` (map), `tools/py.sh tools/fetch_dem.py` (LiDAR, about 5 minutes, resumable), `tools/py.sh tools/fetch_dem.py far`
3. `tools/py.sh tools/build.py` (all chunks, 10-15 minutes), or `tools/py.sh tools/build.py 15_12 14_12` for single chunks (under a minute)

Area and chunk size are in `tools/area.py`.

## Tests (headless Chromium)
`python3 tools/test/play.py` controls; `bots.py 0 2` and `bots.py 1 2` side by side: collision in 18 neighbourhoods and every bridge;
`shots.py` screenshots to `dbg/`.

## Layers on top of the generated city
- **Streets** (`public/streets.js`): real cross-sections (crowned asphalt, 15 cm curb, 2.1 m grass boulevard, 1.6 m sidewalk; curb and wide walk downtown; gravel shoulder on rural roads), lowered at driveways and crosswalks. At intersections (`corners()`) sidewalks run on to the curb with a ramp, and stop signs move to the corner with a stop line. It also holds the **placement rules**: map data is only a guide, `place()` moves each tree, pole, hydrant and sign to the nearest spot a city would use, or drops it if that is inside a building. Driveways are invented by rule.
- **City data** (`tools/civic.py` -> `public/data/city/`, drawn by `public/civic.js`): City of Thunder Bay open data gathered in Jandoue/Thunder-Bay (`raw/civic/`): trees, hydrants, signs, poles, crosswalks, rails, bus stops, restaurants, heritage and trail names. `python3 tools/civic_now.py` first fetches the City's newest tree list (September 2026: trees cut since 2024 come off the map, new ones are added), its 13,438 street lights and the current bus stops. Full records for the cards are in `public/data/city/info/`. Signs are from 2020. Hydrant colour and sign artwork are guesses. **Run it after every `tools/build.py`** (tree species are matched by position in the chunk file).
- **Buildings from photos** (`public/buildings/*.json`, one per building, format in `tools/EDITS.md`): the server picks up new files by itself; a broken file is skipped and reported. `node tools/buildings.js` checks them, also against the measured walls.
- **Model viewer** (`public/studio.html`, `studio.js`, `prompt.js`, `check.js`): see above. `public/chunk.js` reads the city pieces for the city, the viewer and the checks.
- **Landmarks** (`public/landmarks.js`, `public/landmarks.json` from `tools/elevators.py`): 18 grain elevators measured on the LiDAR, the Pagoda, and the Finnish Labour Temple with the Hoito as it stood before the December 2021 fire. Lettering, colours and window patterns come from looking at photos; no photo is used as a texture.
- **Live buses** (`public/transit.js` the prediction, `public/buses.js` the drawing): Thunder Bay Transit reports where each bus was; its route, how late it is and its speed say where it is now, until the next report. `node tools/buses.js` turns the City's timetable (`http://api.nextlift.ca/gtfs.zip`) into `public/data/city/buses.json`, with every route laid in the right-hand lane; the publish workflow does this again every week, because a timetable runs out after a few months. `server.js` reads the live feed itself (`/buses`, every 10 s). A host that only serves files uses the addresses at `buses` in `public/project.json`: first a small Cloudflare service that passes the feed on (`cloudflare/buses/`, no secrets; deploy command in `build.js`), then a copy that [Jandoue/Thunder-Bay](https://github.com/Jandoue/Thunder-Bay) refreshes every 5 minutes. The colours of the bus are a guess.
- **Driveways and turning circles** (`tools/fetch_parcels.sh`, then `tools/py.sh tools/drives.py` after every run of `civic.py`, -> `drives` and `bulbs` in `public/data/city/`): the City's property lots (shapes only) decide. Every house gets one driveway that starts at its street or back lane, stays on its own lot, goes through no building, touches no other driveway, keeps away from corners, and leads to the garage, else beside the house, else up to its front. Where a street ends in a round space between the lots there is a turning circle. Where driveways really are is in no open data, so they are a guess within those rules; a building file overrides them. `tools/py.sh tools/test/drives.py <x> <z>` draws a plan of lots and driveways to check.
- **Collisions** (`public/solid.js`): signs, poles, hydrants, trunks, fences, cars, buses and people; buildings are in `main.js`. Check: `node tools/test/solid.mjs`.
- **Traffic** (`tools/traffic.js` -> `public/data/city/roads.json`; rules in `public/traffic.js`, drawing in `public/cars.js`): `node tools/traffic.js` cuts the OpenStreetMap streets at every junction and gives each approach its rule: traffic lights (OpenStreetMap), stop sign (the City's list, matched to its corner) or yield. **Run it after every `tools/build.py` or `tools/civic.py`.** Who drives where comes from the residents (next point). Near you every car really drives (lanes, following, right of way, indicators); far away it only keeps time. The live buses use the same lanes and rules. Wheels turn as far as the car really went and steer into bends; the body dips when braking and leans in turns (drawn up to 75 m away). Signal timing is a guess. Check the rules without a browser: `node tools/test/traffic.mjs <x> <z> <minutes>` (red lights run, stop signs missed, overlaps, jams) and `node tools/test/routes.mjs` (bus routes on the network).
- **Residents** (`tools/town.js` -> `public/data/city/town.json` and `town.bin`; rules in `public/town.js`): about 117,000 made-up people. Nobody is real: first names only, and everything about a person follows from their number, so they are the same for everyone. **Run `node tools/town.js` after `node tools/traffic.js`.**
  - *Real:* the addresses (City), the named workplaces, shops and schools (OpenStreetMap), the bus stops (City). *Guessed:* who lives where, ages, jobs, staff per workplace, cars, and unnamed large buildings in commercial or industrial areas, which count as an office or works "on" their street.
  - *Routine:* each person has a week of work, school, groceries, meals, sports, church, walks and breaks, in Thunder Bay time. They walk, drive, take the bus or get a lift, depending on the distance and their car.
  - *Evenings and nights* (`evenings()` in `public/town.js`): visits to friends' homes, late fast food, gas, bars, the dog, and shifts that start at 4:45 or end after midnight. The shares are our own estimate of a Canadian city this size, not a count: on a weekday about 2,400 cars drive at 6 pm, 1,100 at 11 pm and 140 at 3 am in the whole city. `node tools/test/life.mjs 2026-10-07 18,23,3` prints them.
  - *Cheap:* a trip is only worked out step by step near you. Everywhere else it just takes its time.
  - *Another time of day:* add `?at=2026-10-07T08:00` to the address of the page, before any `#`. The live buses stay at the real time.
  - *Test without a browser:* `node tools/test/life.mjs 2026-10-07 8,12,17` shows how many people are home, out and on the way, and how full the lots are.
- **Jobs on the road** (`public/crews.js`, models in `public/trucks.js`): about 2,100 residents drive for a living: mail, parcels, taxis, food delivery, trades, garbage, fuel, police, ambulances, fire, hydro, City works, plows (October to April), school buses and more. Each job is one line in `JOBS`: depot, people per shift, vehicle, where it goes and how long it stops. Depots come from `tools/services.json`; `"unsure": true` marks an address we could not confirm. Depots are real, the numbers of vehicles and their hours are our guess.
  - *Traffic from outside the city* (same file) enters and leaves on eight highways. Highway 61 is missing. The amounts are a guess.
  - *Drive-thrus and gas pumps* (`tools/bays.js`, run by `tools/town.js`): the lanes are laid out by rule, not measured. `WHY=1 node tools/town.js` prints why a place has no lane. Every car has a fuel tank and stops for gas when it runs low.
  - *Compared with real counts:* run `node tools/test/counts.mjs 2026-10-07 0`, `1` and `2` at the same time. It compares our streets with the City's Transportation Master Plan counts (2019); together we reach about 65%, and James Street is the weakest. `node tools/test/jobs.mjs` shows who is on the road at each hour.
- **Reporting something odd:** every car, person and bus has an ID on its card (hold E). Keep the card open with E + click and press *Copy report*: it copies the ID, time, place and what it was doing. A person and their car share a number. `node tools/test/standing.mjs` lists parked vehicles that stand in a street.
- **Buses on the street** (`public/buses.js`): a bus drives at the speed of the street. It stops where people wait or get off, and waits at a stop when it is ahead of its reported position; when it is behind, it hurries up to 30%. `python3 tools/test/buses.py` follows a live bus and says why it was slow. Who waits at a stop is made up.
- **Airplanes** (`public/flights.js` where they are, `public/planes.js` the feed and the drawing, `public/airframes.js` the shapes): real airplanes around Thunder Bay, from the positions that [Jandoue/Thunder-Bay](https://github.com/Jandoue/Thunder-Bay) saves from the OpenSky Network every 5 minutes (address in `public/project.json`). You see them about 8 minutes late, so that they nearly always fly between two real reports.
  - *Real:* position, height, speed, heading and callsign; type, registration and usual route come from adsbdb.com. *Worked out:* the last stretch to the runway, the landing and take-off roll and the taxiing. *Guessed:* the parking spot, colours (no logos), the white trails above 8,000 m, and the shape when the type is unknown.
  - `node tools/airport.js` makes the runways and taxiways from OpenStreetMap. `node tools/test/flights.mjs history.json` replays saved lists and looks for jumps and impossible speeds. A new type is one line in `airframes.js`.
- **Inside the buses** (`public/busbody.js`): an open shell with glass, 41 seats, a driver and doors that open. People line up and get on at the front door, walk to a seat (or stand when all are taken) and get off at the rear door. The live feed does not say how full a bus is, so the riders are the map's made-up residents who are on a bus at that time, put on a live bus that passes their stop (`fill` in `public/buses.js`). 41 seats and 80 people is the maker's maximum for a 40-foot Nova LFS; the exact number for Thunder Bay's buses is not confirmed. Test: `tools/test/boarding.py`.
- **Inside the cars** (`public/carbody.js`): cars and work vehicles have see-through windows, seats and a steering wheel. The people in them are drawn within about 75 m (100 m for work vehicles); further away car windows are dark. Parked cars are empty. Who is in a moving car comes from everybody's day (`along` in `public/town.js`): the driver is the resident whose trip it is, a child is along on the school run, and residents who are getting a lift ride with somebody of their household or somebody going to or from the same place. Made up: company in cars from out of town (three in ten) and in work vehicles (`aboard` in `public/crews.js`: four in a fire truck, two in an ambulance and a garbage truck, every other taxi trip a fare, and a school bus that fills up by four pupils a stop). Test: `tools/test/incars.py`.
- **Going around somebody** (`dodge`, `swap` in `public/traffic.js`): a vehicle that finds you standing or dawdling in its lane changes to the other lane if there is a gap, or pulls over and passes within its own side of the street. On a street with one lane each way it only crosses the middle when nobody comes the other way; otherwise it waits behind you. Anyone who is crossing still gets the time for it. Cars also pass slow traffic and move to the lane for their next turn. People on a sidewalk step aside for you and for each other (`around` in `public/people.js`). Tests: `tools/test/avoid.mjs`, `tools/test/aside.mjs`.
- **Parking** (`tools/traffic.js`): a driver keeps a free space at the lot nearest to where they go, drives in through its lanes, parks, and walks to the door. Mapped spaces are used where OpenStreetMap has them. Lots without spaces get rows by rule, and larger workplaces without any lot get one beside the building where there is room; both are guesses. When no space is free, the card says the car is on a side street, and that car is not drawn.
- **Day and night** (`public/daylight.js` works out the real sun and moon over Thunder Bay and the light they give, `public/night.js` applies it): sky, sunset, moon with its phase, stars, street lights where the City's map has them, lit windows, headlights. How many windows are lit at which hour is a guess. Street lights and headlights are painted into one small picture around you that every material reads (`LAMPS` in `materials.js`), so a hundred cost as much as one. Check: `node tools/test/daylight.mjs`.
- **You on foot and in the air** (`public/player.js`): in first person you see your own body without its head; the whole figure only throws its shadow. WASD walks, Shift runs, Space jumps, C crouches, click punches, right click kicks, V shows you from behind. F crouches and takes off from where you stand: W flies where you look (46 m/s, 210 with Shift), and F again lands on the nearest free spot. Buildings are solid in the air: you glide over them. Hold E while flying to free the mouse and point at things.
- **Getting into cars and buses** (`public/aboard.js`): E next to a parked car drives it (not the ones at the curb), E next to a car or taxi that has stopped rides along with its driver, and E at the open front door of a bus gets you a seat. A bus stops for you when you wait at its stop. People you hit fall over, get up and run. `python3 tools/test/player.py foot|air|car|bus` tries each of these.
- **Your bicycle**: `public/riding.js` decides (speed, steering, hops, how the rider sits), `public/bike.js` draws it, `cycle()` and `behind()` in `main.js` move it and the camera through the city. W pedals towards where you look, A and D steer, S brakes, Alt sprints, holding the left mouse button and letting go hops (the longer you hold it, the higher: 0.4 to 1.8 m), A and D in the air spin, B gets off and on. Check it without a browser: `node tools/test/riding.mjs`. After a crash the bicycle tumbles on its own (`tumble` in `public/fall.js`) and stays where it lands: walk to it and press E. B gets off, or calls the bicycle to you.
  - *Tricks:* in the air S or W turns you over (press it after take-off), A or D spins. Land a half turn and you ride on backwards while you hold S. The right mouse button skids to a stop, with A or D to choose the side. Hills never make you jump, only hopping and the end of a ramp do. Shift lifts the front wheel, S keeps it up, and landing on the back wheel rolls out as one. Land too far turned or tipped over and you come off, tumble (`public/fall.js`) and get up again.
  - *Ramps* (`public/ramps.js`): a climbing frame with a slide to ride up in every playground, ramps in the skate parks and at the BMX track. The places are from OpenStreetMap; what stands there is a guess.
- **People on foot** (`public/people.js` decides, `public/crowd.js` draws) are the residents who are walking right now: from door to door, to a bus stop, or between their car and a door. `public/gait.js` works out each step: the foot lands on the heel, stays put on the ground, and pushes off over the toes, and the hips, knees and arms follow from that. Check it without a browser: `node tools/test/gait.mjs` (feet sliding or sinking, knees).
  - *Where they walk:* `tools/traffic.js` notes for each side of each street how far from its middle people walk. Where OpenStreetMap has a sidewalk, along that (about 170 km); elsewhere along the sidewalk that the street rules draw. Nobody walks along highways or rural roads.
  - *Crossing:* only at junctions. At lights on green with enough time left to get across; elsewhere in a gap, or when a car has stopped. After a while they step out if cars can still brake.
  - *Drivers:* anyone on the road goes into `sim.walkers` (`{x, z, vx, vz}`) and vehicles brake for where they will be in a moment; `sim.folk` is everybody, so nobody drives over a sidewalk with someone on it.
  - *How many:* as many as the routines say, so a residential street at night is empty. At most 90, fewer at lower quality levels, and only within about 300 m of you.
  - *Cheap:* everybody is one figure drawn in two batches (near and far); the graphics card swings the arms and legs.
- **Dogs** (`public/dogs.js` decides, `public/collie.js` draws): 70% of the people who go for a walk have a dog with them (`SHARE`), always a rough collie: tricolour, sable or blue merle, a third each. It walks on a leash at their left, waits at the curb, and now and then stops to sniff while its person waits. Cars and passers-by go around it. Hold E and point at the dog or its person to see its name. All made up; the City's dog licences are not used. `node tools/test/dogs.mjs <x> <z> <minutes> 2026-06-17T19:30` checks the share, the coats, the leash and the paws.
  - *Test without a browser:* `node tools/test/people.mjs <x> <z> <minutes> 2026-10-07T08:00` counts people crossing on red, touched by a car or stuck, and cars that park, leave, overlap or jump.
- **Speed**: `LEVELS` in `public/main.js` holds six quality levels (sharpness, shadows, tree detail, number of cars, how far the city is loaded). The page starts at the level this machine managed last time, steps down when it is slow and tries a step up when it runs smoothly.
- **Trees and grass** (`public/trees.js`): ten tree shapes with their own bark (`SHAPES`); `SPECIES` in `public/civic.js` says which kind gets which shape, colour and proportions. The nearest 90 are drawn in full detail. Broadleaf trees are kept pruned above head height.
- **Textures** (`public/tex/`, baked by `tools/textures.py`): ambientCG scans (CC0) used as soft surface detail; the map still decides every colour.
- **Interiors** (`public/rooms.js`): a door with `"enter":"dominos"` opens a typical, not surveyed, interior.

The exact attribution wording in the City's open data licence has not been confirmed; the page credits the City by name with a link. Check it before publishing outside the LAN.
