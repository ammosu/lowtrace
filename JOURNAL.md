# Lowtrace — development journal

All times are local, 20 December 2026.

## 02:59 · Route study

Read the environment notes first, then the flight notes. Looked through 39 stills across the four sets, including the entire progression in the long run at roughly 15-second intervals. In the glacier shots the dark mountain behind the ice is nearly black in shade. In the low stream sequence the sides of the frame are a blur of rock and branches, yet it is possible to see where the pilot is heading. The little moving shadow in the underbody view is an excellent height cue. I want those three effects in the game. No screenshots of our own yet.

The plan is a coordinate system in metres with distance down the valley along negative Z, a fixed-step simulation shared with the headless tests, and a ground surface sampled by both physics and renderer. I reviewed aerodynamic modelling, distance-based competition scoring and nested terrain grids for technique. The game will give control over the glide path through changing lift and drag. Keeping progress as a high-water mark should let us reward proximity without letting loops earn infinite points. Pilot, forest and sound are being developed in parallel while the first flight takes shape.

## 03:02 · First flight

The grey valley is flying. Built and checked the single-file page in the render host. See `out/timeline/0302_glide.jpg`. The chase framing leaves room ahead of the pilot, though the checkerboard is painfully flat and the valley much too regular. I used the marks to see the ground accelerate. The first polar held too much lift too early, leaving the pilot at 38 m/s and slowly losing speed after inflation. Letting the initial dive develop before bringing in full lift put the neutral exit near 44 m/s at 9 s. At 15 s the pilot has 10.5 m of clearance. A scripted right bank and dive brought this down to 3.4 m in 1.6 s. Verified impact on a longer dive and immediate restart. Next I need the line-following pilot and a complete exit-to-meadow run to measure control authority on the bends.

## 03:04 · First complete descent

A preview controller now looks ahead for curvature, then corrects heading and height error through the flight model. The first version hit the side slopes on the two outer paths because I had left part of the wall height inside them. Correcting the distance function made all three paths pass. On White Current the pilot spends 39% of the middle section below 5 m, 60% below 10 m, and all of it under 20 m. That last figure says the terrain still lacks the big drops and breathers in the footage.

Rebuilt, then photographed exit, turn, cruise, opening approach and landing in the distribution. `out/timeline/0304_approach.jpg` shows the placeholder canopy and landing ring. The automatic pull at 6,950 m led to a soft landing 0.17 m from centre at 158.6 seconds. Opening too close causes impact, and flare is a single timed action. Next up are distinctive route profiles, real gates, contact, scoring, and checks over a range of entries.

## 03:11 · All three paths and the first integrated landscape

Built 11 nested terrain rings. Each ring shifts by a pair of cells, keeping old samples, blending the outer band onto the coarser surface and collapsing the odd boundary vertices. The collision surface follows the same half-metre cells and diagonals. A spatial grid also indexes shared rock, ice, building, span and cable geometry and tapered tree volumes. With the 28 features placed, the automatic flights get through the entire course on all three lines. The new pitch changes give 62 m of air at the biggest release.

Integrated the articulated suit, canopy, forest and sound modules. Built and viewed 15 moments down White Current in the production page, including `out/timeline/0311_ice.jpg` and `out/timeline/0311_larch.jpg`. The pilot and trees look alive now. The land is still missing almost every near-ground cue. Some ice seems to hover above cliffs, the ridge beyond the valley looks like saw teeth, and the pilot shadow disappears behind us when low. The forest has too much of a straight open lane. Need entry-window and beginner tests, then more convincing terrain and lighting.

## 03:16 · Flight and scoring checks

Built a high-water scoring ledger, sector banks, proximity and speed curves, links, gap and trick bonuses and landing classifications. Added a local record format, tests, a flight report and a delayed coarse-input controller. The first beginner cohort all struck the rise after the 2.4 km hollow. More look-ahead alone hardly changed that. I spread out the rise and reduced the drop by 8 m. Now 9 of 12 assisted and all 12 coached simulations land. This is a repeatable model of late controls and does not tell us how many people will finish.

All 18 automated checks pass, including 336 local entry variations and nine noisy full flights. White Current spends 36%, 51% and 64% of the scored middle under 5, 10 and 20 m. Rebuilt and checked Needle Fold in the host. It ended with 10 features, 58,004 points and a landing. `out/timeline/0315_vault.jpg` shows the helmet approach to the ice arch, a good measure of the gap between collision geometry and finished art. It looks like blue cardboard. Next work is atmosphere, lens, ridge shadows and ground texture.

## 03:24 · First shaded mountain

Implemented a floating-point camera pass for the wide lens, edge motion, glints and colour response. Added altitude-dependent aerial perspective, five lighting sets and a sunlight sweep across a height atlas. The sweep carries the shade of a distant ridge past the boundary of the moving, high-resolution shadow map. It got rid of a dark rectangle moving along the couloir. Two reserved shader identifiers and a name shared with the fog code each caused a shader compilation failure. The host could return success while showing a black image, so I checked the console after each fix.

Generated two seamless texture fields for sediment, grains, snow ripples and fractures. Projected the material in three planes for cliffs, and blended the snowline using slope and altitude. Rebuilt and photographed the distribution. Compare `out/timeline/0324_glacier.jpg` and `out/timeline/0324_goldleaf.jpg` to the two 03:11 frames. The moving shadow reads, and I can see the terrain, but the shoes nearly touch the frame, the valley is too symmetrical and the canopy view still needs a landscape below it. The brief 1080p check gave 59.96 fps over 2.5 s. This is only an early sample. Next are the recording tools and more natural landforms.

## 03:33 · Visual tools, full-speed run, river and fields

Built the contact sheet, half-second filmstrip command and a frame/GPU timing probe. The first 20-shot sheet showed a grey slab at the exit and a repeated V shape in the forest. Reshaped the exit and cut away alternating sides of the glacier and forest shelves. Added oblique crevasses and tighter groups of trees. The helmet view now looks down a streambed. The high cliffs and the ice still need more geological variation.

Two timing runs timed out because I tried to wait for the entire flight in one host action. Switched to a sequence of five-second waits and measured White Current in real time. The baseline before the water and farm pass was 9,522 frames at 60.00 fps over 158.696 s, p95 18.4 ms, max 23.6 ms and zero intervals above 25 ms. The sample included the opening and landing.

Cut the creek and river into the ground and generated a local road network, fields and driveways. The river falls monotonically. Rebuilt and checked all eight new views. `out/timeline/0333_stream.jpg` shows a problem with the first water shader, a cyan stripe with bright white edges even in full shadow. `out/timeline/0333_farmland.jpg` has a recognisable valley but still very basic buildings. Next I will work on water shading, stones and the lower valley before starting the menus.

## 03:44 · Forest and flight planning

The forest pass added drooping sprays and more separation between the cold spruce and sunlit larch. The latest helmet frame at 5,459 m reads much better at speed. The water is a more plausible blue grey and the houses now have timber, porches and smoking chimneys. Distant houses still lack enough contact shadow.

Made a separate renderer entry point, hand-lettered the title, and laid out the menus, bilingual text, settings and input handlers. A relief map drawn from the sun-shadow height samples can be marked with routes and per-sector score. The map and overlays are still being assembled off the main entry point, leaving the earlier build playable until I can run them together. Next are the airborne HUD, the opening and landing decisions, and checking the whole loop by keyboard.


## 03:50 · First integrated menu and flight loop

Switched the entry point to the new renderer and screens after a separate browser rehearsal. The working name is Lowtrace. Added a live close pole shot, a map with selectable terrain features, settings, ready view, faint 3D route chevrons, flight instruments, pause, score breakdown with a heat map, and immediate restarts. Added 59 houses in small groups around the river after comparing the two valley shots. The road layout and house collision share the same lot plan.

Checked English at 1280×720 and 740×360 and Traditional Chinese at 393×852. The lettering and figure stay legible on a phone, but the summit prompt covers the pilot's legs and the map details get too small. The first guide was almost invisible against snow, so I gave the chevrons a thicker profile. Rebuilt, passed 18 checks and used the keyboard through the distribution from the title to the map, exit, pause and restart. Audio was running at 48 kHz and there were no console messages. Kept `out/timeline/0350_title.jpg`, `0350_relief.jpg` and `0350_hud.jpg`. The menu currently exposes modes whose special rules, school and replay still need work. Next I will wire up the recording, cameras and competition.


## 03:53 · Replay and atmospheric details

Added an interpolating flight tape and compact time trial encoding. The replay chooses low points, rolls, opening and touchdown, and places fixed cameras by checking the view back to the path against terrain and obstacles. Added a timeline, speed control, pause and camera override. The first estimate for ghost precision was too optimistic. With extra samples at sharp height changes, the measured position error is within 2 mm in the replay and 1.7 cm in the saved ghost across these three flights.

Integrated airborne snow, flecks, needles and brush debris, and a projected shadow for distant buildings. Moved the ready camera framing to leave the pilot above the button. Rebuilt and passed 19 checks. Kept `out/timeline/0353_flyby.jpg` and `0353_opening.jpg`. The snow pass and deployment look good in motion samples. At landing the ground camera reveals a track climbing an implausibly steep slope behind the pilot. The canopy tip can also leave the frame. Next are formation and ghost playback, then those valley and camera issues.


## 03:59 · Company on the mountain

The opening of the Velune Open now runs five different rivals through the actual physics. Each has a turn rhythm, a different tolerance for clearance, a choice of tricks and a landing plan. Rankings change at each zone and settle after landing. Time trial now uses a pace ghost until it has a local personal best to race. The initial pale ghost disappeared against snow. A dark core, bright rim and a slight offset to the first pacer's line made it much easier to follow.

The two escorts fly staggered and close ranks in the slots. Both landed on all nine line and suit combinations. A reference flight stayed within useful formation range for 125–136 s. The initial smoke looked like taut neon ropes. Added quicker changes in density and shape and cut the opacity. I kept `out/timeline/0359_formation.jpg`, `0359_stoneeye.jpg` and `0359_cup.jpg` from the new distribution. All 21 checks passed. Next I need to teach a real player how to manage height and turns, and see whether the prompts get them through the landing.


## 04:04 · School in both languages

Added eight interactive steps, including a short cut from the glacier to a dedicated landing drill. The instructor trims the suit between exercises and the clock slows before each request. An actual keyboard run took 89.7 s with all eight captures and waits, finishing 0.57 m from the centre at 1.87 m/s down. It unlocked the second suit. The first results page showed zero features because I had reset the score at the lesson cut. Kept the running total across the two segments and made the replay cover the landing exercise separately.

All three suits passed the new school test. The rebuilt version passed 22 checks. Ran the sequence again in Traditional Chinese with touch layout and fixed simulation commands. See `out/timeline/0404_school.jpg` and `0404_flare.jpg`. The controls for tricks should be hidden during instruction. I also found that someone opening very early could drift under canopy for 84 seconds, and that practice starts were counting skipped metres toward unlocks. Fixed the distance counter. Next are high pulls, the landing field and finer control feel.


## 04:11 · Control feel, high pulls and the landing field

Added a handling probe and keyboard student with full, timed presses and delayed reactions. At 56 m/s, a 200 ms dive tap costs about 2.7 m and a pull gains about 4 m relative to trim after three seconds. A held dive at 5 m leaves only 0.9 s. Measured a 266 m equivalent radius during a 2.5 s assisted bank and 167 m manual, costing 4.4 and 9.4 m/s respectively.

The first test had a mistake in the delayed key queue. With that fixed the same twelve students finished 4 times on White Current. The other eight all hit the same rising ground around 2,570 m despite repeated pulls. Made the assist ease out of a recent pull more gently when still closing with rising ground. The success count became 10/12, and 26/32 over a larger sample. On Briar Run an almost horizontal stretch coincided with a turn. Reduced the depth of the preceding hollow. The keyboard test went from 0/16 to 9/18. Needle Fold was 8/18 with the failures against rock. Watching `out/filmstrip/2_chase_056.jpg` highlighted the squared-off arch and repeated dark walls.

The 84 s high pull now takes 26 s on the game clock. All contact samples remain at 120 Hz of simulation and final approach and flare are played at normal speed. A normal pull still takes 28 s. Replaced the hovering target with mown inner and outer rings, winter contrast, six flags and a moving windsock. Unranked early landings outside the field no longer grant landing points. Also checked the visor, which now reflects the actual mountain height atlas. Kept `out/timeline/0410_target.jpg`, `0410_windsock.jpg` and `0410_visor.jpg`. Rebuilt, passed 24 tests and started a full 1080p probe on the second route. Next are the cloud layer and light.


## 04:17 · Looking through the air

The 1080p run on Briar Run before the new atmosphere completed with 10/10 features and a landing. Over 9,898 frames the mean was 60.01 fps. Frame p95 was 18.4 ms, GPU p95 3.32 ms and three intervals exceeded 25 ms. This run also recorded a replay and ran the synthesiser. Kept the data in `out/precloud-1.json`.

Added a depth-aware, reduced-resolution volumetric cloud pass with a repeating three-dimensional random lattice, and darkened the high sky. The first attempt produced two uniform white bands over the landing field. Restricted them to the upper valleys, added two uneven banks below the summit and left a pocket over the end of the ice. Lowered the stationary camera slightly to get more horizon. Compared directions and checked how often each route was inside terrain shadow. One low angle I liked on the first line hid nearly all of the second line. Chose a light from the left that keeps much more of the glacier and forest in the light.

The farm pass removed the road climbing the headwall and kept driveways for all 123 buildings. The actual water still has a stripe up the wall. Rebuilt and saved `out/timeline/0417_summit.jpg`, `0417_cloud.jpg`, `0417_banks.jpg` and `0417_canopy.jpg`. The flight through the mist works. The floating-looking chunky ice and overly regular valley are now the obvious problems.


## 04:24 · Cutting the two arches

Flew the same eleven Needle Fold positions before and after. The original openings looked like gates built from three square bars. Each one now has a broken elliptical underside sloping with the bed and a rise on one side of the roof. Fractured shoulders support it. Each rock foot reaches below the actual slope at each vertex, with smaller pieces aligned to a common fracture. The flight checks and renderer share the same faces. Baked a second, long shadow map along the valley for those stationary objects, which helps the ice read before it enters the close shadow camera.

Found a pull-line bug in the process. The HUD announced opening 20 metres before the timing gate, enough to land dead centre and get no race time. The cue now waits for the timing mark. School counts down before requesting deployment, and its test checks for a valid time. A 14 cm change in the riverbank during work on the water made one fast, low Millrace entry hit a rock. Kept that upper bank in its original place. All 24 checks passed again, including 336 entries, and the fresh distribution ran without errors. Saved `out/timeline/0424_blue_vault.jpg`, `0424_stone_eye.jpg` and `0424_splinters.jpg`. The silhouettes are much better, though shaded rock has a round cobblestone look and the ice reads as bright crystal. Next up are contact shading, snow and the rocky slopes.


## 04:33 · One dome, broken ice

After comparing the upper route with the footage again I reshaped the summit. The first attempt gave all three lines perfectly separate parallel ridges. Softening the shared saddle keeps them on one dome at first, then they peel away from each other around the icefall. Added crossing crevasses, bands of sediment, darker ice below the surrounding surface and 19 long undercut lips. I first lit the snow crystals unconditionally and the blue shadows looked covered in white dots. They now catch only direct light. A small half-resolution ambient shading pass helps with contact, especially under the ice roof. A 12-second 1080p probe on high with that pass ran at 60.12 fps with GPU p95 of 2.86 ms. This was at the summit only.

The new geometry doubled the time needed to check the routes. Grouping consecutive faces and rejecting groups outside the search radius brought the route report from roughly 6.5 to 3.8 seconds. The test suite now compares those distances against the original all-face calculation. All 24 checks passed and the distribution ran cleanly. See `out/timeline/0433_snow.jpg`, `0433_wind_lip.jpg`, `0433_blue_split.jpg`, `0433_pole.jpg`, `0433_icefall.jpg` and `0433_fissure.jpg`.

Also found that seven of eight school prompts could appear while they ignored the first tap. Reserved the action copy for the actual input window. Simulated taps and holds from 180 ms to three seconds now complete all eight with zero repeats. In the delayed controls tests, the part just after the glacier is a pinch point for newcomers. I want to improve the shape and material of that couloir next and retest the warning timing.


## 04:39 · Light through the couloir

Measured the ground blocking sunlight every 60 m. Some 1.8 km of White Current was almost continuously blue in shade. An initial cut of three saddles only caught a little light because I gave the cross-valley term the wrong sign. A second set of oblique valleys opened the view on the middle line and broke up the west wall. Moved the snow line down in patches. The first rock layering looked like light stripes repeating on the distant mountain. Made the bedding irregular, mixed it with larger features in the distance, scattered broken scree fans below the ribs and added 15 more physical ledges.

On White Current near 2,550 m a positive clearance forecast sometimes left a low wing buried. Made the warning sensitive to current height as well and let a gentle recovery persist for a fraction longer. The assisted delayed keyboard model went from 18/24 to 24/24 landings before the last boulder pass. The coarser stick model stayed at 19/24. Tightened the directional cue among Needle Fold’s trees. Competition finishes outside the field no longer save a placement. All 25 automated checks passed after the new geometry.

The river has a winding cut into the headwall, foam behind individual rocks and a reflection based on the skyline. The comparison showed a narrow cascade where the blue stripe had been. The first half-second at the summit now reads like a step and a push, with both feet in frame. Rebuilt, then checked `out/timeline/0439_push.jpg`, `0439_basalt.jpg`, `0439_sunbreak.jpg`, `0439_pass.jpg`, `0439_brook.jpg` and `0439_meadow.jpg`. The last rear-facing view under canopy is still very flat. Next, the sharpness of distant summits and the character of the lower valley.


## 04:45 · Looking out from the forest

Added two larger formations beyond the valley, more samples in the distant rings on high, and a coarser shadow horizon that reaches past the landing field. The haze now lifts away from the tops of the mountains. An initial attempt to lift the hills at the edge of the meadow relocated some hamlets into the roads. The road audit reported five crossings. Kept the new relief beyond the farms instead, checked all 123 driveways and found no remaining crossings. Added irregular groves on the near slopes and evergreens past the farms. There are now 56,971 trees, with 3D branches nearby and shaded views of the same crowns at distance.

The assisted short-keyboard test still landed 12/12 with eight marks and about 49 seconds inside 10 m on average. All 25 checks passed. Rebuilt and flew six views in the distribution. Saved `out/timeline/0445_range.jpg`, `0445_glade.jpg`, `0445_grove.jpg`, `0445_approach.jpg`, `0445_dawn.jpg` and `0445_touchdown.jpg`. The skyline now has a recognizable west ridge. The dawn view down the gully is particularly clear. The price for all this geometry is time spent generating it. I want to measure startup and give it a proper first frame, then run a new 1080p probe.


## 04:52 · First paint and opening shock

The first visible content used to take 1.93 seconds. Put the event emblem directly into the page and timed each stage of generation. The emblem painted in 32 ms on the host. Reused aligned heights between the two shadow atlases and coarse terrain rings, shared repeated cross sections, and replaced the large arrays of rock faces with one upload per batch and packed face normals. The reported heap after a comparable title load fell from 190 to 159 MiB. The full first frame arrived at 1.61 s in development, 1.69 s with the latest farm layout in the distribution. During replacement of the meadow module a request hit a missing file. Rechecked after it was restored. All 25 tests passed. A 14-second high-quality forest probe with escorts averaged 60.06 fps, 19.1 ms p95, 4.98 ms GPU p95, up to 3.14 million submitted triangles. The whole run is still to come.

Compared all four attached cameras at eleven moments from the summit to the landing. The new pilot chute is visible just leaving the glove from inside the helmet. The belly view over the forest shows the moving shadow and the long drop on the left. The rear-facing view stays very level with the shoulders, even on steeper banks. It needs stabilization and a better view of the moving pilot after touchdown. Saved the clean rebuilt views in `out/timeline/0452_first_frame.jpg`, `0452_push.jpg`, `0452_throw.jpg` and `0452_glen.jpg`. Also found a route exploit. Following White Current while entered on Needle Fold can win with no features passed by rolling every seven seconds. I'll compare different flying styles before changing the rules.


## 05:00 · Camera rehearsal and input tests

The reverse boom swings a little across the line and lets a dropped shoulder show against the ridge. Raised the aim of the belly camera to see more of the suit. Followed the first running steps after landing. Tied angular vibration to airspeed, stall, brush, opening and the shake slider. The old helmet roll was a fraction of a full turn, so wrapping a completed roll to zero caused a jump. The low-roll comfort setting now damps the spin and higher settings follow the whole rotation.

Built `tools/lenses.mjs` to check line of sight and camera positions 30 times per second. First Needle Fold run found 85 drone positions inside trees and 95 blocked samples in the director's edit. Changed the continuous orbit, checked the length of the arm against terrain and obstacles, and reserved telephoto inserts for more open sections. No clipping or occlusion reported on the three reference flights with or without the added roll. Actual shots have made these issues much easier to spot. A test with the new drone almost cut the top of the canopy off. Raising the target fixed the framing. Removed the bright wet sparkle in deep shade and switched the free-standing rock to indexed faces with shared snow normals and separate facet lighting.

The pad now drives menus, features, equipment and replay as well as the flight. Added a light response curve for analogue steering, finger capture and controller-specific prompts. `node tools/devices.mjs --dist` passed on the host using a simulated pad, two simultaneous synthetic touch pointers in both orientations and host keyboard and mouse events. A pale height reading disappeared over the snow in the portrait shot, so added a soft shadow there. Fixed the race clock at whole minutes and corrupt medals in saved profiles. A failed ghost write now removes the old tape and keeps the latest one in memory. All 26 automated checks passed. Verified the build in `out/timeline/0500_boom.jpg`, `0500_hands.jpg`, `0500_spruce.jpg`, `0500_orbit.jpg`, `0500_release.jpg` and `0500_tele.jpg`. Next, return to scoring and test how much the assisted and unassisted pilots earn.


## 05:06 · A score belongs to a line

The exploit was easy to reproduce. A roll every seven seconds on White Current had scored 61,734 and gold for Needle Fold without approaching any of its ten features. A field landing and half the selected features now qualify for medals and a competition place. Gold needs 80%. The first rotation after each clean feature pays the full bonus, then 20% until the next. Two half turns cost the same budget as one full turn. Coach gets a clearly marked ×3 ceiling. Set the two strongest rivals' preferred height a little differently from heat to heat.

Running that shortcut again earned 44,368 raw points, no medal or place. All 75 field landings in 144 simulated beginner and keyboard runs passed at least 80% of the selected features. All 47 Coach finishes got silver. This uses an aimed canopy and doesn't prove a new human can land every time. The ordinary assisted pilot profiles landed 26 times out of 48, with the widest range in the forest. The exact Needle Fold reference is still 437 points shy of gold flying solo. A late roll is enough to clear it.

The results map used to colour the ideal path even for a detour. It now draws the tape, distinguishes passed and missed features and opens replay just before a selected bend. Clicking near the centre opened Briar Run at 76.9 s. Corrected the missing slice at the edge of the atlas and the squashed labels on short screens. Farm layout now has 111 plots, 139 bales and 33 runs of fence. A second pass softened overly regular stripes and added visible ruts. The new farm batch shares its 26,692 triangles with collision. All 27 checks passed and the fresh build was clean. Saved `out/timeline/0506_contours.jpg`, `0506_scores.jpg`, `0506_replay.jpg` and `0506_standings.jpg`. Next up is a closer look at the cloud bank and lighting conditions, then another full high-quality timing run.


## 05:10 · Cloud on the shoulder

The reference has much deeper blues above the glacier than the earlier build and the whole horizon doesn't turn white. Lifted the distant snowline and shifted the high haze toward a darker blue, leaving dense air at the foot of the valley. I accidentally introduced a name shared with a foliage variable, which broke both tree shaders. Scoped the air calculations and retested. Added a second pair of cloud crowns, estimated the light reaching each cloudy sample from two sunward probes and filtered the low-resolution cloud layer with the scene depth so its edges don't leak over nearer cliffs. There's a better roundness in the tops, though the far ridge still looks rather level. Dialled down the edge glow in the couloir.

Wingmen leave a wake of rising, turbulent pockets. The ghost now fades at the camera and glows slightly at a distance. A backwards timing test revisited 324 smoke samples exactly. Rebuilt and checked six views at 1536 × 864 in `out/timeline/0510_cloudsea.jpg`, `0510_vapor.jpg`, `0510_wakes.jpg`, `0510_span.jpg`, `0510_haying.jpg` and `0510_evening.jpg`. The smoke works especially well above the stream. At the nominal bridge approach the span can barely be seen in front of the rock. Look at that again closer. Launched a full Needle Fold probe with both escorts on high. While it runs I'm looking at contact and time to react to obstructions.


## 05:18 · Watch the turn

Needle Fold with two escorts landed after 167 seconds with ten hits and 61,778 points. That run averaged 60.01 fps at 1920 × 1080 high, with 18.5 ms at the 95th percentile and 19.5 at the 99th. Four of 10,032 frames exceeded 25 ms and the slowest took 40.4 ms during the first drop. GPU time averaged 3.72 ms and peaked at 9.59 in the forest. Saved the full figures in `out/altitude-2.json`.

I found that a dry gravel bar in the channel could count as a water strike. Collision now interpolates the actual river strip and compares that with the gravel. Added head and boot checks close to walls and cables and changed the soft wing-tip test from a distance down the course to snow, grass and slope. Warnings used to sample two points on a straight line. The new lookout flies short predictions with the held controls, including bank and flare, at roughly 12 Hz. It warns in Assisted and Coach and doesn't correct your steering. It stayed silent when tested against the three reference flights. In a held turn starting at 24 s it warned 1.4 s before hitting ice. Countersteering after 0.9 s cleared it and the pilot lived. The early cue is a forecast, so it can appear even though an input you're just about to make will avoid the strike.

Strengthened contrast behind the readouts after seeing white digits over snow. Checked the new build with the same turn and a forest entry. Saved `out/timeline/0518_icewarning.jpg`, `0518_correction.jpg`, `0518_timberwarning.jpg` and `0518_scrape.jpg`. The last one is a staged brush for checking the spray. All 29 tests passed. Next I want to look at how much room a new pilot has to correct after a dive, and at the jagged stripes in the ice on the right of that recovery shot.


## 05:29 · A place to push off from

A full dive held for 0.56 s at Silk Dome hit the snow in Manual. The same tap in Assisted bottomed out at 1.5 m. Holding for 0.82 s still hit. Left the help at that strength. The 200 ms steering test at 56 m/s settles 4.94 m to the side after three seconds. A 2.5 s bank at 50 m/s measured 211 m radius with the limiter, 150 m without it.

The first new skyline gave me a row of evenly spaced pyramids. The texture repeated across each face like a grid. Broke up the crest at different depths, gave each mountain a different slope and warped the rock in world space. Lowered the relief of the sediment bands in the ice. The first cliff attempt produced a thicket of toothpicks in the path of the pole camera. Shortened and embedded the rock, then traced the lip with actual projecting snow cornices. Added snow caught in seams, worn boot marks, a gold wind flag and drifting powder at the exit. The pilot shifts weight before stepping off. Reframed the reverse pole for the first stride on landing.

Woven Span now crosses the stream on a 169 m suspension deck with marked rails. High Wire has trestles, pulleys and coloured markers. Cleared trees from both structures. The separate audit recorded 13,460 triangle centroids on the collision surfaces, and at least 1.3 m clearance across 26,595 test positions within the two gates with wings level. Kept round collision for the six-sided rendered ropes. The offline mix at 44.1 and 48 kHz peaked at −2.5 and −2.3 dB respectively. Both dropped from −21 dB on a skim to −42 under canopy. The new exterior microphone follows the camera. Verified audio from the rendered samples and channel levels, without a listening test.

All 29 checks passed. The new build loaded cleanly. Saved `out/timeline/0529_summit.jpg`, `0529_leap.jpg`, `0529_scarp.jpg`, `0529_facet.jpg`, `0529_high_wire.jpg` and `0529_woven_span.jpg`. The flag and tread give a sense of scale just where the pilot stands. In the approach to the larches one or two trees look detached above a distant ridge. Check tree bases against the moving terrain rings next.


## 05:40 · Flying the landing

The tree bases were placed on the mathematical hill, sometimes above the rendered ridge between two far vertices. Applied the same ring interpolation to the trees. The next set of approach pictures put the strays back on the hill.

Tried landing with delayed, discrete keyboard commands. Steering alone frequently put the pilot 10–25 m away. Adding brakes and longer glide brought all 36 approaches inside 8 m in 23–28 s under canopy. Added a white landing marker to the optional guide. It estimates where you will land if you let go now, including the turn and brake pressure left in the system. In the late pull pictures you can see it beyond the orange ring and the cue to brake. The flare cue at 4.8 m allows roughly 270 ms to respond. A level flare at 3.25 m scored 5,994, a pull at 5.5 m scored 2,045 and riding it straight in scored 1,369. A held button from opening needs releasing before it can flare. Moved the opening prompt to the timed pull line. Early deployment remains possible. Corrected the distance display during inflation of the canopy and added the pilot's first few steps to the sample replay.

31 checks passed. The production build ran cleanly in the host. Saved `out/timeline/0540_shock.jpg`, `0540_lineup.jpg`, `0540_steady.jpg`, `0540_tooLong.jpg`, `0540_brake.jpg` and `0540_boots.jpg`. Next, compare race splits and check whether a full store or an older tab can leave a record attached to the wrong ghost.


## 05:50 · Scouting, the clock and a production-only bug

On a timed flight the old HUD announced points while a gate penalty ticked away off the clock. Moved the 8 s penalty into the clock. The split now compares adjusted times with the recorded flight. A stale tab could erase a faster time by saving its settings. A tight quota could also fit the new ghost and leave the old time. Now the profile takes precedence. Ghost files carry their own time and splits, and an unsaved recording stays available for the session. Added the quota and second-tab case to the suite. Lowered the last rival's flight path by 3 m after seeing repeated disqualifications. Across 36 fresh heats all 180 rivals qualified. A simulated pilot smoothing the bends with the starter suit beat the three pace ghosts by 0.19, 0.83 and 1.32 s. Kept them as they were.

Selecting a marker now runs a few seconds of the approach in a corner of the relief map. Tap to enlarge, or start here in Free flight. The final marker starts 410 m before opening. Looked at both orientations in Chinese on a phone-sized display. The two end labels collided with the route on the shallow layout so hid them there. Swapped the suit and light swatches for inspectable scenes. The first suit preview turned the ridge upside down. Moved the camera above the pilot. The first production pass still showed the red suit behind the teal suit name, and a green hillside next to Winter, even though the development version was correct. Found the computed property missing from the built frame function. Replaced it with explicit assignments and repeated the same views. They match now.

A helmet recording of a back deployment exposed a 14° horizon jump in a single frame. Unwinding the roll over 0.72 s cut the maximum step to 6.2°. Rotated the helmet contact point with the suit, checked each boot against the slope, levelled the camera as the feet come down, and gave the strongest lens setting more room for the boots. Eased the long lens down through touchdown. A successful school landing now unlocks dusk and skip.

32 checks passed. The clean production sessions are in `out/timeline/0549_inset.jpg`, `0549_scouting.jpg`, `0549_race.jpg` and `0549_finals.jpg`. Kept the broken previews `0549_tidemist.jpg` and `0549_winter.jpg` alongside `0550_suit_check.jpg`, `0550_winter_check.jpg` and `0550_autumn.jpg`. Next look at the ground at grazing incidence, and what the clouds are doing against the dark sky.


## 05:59 · Forest floor and the far hillside

Compared the slope and landing pictures with the lower sections of sets A, B and C. In my build the trees stood too far apart across the valley, the haze turned a shaded wall into a flat grey slab, and at about a metre from the ground the highlights came apart in squares. Isolated the last problem with all grass geometry turned off. The height derivatives on a noisy surface were imprinting the screen's two-pixel sampling blocks. Generated bent leaves and their two slope components into a seamless tile. Suppressed the other micro-relief over short turf and tested the same hillside from 62 cm. Added upright seed heads, ferns, patches of wildflowers, fine litter and a longer sweep of grass. Rejected middle-distance clumps where a coarse triangle bridged a sharp hollow. The audit of 64,988 distant clumps found no roads or water in the grass and a maximum height error of 6.4 cm.

The outer trees ran beyond the height texture. Depending on the ring, some could disappear under the hillside. Extended the grid to include the coarsest supporting vertices of every tree, tested the bounds and planted long irregular spurs on the other side of the fields. There are now 79,364 trees. Gave the first kilometre of shadowed air a stronger blue cast and thinned the haze nearest the field. The first attempt was too purple in the shade. Kept the mist in the high hanging valleys. A separate replay audit found a 16.4° camera jump on touchdown, now down to 0.19–0.24° in all three cuts. Adjusted the framing of the pole and belly cameras under canopy.

34 checks passed. `out/meadow-0.json` records an 18 s run through the lower forest and opening with both wingmen. It averaged 60.09 fps at 1920×1080, p95 19 ms, maximum 22.2 ms. In the new distribution saved `out/timeline/0559_larches.jpg`, `0559_turf.jpg`, `0559_seed_heads.jpg`, `0559_hay_lip.jpg`, `0559_forest_spurs.jpg` and `0559_roundout.jpg`. Console clean. Next inspect storm and low sun, especially a very flat patch of sky in the weather picker.


## 06:06 · Weather that reaches the valley

Storm had a line across the horizon like the underside of a very flat roof. Added a second volume of cloud with an uneven ceiling that drops from 4,140 m near the summit to 2,050 m over the field. The first pass was an unbroken layer of pale cotton. Raised the base, darkened the core and added rain trailing down from the cloud, sleet higher up and longer streaks nearer the valley. Breaks in the light drift across the hillside and the pilot. The shadow pattern approximates the broad drift rather than tracing every wisp. Kept the rain beads at the edges of the glass, with the shake slider controlling how visible they are. After seeing a neat row of them along the top I changed their spacing and made them smaller.

The keyboard run through school, the three scored modes and a feature retry caught dotted clouds in Light quality at 18.67 s. Added more sample positions and combined the neighbouring rays during enlargement. The same frame reads as a soft cloud now, still much softer than High. Skipping the canopy no longer claims a soft landing.

The distribution passed all 34 checks. The helmet probe in `out/rain-1.json` ran 22 s of Briar Run through the forest and stream in storm with both wingmen. The host measured 60.04 fps and p95 18.9 ms. One frame took 25.9 ms. Saved `out/timeline/0606_ceiling.jpg`, `0606_flurry.jpg`, `0606_storm_pines.jpg`, `0606_squall.jpg`, `0606_rainbreak.jpg` and `0606_field_showers.jpg`. Next return to the first-time experience and check where a pilot who makes big, late corrections actually loses the line.


## 06:14 · Finding the turn

White Current, hands off. For 41.9 seconds the pilot coasts straight down the hill. It took looking at the stills from 10, 16 and 29 seconds at full size to find the old arrows at all, pale orange on bright snow. Changed them to short strokes of amber with a dark edge, reduced the stack in the rock slot and put tiny corners at the feature limits, occluded by real rock. The HUD gives the height limit on approach. The first few flights teach brief corrections. A miss now distinguishes height from width. The delayed beginner simulations reached the field in 8 of 12 flights with normal assistance and 12 of 12 with Coach. Manual managed 5 of 12. These are simulated inputs, not playtesters.

From the end of a ranked run F goes directly to Free flight at the last feature. R takes you back to that same event from the top. Kept the two parts of school as separate tapes so the map can replay either one. Portrait shows the records below the difficulty now. Added a continuous clearance check every half metre along all three guides. The tightest approach to an object was 2.78 m on Briar Run.

35 checks passed. In the rebuilt distribution the scripted hands-off pilot banked 1,191 points. At Blue Split the pilot was 52.76 m off centre, just inside the width, but 50.60 m above the ground. The screenshot called `0614_wide.jpg` actually says “Too high”, correctly. The feature retry, including simulating the first 85 ticks after restarting, took 19 ms in the browser. The other captures are `out/timeline/0614_guidance.jpg`, `0614_left_bank.jpg`, `0614_correction.jpg`, `0614_practice.jpg` and `0614_window.jpg`. Next look at the new pasture geometry and pilot grounding, and make records more useful across multiple attempts.


## 06:21 · Flight log and a whole career

Shipped a logbook on the map. Its profile traces four slices of the mountain, with dots on the flight line for clean passes, misses and unvisited features. The table remembers attempts, successful passes, lowest clearance and best speed at each feature. Selecting a row opens the real approach preview with Free flight selected. Storage checks include old saves and merging a better low pass written from a second tab.

Ran the rebuilt file through flight school, White Current with wingmen, two times on Briar Run, an early opening, a full practice retry, a ranked restart, the Open and equipment selection. The keyboard run took 16.09 s on the accelerated test clock. It earned 28,615 including 2,094 for formation, a time of 2:16.71, third in the Open, then winter. The second timed run missed a feature and retained the previous ghost. Both school tracks can be replayed. The small landscape test found a map button obstructing Wingmen, then a score caption hidden behind Fly again. Let the content determine the size of the scrolling section. The full synthetic touch career passed at 568×320 in 8.94 s. The long standings page now needs a scroll on that screen. I also noticed the school distance included the omitted reach between drills and corrected it for the next build.

37 checks passed, including a new check for a pilot who could previously stand on a cliff after an early opening. Dated distribution shots in `out/timeline/` are `0620_log.jpg`, `0620_study.jpg`, `0620_ghost.jpg`, `0620_timed-practice.jpg`, `0620_cup.jpg` and `0620_score.jpg`. Next review the new boots, fabric, herd and bells together on final approach.


## 06:26 · A shoulder in the frame

Looked back at the pole references with companions crossing above the snow. I had both wingmen ahead, leaving two unbroken smoke stripes behind a small, centered pilot. Staggered them, one flying lead to the left and one on the uphill shoulder to the right. Softened the plumes and warmed the trailing smoke. First camera change went too high. I could see the pilot's back, but the horizon and second flier disappeared. Lowering the boom and aiming slightly off centre brought them back. Pulled it farther away on narrow screens after the portrait fit checks.

The grass now has 56 cattle in nine groups, with 1,976 small rounded contact sections and the nearest bells panned from actual positions. The swaying tail hair is decorative. The closest animal is 32.76 m from the landing point. The fixed landing animation used to float 85 cm above a steep snow slope or sink to the pilot's waist. The rig now plants shoes and drapes the fabric on the local triangles, shortens the run on steep ground and preserves the canopy on the last frame of a hard landing. The field is easy to see behind the pilot in the new distribution.

38 checks passed. The camera path audit saw no clips on the three normal flights. Kept `out/timeline/0625_partner.jpg`, `0625_carve.jpg`, `0625_shadow_run.jpg`, `0625_tow.jpg`, `0625_pasture.jpg` and `0625_soft_feet.jpg`. One defect remains particularly evident at the bottom edge of the image at 45 s on White Current. The dark flecks on snow are little squares. I'll work on how light catches that surface next.


## 06:31 · Flow past the lens

Comparing identical shots at 45.3 seconds on the glacier and 108 seconds above the stream confirmed the square flecks were coming from screen-space height derivatives, even with the plants removed. Differentiated two continuous stone and snow layers before filtering, then blended their normals. The first try left dotted lines along the wind ridges. Replaced the last derivative there with the analytical slope. Added deeper blue in the cuts and a second fracture layer sampled along a short refracted ray under the ice.

The old blur was a stretch toward the corners. The new one estimates optical flow from the velocity vector and the camera depth buffer, with a sharp band around the pilot and less blur down the middle. Compared twelve pairs, then shortened the shutter a little so the nearest grass is still legible. The rebuilt `out/timeline/0631_fine_snow.jpg`, `0631_refraction.jpg`, `0631_ice_sill.jpg`, `0631_larch_turn.jpg`, `0631_strata.jpg` and `0631_river_flow.jpg` show those passes.

The 29 s ice probe with both wingmen in `out/fracture-2.json` averaged 59.98 fps. Frame p95 was 18.5 ms and GPU p95 4.3 ms. The longest frame was 64.5 ms in the first fraction of a second. Startup itself was 2.20 s to first draw. Those two figures make load and restart cost a worthwhile next target.


## 06:38 · Starting faster, keeping the last turn

The first attempt to generate the height atlas in a second thread actually slowed the first draw. The thread only started once the main thread had finished creating the world. Waiting for a start signal before building trees and obstacles brought the first production draw down to 1.65 s here, versus 2.10 s with the sequential fallback. Moved the nine sound buffers into that job too. Starting the instrumented run at 20 s, including seeking back to the right frame, went from about 38 to 19 ms. I still saw one 60 ms interval after starting, so this does not explain every hitch.

The first frozen title frames differed because the loading overlay was mid-fade. After allowing for that, three 1440 × 810 snow passes from development, production and the fallback had identical file hashes. The leading shoulder and other cues are clear in `out/timeline/0638_descent.jpg`, `0638_launch.jpg` and `0638_touch.jpg`. Both audio suites and the controller, drag, keyboard and simultaneous touch sequences passed through the host.

Improved the very nearest grass, including the view from behind a landed pilot. On the other end of the scale a high pull over scree still took 53.15 s. Brought that down to 35.99 s by accounting for the falling valley floor, capping the rate change as steering settles and always easing out below 10 m. Of 7,188 simulated pulls including unusual altitudes and late openings, none took over 37.30 s to first contact. Ordinary pulls still took about 28 s. Next, make the replay respect that pace, review school prompts with unusual settings and check what the lowest graphics setting really costs.


## 06:44 · Cutting the flight

The replay now offers a highlights edit as well as the whole recording. My first edit ran three ground shots in a row on Needle Fold and skipped both arches. The lowest clearance did not coincide with those crossings. I now use the actual scoring marks to preserve the distinctive shapes, keep one low pass per zone, include the closest approach, a roll if available and the opening and finish. Full recorded time remains available with manual cameras. The director shortens a very high descent and holds one stable angle through it. Touching the picture hides the controls. I checked the scrub marks on both phone orientations during development, including the Chinese labels in portrait.

The three automated edits lasted roughly 32 to 35 s before the walking frames. In the distribution, `out/timeline/0644_reel.jpg`, `0644_closest.jpg`, `0644_vault.jpg`, `0644_eye.jpg`, `0644_wire.jpg` and `0644_feet.jpg` now read as one trip with very different views. Inverted controls and the lesson with guidance turned off now have matching instructions. Smoothed a large one-frame jolt from a severe brush over 0.15 s for the visible body and camera while retaining the instantaneous bank change in the physics. 41 checks passed including new assertions on the short edit. Time trial still lacks any way to tell whether you're gaining when the other pilot disappears behind you. That's next.


## 06:51 · Racing a pilot you cannot see

The time trial now indexes the first crossing of each downhill metre on the recording. A loop cannot replace an earlier split. The ghost keeps its actual position and the clock compares equal progress with the accumulated eight-second penalties on each side. The results table lists speed, clearance, elapsed time and gap, or the scoring bonus and lateral offset in points modes. Selecting a row jumps to its approach in the replay. A separate practice button sends you straight to the feature without risking the record.

The first browser check counted the hidden column label when parsing the gap. The touch trial also tried to press the restart button in flight when it lives in Pause. Fixed both tests and reran them. The production keyboard and portrait touch careers completed all three routes including school, a deliberately missed feature, replays, a crash, practice, a third place and the winter unlock. See `out/timeline/0651_ghost.jpg`, `0651_splits.jpg`, `0651_highlights.jpg` and `0651_cup.jpg`. These runs deliberately disconnect storage and keep the record in the tab.

An off-line flight through Blue Vault found a real camera problem. Two frames inside the roof completely hid the suit. Shortening the vertical boom offset near solid surfaces lets the player see the exit again. The Light setting now streams just the rock and ice triangles needed for the current view and nearby shadows. Glacier submissions fell from 1.45 million to 671,000 in the phone-shaped trial. Next up is finer manual control from a keyboard.


## 06:59 · The keyboard and the river

Tested five responses to quick up and down key presses. Manual keys start at 42% when diving and 56% when pulling, reaching full travel in 150 ms. This reduces an 80 ms pull in trim from 1.66 m to 1.06 m of eventual climb relative to doing nothing. The trade is about 17 cm less emergency climb after half a second. In the larger matched trials, 229 of 324 different simulated flights reached the field with this curve, up from 132. One coarse controller reacting only to the rising ground did worse. The change is confined to Manual keyboard flight. Assisted and Coach still made 12 of 12 landings each in the original key test.

Kept the early sheet that was still in the output folder as `out/timeline/0325_sheet.jpg` before running the comparison again. The new shot of the valley still showed a river with two bare symmetrical banks, and roads to villages on either side that never met. Planted irregular stands of deciduous trees, small orchards and windbreaks, leaving the landing approach open. Joined two roads over a deep bend with a roofed timber span. The contact grid picks up the deck and rafters. The channel under it is open. `0658_descent.jpg`, `0658_field.jpg`, `0658_waterway.jpg`, `0658_village.jpg`, `0658_crossing.jpg` and `0658_orchards.jpg` show the new build. The last four are inspection cameras away from the main route.

Light now also uses a simpler shadow mesh for trees. The 72-frame mobile-sized strip through the forest and last slot showed the cable crossing in the right place and continuous stands across the meadow. The next weakest area in the new sheet is scree. Some larger rocks look almost black and the ground between them is too uniform.


## 07:04 · Shale and shade

Compared nine passes between the snowline and the woods. On the old sunlit shoulder, light and dark speckles covered the entire ground at about the same frequency. In the shaded cleft I could barely see the edge of the left boulder. Generated a periodic field of 14,620 overlapping plates, with varying slopes on their upper faces, occlusion where the big pieces bury small ones, and two sizes of deposits in broad streaks. Gave the exposed faces of the big blocks some lighter mineral bands. The first shader edit used the wrong vector type in a maximum and removed the entire mountain. Fixed that and checked the console, then compared identical views again. In the production build `out/timeline/0704_shale.jpg`, `0704_shade.jpg`, `0704_wash.jpg` and `0704_moraine.jpg` show the results from 4–6 m up. The flakes are shading detail. The larger fallen stone is solid as before.

The menu audit found that the hidden practice shortcut was still active after a successful ranked landing. Disabled it there and added a check to the career run, which passed. The clock now identifies the pace flyer when a personal best has survived but the ghost did not fit in storage. Next I want to see the title and settings on narrow screens again.


## 07:09 · A quieter camera and a better step

The live title holds the pilot clear of the controls even through the wooded section on a 390 × 844 screen. The previous settings page was 918 pixels tall on a 720-pixel screen, hiding several controls. Grouped the settings by use and added live percentage readouts and a short explanation of each control assist. Steady view overrides lens curvature, bank roll and vibration together without losing any of the slider positions. It starts on if reduced motion is requested. On the exit the arms now hang with softer folds, the shoulders breathe and the pilot checks the line before stepping off. The glance follows through to the helmet view when shake is on. See `out/timeline/0708_options.jpg`, `0708_steady.jpg`, `0708_shoulder.jpg` and `0708_step.jpg`.

A completed lesson used to put a landing in the log with zero flights. It now adds one flight and only the distance actually covered, leaving personal feature records alone. Fixed two ways of losing a replay to a late key during the impact cut. The device test and the portrait Chinese career test both passed against this build. Looking back at the stream in the third reference set I want more broken edges, shorter trees and irregular walls close to the water at Millrace.


## 07:13 · The creek

The first sequence of eighteen helmet views explained the problem. I was looking along two very similar banks for nearly ten seconds. Added twelve undercut stone ledges, splintered faces and short groups of young trees on alternating banks. The first version gave the slot a convincing silhouette but left the shore looking mown. Clusters of green shrubs and fans of rock now follow the current around the bends. The water picks up the wakes of the added boulders. Large and small plants use the normal tree collision shapes. The production views are `out/timeline/0713_tributary.jpg`, `0713_hardstone.jpg`, `0713_willows.jpg`, `0713_crease.jpg`, `0713_millrace.jpg` and `0713_bend.jpg`. All 43 tests passed. Sampling the normal route cameras 30 times a second found no hidden pilot centres or camera collisions.

Slowing down the summit push exposed a backward bend of the left knee in the first 50 ms. Corrected the knee direction, bringing the peak movement from 40 to 9 pixels in one frame. The boot contacts stay in place. The replay now starts from the stance at the actual time of the jump. Next I want the points for linked passes and the cost of a crash to be easier to see mid-run.


## 07:17 · The price of a mistake

Added a small row of pass marks below the next feature in events with guidance. Gold means hit, coral means missed and white means next. The callout says when passes are linked. The feature table now reports the longest chain and the rule for the bonus. Pausing shows the bank, the amount at risk and the medal target, or elapsed time and added seconds for a race.

At The Apron the first pause card said 2,478 banked and 4,151 at risk, while the live score was 6,630. Both parts had rounded down. Changed the displayed remainder to the difference of rounded totals. The post-flight rows now apportion the last few points to the categories with the largest fractions. Both career runs check the exact sum and the chain in the browser. The 44th automated check covers 731 partial totals, including losses. See `out/timeline/0717_chain.jpg`, `0717_risk.jpg`, `0717_impact.jpg` and `0717_score.jpg`. Started a full real-time storm descent with escorts in helmet view through the new gully.


## 07:22 · Catching the wing

The full storm run finished all ten Briar Run passes with both escorts and the helmet camera. Over 9,900 frames it averaged 60.00 fps at 1,920 × 1,080. The 95th percentile was 18.7 ms, GPU 5.48 ms. One interval exceeded 25 ms. Kept the full report as `out/storm-1.json`.

Previously the main canopy could pass right through a cable above the suspended pilot. Moved its parametric cloth profile to a renderer-independent module and sampled the middle of the inflated wing against nearby solids, including steering and brake deflection. The pilot, inflated cloth and open space between are distinct. The fine suspension lines remain visual. Six identical camera views before and after extraction matched pixel for pixel. All 45 checks passed.

Staged two approaches at High Wire using the inspection hook in the new build. In the first, the fabric caught the cable while the harness had 10.28 m of ground clearance. Starting 2.95 m lower cleared it. The normal line flies through here before opening. `out/timeline/0722_entry.jpg`, `0722_risk.jpg`, `0722_contact.jpg`, `0722_clear.jpg` and `0722_beyond.jpg` show both passes. The second and third shots show the same instant, since the strike had already stopped the flight. Extended the contact command with a second sheet of twelve interface views. Next I am checking the landscape phone layout and small-screen readability.


## 07:27 · Small screens

At 844 × 390 a checkerboard stood out in the cloud above The Apron on Light. It came from a repeating 2 × 2 pattern in the volume samples. Four diagonal reads at exactly half a texel now average both alternations. Compared six views from the same positions. There is still some soft grain in the cloud, but the grid has gone. Replaced the black rectangle during a late approach load with a small section through the actual slope. The career check now waits for live pictures as well as checking the selected feature. Added safe-area margins for touch controls and menus. Moved labels off the interface pictures in the contact sheet.

The landscape touch run through the new build completed school, eight White Current passes, a personal ghost, a penalised run, third place in the Open, practice and a trip to Millrace via the log. See `out/timeline/0727_chain.jpg`, `0727_scout.jpg`, `0727_cup.jpg` and `0727_study.jpg`. Next I'm going back to the views past the pilot in the four frame sets.


## 07:34 · Below the wing

The belly frames had the pilot dead centre over the horizon for almost two minutes. The fourth set of stills shows how much a small offset can do to separate a boot from a glove and the ribbing of a wing. Tried two lengths of arm and a wider swing. Kept a moderate offset with a smaller swing in portrait and an almost straight view for Steady. The four angles from that build are `out/timeline/0731_belly_snow.jpg`, `0731_belly_spire.jpg`, `0731_belly_bend.jpg` and `0731_belly_slot.jpg`.

Lowering the target by 2.78 m exposed a new camera problem. The lens came within 15 mm of a bank rock. A first correction retracted the boom into another rock. Testing along the shortened arm helped, and the closest approach to a rock on that run is now 19 cm. An ice lip then sent the camera up 93 cm in a frame. Moving the aim with the lens and sampling the height ahead and behind reduced peak displacement relative to the pilot to 16 cm per frame on Needle Fold. The biggest change of angle on that deliberately low run went from 24.7° to 6.6° per frame at 60 Hz. The pilot still hits the rock at 109.51 seconds on the lowered Briar Run, which is the correct outcome.

Added `node tools/lenses.mjs --normal --low=2.78` and the same optional second argument to `game.debug.seek`. The final shots of this experiment are `out/timeline/0734_sweep.jpg`, `0734_skim.jpg`, `0734_cornice.jpg` and `0734_boots.jpg`. The last is a 42 cm pass, on the edge of a crash. Next is a check of the standalone build and instruments before the full verification runs.


## 07:36 · An interrupted run

The initial graphics loss test left instruments floating against an empty blue background. During a real interruption the clock could keep advancing without a picture. Added a bilingual waiting screen, stopped the audio and simulation and kept the original run paused on restoration. My first test harness queried a frame counter before it existed. Fixed the wait condition and tried again with live time.

Forced a loss inside the glacier in the distribution. The pilot stayed at 33.458 s through recovery. The next 0.4 seconds after resuming took the pilot over the next lip. See `out/timeline/0736_before.jpg`, `0736_lost.jpg`, `0736_after.jpg` and `0736_resume.jpg`. Added a repeatable `node tools/restore.mjs --dist` check using a real pause and an Escape key event. It passed on a second run at 33.283 s. The graphics library logs two expected notifications in this check.

The game code is ready for the final pass. I will rebuild it, check the clean page, capture the full image sets, run the timed flight without other render requests and finish the guide with the results.


## 07:40 · The distribution

Ran all 45 checks, rebuilt the 1,003,799-byte page and loaded `/dist/index.html` with no query parameters at 1920 × 1080. The first draw was at 1,708 ms on this run. One inline script, no imports or resource requests in the page performance log, no console errors. The visor caught the ice face and the live pilot was still clear of the title and buttons. Kept `out/timeline/0737_lowtrace.jpg`, `0738_contact.jpg` and `0738_interface.jpg`. The new label gutters leave the controls and the text along the top visible.

The flight probe got all 28 marks, all 336 perturbed entries and nine complete noisy flights. The three solo scores were 50,007, 58,084 and 56,563. Needle Fold is still just short of gold when flown exactly by the demonstration pilot. A cleaner low section or a little formation flying makes the difference. The complete real-time Needle Fold run is in progress. I am keeping camera captures out of that request and writing the guide while the pilot flies.


## 07:45 · The three long sequences

At high quality the Needle Fold probe with wingmen reached the ring with 10 passes and 61,772 points. The 10,035 frame intervals averaged 16.67 ms. The 95th percentile was 18.6 ms, the maximum 24 ms. The GPU sample at the 95th percentile was 5.55 ms. No interval exceeded 25 ms. See `out/performance-2.json`. Two more full-length runs are in progress.

Photographed each line every half second, 984 pictures across 29 sheets in `out/filmstrip/`. Checked the sequence of the chase over the white shoulder, the helmet through Millrace and the pole coming out of Stone Eye. Compared the snow, ice and creek with the four reference sets. The ridge through the larches is particularly convincing in motion. The shapes in the glacier are much more angular and the blue stronger than the footage. The last half-second sample for White Current and Needle Fold is just before contact. The real-time probes record through landing.

On a fresh profile the scripted desktop and both phone runs passed school, earned silver on White Current, kept the 2:16.71 time after a penalty, placed third in the Open and unlocked winter. The browser tests use a simulated pad and touch pointers. Rechecked the delayed player inputs in the simulator too. See `out/timeline/0744_chain.jpg`, `0744_study.jpg`, `0744_cup.jpg`, `0745_log.jpg`, `0745_highlights.jpg`, `0745_splits.jpg` and `0745_formation.jpg`. A lot of photographs have accumulated. I'm making the notes and filmstrips easier to page through offline.


## 07:52 · Three landings and the sound of the field

The remaining two high-detail runs landed at 60.00 fps on White Current and 60.01 fps on Briar Run in a storm with both wingmen. The 95th percentile across each run was 18.6 ms. Three intervals out of 29,457 took over 25 ms. The worst was 35 ms at 133.26 s, at the end of opening on White Current. The raw data are `out/performance-0.json`, `out/performance-1.json` and `out/performance-2.json`. Running the same storm sequence at 844 × 390 on Light to check the reduced workload on this host.

Rendered the audio checks again at 44.1 and 48 kHz. Direction, opening transient, weather, mute, pause and the change in pitch past a fixed microphone all passed. The full Briar Run signal measured −24.4 dBFS RMS in the field and −41.4 under canopy. The waveform drops abruptly after opening. The plots are `out/timeline/0750_basic.jpg`, `0750_polish.jpg` and `0750_line.jpg`. I can measure that difference here but cannot judge the sound by ear.

Tried the single-file page with the worker disabled. The main thread made the same scene, with first draw at 2,071 ms. Flew from the Chinese title, restarted and paused. See `out/timeline/0751_test.jpg` and `0751_pause.jpg`. The new archive presents a journal page beside each picture and allows jumping to passes in the filmstrips. Its first scrub test cancelled an image request by changing the picture twice during the same frame. Coalesced those changes. Both browser sizes then passed. See `out/timeline/0751_entry.jpg` and `0751_creek.jpg`. Shortened the space between tabs to fit the fourth one on a phone. Next I will check the regenerated page, reports and all the links.


## 07:55 · On the ground

Same storm, helmet and two wingmen, this time using the Light preset and an 844 × 390 buffer. Still ten passes and 63,712 points. Median submitted triangles were down from 2.41 million to 566 thousand. GPU time at the 95th percentile fell from 5.56 to 0.91 ms. The host averaged 60.00 fps, maximum interval 21.7 ms. Both resolution and detail changed. The report at `out/light-1.json` is a measurement on the desktop host.

The half-second strips stop very close to the ground. To check what happens next I went into each recorded landing with the pole, ground, chase, drone and distant cameras. The feet come down on the orange disc and run forward. The pilot turns away from the canopy as the fabric folds behind. The drone sometimes leaves the canopy outside the frame at the end. Kept five views across the three landings in `out/timeline/0754_flare.jpg`, `0754_touchdown.jpg`, `0754_canopy.jpg`, `0754_runout.jpg` and `0754_standing.jpg`.

The remaining check is to open the final archive, follow its links and make sure the last pictures and final guide are included.


## 07:56 · Back at the summit

On a portrait screen the archive now fits all four tabs. Stepped from the first grey flight to the low camera tests and opened Shale Fan, Millrace and High Wire. Checked both the first and last frames. From the photo of the collapsed canopy I followed Play Lowtrace back to the ordinary title screen. The page drew in 1,651 ms. Three presses of Space took me to the map, summit and exit. At 6.87 seconds, by then looking through the helmet, I had 167 km/h and 39 m between the suit and the snow. The pause key stopped the flight. No console errors. See `out/timeline/0755_exit.jpg` and `0755_lip.jpg`.

The starting checkerboard, individual passes and that return to the summit are indexed together in `out/review.html`. The guide has the commands, control and scoring rules, timeline, performance reports and limitations. The measurements are from the available desktop render host and simulations. Listening on headphones, handling a physical controller and playing on actual lower-powered devices are outstanding human checks. The game itself is entirely in `dist/index.html`.

