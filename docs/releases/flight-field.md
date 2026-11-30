# Bay 0 field observations

The optical service expedition begins at the R1 mill on seed 713. Choose Bay 0 in the destination picker and release the movement keys during **Fly there**. The normal guide includes both service landings, Bay +1 and the trip home. [Route and controls](flight-route.md)

![Original blank exterior, corrected high approach, optical head and final grating in the actual 4K flight](../../examples/flight/projector-descent.jpg)

The 73.765 s Industry-to-projector flight on revision `183b1144c0dc58918e3483e1eda55c71d7356f79` supplied 3,746 timestamped Chromium compositor pictures at 3840 × 2160. FSR 1 Quality used 2560 × 1440 internally on an NVIDIA GeForce RTX 5080. The pilot flew at a horizontal field of view of 75°.

An earlier candidate lost the exterior entirely for 15.66 s. The corrected flight contained zero pictures with over 95% black pixels. The greatest mean whole-picture change between successive images from 39 s through the surveyed descent was 3.44 levels on an 8-bit channel before the last ten metres. The largest change within those last ten metres was 14.34 levels as the pilot crossed the physical optical field. The calibration readings rose on the lower grating and fell to zero above both heads. Recording and encoding add load, so these figures describe the film.

| Station | Hall span | Optical head separation | Stair rise | Close projector faces |
| --- | ---: | ---: | ---: | ---: |
| Bay 0 | 48 km | 30.10 m | 8.40 m | 3,886 |
| Bay +1 | 56 km | 34.69 m | 8.40 m | 4,126 |

The lower grating at Bay 0 supports a walker at an eye height of 1,786.50 m in the station chart. The upper grating supports 1,794.90 m. Both marks restored onto the recorded floor in a fresh server and browser. At the R1 extraction hood, the field pilot crossed the same downwind plume three times. On the exposed station roof the sampled density, local extinction and aerodynamic response were all zero under the heads and above them.

On the return to the cavity, a cold regional renderer briefly exposed the pale Atlas footprint beneath the Bay 0 roof. At matched camera poses, the largest adjacent-picture change around the handoff was 62.87 levels out of 255. Preparing the surveyed steel during ascent reduced it to 0.089 levels. The three columns show the same part of the climb before, during and after the handoff.

![Comparing the same Bay 0 roof before and after preparing its receiving renderer](../../examples/flight/roof-return.jpg)

With the normal window controls visible, the Meadow and Industry renderers held the same 80-degree horizontal lens on both sides of the flight. On a separate hand-flown descent at a 67-degree lens over a station, the regional view had cleared the clouds and lowered the detail as the station took over at 24 km. Preserving the selected weather and render settings kept the clouds in place. The mean RGB change in the moving crop fell from 3.90% to 0.75% of the channel range.

![The regional weather above the station before entry, after the original entry and after the corrected entry](../../examples/flight/station-weather.jpg)

The repository includes the surface-survey baker, the source geometry for each installed location and browser regressions for five poses on the projector approach and the composed pictures on departure. Run `npm ci`, `npm test`, and `npm run test:border:stations` to exercise those checks locally. The border browser suite uses Chromium.
