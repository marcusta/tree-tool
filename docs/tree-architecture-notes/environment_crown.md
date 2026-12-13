# How environment shapes tree crowns (light, space, neighbours, wind, damage, age): biology and measured effects for a procedural tree generator

Scope: European/Nordic temperate and boreal species. Each section ends with "Generator mapping" lines. Those lines are design inferences, not findings. Some well-known figures could not be checked against a primary source in this research pass. They are marked "(unverified here)" and repeated under Gaps.

## 1. Light-driven growth: shade tolerance, branch autonomy, the empty crown interior, crown depth

### Takeaway
A branch lives while its leaves earn more carbon than they cost. Shaded lower and inner shoots fall below that line and die. Whether they also lose out to better-lit branches on the same tree decides how high above the compensation point they die (Sprugel). Shade-tolerant species (beech, spruce, lime, fir) have a lower leaf light compensation point. They keep living foliage deeper into the crown and keep deeper crowns. Light-demanding species (pine, birch, aspen, oak, ash, larch) lose shaded shoots early, so their crowns are short and hollow.

### Cited Findings
- Branch autonomy is the founding review: Sprugel, Hinckley & Schaap 1991, "The theory and practice of branch autonomy", *Annual Review of Ecology and Systematics* 22: 309–334. In this model a branch is largely carbon-self-sufficient: it grows from its own photosynthate and dies when its carbon balance turns negative. — [CAS catalogue record](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsjsr,edsjsr.2097264/Holdings)
- Sprugel (2002), "When branch autonomy fails": a positive carbon budget alone does not keep a branch alive. Its position relative to other branches of the same tree matters too, so autonomy is "an important and useful principle" but "not an absolute rule". He also describes a strong net movement of carbon from large, shaded lower branches up into smaller, better-lit upper ones. — [Sprugel 2002 (typeset.io copy)](https://typeset.io/pdf/when-branch-autonomy-fails-milton-s-law-of-resource-2pnpihjss5.pdf)
- Shading experiments: when one branch was shaded its performance dropped sharply, while branches on wholly shaded trees did comparatively well. A branch's fate "depended more on shading-induced asymmetric competition among branches than on the shading itself" (correlative inhibition). — [search summary of shading study, Springer](https://link.springer.com/doi/10.1007/s004420000547)
- Kothari et al. 2025 (*Functional Ecology*, doi 10.1111/1365-2435.70116) use the fraction of light reaching the crown base (L_base) as an estimate of the light threshold for self-pruning. Trees with well-lit tops sometimes prune lower branches at a higher light level than fully shaded trees, which fits correlative inhibition. Per-species values could not be extracted. — [Kothari et al. 2025 PDF](https://shankothari.github.io/Documents/KotharietalFunctEcol2025.pdf)
- A 2024 study of mature temperate trees (nine species) found similar relative carbon costs for building and storage in sun and shade branches. — [Univ. Basel PPE news](https://ppe.duw.unibas.ch/en/news/details/new-paper-similar-relative-carbon-costs-for-construction-and-storage-of-sun-and-shade-branches-in-mature-temperate-trees/)
- Shade-tolerant species have a lower leaf light compensation point and lower leaf dark respiration than intolerant ones. — [PMC review citing trait literature](https://pmc.ncbi.nlm.nih.gov/articles/PMC5777592)
- Valladares & Niinemets (2008) argue shade tolerance is a relative concept. Drought, growing-season length and other stresses shift it. Relative species rankings nevertheless stay fairly constant. — [PMC5777592](https://pmc.ncbi.nlm.nih.gov/articles/PMC5777592); [Laanisto & Niinemets via PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4406077)
- Tolerating both shade and drought is very rare among Northern Hemisphere woody plants because of trade-offs. — [PMC5777592](https://pmc.ncbi.nlm.nih.gov/articles/PMC5777592)
- Space demand ranks birch > Scots pine > Norway spruce: birch needs the most growing space and spruce the least. — [Luke/Metla source in search results](https://jukuri.luke.fi/bitstreams/7e335c4e-f336-4dbb-b97c-d0fb9a274c8c/download)
- Beech and spruce fill space in different ways. Spruce packs resources intensively in tight, pillar-like crowns. Beech spreads extensively in a multi-layered, veil-like canopy. Beech is about 60 % more efficient than spruce in occupying space, but about 70 % less efficient in exploiting it. — [TUM Waldwachstum publication 585](https://www.waldwachstum.wzw.tum.de/fileadmin/publications/585.pdf)

### Inferences
- The hollow interior follows from these mechanisms. Shoots inside the crown and low in it get little light. They lose both the carbon balance and the competition with the sunlit periphery. Foliage therefore survives only in an outer shell whose thickness depends on species shade tolerance. That thickness is thin for pine, birch and larch and thick for beech, spruce, lime and fir.
- Species classes (standard forestry ordering; no ranking table was found in this pass): very shade-tolerant: European beech, silver fir, yew, small-leaved lime, Norway spruce, hornbeam. Intermediate: sycamore/maples, elm. Light-demanding: oak (Q. robur/petraea), ash, Scots pine, silver/downy birch, aspen, larch. (unverified here)

Generator mapping:
- Per shoot, compute a light budget each simulated year, for example from shadow-voxel occupancy as in Palubicki et al. space colonisation, or from a cone-occlusion estimate. Kill the shoot when its light stays below `L_min(species)` for `n_suppressed` years. Suggested relative `L_min` (fraction of open-sky light): tolerant 0.02–0.05, intermediate 0.05–0.10, intolerant 0.10–0.20. These are design values, unverified.
- Correlative inhibition: compare each shoot's light with the tree's best-lit shoots, for example `vigour = light^k / mean(light_top^k)`, rather than using absolute light alone. A tree with a sunny top then prunes its lower branches at a higher absolute light than a tree that is shaded all over.
- Foliage shell: put leaves and needles only on shoots that pass the light test. Interior branches then come out bare of themselves, with no special-case "hollow" code.

### Gaps
- No percent-of-full-sun threshold for branch death in European species was found. The Sprugel 1991 full text and the per-species L_base values in Kothari et al. 2025 could not be read; the PDF did not render.
- No sourced shade-tolerance table with numeric light compensation points per European species. The Niinemets & Valladares 2006 tolerance database (*Ecological Monographs*) is the likely source but was not fetched.

## 2. Self-pruning (natural pruning), dead-branch persistence and cladoptosis

### Takeaway
In Scots pine a branch lives on for years after it stops growing (about 7 years), and the stub can stay in the stem for more than 40 years before wood closes over it. Spruce keeps dead branches for decades. Oak, poplar, willow, ash and others also shed live twigs and small branches actively through an abscission layer (cladoptosis), which leaves clean, rounded scars.

### Cited Findings
- Mäkinen 1999, *Can. J. For. Res.* 29: 585–594 (Scots pine, southern and central Finland): branches died on average about 7 years after they stopped growing, and that interval did not depend on tree or stand characteristics. Occlusion of a dead branch took more than 40 years. Delayed thinning does little to reduce knottiness, so artificial pruning is needed for quality timber. — [Luke Jukuri record](https://jukuri.luke.fi/items/9a747e86-bcff-43a0-b388-a0bf8a327b39/full) (summary of the abstract; the page itself was behind a firewall when fetched)
- Mäkinen & Colin 1999, *Can. J. For. Res.* 29: 1225–1236: self-pruning was faster on large trees with long crowns than on thin trees with short crowns. The probability that a branch is alive is modelled from branch age, tree age, the height/DBH ratio and the branch's relative diameter in its whorl. — [FAO AGRIS record](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)
- Cladoptosis is programmed shedding of twigs and branches through an abscission layer, which leaves a clean, rounded scar. Storm breaks, by contrast, are ragged or splintered. Listed species where it is normal (often in autumn): larch, pine, poplar, willow, maple, walnut, ash, bald cypress, oak, and some elms. It is thought to be partly stress-related, removing foliage that is badly placed for resources. — [Wikipedia: Cladoptosis](https://en.wikipedia.org/wiki/Cladoptosis); [Oklahoma State Extension 2026](https://extension.okstate.edu/announcements/horticulture-tips/hort-tips-2026/the-summer-shed-understanding-cladoptosis-in-trees); [Colorado State PlantTalk (cottonwood)](https://planttalk.colostate.edu/topics/trees-shrubs-vines/1768-small-branch-drop-cottonwood-trees/)

### Inferences
- Shed vs retain (common forestry knowledge; no per-species persistence table was found): birch, aspen and pine in stands shed dead lower branches readily, which gives clean boles and high crowns. Norway spruce (and fir) keep dead branches for decades, so a stand-grown spruce has a "dead skirt" of grey twiggy branches below the live crown. Oak in stands self-prunes moderately but sheds twigs by cladoptosis. (unverified here)
- A dead branch's life cycle: alive → suppressed (no growth, about 7 years in pine) → dead, still attached (persistence time depends on species, decay rate and branch size) → broken off, leaving a stub → stub covered by wood, leaving a knot (pine: more than 40 years).

Generator mapping:
- Per-branch states: `alive → suppressed(years) → dead_attached(years) → stub → occluded`. Parameters per species: `suppressed_to_death` (pine ≈ 7 years, sourced), `dead_persistence` (suggested: birch/aspen 2–5 years, pine 5–15, spruce 20–50+; unverified), `stub_length` (0.02–0.15 m), `occlusion_years` (pine more than 40, sourced).
- Render dead attached branches without leaves and with a grey bark material. Keep spruce's dead lower whorls as a skirt below the live crown.
- Cladoptosis: for oak, poplar, willow, ash and larch, drop a fraction of small inner twigs each year (suggested 5–15 % of the weakest twigs, unverified) and leave no stub. Thin inner crowns then look clean rather than full of twig litter.
- Bark scars or knots at shed positions are a later detail for close LOD.

### Gaps
- No sourced numbers on dead-branch persistence for spruce, birch, aspen or oak. Mäkinen's spruce and birch papers were not reached.
- No quantitative cladoptosis rates for European oak or willow.

## 3. Crown base height, live crown ratio and crown width vs DBH: open-grown vs stand-grown

### Takeaway
Stand density sets crown depth. Denser stands raise the crown base and shrink crown width, and later thinning does not bring back a crown ratio that has already been lost. Open-grown trees mark the upper limit of crown size at a given DBH. Pretzsch et al. 2015 give species crown-radius/DBH relations for open-grown trees.

### Cited Findings
- Saarinen et al. 2022 (*Frontiers in Plant Science*, Scots pine, Finland; 2,174 trees, 27 plots): stem densities ranged from about 1,249 stems/ha (unthinned) to about 290 stems/ha (intensive thinning from below). Live crown ratio and lower-crown diameter grew significantly with thinning intensity. Crown volume, projection area and max/mean crown diameter were significantly larger under intensive thinning, but moderate thinning did not differ from the control. Later thinnings, even intensive ones, "do not offer recovery from reduced live-crown ratio". Mean DBH grew from 15.4 to 18.7 cm in the control and from 19.3 to 26.4 cm under intensive thinning from below. — [Saarinen et al. 2022](https://www.frontiersin.org/articles/10.3389/fpls.2022.817792/full)
- In young mixed pine stands in northern Sweden, the live crown ratio fell as stand density and tree height at pre-commercial thinning rose. — [SLU thesis, Epsilon](https://pub.epsilon.slu.se/id/document/9944)
- Crown ratio models for spruce, pine and birch exist for both Norway and Sweden (mixed models, residual RMSE about 0.10–0.11 in crown ratio). — [Biogeosciences bg-2017-301 supplement](https://bg.copernicus.org/preprints/bg-2017-301/bg-2017-301-supplement.pdf)
- Pretzsch et al. 2015, "Crown size and growing space requirement of common tree species in urban centres, parks, and forests" (*Urban Forestry & Urban Greening*): crown radius/stem diameter relations for open-grown conditions, from a worldwide dataset of 22 urban tree species grouped into 5 crown extension types. Applying forest allometry to open-grown trees means using the forest trees with maximum crown size at a given diameter, that is, those that grew up with very little competition. — [TUM PDF (archived)](https://webarchiv.it.ls.tum.de/waldwachstum.wzw.tum.de/fileadmin/publications/2015_Pretzsch_et_al._Crown_size.pdf); [repositorio.uchile.cl](https://repositorio.uchile.cl/handle/2250/135852)
- Maximum crown width (MCW) equations for open-grown trees exist for many species because MCW is needed for the crown competition factor. — [Marshall, Johnson & Hann 2003 (USFS PNW)](https://webarchive.library.unt.edu/eot2008/20081009054447/http://www.fs.fed.us/pnw/pubs/journals/pnw_2003_marshall001.pdf)
- Most crown width models are simple linear or non-linear functions of DBH. Austrian work (Ciceu et al., BFW) fits crown width for pure and mixed stands, with CW = 2 × the quadratic mean of four radii. — [MDPI Forests 11(1):114](https://mdpi.com/1999-4907/11/1/114)

### Inferences
- Typical live crown ratio (CR = crown length / height): open-grown trees 0.7–1.0 (crown to the ground, especially spruce and lime). Managed stands: pine and birch about 0.3–0.5, spruce about 0.5–0.7. Dense, unthinned stands: pine CR below 0.3. (unverified here; the Nordic CR models above hold the coefficients but were not read in full)
- Crown radius vs DBH for open-grown trees roughly follows a power law, r_c = a·DBH^b with b < 1. Forest-grown trees at the same DBH have markedly smaller radii. The multipliers were not extracted.

Generator mapping:
- Expose `competition` (0 = solitary/parkland, 1 = closed stand). Derive `crown_ratio = lerp(CR_open(species), CR_stand(species), competition)` and `crown_radius = lerp(r_open(DBH), r_forest(DBH), competition)`. Let the light simulation do the work: put virtual neighbour occluders (a ring of cylinders or a shadow-grid prefill) around the tree in proportion to `competition`. Crown base height then follows from the pruning rule in sections 1–2, so the result stays consistent rather than set by hand.
- Hysteresis: a tree that grew in a stand and was later released (an edge tree, or a forest tree left in a clearing) keeps its high crown base and a clean bole. Only new epicormic or reiterated shoots appear low down. Model this as a `history` sequence of competition values over age, not one scalar. This suits open ground cut out of forest.
- Parkland trees: competition ≈ 0–0.2, crown to 1–3 m above ground (mowing and browsing raise it), broad radius at the open-grown limit.

### Gaps
- The species coefficients and crown extension types in Pretzsch et al. 2015 could not be read: the PDF redirected and was not fetched.
- No Hasenauer 1997 open-grown crown width model was found. The search found only a height increment model.
- Numeric CR ranges for Swedish/Finnish pine, spruce and birch were not extracted from the bg-2017-301 supplement.

## 4. Crown shyness

### Takeaway
Crown shyness is the channel-like gaps between neighbouring crowns that do not touch. Two mechanisms are proposed: mechanical abrasion of buds and twigs as crowns sway in the wind, and light or neighbour sensing (far-red), where tips stop growing near foliage. The evidence supports both, and which one dominates seems to depend on species and site. It has been documented in lodgepole pine, Japanese larch, eucalypts, Dryobalanops and black mangrove.

### Cited Findings
- Putz et al. 1984 (*Am. Midl. Nat.* 112: 24–28), black mangrove (*Avicennia germinans*), Costa Rica: gap width correlated positively with the distance between tree or branch pairs next to the gap. They concluded that abrasion plays a real role. — [Smithsonian repository PDF](https://repository.si.edu/bitstream/handle/10088/17792/serc_Putz_etal_1984_AmMidlNat_112_24_28.pdf)
- In *Dryobalanops aromatica* there was no evidence of direct abrasion. Growing tips may sense nearby foliage through light (far-red) and stop growing. Rebertus found virtually no difference in shyness between windy and sheltered cloud-forest stands, which argues against abrasion alone. — [Wikipedia: Crown shyness](https://en.wikipedia.org/wiki/Crown_shyness); [JSTOR Daily](https://daily.jstor.org/the-mysteries-of-crown-shyness)
- Documented species include *Pinus contorta*, *Larix kaempferi*, *Avicennia germinans*, *Dryobalanops* and some eucalypts. Shyness is usually between individuals of the same species but can occur between species. — [Wikipedia: Crown shyness](https://en.wikipedia.org/wiki/Crown_shyness)

### Inferences
- For Nordic species, crown shyness between swaying boreal pines and birches is widely observed and is consistent with the abrasion mechanism, since tall slender stems sway a lot. No measured gap widths for *Pinus sylvestris* or *Betula* were found. (unverified here)

Generator mapping:
- When generating stands or groups, give each tree a `shyness_gap` (suggested 0.3–1.5 m for pine/birch/larch, 0–0.3 m for beech/spruce; design values). Shoots stop growing (or are pruned) when they come within that distance of a neighbour's crown envelope. Space colonisation does this naturally if a neighbour's occupied voxels remove attraction points within the gap radius.
- For a single tree, shyness only matters when trees are placed together (tree groups). Planting tools could shrink crown envelopes facing a neighbour.

### Gaps
- No quantified gap widths for European species; no systematic review comparing the mechanisms.

## 5. Phototropism, crown asymmetry and crown plasticity (edge trees, gaps, lean)

### Takeaway
Crowns shift and stretch towards open space and away from neighbours. This plasticity evens out the spacing of crowns compared with the stems. Beech is the extreme case: high plasticity and a veil-like, multi-layer canopy. Spruce is the most rigid: narrow, pillar-like crowns. Edge and gap-side trees grow lopsided crowns towards the light, and their stems may lean.

### Cited Findings
- A 2013 analysis of two parts of crown plasticity, shape distortion and crown displacement relative to the stem base, found that plasticity made the spatial distribution of crowns more regular than that of stems and reduced competition between trees by using space better. — [Springer, Eur. J. For. Res. 2013 (s10342-013-0699-9)](https://link.springer.com/article/10.1007/s10342-013-0699-9); see also [Dieler 2013 "Plastizität der Baumkronen" (TUM)](https://www.waldwachstum.wzw.tum.de/fileadmin/publications/2013_Plastizitaet_Baumkronen_Dieler.pdf)
- European beech is known for an outstanding ability to fill canopy space because of high crown plasticity. In old-growth beech, individuals shift their crowns away from neighbours. — [Springer, Eur. J. For. Res. 2011 (s10342-011-0552-y)](https://link.springer.com/doi/10.1007/s10342-011-0552-y)
- In mixture, beech forms flatter branch angles and spruce longer branches than in pure stands. Site productivity strongly modifies this mixing effect. — [Pretzsch review search summary; Springer s40663-021-00306-y](https://link.springer.com/article/10.1186/s40663-021-00306-y)

### Inferences
- An edge tree on a forest-to-open-ground boundary should have a crown displaced towards the open side, longer and lower live branches on the open side (light reaches low there), and dead or pruned branches on the forest side. Its stem may lean a few degrees towards the opening, more in plastic hardwoods (beech, oak, birch) than in spruce or pine with strong apical control. (consistent with the plasticity findings; the lean magnitude is unverified)

Generator mapping:
- An environment light field (per tree: sky openness by azimuth) drives shoot direction through a phototropism weight `w_photo(species)`: beech, lime and birch high, spruce low. The crown centroid's offset from the stem then emerges. Expose a measured target as a check: `crown_displacement / crown_radius` (suggested 0–0.5).
- Species plasticity parameter `plasticity` ∈ [0,1]: beech ≈ 0.9, oak/birch ≈ 0.6–0.7, pine ≈ 0.4, spruce ≈ 0.2 (relative ordering from the findings above; values are design choices).
- Stem lean: `lean_deg = plasticity × asymmetry_of_light × max_lean` (max_lean around 5–15°, design value), with the lean built up gradually along the stem's growth history (curved, not straight-tilted).

### Gaps
- Numeric crown-displacement distances (m) and lean angles from Pretzsch / Schröter crown plasticity studies were not extracted. Schröter et al. was not located in this pass.

## 6. Wind: thigmomorphogenesis, flagging, wind-shaped crowns

### Takeaway
Flexing by wind makes trees shorter, with thicker and stiffer stems and a smaller wind profile (thigmomorphogenesis). The effect grows with the dose of wind. At exposed sites (treeline, coasts) wind and winter desiccation or ice abrasion kill buds and needles on the windward side. The result is flag trees with branches only to leeward, and low mats (krummholz) where only shoots under the snow survive.

### Cited Findings
- Jaffe (1973) coined thigmomorphogenesis for plant responses to mechanical flexing by wind, ice, snow or animals. The most consistent effects are reduced shoot elongation and increased radial growth, giving shorter, thicker, stiffer stems. — [Telewski review, Frontiers in Plant Science 2015 / PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4406077); [Frontiers Forests & Global Change 2020 mini-review](https://www.frontiersin.org/journals/forests-and-global-change/articles/10.3389/ffgc.2020.574096/full)
- Telewski & Jaffe 1986: in mechanically perturbed trees, greater radial growth outweighed increased elasticity, so stems became less flexible overall. The changed allometry reduces the canopy's effective profile to wind and so reduces drag. The response is dose-dependent. — [Frontiers ffgc 2020](https://www.frontiersin.org/journals/forests-and-global-change/articles/10.3389/ffgc.2020.574096/full)
- Thigmomorphogenesis conflicts with shade avoidance, which produces taller, more slender stems. In dense stands the two responses pull in opposite directions. — [Frontiers ffgc 2020](https://www.frontiersin.org/journals/forests-and-global-change/articles/10.3389/ffgc.2020.574096/full)
- At timberline (Wyoming), needles died mainly from winter wind and cuticle abrasion. Mortality was concentrated on the wind-exposed needles of flagged trees and the surface needles of krummholz mats. Sheltering exposed branches raised overwinter needle survival from near zero to at least 50 % (Picea engelmannii, Abies lasiocarpa). Wind-exposed needles had lost much of their surface wax, attributed to windborne ice crystals. — [FAO AGRIS: Wind effects on needles of timberline conifers](https://agris.fao.org/search/en/records/65df0e1d0f3e94b9e5d47e67)
- Asymmetric deformation of trees relates to mean wind speed and shows the mean wind direction. The predominant winter wind can be read from the side with missing needles and ice-blast abrasion. — [USDA FS treesearch 48421](https://research.fs.usda.gov/download/treesearch/48421.pdf); [Pikes Peak micrometeorology study](https://digitalcc.coloradocollege.edu/record/3101/files/A_Micrometeorological_Study_of_an_Abrupt_Treeline_on_Pikes_Peak_PDF.pdf)
- Wind can lower the treeline, and trees near it may take a flag-like form. Krummholz forms where winter desiccation and wind-borne snow damage upright stems above the snowpack. Blowing snow and mineral particles may be a precondition for winter desiccation. — [Holtmeier review (Univ. Göttingen)](https://alumni.uni-goettingen.de/de/document/download/a50806048fc3eafcbef76032c01be591.pdf/Holtmeier.pdf); [Arctic 46(4):316 white spruce crown forms](https://pubs.aina.ucalgary.ca/arctic/Arctic46-4-316.pdf)

### Inferences
- Swedish relevance: coastal and archipelago pines and junipers, and exposed coastal grassland, show leeward-swept crowns with the windward side pruned. Inland sites show little flagging but can carry mild thigmomorphogenesis: a lower H/D ratio for open-grown trees.

Generator mapping:
- Wind exposure `E` ∈ [0,1] plus a prevailing direction `θ_wind`.
  - Thigmomorphogenesis: `height_scale = 1 − a·E` and `taper/diameter_scale = 1 + b·E`. Suggested a ≈ 0.3, b ≈ 0.3; the direction is sourced, the magnitudes are design values. Open-grown trees get a lower H/D ratio.
  - Flagging: multiply shoot survival by `1 − E·max(0, cos(angle(shoot_dir, −θ_wind)))^p`, so windward buds die. Add a bias of shoot direction towards leeward (`w_wind`). Above a threshold E (for example 0.8), cap the height at a "snow line" and spread laterally (krummholz).
  - The windward side shows bare dead stubs. The bend of the stem and main limbs to leeward builds up over age.

### Gaps
- No measured European data on coastal Scots pine/juniper flagging, and no quantitative E→height/diameter curves for European species.

## 7. Damage and age: broken tops, multi-tops, deadwood, stag-headed oaks, hollow trunks, pollards and pasture trees

### Takeaway
Damaged crowns rebuild by reiteration: laterals or new shoots take over a lost leader, which gives multi-topped pines and spruces after top breakage. Old trees "retrench". When the tree can no longer support its whole crown, the upper crown dies back while a lower secondary crown grows. This is the stag-headed oak, a natural stage that can last decades to centuries. Stag-heading can also come from oak decline. Pollarding and grazing make the typical "hagmarksträd" form (old Swedish pasture trees).

### Cited Findings
- Retrenchment is the stage at which a tree can no longer cover its whole stem area with woody growth. It is most visible as stag-headed trees, typically oaks. It does not mean imminent death, can persist for many decades or centuries, and retrenched trees can look healthy and vigorous despite extensive decay and dieback. — [Natural England veteran tree guide](https://publications.naturalengland.org.uk/file/115008); [Woodland Trust: recognising ancient and veteran trees](https://www.woodlandtrust.org.uk/media/53779/recognising-and-categorising-ancient-and-other-veteran-trees.pdf)
- Chronic oak decline produces large dead branches in the upper crown that stick up above the green lower canopy like antlers. Dieback in the crown is common in affected trees. — [RHS: Oak decline](https://www.rhs.org.uk/disease/oak-decline); [Forest Research: oak decline](https://www.forestresearch.gov.uk/tools-and-resources/pest-and-disease-resources/oak-decline/)
- Retrenchment pruning cuts a lapsed crown back to a lower framework so that a secondary crown can form, and the secondary crown may eventually overtake the old one. The practice is contested: in one programme many such trees later died and the work was stopped. — [Arboricultural Association: Thoughts about retrenchment pruning](https://www.trees.org.uk/Help-and-Advice/News/Thoughts-about-retrenchement-pruning)
- Swiss stone pine (*Pinus cembra*) shows weak apical control at treeline, which relates to multi-stem and multi-top forms there. — [ProQuest: Weak apical control in Pinus cembra](https://www.proquest.com/scholarly-journals/weak-apical-control-swiss-stone-pine-pinus-cembra/docview/2548503799/se-2)

### Inferences
- Broken tops in pine and spruce: after the leader breaks (snow, wind, browsing or insects), one or more upper-whorl laterals bend upward and become new leaders. This gives a kink, a fork or a candelabra top. Pines often keep two or three tops, while spruce usually restores a single leader. (standard silviculture knowledge; unverified here)
- Hollow trunks: heartwood decay in old oak, lime, willow and pollards does not kill the tree, because the living sapwood is outside. A hollow stem with a vigorous outer shell is normal in veterans. (sourced only indirectly through the "extensive decay" statement above)
- Pollards and hagmarksträd: repeated cutting at 2–3 m gives a swollen "head" (bolling) carrying many straight, same-aged shoots. Lapsed pollards (no longer cut) carry several heavy upright limbs from the head. Grazing gives a browse line at about 1.5–2 m. (common knowledge; no Swedish source fetched)

Generator mapping:
- `damage_events` list over age: {age, type: top_break | limb_break | storm | browse | pollard_cut}. On `top_break`: remove the leader above height h. Promote 1–3 laterals within the top whorl or whorls to apical status, with a bend-up curve. The number of new leaders per species: pine 1–3, spruce mostly 1, birch/oak 1–many (design values).
- `age_stage` ∈ {young, mature, veteran, ancient}. At veteran and above: the upper crown is dead (stag-head fraction 0.1–0.5), dead limbs render bare, a secondary lower crown grows from epicormic or reiterated shoots, and the stem can be hollow with an open cavity at the base.
- `pollard`: a head height, a cut interval and years since the last cut. Generate a knob at the head, then N same-aged shoots (lengths ∝ years since cut). For lapsed pollards, a few dominant limbs thickened over time.
- `browse_line`: remove all foliage below a height of 1.5–2 m (grazed pasture, deer).
- Storm breakage: occasional snapped limbs leave jagged stubs (cladoptosis scars stay clean).

### Gaps
- No quantitative data on how often Nordic pine and spruce become multi-topped after top breakage, or on how many laterals take over.
- No Swedish source on the hagmarksträd form (crown heights, pollard intervals) was retrieved. Jordbruksverket or Naturvårdsverket guidance on "hamlade träd" would cover it.

## 8. Snow load and conifer form (narrow boreal spruce)

### Takeaway
At high latitudes and altitudes, Norway spruce has a narrow crown that tapers fast, with dense, short, horizontal or drooping branches. This shape sheds snow and resists snow breakage. It is a genetically fixed trait (the mountain narrow-crowned morphotype, with *P. abies* f. *pendula* as the extreme). Southern Finnish spruce stands are more prone to snow damage than northern ones.

### Cited Findings
- Finland 2021: spruce stands in the north were less susceptible to snow damage than in the south, and long-term snow load reduced the probability of damage. The narrow crown and dense, horizontal branches of high-altitude and high-latitude Norway spruce are thought to reduce snow accumulation. — [PMC8321231](https://pmc.ncbi.nlm.nih.gov/articles/PMC8321231)
- Mikola 1938 (Silva Fennica), Maanselkä snow-damage area, northern Finland: spruces had a relatively broad base, a quickly tapering crown and a narrow, even upper crown. The higher the altitude, the stronger the tapering. — [Silva Fennica article 4546](https://www.silvafennica.fi/article/4546)
- Crown architecture is the most noticeable trait linked to altitude in Norway spruce. The mountainous narrow-crowned morphotype resists snow breakage better under heavy snowfall. — [Tree Genetics & Genomes (s11295-019-1394-x)](https://link.springer.com/content/pdf/10.1007/s11295-019-1394-x.pdf)
- The heaviest crown snow loads in Finland typically occur in eastern Finland. — [Lehtonen et al., Silva Fennica](https://www.silvafennica.fi/article/1120/keyword/forests)
- The narrow-crowned *Picea abies* f. *pendula* is less sensitive to competition than normal-crowned spruce. — [Silva Fennica search result](https://doaj.org/article/81c7556e77a8431a85881eb7e0eb1985)

### Inferences
- For Swedish sites: spruce in southern Sweden should have the broader central-European form, with comb-type hanging secondary branches. Narrow "pencil" spruce fits Norrland or upland sites.
- Snow breakage in pine and birch (top breaks, bent birches) feeds the damage events in section 7.

Generator mapping:
- Spruce `crown_form` ∈ [0 = broad lowland, 1 = narrow boreal/montane]. Controls: branch length factor (1 → about 0.5), branch angle (more drooping/horizontal as form → 1), crown width/height ratio (suggested 0.4 → 0.15; design values), and taper profile (a broad base with a fast-tapering, narrow, even upper crown per Mikola).
- Tie `crown_form` to a site latitude/altitude preset so the site's location picks it.
- Snow-damage events (top_break) with probability per decade ∝ snow load × (1 − crown_form) for spruce, and higher for birch (bending).

### Gaps
- No measured crown width/height ratios for boreal vs lowland spruce morphotypes were extracted. Mikola's figures are in a PDF only.
