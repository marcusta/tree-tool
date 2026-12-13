# Allometry, biomechanics and woody geometry of trees (for a procedural tree generator)

Scope note: 18 tool calls; several primary PDFs (Bentley 2013, Štofko 2010 spruce root plates, Luke bark report, USDA Wood Handbook ch. 4) could not be read (binary PDF, bot wall, time-out). Numbers that come only from general literature knowledge and were NOT verified in this session are placed under "Inferences" or "Gaps" and marked "(unverified)". Everything under "Cited Findings" was seen in a source this session.

---

## 1. Da Vinci's rule / area-preserving branching (r_parent^n = Σ r_child^n)

### Takeaway
Use Leonardo's rule with exponent Δ ≈ 2 (measured range 1.8–2.3 across many species). Δ = 2 means cross-sectional area is conserved at each fork; Murray's law (Δ = 3) is a hydraulic limit for small conduits and does not describe woody branches. Field data on beech favour a "uniform stress" variant, in which the d³·cosθ of the daughters, not d², sums to the parent's.

### Cited Findings
- Leonardo's rule: d^Δ = Σ d_i^Δ, with nominal Δ = 2. Available data for "a large number of species" give 1.8 < Δ < 2.3. — [Eloy 2011, PRL 107:258101 (arXiv 1105.2591)](https://ar5iv.labs.arxiv.org/html/1105.2591)
- Eloy derives the rule from wind loading. If every branch has the same probability of breaking in wind, Leonardo's rule follows. In his beam model (Weibull modulus m = 10, fractal dimension 2 < D < 3) it predicts 1.93 < Δ < 2.21. — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)
- Self-similar ratios between orders k and k+1: l_k/l_{k+1} = N^(1/D) and d_k/d_{k+1} = N^(1/Δ), where N = daughters per node. "The number N of daughter branches at each node does not affect the result." — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)
- Eloy's example skeletons. Deterministic: daughter angles θ1 = −15°, θ2 = +30°, rotation between successive branching planes γ = 120°, length ratio r1 = r2 = 0.75, D = 2.41. Stochastic: mean θ1 = −20°, θ2 = 40°, γ = 100°, r1 = 0.75, r2 = 0.85, angle SD 10°, ratio SD 0.1, D = 2.85. Total cross-sectional area per rank varies by about 20% (SD) between architectures and stays roughly constant across ranks except the last three. — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)
- Weibull modulus of wood is typically 5 < m < 20. The ratio of bending to shear strength is about 5. Gravity becomes non-negligible only for ⟨L⟩ ≳ 20 m (ρ = 800 kg/m³). — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)
- Minamino & Tateno 2014 (PLoS ONE) studied Fagus crenata and Abies homolepis. The mean uniform-stress index Σ(d_i³ cosθ_i)/d_M³ was 0.97 ± 0.02 in Fagus and 0.88 ± 0.02 in Abies. The uniform-stress model fit beech best (SEE 0.120, against 0.206 for da Vinci). Abies forks often agreed with da Vinci. The daughter/mother area ratio usually exceeds 1 and rises with branching angle: gently from 0–60°, steeply from 80–90°. It is higher at forks with three or more daughters. In the model, the minimum ratio with two daughters is 1.24 at equal weights and 1.04 at a 10:1 weight ratio. — [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- Branch insertion angles in the same field data were about 50–80° in Abies homolepis and 10–50° in Fagus crenata. — [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- Bentley et al. 2013 measured about 7,100 branch nodes on nine trees of five species. Branching is area-preserving and statistically self-similar within trees. The length-scaling exponents differ from metabolic-scaling (WBE) predictions. Radius varies less between branches than length does. The authors recommend modelling asymmetric branching. — [Bentley et al. 2013, Ecol. Lett. 16:1069 (PubMed)](https://pubmed.ncbi.nlm.nih.gov/23800188/); [ScienceDaily summary](https://www.sciencedaily.com/releases/2013/08/130806171643.htm)
- A 2016 comment argues that conduit mass conservation with a power-law distribution of conduits also yields the rule. Under its assumptions the conduit-level exponent is 3, i.e. Murray-type. — [arXiv 1608.06598](https://arxiv.org/pdf/1608.06598)

### Inferences
- A fork in field data is usually slightly "over-areaed" (Σ child area / parent area ≈ 1.05–1.3), especially at wide angles and multi-daughter whorls. A generator that uses Δ ≈ 2.0–2.3 (pine and spruce whorls nearer the low end, spreading broadleaf forks nearer 2.0–2.2) reproduces this.
- Uniform-stress variant: d_parent³ = Σ d_i³ cosθ_i. This makes near-horizontal laterals thinner than an area rule predicts, which fits beech.
- Murray's n = 3 applies to vessels, not whole branches. Do not use it for woody radii.

### Generator mapping
- Per fork: r_child_i = r_parent · w_i^(1/Δ), with flow weights w_i summing to 1. Use w_i ∝ the leaf or tip count of each subtree (see §2). Take Δ from a per-species parameter in [1.8, 2.3], default 2.0. Add ±10% lognormal noise per fork.
- Asymmetric forks: the leader keeps w ≈ 0.6–0.9 and laterals share the rest. Bentley's finding of asymmetry means symmetric splits look artificial.
- Option "uniform stress" (beech-like): solve r_parent³ = Σ r_i³ cosθ_i for the lateral radius.

### Gaps
- No per-species Δ values for Nordic species found. Sone et al. 2009 and Bentley's per-species exponents were not readable this session.

---

## 2. Pipe model theory, Huber value, radius from foliage carried

### Takeaway
The pipe model (Shinozaki et al. 1964) says sapwood area at any height is proportional to the leaf area (or mass) above it. Use it to set radius from subtree foliage: A_sapwood(z) = k · LeafArea_above(z). The ratio k is not constant in reality; it drifts with tree height and species.

### Cited Findings
- Shinozaki et al. 1964 proposed the simple pipe model, which links stem sapwood cross-sectional area at a point to the cumulative leaf area above it. It ignores heartwood. — [Lehnebach et al. 2018 review, PMC5906963](https://pmc.ncbi.nlm.nih.gov/articles/PMC5906963)
- The model assumes the leaf-area : sapwood-area ratio (Al:As) is constant through development. The "pipe-model ratio" cannot be constant for both leaf area and leaf mass at once. — [PMC9652016](https://pmc.ncbi.nlm.nih.gov/articles/PMC9652016); [Sumida 2023, Sci. Rep.](https://eprints.lib.hokudai.ac.jp/repo/huscap/all/93338/Sumida23_SciRe.pdf)
- Huber value: xylem transverse area per unit of supported leaf. Huber found it not constant within Abies concolor and Picea trees. — [Ewers & Zimmermann 1984, Can. J. Bot.](https://harvardforest1.fas.harvard.edu/publications/pdfs/Ewers_CAJBotany_1984.pdf)
- Al:As declines as trees get taller. — [McDowell et al., "The relationship between tree height and leaf area : sapwood area ratio"](https://www.fsl.orst.edu/rna/Documents/publications/The%20relationship%20between%20tree%20height%20and%20leaf%20area%20sapwood%20area%20ratio%20pub3571.pdf)
- In mature trees the sapwood fraction can be "as low as 5%" of the cross-section. Eloy uses this to argue that hydraulics alone cannot explain the trunk's diameter. — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)

### Inferences
- Pipe model and Leonardo's rule are the same algorithm if each leaf or terminal tip carries one "pipe" of unit area: r ∝ sqrt(number of tips above). For Δ ≠ 2: r ∝ (tips above)^(1/Δ).
- Dead "disused pipes" (heartwood plus pipes left behind by shed lower branches) make the lower trunk thicker than the live foliage alone would need. Model this with a base term or the taper rule in §4.

### Generator mapping
- After growing the skeleton, walk from the tips down. r_tip = r_min (e.g. 2–5 mm for one-year shoots), then r_node = (Σ r_child^Δ + r_scar^Δ)^(1/Δ). r_scar accumulates for pruned or shed branches, so the trunk keeps its girth after the lower crown dies (pines, birch).
- Al:As (leaf area per sapwood area) becomes a per-species density knob: more foliage per tip means a thicker parent.

### Gaps
- Species values of Al:As (m² leaf per cm² sapwood) for Pinus sylvestris and Picea abies were not found this session. Commonly cited magnitudes are about 0.1–0.2 m²/cm² for pine and 0.3–0.5 m²/cm² for spruce (unverified).

---

## 3. Metabolic scaling (WBE), elastic similarity, length/radius ratios, branching ratios

### Takeaway
Theory gives branch length L ∝ d^α with α = 2/3 for elastic similarity (McMahon), 1/2 for uniform stress, and 1 for geometric similarity. Measured trees are self-similar in radius (area-preserving) but deviate in length scaling. Per-order length ratios are about 0.75–0.85 in Eloy's fitted examples.

### Cited Findings
- Exponents for L ∝ d^α: elastic similarity α = 2/3 (McMahon & Kronauer), uniform stress α = 1/2, geometric similarity α = 1. — [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- WBE-type symmetric models predict β = r_{k+1}/r_k = n^(−1/2) (area-preserving) and γ = l_{k+1}/l_k = n^(−1/3) (space-filling). Bentley et al. found radius scaling consistent with area preservation, while length ratios across orders significantly deviate from the predictions. — [Bentley et al. 2013](https://pubmed.ncbi.nlm.nih.gov/23800188/)
- Smith et al. 2013: real-tree asymmetry gives size-dependent metabolic scaling. The exponent is above 0.75 in small trees and falls below 0.65 in large ones. — [Smith et al. 2013, New Phytol.](https://sperry.biology.utah.edu/publications/Smith%202013%20NewPhyt.pdf)
- Eloy's self-similar length ratio is r ≈ 0.75 (deterministic) and 0.75–0.85 (stochastic), with D = −ln2/ln r. D has "never been measured directly on real trees". Foliage surface dimension 2.2 < D_fol < 2.8 (Zeide 1993). — [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)

### Inferences
- For a binary tree with Δ = 2 and D ≈ 2.4–2.9: radius ratio per order ≈ 2^(−1/2) ≈ 0.71, and length ratio ≈ 2^(−1/D) ≈ 0.75–0.79.
- With n daughters per node (whorls of 4–6 in Pinus and Picea), radius ratio ≈ n^(−1/2) and length ratio ≈ n^(−1/D).
- Horton/Strahler bifurcation ratios for trees are commonly cited around 3–6 (unverified this session).

### Generator mapping
- L_child = L_parent · λ, with λ ∈ [0.7, 0.85] and noise SD 0.1 (Eloy). Alternatively, couple length to radius: L = c · r^(2/3), with c fitted per species so the crown hits its target width.
- Daughters per node: 2 for sympodial or forking broadleaves. Pine and spruce: whorls of about 3–7 laterals per annual node plus the leader (unverified count).

### Gaps
- Per-order measured λ and β for Nordic species: not obtained (Bentley's tables unread).
- Height–DBH curves: none were fetched. Näslund-type curves are standard in Nordic mensuration (unverified).

---

## 4. Trunk taper, form factor, butt swell

### Takeaway
Use a Kozak-type variable-exponent taper. The stem is roughly paraboloid/neiloid near the base (butt swell), paraboloid in the middle and conoid toward the top, with an inflection at about 20% of height.

### Cited Findings
- Kozak 1988 (Can. J. For. Res. 18:1363–1368) "A variable-exponent taper equation" predicts d(h) from DBH and total height H using relative height Z = h/H and an inflection point p. It scales by a ratio of the form (1 − √Z)/(1 − √p), raised to an exponent that changes along the stem. The exponent is a seven-parameter function of Z in linear, square, inverse, square-root and log forms. p defaults to 0.2 in the R implementation. — [biometrics::kozak.fx docs (rdrr)](https://rdrr.io/cran/biometrics/man/kozak.fx.html); [Aspen Bibliography record](https://digitalcommons.usu.edu/aspen_bib/2075)
- Lejeune et al. 2009 reparameterised Kozak with three parameters (European Journal of Forest Research). — [Springer s10342-009-0300-8](https://link.springer.com/article/10.1007/s10342-009-0300-8)
- Adding crown ratio to the exponent gave only marginal gains, except crown ratio for lodgepole pine (Muhairwe et al. 1994). — [search summary of Muhairwe et al.](https://bvbvf1.bib-bvb.de/vufind/PrimoRecord/cdi_pascalfrancis_primary_4039582)

### Inferences
- Simplified generator form (Kozak-like, 2 parameters): d(Z) = a0 · DBH · X^(b(Z)), where X = (1 − Z^(1/2)) / (1 − p^(1/2)). Set b(Z) high near the base (neiloid flare) and around 1 higher up. Choose a0 so that d(Z_bh) = DBH.
- Conifers (Picea, Pinus) carry a long monopodial stem whose taper continues into the crown. Broadleaves lose the stem at the first major fork, after which Leonardo's rule takes over.

### Generator mapping
- The trunk radius profile up to the crown base (or the first fork) comes from the taper function. Above that, radius comes from the pipe / Leonardo pass in §2.
- Blend the two passes over about 1 m so there is no radius jump.

### Gaps
- Species taper coefficients and form factors were not obtained. A breast-height form factor of about 0.45–0.5 for spruce and pine is common in Nordic texts (unverified).

---

## 5. Branch angles, gravitropic set-point angle, reaction wood, sag under self-weight

### Takeaway
Each axis has a gravitropic set-point angle (GSA): vertical for leaders (orthotropic), non-vertical for laterals (plagiotropic). Under growing self-weight a branch sags, and reaction wood (compression wood below in conifers, tension wood above in broadleaves) plus eccentric growth bend it back toward its GSA. The result is the drooping-then-upturned branch of spruce, lime and beech.

### Cited Findings
- Digby & Firn 1995 (Plant Cell Environ. 18:1434–1440) define the GSA as the angle relative to gravity at which an organ grows and is maintained. GSA is a developmentally controlled variable governing plant architecture. — [bibbase record](https://bibbase.org/network/publication/digby-firn-thegravitropicsetpointanglegsatheidentificationofanimportantdevelopmentallycontrolledvariablegoverningplantarchitecture-1995)
- Primary shoots are near vertical, and lateral shoots usually have non-vertical GSAs. Non-vertical GSAs come from an auxin-controlled "anti-gravitropic offset" balancing gravitropism. — [Roychoudhry & Kepinski 2015, Curr. Opin. Plant Biol.](https://eprints.whiterose.ac.uk/85922/1/Roychoudhry%20and%20Kepinski%202015%20COPB.pdf)
- Branches keep their posture under growing weight by two means: asymmetric maturation stress (reaction wood) and eccentric radial growth. In wild cherry, eccentric growth was about as effective as reaction wood. In pine it was less effective. — [van Rooij et al. 2023, Peer Community Journal](https://peercommunityjournal.org/articles/10.24072/pcjournal.308/)
- Alméras & Fournier 2009 introduced "gravitropic performance": a tree's ability to correct the bending moment from its own weight. Their branch models (apricot) compute the bending moment from each element's weight plus the load carried. — [same, review section](https://peercommunityjournal.org/articles/10.24072/pcjournal.308/); [core.ac.uk 52629129](https://core.ac.uk/download/52629129.pdf)
- The spatial distribution of maturation stress is the main driver of gravitropic correction (Alméras et al. 2005). — [van Rooij et al. 2023](https://peercommunityjournal.org/articles/10.24072/pcjournal.308/)
- Measured insertion angles: Abies homolepis 50–80° and Fagus crenata 10–50° from the parent axis. Basal slope of Fagus branches 30.5 ± 15.0°, Abies 14.7 ± 7.8° above horizontal. — [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- Green-wood bending strain measured on branches was about −1000 to −2500 µε. — [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- Wood stiffness (clear wood, not green, approximate): Norway spruce 7.9–11 GPa, beech 11.9 GPa, birch 11–15 GPa, oak about 10–14 GPa, pines 8.5–13.7 GPa. Green wood is lower than these values. — [Engineering Toolbox timber properties](https://engineeringtoolbox.com/amp/timber-mechanical-properties-d_1789.html) (secondary source); the Wood Handbook ([USDA FPL](https://research.fs.usda.gov/download/treesearch/62244.pdf)) lists green and 12%-MC MOE for North American species only

### Inferences
- Cantilever sag of a tapering branch under its own weight: tip deflection δ ≈ q·L⁴/(8·E·I) for a uniform beam, with I = π r⁴/4 and q = ρ_green · π r² · g (plus foliage). Then δ/L ∝ ρ g L³/(E r²). With L ∝ r^(2/3) (elastic similarity), δ/L stays constant, which is McMahon's argument. In a generator, longer and thinner branches (L ∝ r^1) sag progressively more.
- Use green-wood E ≈ 6–10 GPa and green density ≈ 800–1000 kg/m³ (unverified; the Wood Handbook ratio of green to dry MOE is commonly about 0.7–0.8).
- Reaction-wood correction acts like a curvature toward the GSA, proportional to the angular error, applied each growth year. Older segments are stiff and "frozen" while new ones sag, so the result is a branch that droops at its base and turns up at its tip (spruce, lime, beech, larch).

### Generator mapping
- Per segment, each growth year: θ_new = θ_old + k_sag · (r-weighted moment) − k_grav · (θ_old − GSA_order). Leader GSA = 0° (vertical). Order-1 GSA by species: spruce about 70–90° from vertical with downturn, pine about 50–70°, birch / Betula pendula pendulous twigs > 120°, oak and beech 30–60°.
- Or, physically: compute the bending moment from the hanging subtree mass, deflect each joint by M·ds/(E·I), and then apply the upturn curvature only to the outer 1–3 years.
- Insertion angle: sample from species ranges; use 10–50° for beech-like trees and 50–80° for fir-like trees (Minamino & Tateno).

### Gaps
- Per-species GSA values for Nordic trees were not found. Measured green MOE for European species was not obtained (only clear-wood ranges from a secondary source).

---

## 6. Branch junction geometry (collar, bark ridge, included bark, fork swelling)

### Takeaway
No primary sources were read this session (Shigo and Mattheck not accessed). The following is standard arboricultural description (unverified this session).

### Cited Findings
- None verified this session.

### Inferences (unverified)
- Shigo: the branch's wood forms first in the season and is then overlapped by a collar of trunk wood, which gives a swollen "branch collar" at the base of the branch. A "branch bark ridge" is a raised bark crest in the crotch, running down both sides. Included bark forms at narrow-angle (V-shaped) forks, where the bark ridge is pushed inward. Such forks show "ears" or bulges on both sides of the union (Mattheck's "body language").
- Over-areaed forks (Σ daughter area > parent area, §1) are consistent with visible swelling at forks.

### Generator mapping
- At each junction, blend the child tube into the parent with a fillet. Extra radius = 1.1–1.3 × the child radius over a length of about 1–2 parent radii (tune by eye).
- Add a bark-ridge crease in the upper crotch. For angles < ~30°, add a seam/included-bark groove and side "ears".
- Mesh: use implicit/SDF-blended tubes or a skinning with a smooth-min on radius to avoid self-intersection.

### Gaps
- Quantitative collar size versus branch diameter was not found.

---

## 7. Root flare, buttress, root plate

### Takeaway
Root plate size scales with stem diameter (r ≈ 0.6 between width and DBH in waterlogged spruce). No verified numbers on flare height or root count were obtained.

### Cited Findings
- Norway spruce on waterlogged sites: correlation r = 0.60 between stem diameter and horizontal root-plate width, and a medium correlation of root-plate vertical radius with diameter and height. — [Štofko 2010, J. For. Sci. 56:353–360](https://www.agriculturejournals.cz/artkey/jfs-201008-0003_relationships-between-the-parameters-of-aboveground-parts-and-the-parameters-of-root-plates-in-norway-spruce-wi.php)
- Biomass of individual structural roots in Norway spruce was modelled from basal root cross-sectional area (1,257 roots, 337 trees). — [Springer s00468-006-0085-z](https://link.springer.com/article/10.1007/s00468-006-0085-z)
- Coutts 1983 (Sitka spruce structural roots) and Coutts, Nielsen & Nicoll 1999 (symmetry, rigidity and anchorage of conifer structural roots) are the core references. Their numbers were not accessed. — [cited in Forests 11(11):1143](https://www.mdpi.com/1999-4907/11/11/1143)

### Inferences (unverified)
- Plate radius in shallow-rooted spruce is commonly about 1.5–2.5 m for a 30–40 cm DBH tree, and plate depth about 0.3–0.6 m. Spruce has a flat plate with about 5–10 major laterals. Scots pine has a taproot and about 4–8 laterals. Oak has a heart-to-tap system. Beech has a heart system.
- Flare: the trunk widens visibly over about 0.5–1.5 × DBH of height above ground, and the root bases become lobed (buttress-like) in spruce, beech, poplar and aspen on wet soil.

### Generator mapping
- Below about Z_flare = 1 × DBH above ground, add radial lobes: r(θ, h) = r_taper(h) · (1 + A(h) · Σ_k bump(θ − θ_k)), with A(h) growing from 0 at h_flare to 0.3–0.8 at ground. Use 3–8 lobes (θ_k jittered), and continue each lobe into a surface root that tapers over 1–3 × DBH (spruce flatter and longer, pine fewer).

### Gaps
- Measured root count per species, flare height/DBH ratio and plate radius/DBH regression were not retrieved.

---

## 8. Bark: texture vs age/diameter, thickness, species types, transition height

### Takeaway
Bark thickness grows with diameter and decreases with relative height in the stem. Scots pine shows the classic two-zone stem: thick grey-brown plated bark low, thin orange flaking "mirror" bark high. The transition height depends on age. Quantitative transition heights were not found.

### Cited Findings
- Norway spruce bark thickness increases with diameter outside bark and with relative height, and is affected by age, height and form. Equations predict it as a function of diameter outside bark and relative height in the stem. — [Stängle et al. 2016, Can. J. For. Res.](https://www.biometrie.uni-freiburg.de/mitarbeiter/dormann/staengle2016canjforres.pdf); [Stängle et al. 2018, Forestry](https://www.biometrie.uni-freiburg.de/mitarbeiter/dormann/staengle2018forestry.pdf)
- Bark thickness is roughly proportional to stem diameter. — [Musić et al. 2019, SEEFOR (hrcak)](https://hrcak.srce.hr/file/336651)
- Scots pine bark thickness varies with latitude (temperature, growing-season length). — [Annals of Forest Science s13595-016-0601-2](https://link.springer.com/doi/10.1007/s13595-016-0601-2)
- Scots pine: lower bark is thick and cracked into orange-brown scales, darkening to purplish-grey with age. The upper half is thin, flaky and orange. Juvenile bark is flaky orange-red and mature bark scaly grey-brown, and the upper stem keeps the juvenile kind. — [UCC Tree Explorers](https://www.ucc.ie/en/tree-explorers/trees/a-z/pinussylvestris/); [NC State Extension](https://plants.ces.ncsu.edu/plants/pinus-sylvestris/); [Gymnosperm Database](https://www.conifers.org/pi/Pinus_sylvestris.php)
- Mean double bark thickness of upper-stem Scots pine samples was 3.02 mm (German study). — [Springer s00107-021-01657-7](https://link.springer.com/content/pdf/10.1007/s00107-021-01657-7.pdf)

### Inferences (unverified species descriptions)
- Betula pendula: white, peeling papery bark with dark lenticels. Older trees get a black, deeply fissured base (rhytidome) rising about 1–3 m, higher on old trees.
- Picea abies: red-brown, thin, scaly (small round flakes). It stays scaly for life.
- Fagus sylvatica: smooth grey for life (thin periderm).
- Quercus robur: smooth olive-grey when young, deeply furrowed and ridged from about 10–20 cm diameter.
- Fraxinus excelsior: smooth grey-green, then a fine diamond / interlaced ridge network on older stems.
- Tilia: grey, shallow longitudinal fissures.
- Populus tremula: smooth green-grey with diamond-shaped lenticels, black-fissured at the base when old.
- Alnus glutinosa: dark, becomes fissured into plates.
- Sorbus aucuparia: smooth silvery-grey.
- Salix: furrowed, criss-cross ridges.

### Generator mapping
- Drive the bark material by local diameter d and relative height Z: age_factor = smoothstep(d0, d1, d) · (1 − smoothstep(Z0, Z1, Z)). Rough (fissured) bark where age_factor is high. Juvenile bark on thin branches and the upper stem.
- Per species, d0/d1 thresholds: oak about 10–20 cm; birch base fissuring limited to the bottom ~10–20% of height; pine plated bark below about 30–60% of height on mature trees, orange flakes above (unverified thresholds).
- Fissure depth ∝ bark thickness ∝ diameter (linear), decreasing upward.

### Gaps
- Bark thickness equation coefficients and pine/birch transition heights were not obtained (Luke/Finnish sources blocked).

---

## 9. Cross-section ovality, lean, sweep, crook

### Takeaway
No sources were retrieved this session. Eccentric radial growth (§5) is the verified mechanism by which branches become oval.

### Cited Findings
- Eccentric radial growth is one of the two posture-control mechanisms in branches, and it is as efficient as reaction wood in wild cherry. — [van Rooij et al. 2023](https://peercommunityjournal.org/articles/10.24072/pcjournal.308/)

### Inferences (unverified)
- Horizontal branches are vertically elongated (a deeper beam against bending under load). In conifers the pith lies above centre (compression wood below); in broadleaves the pith lies below centre (tension wood above). Ovality ratios of about 1.1–1.4 are plausible for heavily loaded limbs.
- Trunk lean of a few degrees on edges or slopes. Sweep: a gentle single bow. Crook: sharp kinks where the leader was lost and a lateral took over.

### Generator mapping
- Cross-section: ellipse with aspect 1 + k·sin(inclination), long axis vertical, centre offset toward the reaction-wood side.
- Trunk: add low-frequency noise (sweep, wavelength about the tree height) plus rare kinks (crook, probability per year about 1–5%) where a lateral replaces the leader. Lean the whole tree toward open space or downslope by 0–5°.

### Gaps
- Measured ovality, sweep and crook statistics for Nordic species were not found.
