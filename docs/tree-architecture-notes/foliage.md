# Foliage architecture: leaves, needles, shoots and clustering in tree crowns

Scope: numbers and rules for a procedural generator that places foliage as shoot/twig cards or instanced twig meshes, for European/Nordic species. Each concept ends with a "Generator mapping:" line.

Sourcing note: research budget was ~17 tool calls. Several primary PDFs (Bréda 2003, Chianucci et al. 2018 leaf-angle data, Stenberg 1995 STAR paper) could not be read: the PDFs were binary-only or behind Springer's login redirect, and no PDF reader is installed on this machine. Values the searches did not confirm are marked "(unverified, background knowledge)" in Inferences or listed under Gaps. Treat those as starting values to check against a flora or a primary paper.

## 1. Leaf area index (LAI), leaf area density (LAD) and leaf area per tree

### Takeaway
Closed stands of shade-tolerant species run high: beech has an LAI of about 7 and young spruce about 8 or more. Light-demanding Scots pine runs low, often under 3 when pure. Leaf area peaks in the upper crown. Leaf area per tree scales with sapwood area through the pipe model, at about 0.3 m² of leaf per cm² of sapwood for pine.

### Cited Findings
- Bréda (2003), *J. Exp. Bot.* 54:2403–2417, is the standard review of ground-based LAI methods (direct litter/harvest versus optical instruments). Its species table could not be read this session. — [INRAE copy](https://appgeodb.nancy.inrae.fr/biljou/pdf/JexpBotLAI.pdf)
- European beech: mature Central European stands have a mean LAI of 7.4 m²/m² (range 5.6–9.5). Across 97 Central European beech forests the reported range is 4.5–9.5 (mean 7.2). — [Leuschner et al., via ResearchGate](https://www.researchgate.net/publication/226701969_Variation_in_leaf_area_index_and_stand_leaf_mass_of_European_beech_across_gradients_of_soil_acidity_and_precipitation); [MDPI Geosciences 9:393](https://www.mdpi.com/2076-3263/9/9/393)
- Norway spruce: effective LAI was 8.2 in a 15-year stand and 4.35 in a 100-year stand, so LAI falls with age. A 76-year German stand gave 10.8 m²/m² (note: this may be all-sided, not one-sided). — [ResearchGate: LAI of Norway spruce stands vs age](https://www.researchgate.net/publication/270702342_Leaf_area_index_of_Norway_spruce_stands_in_relation_to_age_and_defoliation); [direct vs indirect LAI, eastern Germany](https://www.researchgate.net/publication/249533578_Comparison_of_direct_and_indirect_estimation_of_leaf_area_index_in_mature_Norway_spruce_stands_of_eastern_Germany)
- Scots pine versus spruce in Swedish plantations: leaf area was significantly higher for spruce than for pine at both tree and stand level. Specific leaf area was 61.6 cm²/g for pine and 50.2 cm²/g for spruce. — [Eur. J. For. Res. 2019](https://link.springer.com/article/10.1007/s10342-019-01221-2)
- LAI ranges from 0.36 m²/m² in a pure Scots pine stand to 6.3 in mixed deciduous stands (beech/oak/pine study in Flanders; the 0.36 is an extreme low). — [Bequet et al., ORBi](https://orbi.uliege.be/handle/2268/119301)
- Eleven temperate deciduous forests measured by litter collection had an LAI of 1.7–7.5. — [search summary of INRAE/Bréda-related material](https://appgeodb.nancy.inrae.fr/biljou/pdf/Breda_1999.pdf)
- Vertical LAD in Scots pine: one stand had an all-sided LAI of 7 m²/m² concentrated in the upper canopy (7–15 m above ground). Another study fitted a normal distribution of leaf area with height (Thetford, Aberfoyle). — [ResearchGate figure](https://www.researchgate.net/figure/Vertical-profile-of-the-all-sided-leaf-ie-needle-area-density-LAD-of-the-Scots-pine_fig2_312395659); [Leaf/sapwood area ratios in Scots pine](https://www.researchgate.net/publication/232304872_Leafsapwood_area_ratios_in_Scots_pine_show_acclimation_across_Europe)
- Beech crown models describe vertical LAD with Beta or Weibull functions. — [Leaf density-based modelling of phototropic crown dynamics, beech](https://www.researchgate.net/publication/312447021_Leaf_density-based_modelling_of_phototropic_crown_dynamics_and_long-term_predictive_application_to_European_beech)
- Pipe model: the leaf-to-sapwood area ratio is 3400 m²/m² for pine (≈0.34 m² leaf per cm² sapwood) and 2700 m²/m² for aspen. — [PMC parameter table (Hoffmann & Usoltsev 2002; Martínez-Vilalta et al. 2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3851740/table/T3)
- The Scots pine leaf/sapwood ratio acclimates to climate across Europe. In Finland, the pipe-model ratio is larger on herb-rich sites than on subxeric heath, and the pipe model fits pine better than spruce. For spruce, sapwood area at breast height is a strong proxy for leaf area. — [ResearchGate: climate and LA/SA in Scots pine](https://www.researchgate.net/publication/8692084_Climate_influences_the_leaf_areasapwood_area_ratio_in_Scots_pine); [Mäkelä et al. 2020 abstract](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi...........fd114666ef1f62eddfe8aac1237af725); [Laubhann et al., PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC2954308)

### Inferences
- LAI is per ground area. A generator works per tree, so convert: leaf area per tree ≈ LAI × crown projection area (stand tree). For an open-grown tree, use the sapwood/pipe model instead. Example: a pine with 300 cm² sapwood gives ≈100 m² one-sided needle area (×0.34).
- Rule of thumb for crown "fullness", by shade tolerance: beech, spruce and lime are dense (high LAI, deep crowns). Pine, birch, aspen, larch and oak are lighter (low LAI). This matches the beech-versus-pine contrast above.
- Generator mapping: compute a target total leaf area per tree from trunk diameter (sapwood ≈ outer ring area × species LA/SA). Divide by the area per card (leaf area carried by one twig card) to get the card count. Weight card placement by an LAD profile with its peak in the upper third of the live crown (Beta/Weibull along relative crown height), and push it to the outer shell radially (see section 4).

### Gaps
- Bréda (2003) Table of LAI per species: not read (PDF unreadable here).
- No stand LAI found for birch, oak, ash, maple, lime, alder, aspen, willow or rowan.
- No numeric peak LAD (m²/m³) for upper versus inner crown. The values usually quoted (≈1–3 m²/m³ in the outer shell for broadleaves) are background knowledge, not verified.
- No species LA/SA value confirmed for spruce or the broadleaves.

## 2. Foliage clumping: Ω, STAR, gap fraction, why conifers look darker

### Takeaway
Foliage is clumped at three levels: needles within shoots, shoots within branches, branches within crowns. Canopy clumping index Ω is about 0.5–0.7 for conifers and 0.7–0.9 for broadleaves. A conifer shoot's STAR is usually under 0.25, so a shoot casts a silhouette much smaller than its needle area. Hence conifer crowns read as dark, solid clumps with clear gaps between them.

### Cited Findings
- Typical canopy clumping index: 0.5–0.7 for conifer forests and 0.7–0.9 for broadleaf forests. Global means: broadleaf deciduous 0.70 ± 0.047, evergreen conifer 0.74 ± 0.057, deciduous conifer 0.78 ± 0.051 (the satellite-derived means are higher than the ground-based ranges). — [Chen et al. 2012, Global Biogeochemical Cycles](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2010GB003996)
- Element (shoot-scale excluded) clumping index Ω_E: 0.65 for mature boreal black spruce and ≈0.75 for other boreal species. — [Chen et al. 1997, LAI of boreal forests](http://professorpaul.com/publications/chen_et_al_1997.pdf)
- Conifer forests sit around Ω ≈ 0.5 because of their strongly clumped canopies. — [ScienceDirect 2015, clumping and ET](https://www.sciencedirect.com/science/article/abs/pii/S0168192315007236)
- STAR (shoot silhouette to total needle area ratio) is typically below 1/4, which means mutual needle shading within the shoot. — [ResearchGate: crown-level clumping in Norway spruce from TLS](https://www.researchgate.net/publication/347770917_Crown_level_clumping_in_Norway_spruce_from_terrestrial_laser_scanning_measurements)
- In Norway spruce, STAR and specific needle area decrease with canopy openness: sun shoots are denser and more self-shading, while shade shoots are flatter, with higher STAR and STAR_max. The ratio of total to projected needle area is 3.0–4.0 (needles are 4-sided). — [Stenberg et al. 1999, Plant Cell Environ](https://onlinelibrary.wiley.com/doi/abs/10.1046/j.1365-3040.1999.00484.x); [Stenberg 1995, Tree Physiol 15:705](https://academic.oup.com/treephys/article-abstract/15/11/705/1686890)
- Including twig area in the STAR denominator changes the value by only 2.4% in Scots pine but by ≈10% in Norway spruce. — [Univ. Tartu thesis 2025](https://dspace.ut.ee/bitstreams/6dd38c8d-18d1-4c62-a627-9fc4a8d382d1/download)
- In Scots pine, optical LAI (LAI-2000) corresponds to the shoot silhouette area index rather than to true needle area, which shows that the shoot, not the needle, is the effective "leaf" for light. — [Stenberg et al. 1994 via AGRIS](https://agris.fao.org/search/en/records/64775a47bc45d9ecdbc20410)

### Inferences
- With Ω and STAR, gap fraction P(θ) ≈ exp(−G·Ω·LAI/cosθ), where G ≈ 0.5 for a spherical angle distribution (Beer–Lambert, background knowledge). Lower Ω means more see-through at equal LAI, but in larger, darker holes. That is the conifer look: dense opaque clumps and sky gaps between whorls.
- Conifers look darker for three reasons: (1) STAR below 0.25 makes each shoot nearly opaque with heavy self-shadowing inside it; (2) needles are darker and less translucent than broadleaf lamina (background knowledge); (3) a high retained LAI (spruce keeps 6–7 needle cohorts, section 5).
- Generator mapping: model clumping explicitly in the hierarchy rather than as noise. For conifers, use opaque shoot cards with dark self-shadowed interiors (ambient occlusion baked toward the shoot axis) on sparse branch whorls with open space between them. Target crown Ω ≈ 0.5–0.6. For broadleaves, spread more, smaller clusters (Ω ≈ 0.7–0.85). A check: render a crown silhouette against the sky and measure gap fraction per height band versus LAI.

### Gaps
- Exact STAR numbers per species were not confirmed this session. Background: Scots pine ≈0.14–0.17 and Norway spruce ≈0.10–0.20 (sun versus shade shoots), unverified.
- Crown-level gap fraction/porosity per species (e.g., birch versus spruce) was not found.

## 3. Leaf angle distributions; sun versus shade leaves; orientation to light

### Takeaway
Temperate broadleaves are mostly planophile (near-horizontal) to plagiophile, not spherical. Sun leaves are smaller, thicker and higher in mass per area, and often steeper. Shade leaves are thinner, flatter and larger in area per mass. Conifer shade shoots are flatter (planar) than sun shoots.

### Cited Findings
- Pisek et al. (2013), *Agric. For. Meteorol.* 169:186–194, tested whether a spherical leaf angle distribution holds for temperate and boreal broadleaf trees. Their data ship in the R package RLeafAngle. — [RLeafAngle docs](https://search.r-project.org/CRAN/refmans/RLeafAngle/html/Pisek.html)
- Chianucci, Pisek, Raabe et al. (2018), *Ann. For. Sci.*: leaf inclination for 138 deciduous broadleaf species by levelled digital photography, at least 75 leaves per species, with a G-function routine. Species values could not be read (Springer login). — [Mendeley dataset](https://data.mendeley.com/datasets/4rmc7r8zvy/2); [INRA blog summary](https://ist.blogs.inra.fr/afs/2018/04/30/a-dataset-of-leaf-inclination-angles-for-temperate-and-boreal-broadleaf-woody-species/)
- Leaf angles change seasonally and with height in the canopy for five European deciduous species, including *Betula pendula*. — [Raabe et al. 2014, EGU abstract](https://ui.adsabs.harvard.edu/abs/2014EGUGA..16.3848R/abstract)
- Lower irradiance reduces leaf mass per area (LMA) and leaf thickness (fewer cell layers). Shade leaves have lower LMA than sun leaves on the same tree, with a smaller relative difference in conifers than in broadleaves. — [Poorter et al./review, ResearchGate](https://www.researchgate.net/publication/301244048_Within-Canopy_Variations_in_Functional_Leaf_Traits_Structural_Chemical_and_Ecological_Controls_and_Diversity_of_Responses); [Global leaf trait bias in shade, eScholarship](https://escholarship.org/content/qt6gd9k2wn/qt6gd9k2wn.pdf?t=or4kkw)
- Beech canopy: most variation in photosynthetic capacity comes from light-driven changes in LMA. Chlorophyll per area is higher in sun leaves. — [Montpied et al. 2009, J. Exp. Bot.](https://academic.oup.com/jxb/article/60/8/2407/563617); [Niinemets 2007, Plant Cell Environ](https://onlinelibrary.wiley.com/doi/10.1111/j.1365-3040.2007.01683.x)
- Norway spruce shoots and needles grown in shade are flatter and self-shade less. — [Stenberg et al. 1999](https://onlinelibrary.wiley.com/doi/abs/10.1046/j.1365-3040.1999.00484.x)

### Inferences
- Unverified background knowledge from the Pisek/Chianucci literature: most temperate broadleaves have a mean leaf angle around 20–45° (planophile to plagiophile). Birch and aspen lean steeper and more variable (fluttering petioles in aspen). Beech, lime and maple shade leaves are near-horizontal mosaics.
- Generator mapping: sample leaf/card inclination per species from a Beta distribution (planophile for beech, lime and maple shade leaves; plagiophile for birch, oak and ash). Interpolate a sun/shade factor s ∈ [0,1] from depth in the crown (outer-upper = sun). With s you can steepen inclination, shrink leaf scale (≈0.7–0.8× for sun leaves, unverified), darken and thicken (less translucency) the sun leaves, and make inner shade leaves larger, flat and more translucent. Conifer cards: flatten shade shoots (planar, needles splayed into a plane) versus rounder, bottle-brush sun shoots.

### Gaps
- Species mean leaf angles were not extracted (Chianucci 2018 tables unread). Fetch the Mendeley CSV to fill in.
- No measured beech sun/shade leaf area ratio was found.

## 4. Shoot types, phyllotaxis, leaves per shoot, where foliage sits on a branch

### Takeaway
Most foliage of birch (and of beech, larch, apple and rowan) sits on short shoots, which carry 2–4 leaves each and outnumber long shoots about 10:1. Long shoots build the architecture. Foliage occupies only the last few years of growth, so inner branches are bare.

### Cited Findings
- *Betula pendula*: short shoots bear up to four leaves and contribute little to tree shape. Long shoots, with many leaves and axillary shoots, determine the architecture (counts from three isolated trees in north Wales). — [Betula pendula / pubescens review, ResearchGate](https://www.researchgate.net/publication/52001308_Betula_Pendula_Roth_B_Verrucosa_Ehrh_and_B_Pubescens_Ehrh)
- A birch tree had ≈70 long shoots, ≈715 short shoots and 52 first-order branches (young trees; text extraction garbled, treat with caution). — [Influence of elevated CO2 and O3 on Betula pendula crown structure, PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4242242/)
- Upper birch crown: short shoots emerge mainly at the base of the previous-year shoot and just above the previous-year sylleptic branches. In the lower crown, short versus long shoot production follows local light more than branch position. — [same, Ann. Bot. 91:559](https://academic.oup.com/aob/article/91/5/559/156894)
- Birch twigs are nearly 2-ranked and differentiated into long and short shoots, with leaves mostly on short shoots. — [Flora of North America: Betula](https://floranorthamerica.org/Betula)
- Norway spruce crown types range from strongly hypotonic "comb" through epi-hypotonic "brush" to strongly amphitonic "plate" types, and at least five crown forms can be told apart. Brush and plate types hold more snow. — [Geburek et al., "A tree of many faces", Flora](https://www.sciencedirect.com/science/article/abs/pii/S0367253007001302)
- Spruce branches run near-horizontal or bend slightly with upturned ends. Pendulous branchlets hang from the branches in weeping forms. — [Bruns: Picea abies](https://online.bruns.de/en-us/article/4559); [UF/IFAS fact sheet](https://hort.ifas.ufl.edu/database/documents/pdf/tree_fact_sheets/picabia.pdf)

### Inferences (phyllotaxis: background botany, not verified this session)
- Alternate spiral (≈2/5): birch, oak, alder, aspen, willow, rowan, apple. Distichous (2-ranked, alternate in one plane): beech, lime, elm, hazel, and nearly so in birch (FNA above). Opposite decussate: maple, ash. Scots pine: needles in fascicles of 2 on short shoots, spirally on the long shoot. Norway spruce: single needles spirally on woody pegs (pulvini), splayed to the upper/side faces on lateral shoots.
- Distichous shoots (beech, lime, hazel, elm) make flat leaf sprays that tile like a mosaic. That is the "layered" look of beech crowns.
- Generator mapping: build twig prototypes per species with the right phyllotaxis: a planar spray card for distichous species, opposite pairs at 90° rotation per node for maple and ash, a 2/5 spiral rosette for spiral species. For birch-type species, scatter many short-shoot rosettes (2–3 leaves, ≈10 per long shoot) along the last 2–4 years of each branch. Put few, longer leafy long shoots at branch tips, and leave the inner wood bare. For spruce, pick the comb/brush/plate type per tree: comb means pendant curtains of hanging second-order shoots from up-curved primaries.

### Gaps
- Number of foliated years per species and the foliage shell thickness in metres were not found. Background: ≈2–4 years on broadleaves, roughly the outer 0.5–2 m, unverified.
- Leaves per long shoot per species: not found.

## 5. Needles: retention, length, density

### Takeaway
Scots pine keeps about 3–5 needle cohorts (more in the north). Norway spruce keeps about 6–7. That alone gives spruce more foliage depth along each branch.

### Cited Findings
- Scots pine in Finland 1957–1991: mean summer needle retention was 3.4–6.0 needle sets, ≈5.0 in northern and 3.5–4.0 in southern Finland. — [Springer: needle retention in Finland](https://link.springer.com/article/10.1007/BF00192193)
- Needle longevity of Scots pine increases with latitude (Lapland, Estonia) and is shorter on nutrient-rich sites. Variation in longevity relates to the rate of fascicle production. — [Tree Physiol 25:1265](https://academic.oup.com/treephys/article-abstract/25/10/1265/1653864); [PubMed](https://pubmed.ncbi.nlm.nih.gov/16076775/)
- Common garden: Scots pine populations had 2.5–3.0 needle age cohorts and Norway spruce 6.4–7.2, with longer retention a largely phenotypic response at high elevation and latitude. — [Academia: longer needle retention at high latitude](https://www.academia.edu/78861853/Evidence_that_longer_needle_retention_of_spruce_and_pine_populations_at_high_elevations_and_high_latitudes_is_largely_a_phenotypic_response)
- Spruce does not shed needles one cohort at a time. Scots pine needle biomass turnover averages 23.4% per year. — [Needle and branch biomass turnover, Norway spruce](https://www.researchgate.net/publication/233391503_Needle_and_branch_biomass_turnover_rates_of_Norway_spruce_Picea_abies)

### Inferences
- Needle lengths (background, unverified): Scots pine 3–7 cm, paired, often twisted, blue-green. Norway spruce 1–2.5 cm, 4-sided.
- Generator mapping: needles on the last N annual segments of each shoot, with N ≈ 3 (south) to 5 (north) for pine and N ≈ 6–7 for spruce. Thin the oldest segment (spruce loses needles gradually). Pine looks tufted: needle brushes only at branch ends, long bare limbs behind them. Spruce looks continuous: foliage covers most of the branch length. Use a separate card for each cohort age, or one card per shoot unit with the right density.

### Gaps
- Needles or fascicles per cm of shoot were not found. Background: pine ≈5–8 fascicles/cm, spruce ≈10–15 needles/cm, unverified.

## 6. Leaf dimensions per species

### Takeaway
Only ash was confirmed this session: pinnate, 9–13 leaflets (range 7–15), leaflets 3–12 cm. The other species' dimensions need a flora check.

### Cited Findings
- *Fraxinus excelsior*: 9–13 leaflets, leaflets 4.5–10 × 1.75–3.5 cm (NZ Flora). VicFlora gives 7–15 leaflets 3–11 cm long, and Wikipedia 7–13 leaflets of 3–12 cm. — [NZ Flora](https://www.nzflora.info/factsheet/Taxon/Fraxinus-excelsior.html); [VicFlora](https://vicflora.rbg.vic.gov.au/flora/taxon/fc2622ed-46f4-4a2b-9907-9917b14585ca); [Wikipedia](https://en.wikipedia.org/wiki/Fraxinus_excelsior)

### Inferences (background botany, unverified: check against Flora Nordica / Den nya nordiska floran)
- Approximate blade length × width: birch 3–7 × 2.5–5 cm; beech 5–10 × 3–7 cm; pedunculate oak 7–12 cm, lobed, short petiole; Norway maple 10–15 cm wide, palmate, long petiole; small-leaved lime 3–8 cm, cordate; alder 4–10 cm, round with a notched tip; aspen 3–7 cm, round, with a long flattened petiole; rowan 10–20 cm compound with 11–19 leaflets.
- Generator mapping: keep a per-species leaf table (blade length/width, petiole length, simple/compound, leaflet count). Card texel density should resolve the leaf at its silhouette size. Compound leaves (ash, rowan) should be atlas elements as whole leaves, not leaflets.

### Gaps
- Confirmed dimensions for every species except ash.

## 7. How game/VFX pipelines represent foliage

### Takeaway
Real-time trees use leaf clusters or cards whose vertex normals are bent outward from an anchor point (often the crown centre, biased upward). The crown then lights as one soft volume instead of as faceted planes.

### Cited Findings
- SpeedTree "Parent Puffiness": Amount sets how far leaf normals turn outward from an anchor point. At 1.0 each normal lies along the line from the anchor through the vertex. The Anchor can be Global (where the highest ancestor meets the ground) or Local (near the attachment). — [SpeedTree docs: Leaf Mesh generator](https://docs9.speedtree.com/modeler/doku.php?id=leaf_mesh_generator)
- These normal controls are "not typically necessary for high detail VFX models", but they significantly improve lighting on cluster meshes in real-time models. — [SpeedTree docs: Batched Leaf generator](https://docs9.speedtree.com/modeler/doku.php?id=batchedleaf_generator)
- Practice: treat a leaf clump as one "blob" with normals pointing out from its centre and a slight upward bias. Puffiness spherizes normals around the pivot. A Range limit keeps normals from pointing straight down. Backface normals cause dark patches. — [ARK Modding Wiki: SpeedTree](https://wiki.arkmodding.net/index.php?title=Speedtree)
- A Global anchor gives the spherical look and is easiest to control. A tip: lower the amount on inner leaves. — [SpeedTree forum: transfer normals](https://forum.speedtree.com/forum/speedtree-modeler/using-the-speedtree-modeler/4868-transfer-normals); [Polycount](https://polycount.com/discussion/227189/foliage-vertex-normals-editing-in-speed-tree)

### Inferences
- Generator mapping: per card, blend the vertex normal between the card's own normal and (vertex − crown centre), normalised, with weight ≈0.6–0.9. Add an upward bias and clamp so no normal points below roughly −30°. Lower the weight for inner cards so the interior stays shaded. Use the same normal on both card faces (no flipped backfaces). Bake AO by depth in the crown. LOD: fewer, larger cluster cards outward, then billboard/impostor.

### Gaps
- Typical leaf/card counts per tree in commercial assets (e.g., SpeedTree desktop trees ≈ several thousand leaf cards per hero tree) were not found in a citable source.

## 8. Reproductive structures that shape the silhouette (brief)

### Takeaway
None was researched with sources this session.

### Cited Findings
- (none)

### Inferences (background, unverified)
- Norway spruce: cones of 10–16 cm hanging in the top few metres in mast years. Scots pine: small cones of 3–7 cm on outer branches. Birch: hanging male catkins in spring and seed catkins in summer. Ash: dense clusters of keys hanging through winter. Lime: bracts with seed balls. Rowan: red berry corymbs Aug–Oct. Alder: small woody "cones" that stay through winter.
- Generator mapping: optional per-season scatter: spruce cones clustered near the top whorls, ash keys and alder cones as dark clumps on bare winter crowns, rowan berries as red corymbs at branch tips.

### Gaps
- All numbers in this section need sources.
