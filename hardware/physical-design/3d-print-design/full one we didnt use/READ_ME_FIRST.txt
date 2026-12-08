NIU COMPACT HOUSING V3 - MEASURED LAYOUT / FIT PROTOTYPE
13 November 2026 | Dimensions in millimeters

OPEN IN ONSHAPE
Use STEP/NIU_Housing_V3_Onshape.step for the lightweight closed assembly.
Use STEP/NIU_Housing_V3_Open_Onshape.step to inspect the internal layout.
Import as one document and retain the imported orientation. Z is up; +Y runs
from front to rear. These are editable imported solids, not an Onshape feature
history. Source/build_cover.py and parameters.json provide the parametric CAD.

STEP/NIU_Housing_V3_Detailed_Onshape.step contains the available source PCB
models and the manufacturer Trenz model. It is much larger than the lightweight
files. Missing component bodies are named nominal envelopes, not exact parts.
The carrier PCB is an outline reference; its populated connectors are not fully
modeled. Source electrical layouts are unchanged.

WHAT CHANGED
- V3 turns the motor PCB physically upside down about its local X axis. Its
  B.Cu header/capacitor face is now uppermost and the F.Cu relay face is below.
  The motor PCB underside is lowered to Z=25.5 to keep the main housing 70 mm.
  The VM/5 V/Hall header group is at the end toward Integration.
- Comms moves beside the motor controller's left edge at PCB Z=30, with a
  separate tray and a 4.525 mm edge gap. Motor J4 and comms J5 align longitudinally.
  Their center separation in plan falls from 113.10 mm in V2 to 34.25 mm in V3.
  That is a geometric separation, not a finished cable-length specification.
- The motor tray is an open frame beneath the downward-facing relay group.
  Modeled plug allowance is 14.5 mm above the upper PCB face plus 7.5 mm for
  straight wire exit. Main motor headers, Integration and comms now face up.
  Confirm your real jumper housing, insulation and bend radius before printing.
- Missing motor header bodies and pins are now represented from the
  original KiCad pad locations. No connector pinout or PCB routing was changed.
- Motor and comms retainers now use the small M2-pilot style; motor tray and
  main rear lid posts moved to clear the comms board. V2 rear parts are superseded.
- Original STEP length retained: 412.8008 mm (16.252 in). The supplied 19-inch
  stock-cover measurement remains a reference, not the generated body length.
- Main body: 144.78 mm (5.7 in) wide and 70 mm (2.756 in) overall high.
  Previous V1 was 88 mm high: this revision is 18 mm / 20.5 percent lower.
- The former 2.5-inch clearance ABOVE the PCB is not retained. Height follows
  the component envelopes. A 5 mm lid closes at Z=65..70.
- Matrix and FPGA carrier sit side-by-side at the front, PCB underside Z=16.
  The Trenz module sits only above its own carrier. It does not stack over Matrix.
- An opening through the right wall leads to a covered carrier side extension.
  Its removable cover is at Z=50..54; the main housing remains taller.
- Total local width including the extension is 189.25 mm (7.451 in). Relative
  to a 147.32 mm deck whose left edge matches the housing datum, this is a
  41.93 mm side overhang. This is a packaging proposal, not a measured overhang.
- Motor controller and comms are together at the rear. Integration is immediately
  forward of them. Integration overlaps the low rear section of Matrix in plan,
  using a removable tray above that section; the FPGA does not.
- Motor's capacitor now points upward; its modeled top is Z=62.685, leaving
  about 2.3 mm below the lid underside. Downward relay envelopes stop at Z=7.5,
  leaving 3.5 mm above the floor. Confirm the actual parts, solder and insulation.
- Front Matrix harness opening, side battery opening, and separate rear phase
  and Hall/aux openings. Openings are provisional; fit grommets/strain relief to
  the actual harness. External cable bends and connector insertion are not modeled.
- Three chassis modules, three removable main lid sections, a side lid, and
  removable board trays. Each chassis module bolts independently to the frame.
  The seams are not structural joints and are not waterproof.

MOUNTING PATTERN / IMPORTANT FIT CHECKS
Eight slots: four pairs at 117.475 mm (4-5/8 in) pitch along the deck, with
127 mm (5 in) between rows. This count and pitch were confirmed.
The pattern is centered provisionally because no absolute end-to-hole datum
was provided. X coordinates: 8.89 and 135.89. Y coordinates: 30.1879, 147.6629,
265.1379 and 382.6129. All are measured from the front-left of the main body.

The supplied .218/.148 inch figures were treated literally as ellipse radii:
11.0744 x 7.5184 mm overall, long axis along the deck. These are substantially
larger than the oval passages in the old STEP files. Verify the actual opening
shape, washer/head clearance, screw thread and engagement; do not select chassis
fasteners from this file alone. These holes go through the BASE, not long
columns through the whole housing. Install chassis bolts before the trays.
The old long screws are not specified for this shorter base attachment.

The new base is flat at Z=0, using the updated 5.7-inch width and hole pattern.
It does NOT preserve the original fitted CAD's lower contour or original wider
hole spacing. Print the three 2 mm base coupons first and lay them end-to-end
on the scooter to check holes, frame bearing and the battery/wiring clearance.
Original_Fitted_Reference contains the old STEP halves for comparison.
No part enters the battery cavity below Z=0; the supplied cavity dimensions are
reference only and were not treated as unused volume.

MATRIX / CARRIER MATING
Matrix's transverse PCB dimension is 85.75 mm; carrier is 70 mm. Their sum is
155.75 mm before any gap, already greater than the measured 154.3304 mm total.
This model keeps both source outlines unchanged and shows a 2 mm gap (157.75
mm pair width). It aligns the source connector pin-1 rows longitudinally; it
does not establish full pin mating, connector height or seating depth.
The PH2RA-12-UA header and SSQ-family socket must be checked on the real pair.
The carrier tray has transverse adjustment slots, but those are not permission
to force the boards together or overlap them. Its clips are provisional because
the carrier lacks a complete populated 3D assembly. Check their edge locations.

ASSEMBLY ORDER
1. Fit the base coupons on the scooter; verify supported surfaces and holes.
2. Dry-fit the mated Matrix/carrier pair and check width, seating and orientation.
3. After fit corrections, mount the three base sections to the frame. Choose
   chassis bolts/washers only after checking the real scooter mounting hardware.
4. Fit Matrix and the adjustable carrier tray, then Integration, motor and
   comms trays. Install the motor with its header/capacitor face upward.
   Support boards without bending or contacting solder joints.
5. Integration uses its existing four mounting holes. Other boards use removable
   edge retainers; use insulated hardware around electronics. Nominal pilot holes
   are 2.7 mm for M3 and 1.6 mm for the motor/comms retainers. Establish actual
   pilot/thread and printed clearances with your material before final assembly.
6. Route and secure harnesses through the openings. Confirm plugs can be inserted,
   wires can bend without rubbing, and nothing is pinched when lids close.
   The provided wiring_cad preview shows the rear assembly from above;
   pale blocks represent plug housings and copper-color blocks wire-exit space.

PRINTING / STRUCTURE
STLs are in their assembly coordinates. Place each part on its appropriate flat
face in the slicer. Largest body footprint is approximately 189.25 x 137.40 mm;
add the brim and printer's usable-area margin. Printer/material were not confirmed.
Lids are named fit_only intentionally. No FEA, load test, fatigue, impact,
thermal, ingress or road test has been performed. The flat base contact and
frame load path are not confirmed. Do not stand on this printed prototype.
A 160 lb rider creates roughly 712 N static load before bumps or localized foot
loads. A supported structural deck/load path must be engineered and tested;
simply increasing infill does not establish rider capacity. PLA was only a
proposed fit material, not an approved final structural or thermal choice.

CAD CHECKS
reference/validation.json records dimensions and clearance-envelope checks.
reference/step_roundtrip_audit.json records independent STEP import validity,
printed-part interference checks, and available electronics-model clashes.
The unchanged FPGA module check reuses V2's passing result only after matching
the front printed-part mesh hashes, carrier placement and manufacturer STEP hash.
The changed rear assembly and all printed parts are checked again for V3.
These are geometry checks, not physical validation. The Matrix transformer has
a provisional 35 x 30 x 30 mm body allowance. Integration VRML-only bodies were
restored as nominal envelopes (including the relay and tall capacitors); the
actual assembly must be measured. Wire insulation and strain relief are absent.

REFERENCE SOURCES
The original local KiCad/STEP files and source hashes are recorded in reference/.
The Omron relay's 40 x 13 x 24 mm nominal body agrees with the manufacturer:
https://files.omron.eu/downloads/latest/datasheet/en/j120_g7sa_relays_with_forcibly_guided_contacts_datasheet_en.pdf
Connector drawing references for the required physical mating check:
https://app.adam-tech.com/products/download/data_sheet/200508/ph2ra-xx-ua-data-sheet.pdf
https://suddendocs.samtec.com/prints/ssq-1xx-xx-xxx-x-xx-xxx-xx-x-mkt.pdf

REGENERATE
Use Python with CadQuery 2.8.0, VTK, and Matplotlib in an isolated environment.
From the extracted source folder:
  python build_cover.py
  python audit_cover.py
  python render_cover.py
Generated files go into source/design_v3. Reference inputs are included.
Changes to component placement must be followed by a new audit and physical fit.
