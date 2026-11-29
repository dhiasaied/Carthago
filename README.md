# CARTHAGO — Drive Tunisia

An interactive 3D driving adventure across the 24 governorates of Tunisia, built with React + Vite, Three.js, React Three Fiber, Drei and GSAP. Everything is procedural, with no models, textures or HDRs to download, so the scene appears immediately with no loading screen.

## Run

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # production build in dist/
```

## Controls

| Keys | Action |
|---|---|
| W A S D / arrows | Drive and steer |
| Shift | Nitro boost |
| Space | Handbrake / drift |
| 1 · 2 · 3 | Eco · Sport · Turbo (120 / 220 / 300 km/h) |
| C | Cycle camera (chase, far, hood, top-down, cinematic) |
| H | Horn |
| M · J · G · P | Map · Missions · Garage · Progress |
| R | Reset to the nearest road |
| F | Get out and walk / get back in the car (below 3 km/h) |
| E | Interact on foot: counters, bays, aisles, tills, merchants |
| Esc | Close panel |

On touch devices, on-screen steering, gas, brake, nitro and drift pads appear automatically. You can force them on or off in Settings.

## Structure

```
src/
  data/        governorates (English names, places, culture; Arabic texts in src/i18n), geo (projection, borders), roads + GPS, missions (480), rewards
  store/       zustand game store, auto-saved to localStorage
  game/        per-frame vehicle state, keyboard input, scenery generator and colliders
  three/       World (ground, sea, roads), Landmarks (procedural architecture), Decor, Car (model + physics),
               CameraRig, MissionRuntime (checkpoints, collectibles, route line), Experience (lighting, sky)
  ui/          TopNav, HUD (speedometer, minimap, compass, mission tracker), TunisiaMap, panels, overlays
```

## The Tunisian world

- **Real facades:** buildings use a procedural facade atlas (`src/three/facades.js`). A shader lays out studded arched doors, shops with signs, louvred shutters, iron grilles and balconies at 3 m per floor, sized to each building. Windows light up at night.
- **Regional architecture:** each governorate has its own style in `IDENTITY` (`src/three/landmarks.js`):
  - Sidi Bou Said: white walls and blue shutters.
  - Sousse and Sfax: cream medinas.
  - Kairouan: white with green doors.
  - North-west: stone houses with tiled roofs.
  - Tozeur and Kebili: patterned brick.
  - The ksour: earthen buildings.
  - Djerba: whitewashed houses with domes.
  - Minarets come in Hafsid (Zitouna), ribat, Kairouan, Jerid-brick and Djerba types.
- **Street fabric:** towns are laid out as attached buildings on a street grid around a plaza, with shops, cafes with terraces, a mosque, streetlights, parked cars, souk stalls in the medinas, and ramparts in Sousse, Sfax and Mahdia.
- **Landscape:** turquoise coastal shallows with foam, farmland patchwork, olive groves planted in rows, green forested massifs in the north, low orange dunes with a tent camp in the Sahara, and the Chott el Jerid salt flat.
- **Life:** AI traffic (yellow Tunis taxis, louages, cars and pickups) drives the national roads and brakes for you. Pedestrians walk the plazas, some men in red chechias and some women in white safsaris. Arabic–French road signs announce each town.
- **Weather and light:** dawn, midday, golden hour and night, with clear, sea-haze or sirocco-dust weather.
- **Sound:** generated with Web Audio, with no files to download. It covers the engine, tyres and wind, sea waves near the coast, town murmur and passing mopeds, birds in oases and groves, desert wind, the horn, and mission chimes.

## Entrance monuments

Every governorate has one monumental specialty sculpture beside its main road entrance, just inside the boundary on the approach from Tunis. The code lives in `src/data/monuments.js` (texts), `src/data/monumentSites.js` (placement), `src/three/Sculptures.jsx` (24 procedural sculptures), `src/three/Monuments.jsx` (the plazas) and `src/game/monuments.js` (interaction).

**The 24 sculptures:** Tunis chechia · Ariana grapes · Ben Arous harissa jar and chilies · Manouba assida zgougou · Nabeul orange · Bizerte sea bream · Beja wheat sheaf · Jendouba cork oak · Le Kef kaak · Siliana olive-oil amphora · Sousse bsissa · Monastir golden sardines · Mahdia silk embroidery · Kairouan makroudh · Kasserine alfa weaving · Sidi Bouzid pomegranate · Sfax oil jar and millstone · Gafsa carpet loom · Tozeur Deglet Nour palm · Kebili date palms · Gabes henna hand · Medenine Guellala jar · Tataouine pastry tray · Zaghouan rose water and roses.

**The plaza:** each sculpture stands on a stepped stone platform with a zellige star medallion, a marble pedestal with Arabic/English plaques, flower planters with regional trees, brass lanterns and uplights (plus a floodlight at night), a paved path, and a blue "Welcome · مرحبا" sign.

**Interaction:**
- The first approach plays a three-shot cinematic, animated with GSAP and skippable.
- An info panel covers the history, local importance and cultural heritage.
- Inspect mode lets you orbit the statue with the steering keys and zoom with throttle and brake.
- Stop the car to take photos, which are saved to the album in Progress and can be downloaded.
- A floating souvenir sits on the path to the plaza.

**Quest:** reach the monument, photograph it and collect the souvenir to earn 400 د.ت, 180 XP and a badge. The quest card appears at the top of each governorate's missions, and gold pins on the map and minimap set the GPS. Five achievements are tied to monuments.

**Placement:** plazas are solid, at least 30 m from the road centreline, clear of every mission checkpoint, and away from towns and traffic. Monuments are only built when you're within 1.4 km.

## Accidents & emergency services

Code: `src/game/emergency.js` (logic), `src/three/Emergency.jsx` (3D) and `src/ui/EmergencyHUD.jsx` (HUD and garage). You can turn the system off in Settings.

**Detection.** The game watches every player collision with buildings, walls, trees, streetlights, the coastline, AI cars and pedestrians. AI cars can also rear-end each other: once in a while a distracted driver fails to brake. Damage builds up on every hit, but each crash makes only one emergency call, with a cooldown so a single collision can't trigger repeated calls.

**Severity and dispatch:**

| Severity | Trigger | Units sent |
|---|---|---|
| Minor | about 40–58 km/h impact | Wall or tree: roadside mechanic repairs on the spot, or you can decline. Other car: police only, report filed, both drivers continue. |
| Moderate | about 58–94 km/h impact | Police and a recovery truck for each disabled car. |
| Serious | above about 94 km/h, or any pedestrian hit | Police, SAMU 190 ambulance and recovery truck. |

**Response vehicles.** Each unit is a 3D vehicle that drives from a real road node along the GPS road network. They yield, park in a free spot found around the scene, and are solid to collide with.
- **Police** (white and blue, `الشرطة POLICE`, blue lights, siren): lays a taper of cones, an officer directs traffic, and AI traffic slows, moves over and takes turns. Collects the cones when the scene is clear.
- **SAMU ambulance** (red crescent, `إسعاف · SAMU 190`, red and blue lights, wail siren): paramedics give first aid, cover the injured person with a blanket, wheel the stretcher over, carry and load them, then drive to hospital.
- **Recovery truck** (`DÉPANNAGE 24/24 · إغاثة الطريق`, amber beacons): waits until the scene is secured, then tilts and slides its flatbed, winches the car on (nose or tail first, depending on space), levels the bed, straps the car down and drives it to the nearest garage, where it unloads it into a bay.

**Garage.** You get an itemised bill (bodywork, headlights, mechanics, towing). If your balance is short, insurance covers the rest. After paying you drive out of the garage.

**Effects.** Flying debris, smoke from the scene and from a damaged engine, tyre marks, camera shake and a spin-out. Damage shows as dulled and scratched paint, a cracked windscreen, broken headlights, a dropped bumper and hazard lights. Sounds include the crash, glass, sirens, the winch and the reversing beeper.

**Emergency HUD.** Shows the location, severity, each unit's status and ETA, and the latest action. It has buttons for scene camera vs car camera, ×3 speed, and declining roadside help.

## Road traffic control & highways

Tunisian traffic rules on the whole network, all live 3D and enforced:

- **Traffic lights** at 27 urban/autoroute junctions (36 s synchronised cycle, two phase groups, amber + all-red) and **19 signalised pedestrian crossings** where pedestrians walk across the zebra on red. **STOP / priority** signs at 9 rural junctions. AI cars brake for red/amber, queue, halt 1.4 s at STOP lines; running a red or a STOP costs a fine and licence points.
- **Speed limits**: 50 urban, 90 national, 110 autoroute, 30 in toll zones. Roundel signs, a limit badge in the HUD, 24 **radars** that flash (first minor offence on a clean licence = warning).
- **Autoroutes A1 / A3 / A4**: divided carriageways with a physical median guardrail. Driving against the flow triggers a **NO ENTRY · WRONG WAY** warning (speed capped at 10 km/h, 100 DT, 3 points). GPS prefers autoroutes.
- **7 toll plazas** (Mornag, Hergla, Msaken, El Jem, Utique, Medjez el Bab...): canopy, booths, price boards for categories 1/2/3 (English/Arabic), per-lane barriers that physically block until you stop and pay (`E` or the HUD button). Paying opens only your lane; AI cars wait 2.6 s and pay. Toll totals show next to the GPS route.
- **Police checkpoints at all 24 governorate entrances**: warning board (POLICE CHECKPOINT · مراقبة أمنية), cones, yellow stopping box, red-and-white barrier, patrol car, two officers. Stop in the box, the officer walks to your window, and the inspection sheet checks the **national ID card, car insurance and technical inspection** (expiry dates follow an in-game calendar: 1 km = 3 days). Expired papers = penalty notice; renew them on the spot and pay before the barrier lifts. Driving past = checkpoint evasion (200 DT, 4 points). 30 % of AI cars are pulled over too.
- **Roadworks / closures**: 3 of 5 sites closed at a time, rotating every 4 min, plus police-held accident scenes. Full-width barriers with flashing lamps, ROAD CLOSED · الطريق مقطوعة, NO ENTRY · ممنوع المرور, no-entry roundel, DETOUR · تحويل and roadworks warning signs, excavator and workers. Barriers are solid, the GPS reroutes around the closed edge, AI cars U-turn and take the detour.
- **Penalties**: fines (unpaid amounts become a debt repaid from mission earnings), 12-point licence (points return slowly with clean driving), a 60 s 50 km/h restriction at 6 points or below. Garage → Vehicle papers shows documents, renewals, points, debt and history.
- Toggle in Settings → *Traffic rules & police*.

Code: `data/trafficNet.js` (network analysis: junctions, tolls, checkpoints, crossings, limits, radars, median, closure sites), `game/trafficControl.js` (rules engine, violations, payments, inspection), `three/TrafficControl.jsx` (3D + colliders), `ui/TrafficHUD.jsx`, AI rules in `three/Life.jsx`.

## Languages: English & Arabic

The whole game runs in **English or Arabic** (no French anywhere): switch instantly from the top bar (EN / ع), the title screen or Settings → Language. The choice is remembered.

- **Arabic is right-to-left**: the page direction flips, every panel, menu, list, card and HUD block mirrors (CSS logical properties), directional icons flip, Arabic uses Noto Kufi Arabic with letter-spacing removed so letters join. Driving controls keep their physical layout (steer left, pedals right); gauges and maps are not mirrored.
- **Everything is translated**: interface, notifications, the 480 missions (titles, descriptions, objectives, checkpoints, quizzes, rewards are generated in both languages with identical geometry), the 24 governorates (blurbs, places, specialities, culture), the 24 entrance monuments, emergency logs, traffic-control texts, document inspection, toll cards, garage bill, achievements, paints.
- **3D world**: floating place labels follow the language; physical road signs, toll boards, checkpoint boards, closure boards, shop signs and welcome signs are bilingual English + Arabic, like real bilingual signage.
- Saved collectibles are stored as language-neutral keys (old saves are migrated).

Code: `src/i18n/core.js` (active language, `L(en, ar)`, `bi()` language-aware getters, `withLang`), `src/i18n/data.js` (installs Arabic getters on governorates, places, monuments, rewards), `gov.ar*.js`, `monuments.ar.js`, `traffic.js`, `collect.js`. The interface remounts on a language switch so every string re-reads the active language.

## Solid world: collisions & grounded architecture

- **Collisions**: buildings, walls, gates, arches, toll islands and booths, checkpoint shelters and patrol cars are exact **oriented boxes**; trees, rocks, columns and lamp posts are circles. The car's motion is swept in sub-steps of 0.7 m, so neither 360 km/h nor a slow frame can tunnel through a wall; impacts bounce and scrub speed, hard ones go to the accident system. If the car ever overlaps something (reset, fast travel between attached houses) it is moved to the nearest free spot. A hard world limit keeps it on the map.
- **Grounded architecture**: every building, mosque, minaret, stall, palm, olive tree and street lamp is one **structure group**. Any rule that removes part of a structure (asphalt, sea, a mountain, a monument plaza, a toll plaza, a checkpoint, an overlap) removes the whole structure, so no roof, dome, water tank, palm crown or lamp head is ever left floating. Every building has a stone plinth, a roof cornice and a soft contact shadow.
- **World-wide QA** (`src/three/worldQA.js`, `window.__worldReport()` in dev): for all 24 governorates it counts floating elements, buildings over the sea, buildings of different landmarks intersecting, ground structures on roads and buildings without a solid collider. Before: 1,354 / 53 / 670 / 0 / 21. Now: **0 / 0 / 0 / 0 / 0** (3,716 buildings). Crash test: `window.__wallTest(n, speed)` rams random buildings head-on in every region.

## Everyday Tunisia: papers, vehicles, stations, souks & supermarkets

### Documents at the 24 police checkpoints
Each player gets a personal file (`src/game/papers.js`). It holds three documents, each drawn as a realistic card in `src/ui/PaperCards.jsx`:
- **National ID card (بطاقة التعريف الوطنية):** ID number, surname, first name, father's and grandfather's names, mother's full name, gender, date and place of birth, address, photo, signature, validity, and an MRZ line on the back.
- **Insurance certificate (شهادة التأمين):** insurer, policy number, owner and owner's ID number, registration, make, model, chassis, cover dates, the six coverages (third-party liability, comprehensive, theft, fire, glass breakage, assistance and towing), issue date and company stamp.
- **Technical inspection (شهادة الفحص الفني للعربات):** certificate and sequence numbers, registration, make, model, chassis, inspection and expiry dates, category and usage, result (approved / rejected / repairs required), centre, inspector's signature, ATTT stamp, and the windscreen sticker.

At a checkpoint the officer checks each document in turn:
- **Presence:** "carried in the glovebox", toggled in the Garage.
- **Authenticity:** the seal hash, the owner's ID number, the registration and the chassis must all match the car you are actually driving.
- **Validity:** the game calendar runs at 1 km = 3 days.

If everything is in order, the barrier opens. Otherwise each problem shows its reason and its fine, and offers a fix (re-issue, renew). The inspection centre refuses a badly damaged car until it is repaired.

### Vehicle fleet
Every vehicle is instanced in `src/three/fleet.js`, with real white Tunisian plates (`123 تونس 4567`).
- **Wallyscar:** Iris, 216, Izis, Wolf and Annibal.
- **Everyday traffic:** saloons, hatchbacks, SUVs, 4x4s and pickups.
- **Transport and commercial:** yellow taxis with roof signs, yellow shared taxis with a blue stripe, white louages with a red stripe and roof rack, city buses, delivery vans and lorries.

You can drive any of ten models (Garage, Your vehicle). Each has its own top speed, acceleration and grip. Changing vehicle means your insurance and inspection must be re-issued for the new chassis.

### On foot, stations and rides
- **On foot:** press **F** to get out (`src/game/onfoot.js`). The walker collides with buildings, traffic and your car.
- **The stations:** every governorate has a louage station, a bus station, a taxi rank and a shared-taxi station. Each is connected to the road network and listed in Map, Stations, souks & shops (with GPS and fast travel).
- **How each one works:**
  - *Louage halls:* bays under blue columns, each with its own destination board. Buy a ticket at the guichet, walk to the bay; the louage leaves when its 8 seats are full.
  - *Bus stations:* platforms, a departures board and a ticket office.
  - *Taxis:* metered, paid on arrival.
  - *Shared taxis:* paid as you board.
- **Rides:** passengers walk to the vehicles, board and get off. Your own ride follows the real road route in the right-hand lane (`src/game/rides.js`); you can fast-forward it and you step out at the destination. Your car stays parked where you left it. Any car park offers **"Have my car brought here"**.

### Souks
Sixteen medina cities have a covered souk: a narrow cobbled street under reed slats and beams, with lamps, gates and shops on both sides.
- **Trades:** textiles, slippers, pottery, spices and crafts, each with its merchant and customers.
- **Haggling:** you can haggle once per item and visit, for 0, 10 or 20 % off.
- **Cafés:** stations have a café.

### Supermarkets
Seven brands are placed across all 24 governorates:
- **Hypermarkets:** Carrefour and Géant.
- **Supermarkets:** Monoprix, MG, Promogro and Founa.
- **Proximity stores:** Aziza.

**What's inside:** each store has a car park with bays and trolleys, a fascia and totem in the brand colours, and automatic doors. Inside are a suspended ceiling, aisles of shelved products, fridges, tills with cashiers, and shoppers.

**Shopping:** browse an aisle, fill your basket, pay at a till and get a printed receipt. Engine oil repairs the car; an energy drink refills the nitro.

**Brands:** names and colours are used only to identify the shops. No logos are reproduced and no partnership is implied.

Data and code live in:
- `src/data/venues.js`: placement and colliders.
- `src/three/venueKit.js` and `Venues.jsx`: geometry and life.
- `src/game/venueState.js`: shopping, tickets and fares.
- `src/ui/VenueHUD.jsx`: the interface.

**Placement:** 215 venues, all clear of roads, monuments, tolls, checkpoints and junctions. Greater Tunis governorates are only a few hundred metres across in this compressed world, so about 39 of their venues sit just across an internal border, near the city they serve.

## Driver identity, road signage, safe traffic, radars and the phone

### The driver
Every document, the Garage, the phone and the fine records read one fixed identity (`PLAYER` in `src/game/papers.js`):

| Field | Value |
|---|---|
| Surname | SAIED (سعيد) |
| First name | DHIA EDDINE (ضياء الدين) |
| Date of birth | 25/01/2001 |
| Place of birth | NABEUL (نابل) |

Fields that were not provided stay blank (shown as a dash) rather than invented: the father's name in the "بن" field, the mother's name and the address. Older saves are migrated automatically. The ID card switches to a compact layout in narrow containers (a CSS container query).

### El Kef wall correction
The wall across the road at the El Kef entrance was the Nebeur Dam's 160 m wall.

- **Cause:** large primitives (over 40 m) were exempt from road clearance, and the layout-rotation picker only tested each primitive's centre.
- **The fix (`src/three/landmarks.js`):**
  - The rotation search samples the whole footprint of large walls, ridges, hills and reservoirs.
  - Dams may also shift up to 120 m, so the reservoir sits in its own valley beside the road.
  - Any rampart a road still crosses gets a gate opening where the road passes.
  - Large round colliders are trimmed back to the road edge.
  - Building corners count in the road rule.
  - Buildings no longer stand in reservoirs or lagoons, and venues and decor avoid inland water.
- **Result:** no landmark collider reaches any road (previously 38). The Sousse and Sfax ramparts got babs where roads cross them.

### Road signage (all 24 governorates)
`src/data/roadSigns.js` builds one plan from the same data the AI, radars and HUD use; `src/three/RoadSignage.jsx` renders it.

- **Regulatory:** STOP, priority road, give way, roundabout, no entry, one way, no parking, parking.
- **Speed limits:** 30, 50, 90 and 110. Every change of limit along every road is posted, plus repeaters every 500 m.
- **Warnings:** signals ahead, pedestrian crossing, school zone (30 km/h), bends, and a radar warning 130 m before each camera.
- **Town signs:** entry and end-of-town boards, bilingual.
- **Boards:** direction and distance boards after each town, and motorway boards, mounted near the player.
- **Roundabouts:** six urban junctions became roundabouts, with a solid kerbed island and dashed give-way lines.

**Audit:**
- **Placement:** 1,430 signs and 121 boards. Every sign faces approaching traffic and sits on the right verge (or the left verge where two roads leave side by side). None stands on asphalt, in the sea, in a building or venue, or within 2.5 m of another sign.
- **Speed limits:** all 388 speed-limit changes are signed.
- **Radars:** all 37 radars sit in a posted zone.

### Traffic AI (`src/three/Life.jsx`)
- **Driving model:** Intelligent Driver Model, with a 1.5 s time gap, 3.5 m standstill gap, comfortable braking and firm braking only when needed.
- **Lanes:** no overtaking and no lane changes. A car leaves its lane only to pass a crash scene, and only when the opposite lane is clear.
- **Hazards:** anything ahead in the lane (cars on any road, the player's car, the player on foot) is a leader.
- **Speed:** limits are respected, including limits ahead. Cars slow before the sign, before turns and before the next road's limit.
- **Signals:** cars stop at red. The amber go-or-stop decision is taken once, with a 1 s margin.
- **Junctions:** cars stop at STOP lines, give way at roundabouts and circulate anticlockwise.
- **Junction boxes:** a reservation lets one approach in at a time, first come first served. Boxes extend where two roads leave a town side by side, and queues wait 6 m short of the box.

**Test results** (simulated about 240 s of traffic in Tunis, the north-west, Kairouan, Sousse, Sfax and the south, 34 cars):

| Measure | Result |
|---|---|
| Overlaps or collisions | 0 |
| Red-light runs | 0 |
| Junction-box conflicts | 0 |
| Lane departures | 0 |
| Speeding over the posted limit | 0 km/h |
| Smallest bumper-to-bumper gap | 3.26 m |

The dev build exposes `window.__trafficStats` and `window.__cars` (each car's `why` shows what it is reacting to).

### Speed radars and fines on the phone
- **Coverage:** 37 fixed radars cover all 24 governorates on urban (50), open-road (90) and motorway (110) sections.
- **Detection:** a radar measures the player's car on the frame it crosses the radar line, against the limit posted there.
- **Fine:** it identifies the vehicle by registration, model and holder, and issues a fine from `SPEED_PENALTIES` in `src/game/fines.js`:

| Excess over the limit | Fine | Licence points |
|---|---|---|
| Up to +20 km/h | 40 DT | 1 |
| Up to +30 km/h | 60 DT | 1 |
| Up to +40 km/h | 100 DT | 2 |
| Up to +50 km/h | 150 DT | 3 |
| More than +50 km/h | 250 DT | 4 |

A 5 km/h measurement margin applies. For example, 85 km/h in a 50 zone is +35, so 100 DT and 2 points. These rules are game configuration, not legal advice.

**Duplicates:** one crossing is one detection, and the radar is muted for 20 s. Tested: two passes within 20 s produced one fine.

**The phone** (top-right button; a bottom sheet on mobile):
- **Notification:** a banner and chime with the radar location, posted limit, measured speed, registration and amount.
- **Messages:** the inbox of radar notices.
- **Fines:** unpaid and history tabs, full record, pay one or pay all.
- **My ID:** your identity and licence points.

### Barber, rides in other people's cars, Tunisian products
- **Barber shops:** one in each of the 24 governorates (a pole, two chairs, mirrors and barbers). Choose a classic cut, skin fade, buzz cut or trim, and a traditional razor shave, beard trim or full-beard care. The result shows on your character.
- **Private drivers:** in supermarket car parks, every third parked car has its driver beside it. Ask for a ride, pick a destination, and pay the fare on arrival. Your own car stays where you left it.
- **Products:** prices in DT with millimes, each with a packaging drawing and a brand colour chip.
  - Dairy: Délice and Vitalait milk, Délice Danup, Vitalait yoghurts, rayeb, jben, El Mazraa salami and chicken.
  - Drinks: Safia water and SFBT's Boga.
  - Pantry: Cap Bon harissa and capers, Sicam tomato concentrate and harissa, couscous, mhamsa, pasta, olive oil, dates, zgougou.
  - Bakery: baguette, tabouna, mlawi, chapati, bambalouni.
  - Sweets and snacks: makroudh, baklawa, ghraiba, kaak warka, Garci biscuits and other snacks.
  - Souks and cafés: souks gained sweets and bakery stalls; station cafés sell chapati and mlawi.
- **Brand names** identify products as sold in Tunisia. No logos are reproduced and no partnership is implied.

## Your character, the black Wallyscar, taxis, buses, people and petrol stations

### Player and default car
- **Your character** (`src/three/Avatar.jsx`) follows the reference portrait: large rounded head, black curly quiff, bright green hoodie with lavender hood lining, grey drawstrings with pink tips, dark jeans and white trainers. Barber styles still apply.
- **Default car:** a black Wallyscar Iris (round chrome-ringed headlights, six-slot grille, black arch flares, hard top and roll bar, spare wheel, interior, Tunisian plate). Older saves move to it once, and their insurance and inspection papers are re-issued for its chassis.

### Vehicles (`src/three/fleet.js`)
- **Taxi** and **city bus** remodelled from the reference photos, with opening doors (taxi rear door swings, bus double doors slide) and interiors. Taxi roof sign reads TAXI / تاكسي.
- **New:** intercity coaches (INTERCITY / بين المدن), scooters and motorbikes with helmeted riders.
- **Lamps and suspension:** brake lights, indicators before turns and when pulling over or rejoining, headlights at night, body pitch under acceleration and braking.
- **Regional mix:** the south has more pickups, 4x4s, louages and lorries; the coast more taxis and scooters.

### Taxis and buses at work
- **Taxis** pick up and drop off fares in town: signal, pull onto the shoulder, open the door while the passenger walks, rejoin only when 60 m behind is clear.
- **20 bus lines** and **69 roadside stops** (shelter plus BUS / حافلة sign). Buses halt with doors open while passengers board and alight.
- **Catching a bus:** stand at a stop, press E, choose a town on the line, pay, ride.

### Tunisian people (`src/three/people.js`)
One instanced renderer draws every pedestrian, passenger, shopper and crowd.
- **Archetypes from your photos** (the hoodie man, the auburn-bob woman in teal, the slate-sweater man, the business people) plus everyday Tunisian dress: jebba and chechia elders, safsari, blouza and fouta, hijab with long dress or tunic and jeans, southern chech turban, casual youth, grandmother with couffin, schoolchildren in smocks.
- **Regional mix:** south and medinas more traditional, big towns contemporary, beaches casual.
- **Behaviour:** strolling round squares, chatting in groups, walking pavements (each run pre-checked clear of buildings, walls, lots, water and roads), waiting at bus stops, crossing zebras only on their green, pausing for cars, boarding taxis and buses. Staff keep their uniforms.

### Petrol stations (`src/game/fuelstation.js`, `src/game/carcare.js`)
- **48 stations** (two per governorate): Shell, OLA Energy, AGIL, TotalEnergies, STAROIL. Approximate colours, no logos.
- Canopy, four numbered dispensers with live screens, price totem, shop with cashier and TPE card terminal, automatic car wash, jet wash, oil-change bay, vacuum, air station with tyre calibrator.
- **Refuelling:** choose Unleaded, Super Petrol, Diesel or Diesel 50 (wrong grade refused), then 10/20/30/50/100 TND or full tank; litres and total count live; pay by card or cash; receipt.
- Indicative prices (TND/L): Unleaded 2.525, Super Petrol 2.790, Diesel 2.205, Diesel 50 2.405.
- **Car consumables:** fuel (scaled to the compressed map, about 15–20 minutes a tank; empty stops the engine; 15 DT fuel can), tyre pressure, dirt, oil life.
- **Services:** automatic wash 8–14 DT, jet wash 4 DT, vacuum 2 DT, air 0.500 TND, oil change 65 or 110 DT.

### Tests (in the running game)
- **Traffic** (Tunis, Kairouan, Sousse, Sfax, north-west, south): 0 collisions, red-light runs, junction conflicts, lane departures and speeding; smallest gap over 3 m; taxi and bus halts observed.
- **Rides:** bus line ride and parked-car ride, correct fares.
- **Station:** 20 TND bought 7.92 L of Unleaded (tank 27.0 → 34.9 L) with receipt; wash dirt → 0; air → 2.2 bar; oil 70% → 100%.
- **World:** world report all zeros (3,170 buildings); wall test 0 penetrations; 1,478 signs, 121 boards, every radar posted; 287 venues, 0 failures.
- **Build**, glyph audit and browser console clean; English and Arabic (RTL), desktop and mobile layouts checked.

## Icons

The interface uses only vector icons, never emoji or Unicode symbol glyphs. Everything goes through `src/ui/icons.jsx`:
- **Lucide (`lucide-react`)** provides the standard icons, all drawn with the same 1.75 stroke through the `<Icon>` wrapper.
- **Custom Tunisian SVGs** cover what Lucide lacks: chechia, Hafsid minaret, studded door, makroudh, kaak, kilim carpet, pomegranate, Guellala jar, harissa jar, alfa basket, silk embroidery, olive oil, date palm, crescent and star. They use the same 24×24 grid and round strokes.
- **Semantic maps** pick the right icon for navigation, mission categories, emergency units, toasts and the 24 specialties.

Mission data stores icon keys, not glyphs. To check the source tree, run `python audit.py src`, which flags any emoji or symbol character outside Arabic and normal typography.

## Notes

- **Map borders:** the 24 governorate borders come from a Voronoi tessellation of hand-placed seed points, clipped to a simplified outline of Tunisia, Djerba and Kerkennah. The resulting areas are close to the real ones, but this is not official boundary data. To use official GeoJSON, replace `GOV_SHAPES` in `src/data/geo.js`.
- **Missions:** 20 per governorate, generated in `src/data/missions.js` from each governorate's real places, specialities and culture. The types are landmark discovery, exploration, checkpoint race, time trial, delivery, hidden objects, driving challenge and cultural quiz.
- **Debugging:** in dev mode, `window.__carthago` exposes the vehicle state, input and store. `src/devtools.js` adds `__view(id, …)` and `__drive(…)`, which save frames to `.shots/` through a dev-only Vite endpoint. Venue helpers: `__goVenue(idPrefix)`, `__walkTo(id, lx, lz, face)`, `__interact()`, `__venues`, `__inter`, `__walker`, `__ride`.
