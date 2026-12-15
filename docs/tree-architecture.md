# Grow Nordic trees from buds, not silhouettes

*Research report for the tree generator, 12 December 2026. The notes it was written from, and the second pass that checked its formulas, are in [tree-architecture-notes/](tree-architecture-notes/). This copy leaves out the parts about one game engine's vegetation shaders and one course pipeline.*

A tree generator that looks natural at 2 m and at 250 m should simulate how a tree develops. Drawing the crown shape directly does not hold up at both distances. The engine is species-general: a bud and metamer graph grown year by year, with light from a shadow-propagation grid and resources split by Borchert–Honda apical control (the self-organising model of [Palubicki et al. 2009](https://history.siggraph.org/learning/self-organizing-tree-models-for-image-synthesis-by-palubicki-horel-longay-runions-lane-et-al/)). It is driven by species profiles in botanical terms:

- a Hallé–Oldeman model preset;
- four to six axis categories ordered by physiological age;
- bud-fate, terminal-fate and phyllotaxis rules;
- gravitropic set-point angles;
- shade tolerance and the dead-branch life cycle.

After growth, allometric passes fix the wood: Leonardo/pipe-model radii with exponent Δ ≈ 2 (measured 1.8–2.3, [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)), a Kozak-type trunk taper, and cantilever sag corrected toward a set-point angle. Most of what makes a species recognisable comes from a handful of knobs: apical control and how fast it decays with age, orthotropic versus plagiotropic branches, monopodial versus sympodial shoot ends, shade tolerance (which sets crown depth and the bare interior), and foliage clumping. A conifer shoot's silhouette is under a quarter of its needle area (STAR < 0.25, [TLS spruce study](https://www.researchgate.net/publication/347770917_Crown_level_clumping_in_Norway_spruce_from_terrestrial_laser_scanning_measurements)), and conifer canopies are more clumped than broadleaf ones (Ω ≈ 0.5–0.7 against 0.7–0.9; background values, see the foliage section for what [Chen et al. 2012](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2010GB003996) does and does not show).

Viewers on open ground mostly see trees from 60–250 m. The rendering budget therefore belongs in area-compensated mid LODs and in matching the far billboards, not in LOD0. Two export features are mandatory: coverage-preserving alpha mips, and crown-blended normals kept the same in every LOD.

The evidence is strong for the mechanisms, the allometry, needle retention and the urban crown allometries of lime, maple and ash. It is thin for Nordic per-species branching numbers. Many values in the species sheets below are therefore estimates, and they are flagged. The last section lists the missing papers by name. A second pass has since checked the core formulas against the primary papers and filled several gaps with sourced numbers; its marks are explained in the next section.

## How to read this report

Each concept ends in an engine parameter or rule, written in `code`. Formulas define their symbols. Values carry a provenance tag:

| Tag | Meaning |
|---|---|
| **S** | Sourced: full text or a primary page read by the research team, cited inline |
| **s** | Weakly sourced: abstract, search snippet or congener (a related species), cited inline |
| **E** | Estimate: design value or background knowledge, not verified. Tune it by eye or by calibration |

All species parameters should keep these tags in the profile files themselves (see the schema in the architecture section). That way a later agent knows which numbers it may overwrite without loss.

A second pass (2026-12-12) re-read the core formulas in their primary sources, because the first pass had written several of them from memory. Its marks stand beside the formulas:

- **[verified]**: read in the source named, and it matches.
- **[corrected]**: the source says something else, and the text here now follows the source.
- **unverified**: the source could not be reached or does not contain the claim. The value keeps its E tag.

What was read, where, and the full tables behind the marks are in [verification.md](tree-architecture-notes/verification.md).

Status of the core formulas after the second pass:

| Formula or claim | Status |
|---|---|
| Palubicki 2009: shadow propagation, bud light, vigour split with λ, priority model, shedding | **[verified]**. The shadow index starts at 0 and λ spans 0.46–0.54 in the paper **[corrected]**. The paper has no formula for growth direction and no values for a, b, C, ξ, η or the shedding threshold |
| Runions 2007, space colonisation | **[verified]**; the distances are figure values, not a rule |
| Stava 2014, inverse procedural modelling | **[verified]**; exactly 24 parameters, no ranges, optimiser is simulated annealing **[corrected]** |
| Weber & Penn 1995 | **[verified]**; flare clamp and taper meaning **[corrected]**; Blender Sapling deviates from the paper in four places |
| Eloy 2011, Leonardo exponent | **[verified]**; the example trees are illustrations, not fits **[corrected]** |
| Minamino & Tateno 2014, uniform stress | **[verified]**; its angles are twig-to-branch angles **[corrected]** |
| Kozak taper | **[verified]** from Kozak's own 2004 restatement; the 1988 paper itself is unverified (paywalled); inflection point p **[corrected]** |
| Pipe model and leaf-to-sapwood ratios | **[verified]** with caveats; the ratios are inputs to a model, not measurements |
| Cantilever sag | **[verified]** by derivation from beam theory |
| Castaño, coverage-preserving alpha mips | **[verified]** |
| Hallé–Oldeman assignments | **[verified]** in Pfisterer 2000 and Millet 1999, mostly at genus level; birch, ash, alder and larch are not in Pfisterer |
| Pretzsch 2015 crown fits; Wilms 2021 pine bark heights | **[verified]** in the papers' PDF text, fetched at the end of the second pass. The 2015 fits are 95% quantiles of forest-plot data for the main species, not measured solitary trees. The pine bark rule changed from a level line to a ragged zone between two measured heights **[corrected]** |
| Still unverified | TreeSketch's table of defaults (not found); the direction of the height term in spruce bark thickness (the linked paper does not state it); open-grown crown coefficients of Hasenauer 1997 (not reached) |

## Four switches and five axis categories define a species' architecture

### Hallé–Oldeman models reduce to six presets for European trees

Botany describes tree form with **23 architectural models**, each a fixed combination of four traits:

- growth: determinate or indeterminate, rhythmic or continuous;
- branching: monopodial or sympodial, rhythmic, continuous or diffuse;
- axis differentiation: orthotropic, plagiotropic or mixed;
- flowering position: terminal or lateral.

The models are genetically fixed and only rarely changed by extreme environments ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)). Temperate trees mostly follow the unspecialised models with equivalent axes, "particularly Rauh's and Troll's models" (Oldeman 1973, as reported and confirmed by [Millet, Bouchard & Édelin 1999](https://www.arboritecture.org/pdf_uploads/millet/relationship-between-architecture-and-successional-status-of-trees-in-the-temperate-deciduous-forest--millet-bouchard-and-edelin-1999.pdf)).

The most useful single source for the engine is Pfisterer's arboricultural paper ([Pfisterer 2000](https://www.arboritecture.org/pdf/pfisterer/modern-models-in-tree-architecture-as-a-helpful-tool-for-natural-pruning-pfisterer-2000.pdf)). It splits Rauh's model in two:

- **Rauh I**, the candelabrum (*Pinus*, *Acer*, *Populus* except *P. tremula*, *Quercus rubra*, young *Aesculus*): laterals concentrate at shoot tops, which gives dense crown surfaces and bare insides.
- **Rauh II**, the fruit-tree form (*Quercus* except *Q. rubra* and *Q. palustris*, *Sorbus*, *Juglans*, *Crataegus*, most temperate fruit trees): spiral laterals along the shoot, and aged crowns that turn polyarchic (several leaders).

Pfisterer puts *Fagus*, *Tilia*, *Carpinus*, *Ulmus*, *Celtis* and the conifer *Tsuga* in **Troll** (all axes plagiotropic; the trunk is built by superposing their erected bases; young trees may keep a leader, and aged crowns are usually polyarchic). He puts *Picea*, *Abies*, *Taxus*, *Cedrus* and *Ilex aquifolium* in **Massart** (regular tiers of plagiotropic branches on an orthotropic trunk). The whole family Cupressaceae, which includes juniper, goes in **Attims**. Shrubs such as *Sambucus*, *Philadelphus* and *Spiraea* go in **Champagnat**, and blackthorn, roses and sea buckthorn in a shrub variant he calls Rauh III. Pfisterer also gives a template for **models that change with age**: young *Aesculus* grows by Rauh I and moves to **Scarrone** when adult. Millet et al. describe *Tilia americana* as "Troll's model, evolving toward Rauh's model".

These assignments were re-read in both PDFs in the second pass **[verified]**. Three limits matter for the Nordic list:

- Pfisterer does not mention *Betula*, *Fraxinus*, *Alnus* or *Larix*. He names *Salix caprea* only as a tree whose adult crown is flat and polyarchic, with no model.
- He excludes *Populus tremula* from Rauh I and gives it no other model.
- Millet et al. studied nine North American species, and their Rauh is not split into I and II. It covers *Betula populifolia* (related to Rauh although sympodial), *Populus tremuloides* and *Fraxinus americana*. Their *Acer saccharum* follows a Koriba-related model with Rauh sub-units, which differs from Pfisterer's *Acer* = Rauh I.

Birch and aspen are therefore Rauh by congener only (s). Ash has one species-level listing: a table in [Legner et al. 2013](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/legner_2013_low_light_acclimation_in2.pdf) gives *Fraxinus excelsior* as Rauh, *Acer pseudoplatanus* as Scarrone, and hornbeam, small-leaved lime and beech as Troll (s: read from an extracted table). Which of the two Rauh bundles birch, aspen and ash get is an estimate.

Maple is the genus the sources disagree on: Rauh I (Pfisterer, genus), Scarrone (Legner, sycamore) and Koriba-related (Millet, sugar maple). The engine's choice for Norway maple covers the first two: Rauh I while young, with terminal flowering that forks the flowering shoots once the tree is adult (E). Rowan has a smaller conflict of the same kind: Pfisterer lists *Sorbus* under Rauh II, while the first-pass notes list rowan as Scarrone because its terminal corymbs fork the flowering shoots (background, E). The engine uses Rauh II and lets flowering shoots end in a corymb and relay.

The engine therefore needs six presets. Each preset is only a default bundle of switches per axis category, and an age-dependent preset switch covers the documented transitions.

| Preset | Trunk | Branch axes | Shoot end | Engine switches (defaults) | Species (provenance) |
|---|---|---|---|---|---|
| Rauh I | monopodial, rhythmic | orthotropic, repeat the trunk, clustered at shoot tops | lateral flowering, terminal bud continues | `trunkGrowth=monopodial`, `rhythm=flush`, `orientation[A2]=orthotropic`, `branchPosition=acrotonic`, `terminalFate=continue` | Scots pine, Norway maple (S, genus level, Pfisterer); birch, ash (s: Rauh by congener in Millet, and for ash at species level in Legner 2013; I rather than II is E); black alder (E) |
| Rauh II | monopodial, rhythmic | orthotropic, spiral along shoot | lateral; polyarchic with age | as Rauh I, plus `branchPosition=distributed` and `polyarchyOnset(stage)` | oak, rowan (S, genus level, Pfisterer); aspen (s: Rauh by congener in Millet; Pfisterer excludes it from Rauh I, so II is E); crack willow (E) |
| Troll | built from erected bases | all plagiotropic at first, straighten with vigour | tip abortion, one relay | `orientation[all]=plagiotropic`, `erection(t, vigour)`, `terminalFate=abort→1 relay`, `phyllotaxis=distichous` | beech, lime, hornbeam, elm (S, genus level, Pfisterer) |
| Massart | monopodial, rhythmic | plagiotropic tiers that never take over the leader | continue | `whorlInterval=1 GU/yr`, `orientation[A2]=plagiotropic`, `planarise[A2..]=high`, very high `apicalControl` | Norway spruce, silver fir, yew (S, genus level, Pfisterer; for spruce also a CIRAD page read as a snippet, s) |
| Scarrone | monopodial, rhythmic | orthotropic, sympodial through terminal flowering | flower → 2 relays (fork) | `terminalFate=flower→2 relays`, `pTerminalFlower(pa, stage)` | horse chestnut, adult (S, Pfisterer) |
| Champagnat-like | sympodial | arch over under own weight; next relay rises from the bend | relay from the bend | `orientation=mixed`, high sag, `relayFromBend=true` | elder, mock orange, spiraea (S, Pfisterer); goat willow and shrub willows (E) |

One conflict matters for spruce. Pfisterer (genus level) and a CIRAD page (snippet) assign Massart, but other authors list spruce under Rauh. The spruce's visible form (flattened, plagiotropic first-order branches that never contest the leader) fits Massart, so the engine should use Massart. Alder and the willows have no sourced model; they appear in the table as estimates. Wych elm is in the Troll row but has no species sheet yet. Juniper needs a seventh preset, from Pfisterer's Attims assignment for Cupressaceae: growth and branching are continuous or diffuse, not rhythmic, on orthotropic axes (assignment s, family level; the model definition is background, E).

### The architectural unit: K ≤ 6 categories ordered by physiological age

A species is described by its **architectural unit**: a small, finite set of axis categories, "generally small" and usually no more than five or six; *Cedrus atlantica* has five ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)). The categories do not have to match the topological branching order. *Acer* and *Platanus* are the examples given.

Each category has a **physiological age**, a scalar running from young (vigorous, trunk-like) to old (short, flower-bearing, short-lived shoots). It drifts along predictable gradients:

- the **base effect**: the first growth units of a new axis are short;
- **ontogenetic drift**: older trees make shorter, more reproductive shoots at the same position.

Gradients are smallest in a monocaulous plant (a single unbranched stem) and largest in a polycyclic, branched, reiterated, sympodial plant ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)).

The engine maps this to an integer category k ∈ {1..K} with a continuous effective physiological age:

pa_eff = k + δ_drift(A) + δ_base(j)

where k is the axis category (1 = trunk, K = twig or short shoot), A is the tree's age in years, δ_drift(A) ≥ 0 is the ontogenetic drift, and δ_base(j) adds a few tenths for the first j growth units of a new axis. Every per-shoot quantity is a monotone function of pa_eff:

- shoot length, internode length, branching probability, verticality and lifespan fall with pa_eff;
- flowering probability and the short-shoot fraction rise with it.

A child takes category min(k_parent + 1, K) by default. Reiteration resets it (next subsection). Topological depth can exceed K: old oak reaches perhaps 8–10 topological orders (E) without new categories. Deeper orders reuse the last category.

| Parameter (per category k) | Meaning | Typical range | Provenance |
|---|---|---|---|
| `K` | number of distinct axis categories | 3 (pine) – 5 (spruce, broadleaves); ≤ 6 | S (B&C bound), E per species |
| `guLength[k](pa, vigour)` | growth-unit length | trunk 0.3–1.0 m/yr young, 0.05–0.2 m/yr old; twigs 0.02–0.1 m | E (maple ≈ 1 m/yr in first 10 yr: S, [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)) |
| `driftRate` | added pa per decade of tree age | 0.05–0.3 | E |
| `baseEffect` | length factor for the first 1–3 GUs of a new axis | 0.3–0.7 | E |
| `pFlower[k](pa_eff)` | probability that a shoot ends in or bears flowers | 0 below maturity; rises after first flowering (free-standing birch about 10 yr, rowan about 15 yr, ash 20–30 yr, maple 25–30 yr, spruce 20–30 yr and up to 40 in dense stands, beech 40–50 yr with mast years every 5–8 yr) | S for onset ages (JRC chapters for birch, rowan and beech under the source keys; [JRC ash](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf), [JRC maple](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf), [JRC spruce](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)) |

### Reiteration builds the mature broadleaf crown

Reiteration is the duplication of the architectural unit inside one tree. It comes in several kinds ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)):

- **total** (the whole unit) or **partial** (part of it);
- **automatic** (part of normal development, as in *Fraxinus excelsior*) or **opportunistic** (adaptive after a gain in resources, traumatic after damage);
- **delayed** (proleptic, from dormant buds) or **immediate** (sylleptic, from a change in a growing apex).

Reiterated complexes reproduce the parent's gradients, so a mature ash or oak crown is a cluster of sub-crowns that each resemble a small tree. Impoverished complexes sit at the periphery. Dormant buds left along extending axes let veterans rebuild crown parts from low sprouts ([Campanella et al.](https://orbi.uliege.be/bitstream/2268/21981/1/Naissance%20et%20renaissance%20de%20v%c3%a9t%c3%a9rans.pdf)). Trunks of suppressed beech carry many epicormic shoots ([via Springer](https://link.springer.com/article/10.1007/s00468-024-02544-3)).

The engine keeps a **dormant bud bank** at every node position created during growth. This is the key data-structure decision: later sprouting happens at real node positions rather than at arbitrary bark points. It exposes `reiterate(node, kind)` with four triggers:

1. **Automatic**: a scaffold exceeds a size or vigour threshold `reitThreshold`. This turns an ash or oak dome into sub-crowns.
2. **Adaptive**: a node's light jumps after a neighbour or limb is removed.
3. **Traumatic**: a break or cut (pollard heads, coppice).
4. **Epicormic**: a low per-year probability `pEpicormic` that rises with suppression, life stage ≥ 9 and heavy pruning. In year 1 these sprouts are straight, vertical and unbranched.

A total reiteration sets pa = 1. A partial one sets pa ∈ [2, K−1].

### Life stages drive apical control, crown target and decline

Raimbault's stage scheme, as applied to veteran limes, defines **stage 8** as a crown at full development, renewing itself in equilibrium. **Stage 9** brings the first signs of degradation or a confirmed *descente de cime* ("crown descent": a new lower crown forms under the dying old one), with total reiterations inside the crown. Further veteran steps follow: scaffold limbs and trunk sectors degrade, cavities and rot form, and finally **cambial columns** (living strips linking roots to leaves) carry a "second life". Root death is usually the first, invisible step, and trees can skip or reorder steps ([Campanella et al.](https://orbi.uliege.be/bitstream/2268/21981/1/Naissance%20et%20renaissance%20de%20v%c3%a9t%c3%a9rans.pdf)).

The ARCHI method classifies crowns as healthy, stressed, resilient, *descente de cime*, irreversible decline or dead, and says a tree in *descente de cime* is viable ([INRAE ARCHI](https://in-sylva-france.hub.inrae.fr/media/files/flyer-archi)). Stag-headed oaks are the same retrenchment, which "can persist for many decades or centuries" ([Natural England](https://publications.naturalengland.org.uk/file/115008)). Only stages 8–9 were verified in a source; the rest of the outline in the table is background and therefore E.

| `lifeStage` | Crown target | Apical control | Engine effects |
|---|---|---|---|
| 1–3 (young) | cone | high | temporary lower branches shed; single leader |
| 4–5 | cone rising | high → medium | first permanent scaffolds set; crown base rises |
| 6–7 (adult) | ellipse → dome | medium → low (decurrent species) | leader dissolves into co-dominant reiterated limbs |
| 8 (mature) | full dome | low | peripheral renewal, twig dieback at the edge (S) |
| 9 (retrenchment) | dome with dead top | low | total reiterations inside the crown; secondary lower crown; stag-head fraction 0.1–0.5 (E) (S for the stage itself) |
| 10 (senescent) | low secondary crown | — | hollow trunk; optional cambial-column split trunk (S, Campanella) |

The engine exposes `lifeStage` both as an output of simulated age and as an override, so a designer can ask for "a stage-9 pasture oak" directly. The only ages per stage found are for lime: a lime at stage 8 was over 300 years old, and one planted about 1660 had reached the veteran step with trunk cavities and a shrinking girth; the veterans studied had girths of 6–7 m ([Campanella et al.](https://orbi.uliege.be/bitstream/2268/21981/1/Naissance%20et%20renaissance%20de%20v%c3%a9t%c3%a9rans.pdf)). No source gave ages per stage for oak or beech.

## Bud-fate rules turn the architecture into shoots

### Growth units, preformation and polycyclism

The unit of extension is the **growth unit (GU)**: the part of an axis made in one uninterrupted extension. Short internodes or scale-leaf scars often mark its limits. An annual shoot holds one GU (monocyclic) or several (polycyclic; for example lammas shoots). Organs are **preformed** in the winter bud or **neoformed** during extension, and preformation sets organ number in many trees ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)).

The engine grows shoots per GU:

n_nodes = n_pre(pa) + n_neo(v)

where n_pre is the preformed node count (falls with pa) and n_neo is the neoformed count. n_neo is zero for weak shoots and grows with vigour v, which is the resource the shoot receives in the allocation step below. `pPolycyclic(pa, v)` adds a second GU in the same season (vigorous young oak and pine leaders). GU limits get a cluster of 2–4 short internodes. This produces visible annual scar rings and bunched branches.

### Where laterals form: tony, syllepsis and short shoots

Laterals are placed by position along the parent GU:

- **acrotony**: mainly distal (*Abies*, most broadleaves);
- **mesotony**: mid-axis (*Cedrus*; *Alnus glutinosa* with a decreasing gradient);
- **basitony**: basal (shrubs).

On horizontal axes the matching terms are **epitony** (upper side), **amphitony** (flanks) and **hypotony** (lower side). Laterals either start at once (**sylleptic**, with a long bare first internode, as in walnut) or after rest (**proleptic**, with short basal internodes and scale scars, as in plane). **Short shoots** (cherry, larch, birch) have very short internodes and can revert to long shoots ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)).

Norway spruce crowns range from strongly hypotonic "comb" through "brush" to amphitonic "plate" types ([Geburek et al.](https://www.sciencedirect.com/science/article/abs/pii/S0367253007001302)). In the engine this is just the side-bias parameter applied to spruce's second-order axes.

The engine samples lateral fate per node:

P_branch(x, φ) = p0[k] · T(x) · S(φ) · (1 − D_apical)

where:

- x ∈ [0,1] is the relative position along the parent GU (0 = base);
- T(x) is the tony profile: acrotonic T = x^a with a ∈ [1,4], mesotonic a bump, basitonic (1−x)^a;
- φ is the bud's angle around a sloping parent, and S(φ) is the epi/amphi/hypotony side bias;
- p0[k] is the base bud-break fraction;
- D_apical is the apical-dominance suppression (next subsection).

The length of the resulting lateral follows the same profile. `syllepsis ∈ [0,1]` decides whether a lateral forms in the same year with a bare hypopodium (birch, alder, larch, vigorous ash) or next year with a scar cluster. `shortShootFraction(pa)` turns high-pa positions into spurs.

In birch, short shoots carry up to four leaves and contribute little to shape, while long shoots build the architecture ([Betula review](https://www.researchgate.net/publication/52001308_Betula_Pendula_Roth_B_Verrucosa_Ehrh_and_B_Pubescens_Ehrh)). One young birch counted ≈ 70 long shoots against ≈ 715 short shoots ([PMC4242242](https://pmc.ncbi.nlm.nih.gov/articles/PMC4242242/); the text extraction was garbled, so treat the counts with care). In the lower birch crown, local light decides short versus long shoots more than position does ([Ann. Bot. 91:559](https://academic.oup.com/aob/article/91/5/559/156894)). The engine should therefore make `shortShootFraction` a function of both pa and bud light.

No source gave bud-break or bud-abortion ratios for European species. Buds that do not break stay in the dormant bank.

### Apical dominance and apical control are two different knobs

The literature separates two mechanisms ([Wilson 2000 via record](https://katalog.lib.cas.cz/KNAV/EdsRecord/cmedm,10811784); [PMC1630731](https://pmc.ncbi.nlm.nih.gov/articles/PMC1630731)):

- **Apical dominance** is the tip's suppression of bud outgrowth on the current shoot. It decides whether laterals form at all.
- **Apical control** is the suppression of branches that have already grown out, by the shoots above them. It decides how long and how erect those branches become relative to the leader. Removing the distal shoots lets a branch grow larger and turn upward.

Hormones are involved, but nutrient availability, not auxin repression, was supported in poplar ([Cline et al. 2009](https://research.fs.usda.gov/treesearch/34490)). In fir, a gradual loss of apical dominance on the trunk makes the crown slightly less conical ([ARCHI fir sheet](https://www.parc-pyrenees-ariegeoises.fr/wp-content/uploads/2016/07/6_Diagnostic_deperissement_Sapin3.pdf)).

A background claim says excurrent conifers combine weak dominance with strong control, and decurrent broadleaves the reverse (Brown, McAlpine & Kormanik 1967). It was not verified, but it is the reason the engine must keep two parameters:

- `apicalDominance[k] ∈ [0,1]` sets D_apical in the bud-fate formula, as a function of distance below the active tip.
- `apicalControl λ(stage, k) ∈ [0,1]` enters resource allocation (Borchert–Honda, next section). The formula is very sensitive to λ, because the bias compounds at every fork along an axis: Palubicki's own examples run only from 0.46 to 0.54.

λ is the single most expressive species knob. Spruce and fir keep λ high into old age. Pine keeps it high when young and then drops it, which flattens the old crown (E). Oak, maple, lime and ash drop it between stages 5 and 7, so the dome forms. Losing the leader to a break, browsing or terminal flowering sets control to 0 locally, and the nearest laterals turn up to relay.

### Phyllotaxis and the shoot end make the twig pattern

Branches sit in leaf axils, so the leaf arrangement places laterals:

- spiral, about 137.5° (oak, birch, alder, aspen, willow, rowan);
- distichous, 180° (beech, lime, elm, hornbeam);
- opposite-decussate, pairs rotated 90° (maple, ash, horse chestnut).

Maple and ash are confirmed opposite ([JRC maple](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf), [JRC ash](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)). Beech is distichous and plagiotropic in low-vigour units according to [Nicolini 2000](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/69974025), read as an abstract (s). The others are background (E). Bilateral symmetry (distichous, flattened shoots) goes with plagiotropy, and radial symmetry with orthotropy ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)). The engine therefore applies `planarise[k]` to plagiotropic categories: buds are rotated into the shoot's horizontal plane whatever the base phyllotaxis.

The **shoot end** separates monopodial from sympodial growth. Castanea is the cited example of determinate growth by apical abscission ([Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)). The same mechanism is assumed (E) to make lime, elm, hornbeam, beech, birch and willow twigs zig-zag pseudo-monopodia. A terminal inflorescence followed by two opposite relays makes the V-crotch fork of maple and horse chestnut. Ash stems fork after frost, drought or browsing kills the terminal bud ([JRC ash](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)).

The engine's `terminalFate[k]` ∈ {continue, abort→1 relay, flower→1 relay, flower→2 relays, flower→n}. Its probability `pTerminalFlower(pa, stage)` goes with relay geometry:

- `relayAngle`: small for abortion (a zig-zag of 5–15°, E); 20–40° each side for a dichasium (E);
- `relayVigourRatio`: equal gives a true fork, unequal keeps one leader.

| Bud-fate parameter | Meaning | Typical range | Provenance |
|---|---|---|---|
| `phyllotaxis[k]` | spiral 137.5° / distichous 180° / decussate 180°+90° / whorl(n) | per species | S for maple and ash (opposite); s for beech; E otherwise |
| `whorlCount` (pine) | branches per annual whorl | 4–8 (E); 9.4 ± 1.3 (6.4–10.8) in 8-yr pine planted 1.5 × 0.75 m apart ([Kuuluvainen et al. 1988](https://silvafennica.fi/pdf/5347), S); means of 6.1–7.2 at breast height in 27–32-yr pine; evenly spaced round the stem, with the first branch 30° clockwise of last year's ([Mäkelä et al. 1997](https://silvafennica.fi/pdf/5632), a model's rule, S); stands of 22–76 yr had about two more branches per whorl than stands of 108–173 yr (s) | s ([Mäkinen thinning study](https://www.researchgate.net/publication/248427711_Evaluation_of_models_for_branch_characteristics_of_Scots_pine_in_Finland)) |
| `interwhorlCount` (spruce) | small laterals per annual shoot | 0–15 (the notes' two estimates are 0–10 and 5–15); count and length rise with parent shoot length | s ([agris](https://agris.fao.org/search/fr/records/6471e5372a40512c710e8376)), counts E |
| `tony[k]` | acro/meso/basitony exponent a | 1–4 | E |
| `sideBias[k]` | epi/amphi/hypotony weights | e.g. spruce comb hypotony 0.6 | E |
| `syllepsis[k]` | share of laterals formed the same year | 0 (oak) – 0.7 (birch, alder) | E |
| `apicalDominance[k]` | bud-outgrowth suppression near the tip | 0.2–0.9 | E |
| `apicalControl λ` | allocation bias to the main axis | 0.46 (trunkless bush) to 0.54 (tall single trunk) in Palubicki's figure. Starting points: conifers and young trees 0.52–0.56, adult decurrent broadleaves 0.46–0.50 | S for the 0.46–0.54 span; per-species values E. **[corrected]**: the first pass's 0.4–0.8 was far wider than the paper shows |
| `terminalFate[k]`, `pTerminalFlower` | monopodial / sympodial behaviour | per species | S for horse chestnut (Pfisterer's model) and for ash forking after damage (JRC); E elsewhere, including maple |
| `budBreakFraction[k]` | share of axillary buds that grow | 0.1–0.6 | E (no source found) |

## Light competition, not envelopes, should carve the crown

### The self-organising loop is the proven mechanism

The graphics literature and forest ecology agree on the cause of crown shape. Palubicki et al. state that "the form of a developing tree emerges from a self-organizing process dominated by the competition of buds and branches for light or space, and regulated by internal signaling mechanisms." Their model has two environment variants (space colonisation and shadow propagation) and two allocation variants (extended Borchert–Honda and a priority model) ([Palubicki et al. 2009](https://history.siggraph.org/learning/self-organizing-tree-models-for-image-synthesis-by-palubicki-horel-longay-runions-lane-et-al/)).

The formulas below were re-read in the paper in the second pass, in [the copy on the first author's faculty page](https://wp.faculty.wmi.amu.edu.pl/Self-organizing_tree_models_for_image_synthesis.pdf) **[verified]**. The first pass had them from memory. Two details were wrong and are **[corrected]**: the shadow sum starts at q = 0, and the paper prints no formula and no weights for the growth direction.

**Shadow propagation.** Space is voxelised, with a cell edge of about one internode. A bud in voxel (I, J, K), J being the vertical index, adds shadow to the voxels (I ± p, J − q, K ± p) of a pyramid below it, for q = 0, 1, …, q_max and p = 0, 1, …, q:

Δs = a · b^(−q)

The bud's own voxel gets a, the layer below it is 3 × 3 voxels, the next 5 × 5, and the shadow is the same across a layer. A bud's light is

Q = max(C − s + a, 0)

where a > 0 is the shadow strength, b > 1 is the decay base, s is the accumulated shadow in the bud's voxel, and C is full exposure. The term + a takes the bud's own shadow out again. q_max typically runs from 4 to 8 layers in a 200³ grid. The paper gives no numbers for a, b or C.

**Basipetal light sum.** Light is summed from tips to base and stored on the internodes: Q = Q_m + Q_l at every branching point.

**Acropetal vigour (extended Borchert–Honda).** The tree base receives v_base = α · Q_base. At every branching point, vigour v splits between the main axis m and the lateral l:

v_m = v · λQ_m / (λQ_m + (1−λ)Q_l)
v_l = v · (1−λ)Q_l / (λQ_m + (1−λ)Q_l)

where λ ∈ [0, 1] biases the split towards the main axis (λ > 0.5) or towards the lateral (λ < 0.5). A bud that receives v makes n = ⌊v⌋ metamers (internode + leaf + bud), each of length v/n, so a bud with v < 1 does not grow.

The paper's figure uses α = 2 and λ = 0.46, 0.48, 0.50, 0.52 and 0.54. It shows a trunkless bush at 0.46 and a tall single-trunked tree at 0.54. In this formula the useful range of λ is therefore **narrow, a few hundredths around 0.5**. The reading "λ > 0.5 excurrent, λ < 0.5 decurrent" comes from that figure; the paper says only that λ controls the decurrent versus excurrent habit.

**Priority model**, the paper's second allocation variant. The N branches and buds carried by an axis are sorted by their mean light per bud. Each gets v_i = v · Q_i·w_i / Σ_j Q_j·w_j, where Q_i is the branch's total light. The weight w falls linearly along the sorted list from w_max to w_min at position κN and stays at w_min after it. The paper defines w only by a graph; its figure uses w_max = 1, w_min = 0.006 and κ = 0.5 or 0.35. Putting the terminal bud first in the list, whatever its light, is how this variant models apical control.

**Growth direction.** The paper gives this in words: the shoot's direction is a weighted sum of the bud's own direction, the optimal growth direction (weight ξ) and a tropism vector (weight η). Under shadow propagation the optimal direction is the negative gradient of the shadow, or the least-shaded voxel within the bud's perception volume. No values of ξ and η are printed. The engine writes it as

d_new = normalise(d_bud + ξ·d_opt + η·g)

where the normalisation is the engine's choice. TreeSketch states the same blend as H′ = αH + βT + γE with α + β + γ = 1 ([Longay et al. 2012](https://algorithmicbotany.org/papers/TreeSketch.SBM2012.pdf)).

**Shedding.** The total light a branch gathers is divided by its size in internodes. Below a threshold the branch is shed. The paper names no symbol and no value for the threshold, and says the rule suits shadow propagation only. TreeSketch sheds on vigour per internode instead, with a user threshold.

**Space-colonisation variant.** Each bud has a spherical occupancy zone of radius ρ and a conical perception volume of angle θ and reach r. Typical values are θ ≈ 90°, ρ = 2 internode lengths and r = 4–6 internode lengths. Markers inside any occupancy zone are deleted. Each remaining marker belongs to the closest bud that perceives it. A bud with at least one marker has Q = 1, otherwise Q = 0.

**Two TreeSketch changes worth copying** (same source, read in the second pass):

- Bud light enters the allocation as Q = b · L^κ. κ > 0 sets how sensitive buds are to light, and b is a gravimorphism factor, b = cos²τ + d·sin²τ. τ is the angle between the parent axis and the vertical. d is read from a control ellipse around the axis in the direction of the bud, so it favours buds on the upper side, the flanks or the lower side. This is a published form for the side bias S(φ) of the bud-fate formula above: it is strongest on horizontal axes and vanishes on vertical ones.
- The metamer count is n = ⌊(v / v_max) · n_max⌋, which bounds shoot length.

**What the papers do not contain.** There are no values for a, b, C, ξ, η or the shedding threshold, and no species-named parameter set. TreeSketch points to a supplementary table of ranges and defaults that could not be found. These engine defaults stay E and come from calibration. The symbols also differ between the two papers: Palubicki's κ is the knee of the priority weights, and TreeSketch's κ is the light exponent.

**Stava et al. 2014 [verified].** Stava et al. inverted a developmental model of this family so that it reproduced input trees, including LiDAR scans ([Stava et al. 2014](https://kops.uni-konstanz.de/bitstreams/5e2b6f1b-96d1-4827-b190-b705a4fbf91e/download), open copy of CGF 33(6), read in full in the second pass). It shows that one compact biological parameter set covers many species:

- The model has exactly **24 parameters** in three groups (geometric, environmental, bud fate), plus the growth time t.
- The paper prints **no ranges and no defaults**. Its only numbers are the hand-set values for six example trees (its Table 2, copied into `verification.md`). Default ranges for the engine therefore stay E.
- The optimiser is **simulated annealing with Metropolis–Hastings sampling** (the abstract says MCMC). The temperature falls linearly from 4 to 0 over 7500 iterations, every evaluation grows eight sample trees, and a fit took 12–270 minutes. The environmental parameters were not optimised.
- The distance between two trees is a weighted sum of three terms: **shape** (tree height, and three horizontal crown slabs with their height, two radii and leaf-branch density), **geometry** (weighted means and variances of branch length, thickness, deflection, straightness, slope, sibling angle and parent angle) and **structure** (a tree edit distance with split and merge operators).
- Bud light comes from Pirk et al. 2012 and tropisms from Palubicki et al.; the paper has no light formula of its own.

| Stava parameter | Meaning | Engine field |
|---|---|---|
| Apical angle variance | spread of the shoot direction around the apical bud direction | direction noise per category |
| Number of lateral buds | lateral buds per node | `phyllotaxis[k]` (1 spiral or distichous, 2 opposite, n whorl) |
| Branching angle mean, variance | angle between lateral bud and parent shoot | `insertionAngle` |
| Roll angle mean, variance | turn of the lateral bud between two internodes | `phyllotaxis[k]` divergence angle |
| Apical, lateral bud extinction rate | chance per growth cycle that a bud dies | bud death in `budFate` |
| Apical, lateral light factor | exponent on bud light in the flush probability | light term in `budFate` |
| Apical dominance base, distance, age factor | suppression of lateral buds by flushed buds above | `apicalDominance[k]` (D_apical) |
| Growth rate | internodes per shoot per cycle | `guLength` (metamer count) |
| Internode base length, age factor | internode length and its change with tree age | `guLength`, `physAge.driftRate` |
| Apical control level, age factor | growth-rate loss per branch level, changing with age | `apicalControl` |
| Phototropism, gravitropism | pull towards mean light direction and along gravity | `wPhoto` (Palubicki's ξ), the tropism weight η, `GSA` |
| Pruning factor | effect of incoming light on branch shedding | `Lmin`, `Vmin` |
| Low branch pruning factor | height below which all laterals are removed | crown-base clearance |
| Gravity-bending strength, angle factor | sag under weight and its dependence on thickness | `kSag` |

Four of its rules can be used as written (t is the tree age in growth cycles):

- Lateral bud flush: P = I^(light factor) · exp(−Σ_j δ_j · AD_base · AD_age^t · AD_dist^d(i,j)). The sum runs over the buds above bud i on the tree; δ_j is 1 if bud j flushed; d is the distance between the two buds along the branches. This is a sourced form for D_apical in the bud-fate formula above: 1 − D_apical = exp(−Σ …).
- Apical bud flush: P = I^(apical light factor).
- Apical control: growthRate′ = growthRate / AC^level when AC > 1, with AC′ = AC · AC_age^t. For AC ≤ 1 the paper divides by AC^(level − level_max), which favours high branch orders.
- Ageing of internodes: length′ = length · IL_age^t.

Stava's apical control is a per-level divisor on shoot length. Palubicki's λ is a split of vigour at each fork. They are two ways to model the same effect; the engine uses λ and does not need both.

Makowski et al. grew ecosystems of up to 90,000 individually modelled plants, using shared modules and self-similarity rather than billboards ([Makowski et al. 2019](https://research.google/pubs/synthetic-silviculture-multi-scale-modeling-of-plant-ecosystems/)). That is the precedent for growing a forest edge or a tree group in one shared light grid.

### Branch autonomy gives the hollow interior and crown depth for free

Sprugel's branch autonomy holds that a branch grows from its own carbon and dies when its balance turns negative ([Sprugel, Hinckley & Schaap 1991](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsjsr,edsjsr.2097264/Holdings)). He later showed this is "not an absolute rule": a branch's position relative to better-lit branches of the same tree also decides its fate ([Sprugel 2002](https://typeset.io/pdf/when-branch-autonomy-fails-milton-s-law-of-resource-2pnpihjss5.pdf)). In shading experiments, a branch's fate "depended more on shading-induced asymmetric competition among branches than on the shading itself" ([Springer](https://link.springer.com/doi/10.1007/s004420000547)). Trees with well-lit tops sometimes prune lower branches at a *higher* light level than trees that are shaded all over ([Kothari et al. 2025](https://shankothari.github.io/Documents/KotharietalFunctEcol2025.pdf)). Shade-tolerant species have lower leaf light compensation points and lower dark respiration ([PMC5777592](https://pmc.ncbi.nlm.nih.gov/articles/PMC5777592)).

The engine rule follows directly. Each year, compute a relative vigour

V_i = Q_i^κ / mean_top(Q^κ)

where Q_i is shoot i's light, mean_top is the mean over the best-lit 10% of shoots on the same tree, and κ ≈ 1–2 (E; it plays the part of TreeSketch's light exponent). Kill a shoot when Q_i < `L_min(species)` or V_i < `V_min` for `n_suppressed` consecutive years.

**Shade-tolerance scores.** Niinemets & Valladares score each species from 0 (no tolerance) to 5 (maximal) ([appendix A](https://esapubs.org/archive/mono/M076/020/appendix-A.htm); S, read in the second pass). The class limits in this table are the engine's own (E):

| Class | Species and shade score |
|---|---|
| tolerant, ≥ 3.9 | silver fir 4.60, beech 4.56, Norway spruce 4.45, yew 4.43, Norway maple 4.20, small-leaved lime 4.18, hornbeam 3.97 |
| intermediate, 2.4–3.8 | sycamore 3.73, wych elm 3.53, horse chestnut 3.43, rowan 2.73, sessile oak 2.73, black alder 2.71, ash 2.66, pedunculate oak 2.45 |
| intolerant, < 2.4 | aspen 2.22, goat willow 2.16, silver birch 2.03, downy birch 1.85, juniper 1.71, Scots pine 1.67, European larch 1.46, crack willow 1.42 |

**Measured light minima.** The darkest places where mature trees still keep shade leaves, as a fraction of open-sky light:

| Species | Darkest shade leaves | Source |
|---|---|---|
| Silver birch | 0.21 | [Hagemeier & Leuschner 2019](https://www.mdpi.com/1999-4907/10/10/925), closed stands, overcast sky; medians of 120–150 readings per species (S, read in the PDF text) |
| Sessile oak | 0.063 | same |
| Small-leaved lime | 0.030 | same |
| Hornbeam | 0.025 | same |
| Beech | 0.008 | same |
| Ash | about 0.05; almost no shade leaves below 0.10 | [Legner et al. 2014](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/legner_2014_within-canopy_variation.pdf), hemispherical photos |
| Sycamore | about 0.03 | same |
| Beech, lime, hornbeam | 0.01–0.02 | same |

Saplings 50–90 cm tall in the same stands needed 21% of open light for birch, 11% for sessile oak, 3.3% for hornbeam, 3.6% for lime and 3.4% for beech (Hagemeier & Leuschner). In a Polish common-garden study the lowest living branch sat below 10% of ambient light in every species, and at 1.5–3% in the most tolerant ones ([Wyka et al. 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3422461/); North American and exotic species, none of the Nordic list). Whole saplings need more light as they grow: Scots pine undergrowth survives at 6% of open light when under 10 cm tall but needs 34% at about 6 m, while Norway spruce stays at 1.0–1.3% ([Evstigneev 2018](http://rjee.ru/wp-content/uploads/2018/09/rjee_3_3_2018_3_evstigneev.pdf)).

Suggested `L_min`, as a fraction of open-sky light:

- beech 0.01; lime and hornbeam 0.02–0.03; sycamore 0.03; sessile oak 0.06; ash 0.05–0.10; silver birch 0.2 (S, the measured minima above);
- other tolerant species (spruce, fir, yew, Norway maple): 0.02–0.04 (E, by score);
- other intermediate species (elm, horse chestnut, rowan, alder, pedunculate oak): 0.04–0.08 (E, by score);
- other intolerant species (pine, larch, aspen, willows, juniper, downy birch): 0.10–0.20 (E, by score).

These are light fractions at the leaf. The engine's Q is a shadow-grid value in other units, so calibrate the mapping: grow a closed stand and tune a, b and `L_min` until the darkest foliated shoots sit at the measured fraction. No measurement was found for the crown base of mature pine, spruce or birch.

Leaves are placed only on surviving shoots. The bare crown interior, the deep crowns of beech and spruce and the thin outer shell of pine and birch then come out of the simulation with no special "hollow" code.

The ranking itself is better supported than the thresholds. Beech is "the most shade-tolerant broadleaved tree in its range" ([JRC beech](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf)). Space demand runs birch > Scots pine > Norway spruce ([Luke](https://jukuri.luke.fi/bitstreams/7e335c4e-f336-4dbb-b97c-d0fb9a274c8c/download)). Beech is about 60% more efficient than spruce at occupying space but about 70% less efficient at exploiting it ([TUM 585](https://www.waldwachstum.wzw.tum.de/fileadmin/publications/585.pdf)).

### Dead branches follow a timed life cycle

In Scots pine a branch dies about **7 years after it stops growing**, regardless of tree or stand, and occluding the dead stub takes **more than 40 years** ([Mäkinen 1999](https://jukuri.luke.fi/items/9a747e86-bcff-43a0-b388-a0bf8a327b39/full); read as an abstract summary, so s). Self-pruning is faster on large trees with long crowns, and branch survival depends on branch age, tree age, h/DBH (height over breast-height diameter) and relative branch diameter in the whorl ([Mäkinen & Colin 1999](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)). A process model fits whorl branch mortality as

N_i = N0(Δh) · e^(−k·i), with k = 0.015 per year

where i is whorl age, Δh is the leader length in the year the whorl formed, and N0 is linear in Δh. Young pines shed dead branches after about 8 years, and older trees keep them longer ([Mäkelä, Vanninen & Ikonen 1997](https://silvafennica.fi/pdf/5632)).

**Cladoptosis**, the programmed shedding of twigs through an abscission layer, leaves clean round scars. It is normal in larch, pine, poplar, willow, maple, ash and oak ([Wikipedia: Cladoptosis](https://en.wikipedia.org/wiki/Cladoptosis)).

The engine gives every branch a state machine: `alive → suppressed(years) → dead_attached(years) → stub → occluded`.

| Parameter | Sourced value | Estimate for other species |
|---|---|---|
| `suppressedToDeath` | pine ≈ 7 yr (s) | 5–10 yr (E) |
| `deadPersistence` | pine young ≈ 8 yr, rising with age (S) | birch/aspen 2–5, pine 5–15, spruce 20–50+ yr (E) |
| `stubLength` | — | 0.02–0.15 m (E) |
| `occlusionYears` | pine > 40 yr (s) | — |
| `cladoptosisRate` | species list (S) | 5–15% of weakest inner twigs per year for oak, poplar, willow, ash, larch (E) |

Dead attached branches render leafless with a grey bark variant. Spruce's dead lower whorls form the grey "dead skirt" under the live crown of a stand tree.

### Competition history, not a scalar, sets crown base and width

Stand density sets crown depth, and the effect does not reverse. In Finnish Scots pine, heavier thinning gave larger live crown ratios and crowns, but later thinnings, even intensive ones, "do not offer recovery from reduced live-crown ratio" ([Saarinen et al. 2022](https://www.frontiersin.org/articles/10.3389/fpls.2022.817792/full)). Open-grown trees mark the upper limit of crown size at a given diameter ([Pretzsch et al. 2015](https://academic.sun.ac.za/forestry/people/Bdt/2015%20Pretzsch%20et%20al%20Urban%20tree%20crowns%20UFUG%2014%283%29466-479.pdf); **[verified]**, and the paper's own fits of that limit are in the species sheets).

This matters wherever open ground was cut out of forest. A tree that grew in a stand and was then released keeps its high crown base and clean bole. It only adds epicormic or reiterated shoots low down.

The engine takes `competitionHistory`, a sequence of (age, competition ∈ [0,1]) pairs. It does not take a single number. Competition enters the simulation as virtual neighbour occluders: a ring of shadow-casting cylinders, or a prefilled shadow grid, whose density scales with competition. Crown base and crown radius then emerge from the pruning rule. Calibration targets check the result (species sheets below).

Two presets cover most trees on open ground (E):

- **Parkland or solitary**: competition 0–0.2 for the whole life. The crown reaches down to 1–3 m above ground, where mowing and browsing stop it, and its radius sits at the open-grown limit. Measured open-grown crown ratios are 0.91–0.94 for spruce and 0.86 for pine (S, sheet B).
- **Released stand tree**: competition 0.7–1.0 until the stand around it was cleared, then 0–0.3. The high crown base stays.

### Plasticity, phototropism and shyness bend the crown toward open space

Crowns shift and stretch away from neighbours, and that plasticity makes the spacing of crowns more regular than the spacing of stems ([Eur. J. For. Res. 2013](https://link.springer.com/article/10.1007/s10342-013-0699-9)). Beech is the extreme case, with "outstanding" space-filling plasticity ([Eur. J. For. Res. 2011](https://link.springer.com/doi/10.1007/s10342-011-0552-y)). In mixtures, beech forms flatter branch angles and spruce longer branches ([Pretzsch review](https://link.springer.com/article/10.1186/s40663-021-00306-y)).

Crown shyness (channel-like gaps between neighbouring crowns) has two supported mechanisms:

- abrasion: in black mangrove, gap width correlated with the distance between neighbours ([Putz et al. 1984](https://repository.si.edu/bitstream/handle/10088/17792/serc_Putz_etal_1984_AmMidlNat_112_24_28.pdf));
- light sensing: tips stop growing near neighbouring foliage, without abrasion ([Wikipedia: Crown shyness](https://en.wikipedia.org/wiki/Crown_shyness)).

Engine parameters (all magnitudes E; the ordering by species is S):

- `plasticity ∈ [0,1]`: beech ≈ 0.9, oak and birch 0.6–0.7, pine ≈ 0.4, spruce ≈ 0.2.
- `w_photo`: weight of the light direction d_opt in the growth-direction blend (Palubicki's ξ), scaled by plasticity.
- Stem lean: lean_deg = plasticity · A_light · lean_max, where A_light ∈ [0,1] is the azimuthal asymmetry of sky openness and lean_max ≈ 5–15°. The lean builds up along the growth history, so the stem curves rather than tilts.
- `shynessGap`: pine, birch and larch 0.3–1.5 m; beech and spruce 0–0.3 m. Implemented by removing attraction or free-space cells within the gap of a neighbour's occupied voxels.
- A check metric: crown_displacement / crown_radius ∈ [0, 0.5].

### Wind, snow and damage add the site's signature

**Wind.** Flexing by wind makes stems shorter, thicker and stiffer, and the effect grows with the wind dose ([Telewski 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4406077); [Frontiers 2020](https://www.frontiersin.org/journals/forests-and-global-change/articles/10.3389/ffgc.2020.574096/full)). At timberline, winter wind and ice abrasion kill windward needles, which makes flag trees. Sheltering raised needle survival from near zero to at least 50% ([AGRIS](https://agris.fao.org/search/en/records/65df0e1d0f3e94b9e5d47e67)).

With wind exposure E ∈ [0,1] and prevailing direction θ_w, the engine applies:

- height scale 1 − a·E and diameter scale 1 + b·E, with a ≈ b ≈ 0.3. The direction of the effect is S; the magnitudes are E.
- bud survival × (1 − E · max(0, cos∠(d_shoot, −θ_w))^p): windward buds die and leeward growth is favoured.
- above E ≈ 0.8, a height cap and lateral spread (krummholz).

**Snow.** Boreal and montane Norway spruce has a narrow crown that tapers fast, with dense, short, horizontal branches that shed snow. Northern stands are less susceptible to snow damage than southern ones ([PMC8321231](https://pmc.ncbi.nlm.nih.gov/articles/PMC8321231)). The higher the altitude, the stronger the tapering ([Mikola 1938](https://www.silvafennica.fi/article/4546)). The trait is genetic, the mountain narrow-crowned morphotype ([Tree Genet. Genomes](https://link.springer.com/content/pdf/10.1007/s11295-019-1394-x.pdf)).

`crownForm ∈ [0 = lowland broad, 1 = boreal narrow]` scales branch length (1 → 0.5), droop and crown width/height ratio (0.4 → 0.15) (E). The site preset (latitude and altitude) chooses it. Sites in southern Sweden get the broad comb type.

**Damage.** `damageEvents` is a list of {age, type ∈ top_break, limb_break, storm, browse, pollard_cut}:

- `top_break` promotes 1–3 laterals of the top whorl with a bend-up curve. Pine often keeps two or three tops; spruce usually restores one leader (E).
- `pollard` makes a swollen head carrying N same-aged rods.
- `browseLine` strips foliage below 1.5–2 m (E).

Weak apical control at treeline relates to multi-top forms in *Pinus cembra* ([ProQuest](https://www.proquest.com/scholarly-journals/weak-apical-control-swiss-stone-pine-pinus-cembra/docview/2548503799/se-2)).

## Allometry fixes the wood: Δ ≈ 2 at forks, sag against a set-point angle

### Radii come from a tip-to-base pipe pass with a Leonardo exponent

Leonardo's rule says d_p^Δ = Σ d_i^Δ, where d_p is the parent diameter, d_i are the daughter diameters, and Δ is the exponent. Data from "a large number of species" give **1.8 < Δ < 2.3**. Eloy derives the rule from wind loading: if every branch has the same probability of breaking, Δ comes out between 1.93 and 2.21. That range holds for a skeleton fractal dimension D between 2 and 3 and a Weibull modulus m = 10 (wood is typically 5–20). For many branching ranks his beam model gives Δ = (3m − 2)·D / ((m − 1)·D + 1 + m), and the number of daughters per fork does not change it. The constant-stress limit m → ∞ is Δ = 3D/(D + 1), which is 2.0–2.25 ([Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591); **[verified]** in the second pass, where the two closed forms were worked out from his equation 8a).

A survey of about 7,100 nodes on nine trees of five species confirmed area-preserving, statistically self-similar branching. Length scaling deviated from metabolic-scaling predictions, and the authors recommend modelling asymmetric branching ([Bentley et al. 2013](https://pubmed.ncbi.nlm.nih.gov/23800188/)).

Field forks are usually "over-areaed". On *Fagus crenata* the **uniform-stress** form

d_p³ = Σ d_i³ cos θ_i

fits best: the index Σ(d_i³ cos θ_i)/d_p³ = 0.97 ± 0.02 (SE) for beech against 0.88 ± 0.02 for *Abies homolepis*, where θ_i is the angle by which daughter i turns away from the parent branch's axis (0 for the daughter that continues it). The fir does not follow the uniform-stress rule well; its two-daughter forks follow plain Leonardo closely. Measured daughter/parent area ratios were about 1.18 for the beech and 1.11–1.14 for the fir (read from the paper's bias table). The area ratio rises with branching angle and with three or more daughters ([Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699); **[verified]** in the second pass). The sample is small and special: 13 low, near-horizontal branches per species on trees about 14 m tall.

The **pipe model** ties this to foliage: a unit amount of leaves is served by a pipe of constant cross-section running down the stem. In its usual reading, the conducting sapwood area at a height is proportional to the foliage above it ([Lehnebach et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5906905/); **[verified]**, and the link is corrected, because the first pass pointed at the erratum). The same review warns that most of the model's properties do not hold as general rules. The ratio is not constant across age, site and season, sapwood area grows from the crown base down to breast height, and Leonardo's rule fails in general conditions. Use the pipe model as a framework, and compare ratios at the crown base. A Finnish transport model uses leaf-to-sapwood area ratios of **3400 m²/m² for Scots pine** (≈ 0.34 m² leaf per cm² sapwood) and **2700 m²/m² for European aspen**. They are literature inputs, not that study's measurements ([Hölttä et al. 2013, table 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC3851740/table/T3)); a 14-study average it cites is also about 2700. The ratio falls as trees grow taller ([McDowell et al.](https://www.fsl.orst.edu/rna/Documents/publications/The%20relationship%20between%20tree%20height%20and%20leaf%20area%20sapwood%20area%20ratio%20pub3571.pdf)). If each terminal tip carries one unit pipe, the pipe model and Leonardo's rule are the same algorithm.

**Engine radius pass**, run after growth from the tips down:

r_tip = r_min
r_node = (Σ_children r_c^Δ + r_scar^Δ)^(1/Δ)

where r_min ≈ 2–5 mm for one-year shoots (E). r_scar accumulates the pipes of shed branches, so the lower trunk keeps its girth after the lower crown has died. `Δ[species] ∈ [1.8, 2.3]`, default 2.0, with ±10% lognormal noise per fork. The option `uniformStress=true` solves the cubic-cosine rule for laterals instead (beech-like). Mature sapwood can be as low as 5% of the cross-section (Eloy's own remark, without a citation; [Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)), so r_scar is not a cosmetic detail.

Do not use Murray's law (Δ = 3) for woody radii. It describes conduits, not branches ([arXiv 1608.06598](https://arxiv.org/pdf/1608.06598)).

**Lengths.** Self-similar ratios between orders k and k+1 are

l_k/l_{k+1} = N^(1/D) and d_k/d_{k+1} = N^(1/Δ)

where N is the number of daughters and D is the skeleton's fractal dimension. Eloy's example trees are numerical illustrations, not fits to measured trees **[corrected]**. Every fork has two daughters. The stochastic tree gives them mean length ratios of 0.75 and 0.85, with SD 0.1 on the ratios and SD 10° on the angles; the deterministic tree uses 0.75 for both. Their skeleton dimensions are D = 2.85 and 2.41, from D = −ln 2 / ln r, where r is the mean ratio times the branching probability. D has never been measured directly on real trees; 2 < D < 3 is an assumption, supported by foliage dimensions of 2.2–2.8 ([Eloy 2011](https://ar5iv.labs.arxiv.org/html/1105.2591)). Theory gives L ∝ d^α with α = 2/3 for elastic similarity, 1/2 for uniform stress and 1 for geometric similarity ([Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)).

In a growth simulation lengths emerge, so these ratios serve as **validation targets**. A rule-based fallback mode uses them directly: L_child = λ_L · L_parent with λ_L ∈ [0.7, 0.85] (E; the span of Eloy's illustrations).

### Trunk taper and flare

Kozak's variable-exponent taper predicts diameter from DBH (D, cm) and total height H (m) through relative height Z = h/H and an inflection point p. His 1988 model, as he restates it himself, is

d = a0 · D^a1 · a2^D · X^(b1·Z² + b2·ln(Z + 0.001) + b3·√Z + b4·e^Z + b5·D/H), with X = (1 − √Z)/(1 − √p)

where d is the inside-bark diameter at height h ([Kozak 2004](https://pubs.cif-ifc.org/doi/pdf/10.5558/tfc80507-4), "Model 88"; **[verified]** there, because the 1988 paper is paywalled). X is 1 at Z = p, so a0 · D^a1 · a2^D is the diameter at the inflection point.

Kozak gives p as 0.1–0.3 depending on species, and a later review puts it at typically 20–25% of total height. The first pass's "default 0.2" is the default of an R package ([biometrics::kozak.fx](https://rdrr.io/cran/biometrics/man/kozak.fx.html)), not Kozak's **[corrected]**; Alberta and Manitoba use 0.225. No Kozak coefficients for Nordic species were found. Laasasenaho's 1982 study has taper curves for Finnish pine, spruce and birch, but their coefficients were not found in a readable source. Its volume function was ([La82](https://rdrr.io/github/Silviculturalist/forester/src/R/Laasasenaho_1982_tree_volume_2_Finland.R)). Kozak's later Model 02 uses cube roots in X and p = 1.3/H, which puts the inflection point at breast height. A three-parameter version exists ([Lejeune et al. 2009](https://link.springer.com/article/10.1007/s10342-009-0300-8)).

The engine uses a reduced form for the stem below the crown base, or below the first major fork in decurrent species:

d(Z) = a0 · DBH · X^(b(Z))

where b(Z) is a designer curve and a0 makes d(Z_bh) = DBH. An exponent of 1 over the whole stem gives a form factor of 0.30 (volume over basal area at breast height times height). Laasasenaho's volume function gives 0.43 to 0.55 for pines of 8 to 28 m. The simulator uses 0.42 at the ground, 0.41 at p = 0.225 and 1 at the tip (E, `packages/trees/simulator/stem.ts`). Over that height range its volume differs from the volume function by 1.9 % (root mean square), at most 4.3 %. This reduced form is the engine's own (E). It keeps Kozak's X but not his fitted exponent. The taper profile is blended with the pipe pass over about 1 m so no radius step shows. Conifers keep the taper into the crown, because the monopodial stem continues.

Weber & Penn's flare term is a cheap alternative:

flare(Z) = Flare · (100^y − 1)/100 + 1, with y = max(0, 1 − 8Z)

so the flare acts only on the lowest eighth of the trunk and scales the radius from about 1 + Flare at the ground to 1. Their trunk lobes are lobe(Z) = 1 + LobeDepth · sin(Lobes · ψ), where ψ is the angle around the stem; the two factors multiply ([Weber & Penn 1995](https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf), section 4.4; **[verified]** against the PDF in the second pass, which added the clamp on y).

**Root flare.** Spruce on wet sites shows r = 0.60 between stem diameter and root-plate width ([Štofko 2010](https://www.agriculturejournals.cz/artkey/jfs-201008-0003_relationships-between-the-parameters-of-aboveground-parts-and-the-parameters-of-root-plates-in-norway-spruce-wi.php)). Half of the Scots pines in mixed boreal stands had a taproot, while spruce thickens its proximal laterals ([Kalliokoski et al.](https://www.researchgate.net/publication/255583113_Coarse_Root_Architecture_of_Three_Boreal_Tree_Species_Growing_in_Mixed_Stands)). Below h_flare the engine adds radial lobes:

r(ψ, h) = r_taper(h) · (1 + A(h) · Σ_j bump(ψ − ψ_j))

where A rises from 0 at h_flare to 0.3–0.8 at the ground and ψ_j are the jittered lobe angles. Each lobe continues as a surface root over 1–3 × DBH. Estimates (E):

| Species | Flare lobes | h_flare |
|---|---|---|
| Spruce | 5–9 | 0.5–1.0 × DBH |
| Beech | 5–8 | 0.5–1.0 × DBH |
| Oak | 5–8 | — |
| Pine | 4–7 | 0.3–0.5 × DBH |
| Birch | 4–6 | 0.3–0.5 × DBH |

### Set-point angles plus sag make the droop-then-upturn branch

Each organ grows at a **gravitropic set-point angle (GSA)**, a developmentally controlled angle to gravity ([Digby & Firn 1995](https://bibbase.org/network/publication/digby-firn-thegravitropicsetpointanglegsatheidentificationofanimportantdevelopmentallycontrolledvariablegoverningplantarchitecture-1995)). Leaders are near vertical. Laterals hold non-vertical GSAs through an auxin-controlled anti-gravitropic offset ([Roychoudhry & Kepinski 2015](https://eprints.whiterose.ac.uk/85922/1/Roychoudhry%20and%20Kepinski%202015%20COPB.pdf)).

Branches hold posture under growing load in two ways: reaction wood and eccentric radial growth. In wild cherry the two were about equally effective; in pine eccentric growth was less effective ([van Rooij et al. 2023](https://peercommunityjournal.org/articles/10.24072/pcjournal.308/)).

Measured angles:

- Lateral twigs on low, near-horizontal branches leave the branch axis at 50–80° in *Abies homolepis* and at 10–50° in *Fagus crenata*. These are twig-to-branch angles, not branch-to-trunk angles **[corrected]**. The same branches sloped 14.7 ± 7.8° at their base in the fir and 30.5 ± 15.0° in the beech, whose slope flattens towards the tip ([Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)).
- Scots pine branches start at **45° + N(0, 5°)** and widen with whorl age i as 45° + 90° · (i − 1) / (30 + i − 1) ([Mäkelä et al. 1997](https://silvafennica.fi/pdf/5632)). That is a model's assumption: 66° at 10 years and 89° at 30.
- Measured on one-year branches of 4–12-year-old Scots pines, longer shoots leave the stem steeper: angle = 74.4° − 1.00° per cm of shoot, for shoots of about 16 to 38 cm (n = 136, R² 0.30) ([Duursma 1998](https://edepot.wur.nl/180457), S). At the mean shoot this is 47°.
- In the same trees the first side shoot was 0.635 ± 0.100 of the leader's shoot of that year, whatever the site, the growth rate and the tree's age (398 shoots, 38 trees, S).
- In 8-year-old Scots pines the branches of the five topmost whorls stood at 57, 74, 90, 94 and 82° from straight up ([Kuuluvainen et al. 1988](https://silvafennica.fi/pdf/5347), table 4, S). Their compass bearings were uniform.
- Young Norway spruce: 40–70°, depending on order and position ([BioResources 2019](https://bioresources.cnr.ncsu.edu/resources/crown-architecture-and-structural-development-of-young-norway-spruce-trees-picea-abies-karst-a-basis-for-more-realistic-growth-modelling/)).

The physics of a uniform cantilever gives the tip deflection

δ = q·L⁴ / (8·E·I), with I = π r⁴/4 and q = ρ g π r²

where L is length, E is Young's modulus, ρ is green density and g is gravity. Hence δ/L ∝ ρ g L³ / (E r²). With L ∝ r^(2/3), δ/L is constant (McMahon's argument). Longer, thinner branches sag progressively more. Clear-wood stiffness runs about 8–15 GPa (spruce 7.9–11, beech 11.9, birch 11–15, pine 8.5–13.7 GPa; [Engineering Toolbox](https://engineeringtoolbox.com/amp/timber-mechanical-properties-d_1789.html), a secondary source). Green wood is lower; use E_green ≈ 6–10 GPa and ρ_green ≈ 800–1000 kg/m³ (E).

**Engine bending pass**, yearly or once after growth. For each segment s, from tips to base:

1. M_s = Σ (subtree wood + leaf weight) × lever arm.
2. Δθ_sag = k_sag · M_s · ℓ_s / (E · π r_s⁴/4)
3. θ_s ← θ_s + Δθ_sag − k_grav · (θ_s − GSA[k]) · f_young(s)

ℓ_s is the segment length. f_young limits the reaction-wood correction to the outer 1–3 years, because old wood is stiff and frozen. The result is the spruce, lime, beech and larch limb that droops at its base and turns up at its tip, with no weeping-specific rule.

Cross-sections become elliptic with aspect 1 + k_ov · sin(inclination), k_ov ≈ 0.1–0.4 (E), long axis vertical. Reaction wood adds the extra growth: on the lower side in conifers (compression wood) and on the upper side in broadleaves (tension wood). The pith therefore sits off-centre on the opposite side: above centre in conifers, below centre in broadleaves (E; it only shows on cut or broken ends).

| Mechanics parameter | Typical range | Provenance |
|---|---|---|
| `insertionAngle[k]` mean ± sd | first-order branches: pine 45 ± 5° at birth, steeper the longer the shoot (74.4° − 1.00° per cm, Du98), young spruce 40–70°; twigs off a branch: beech-like 10–50°, fir-like 50–80° (low branches only) | S for these four; other species E |
| `GSA[k]` from vertical | leader 0°; oak/beech order 1: 30–60°; pine 50–70°; spruce 70–90°; silver birch twigs > 120° | E |
| `E_green`, `rhoGreen` | 6–10 GPa; 800–1000 kg/m³ | E (clear-wood S) |
| `kSag`, `kGrav` | tune so mid-crown branches sag 5–20° | E |
| `delta` (Leonardo) | 1.8–2.3 | S |
| `kozak.p`, `kozak.b(Z)` | p = 0.1–0.3 by species, typically 0.2–0.25; b = 0.42 at the ground, 0.41 at p, 1 at the tip for Scots pine | S (form, p range); b is E, fitted to the pine volumes of La82 |

### Bark is a function of local diameter and relative height

Bark thickness in Norway spruce is predicted from outside-bark diameter, or from diameter plus relative height in the stem, total height and bark thickness at breast height ([Stängle et al.](https://www.biometrie.uni-freiburg.de/mitarbeiter/dormann/staengle2016canjforres.pdf), read in the second pass). That paper is about measurement accuracy and does not state the sign of the height term, so "thicker bark on thicker stem parts" is the only direction taken from it. Scots pine's rough-bark height correlates with diameter at r = 0.95; a diameter-plus-age model reaches R² = 0.93. Bark is 0.5–1.6 mm thick at the transition and 2–4 mm one metre below it ([Sydorenko et al. 2019](http://forestry-forestmelioration.org.ua/index.php/journal/article/view/242)). Pine's upper stem is reddish-orange and its lower stem furrowed grey-brown ([JRC pine](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)). Silver birch turns black and rugged at the base with age ([RHS](https://www.rhs.org.uk/plants/2261/betula-pendula/details)). Downy birch stays smooth and unfissured ([Woodland Trust](https://woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/downy-birch/)).

The engine drives a bark blend weight per vertex:

w_rough = smoothstep(d0, d1, d) · (1 − smoothstep(Z0, Z1, Z))

where d is the local diameter and Z is the relative height. Fissure depth is proportional to local bark thickness. Species transition rules (E, shaped by the sourced correlations):

- pine: a ragged boundary between two measured heights, HT1(DBH) and HT2(DBH), set out below (S for the heights, E for the shape). The first pass had a level line at h_rough = k_p · DBH with k_p ≈ 0.15–0.25 m/cm, capped at the crown base, and a blend band of 0.5–1 m **[corrected]**;
- silver birch: h_black ≈ (0.06–0.1 m/cm) · max(0, DBH − 8 cm);
- oak: fissuring from d ≈ 10–30 cm (E; the notes give both 10–20 and 20–30 cm).

**Scots pine: two measured heights for the bark change** (**[verified]**, read as PDF text at the end of the second pass). [Wilms et al. 2021](https://www.mdpi.com/1999-4907/12/10/1386) measured 375 pines in three even-aged, pure stands near Eberswalde in Brandenburg, Germany. The stands were 64, 69 and 84 years old. Their mean DBH was 18.5, 27.8 and 34.5 cm, each with a standard deviation of about 5 cm, and they held 1,040, 524 and 337 trees per hectare. Each tree got two heights:

- **HT1**: the lowest height where smooth bark covers at least half of the stem's circumference. Small smooth patches further down do not count.
- **HT2**: the top of the rough bark that is still connected to the stem base. Separate patches of rough or grey bark around knots higher up do not count.

The fits use 366 of the trees. With d = DBH in cm and both heights in metres:

HT1 = 1.8376 + (0.0586 · d)^1.8532, residual standard error 1.25 m

HT2 = 3.6428 + (0.0797 · d)^1.6199, residual standard error 1.93 m

| DBH | HT1 | HT2 |
|---|---|---|
| 20 cm | 3.18 m | 5.77 m |
| 30 cm | 4.68 m | 7.75 m |
| 40 cm | 6.69 m | 10.18 m |

The table is computed here from the two formulas. The measured stand means were 3.0, 4.3 and 5.8 m for HT1 and 5.6, 7.1 and 9.1 m for HT2. Over all trees the zone between the two heights was 2.87 ± 1.42 m long.

DBH was the best single predictor, but it explains only about half of the variation: on log scales the adjusted R² was 0.48 for HT1 and 0.39 for HT2. That is far weaker than the r = 0.95 quoted above from Sydorenko's abstract. A lower stand density raised HT1 a little. Crown base height had no effect, and the rough bark ended far below the crown: HT2 was 28–34% of tree height, while the crowns began at 14–19 m.

The study has no open-grown pines and no stand older than 84 years. It prints means and standard deviations, not the diameter range; the means ± 2 SD span about 8–45 cm (E). At d = 50 cm the formulas give 9.2 and 13.0 m, which is extrapolation. Treat the formulas as S for stand pines of 64–84 years and as a starting value (E) for old or solitary course pines.

Bark thickness was measured at breast height only. It follows BT = 0.0564 · DBH − 0.0134 · H + 0.439, with BT and DBH in cm and tree height H in m (adjusted R² 0.705). The stand means were 1.2, 1.7 and 2.0 cm. Twice the bark thickness was 12.5 ± 2.3% of DBH. Thickness did not differ between compass directions. The paper gives no thickness higher up the stem.

**Engine rule for pine.** The change from rough to smooth bark is a ragged zone about 3 m long, not a level line with a short blend. Let the boundary height vary around the stem: h_b(ψ), where ψ is the angle around the stem, is a smooth periodic noise with two to four tongues. Set its median to HT1 and its highest point to HT2. Then smooth bark covers half the circumference at HT1 and the last connected rough tongue ends at HT2, which is how the two heights are defined. A vertex is rough when it lies below h_b(ψ), with a blend of 0.1–0.3 m across the edge. Nothing is measured below HT1; let the lowest smooth bark start about half a zone length below it. Above HT2, add a few separate dark patches around knots. Per tree, draw HT1 with a standard deviation of 1.25 m and the zone length from 2.9 ± 1.4 m, kept positive. Do not cap the rough bark at the crown base. If the formulas pass 0.5–0.7 of the tree height on a short, thick pine, cap HT2 there. Scale fissure depth near the base with BT. This mapping is the engine's own (E); only HT1, HT2, their spread and BT are sourced. The first pass's k_p did land on the measured heights: HT1 is about 0.16 · DBH and HT2 about 0.25–0.29 · DBH for DBH 20–40 cm.

## Foliage is clumped three times over

### How much leaf, and where

Stand leaf area index (LAI, leaf area per ground area) separates the species clearly:

| Stand | LAI (m²/m²) | Source |
|---|---|---|
| Mature Central European beech | mean 7.4 (5.6–9.5); 7.2 (4.5–9.5) over 97 forests | [Leuschner et al.](https://www.researchgate.net/publication/226701969_Variation_in_leaf_area_index_and_stand_leaf_mass_of_European_beech_across_gradients_of_soil_acidity_and_precipitation); [MDPI](https://www.mdpi.com/2076-3263/9/9/393) |
| Norway spruce, 15 years | 8.2 (effective) | [RG](https://www.researchgate.net/publication/270702342_Leaf_area_index_of_Norway_spruce_stands_in_relation_to_age_and_defoliation) |
| Norway spruce, 100 years | 4.35 (effective) | same |
| Pure Scots pine | as low as 0.36, against 6.3 in mixed deciduous stands | [Bequet et al.](https://orbi.uliege.be/handle/2268/119301) |
| Silver birch, closed stand | 4.6 | [Hagemeier & Leuschner 2019](https://www.mdpi.com/1999-4907/10/10/925), litter traps, mean of two stands per species (S, table 5 read in the PDF text) |
| Sessile oak | 5.5 | same |
| Small-leaved lime | 7.1 | same |
| Hornbeam | 8.3 | same |
| Beech | 8.4 | same |
| Ash | 5.8 | [Legner et al. 2013](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/legner_2013_low_light_acclimation_in2.pdf), a compiled trait table with one or two stands per species (s) |
| Sycamore | 5.2 | same |

The method matters. Litter traps give the Hagemeier & Leuschner values; hemispherical photography in Flanders read only 2.3–3.5 for beech, 2.2–3.0 for oak and 1.6–2.3 for pine ([Bequet et al.](https://orbi.uliege.be/bitstream/2268/119301/1/bequet.pdf)). Use litter-trap values for leaf counts and optical values for gap fraction. The canopy's light extinction coefficient is 0.37 for birch, 0.48 for sessile oak and lime, and 0.51 for hornbeam and beech; about 15% of the light reaches the ground under birch and 1–3% under the late-successional species (S, Hagemeier & Leuschner). The same paper derives a clumping index of 0.42 for birch, 0.51 for oak and lime and 0.55 for hornbeam and beech from its own transmittance model. That scale is not the satellite Ω used below, so do not mix the two.

Spruce carries more leaf area than pine at tree and stand level. In Swedish plantations the specific leaf area was 61.6 cm²/g for pine and 50.2 cm²/g for spruce ([Eur. J. For. Res. 2019](https://link.springer.com/article/10.1007/s10342-019-01221-2)). Leaf area density (LAD, leaf area per crown volume) peaks in the upper crown and is fitted with Beta or Weibull profiles ([beech crown model](https://www.researchgate.net/publication/312447021_Leaf_density-based_modelling_of_phototropic_crown_dynamics_and_long-term_predictive_application_to_European_beech)).

**Engine rule.** Total leaf area per tree comes from the pipe model:

A_L = A_sapwood · (LA/SA)

for example a pine with 300 cm² of sapwood × 0.34 ≈ 100 m² of one-sided needle area. The number of twig cards is A_L / a_card, where a_card is the leaf area one card carries. Cards are placed by a Beta(α, β) LAD over relative live-crown height, peaking in the upper third, and only on shoots that survived the light test. Broadleaf cards sit only on the last `foliatedYears` of growth (2–4 years, E; roughly the outer 0.5–2 m), so the wood behind them is bare. Conifers use `needleCohorts` for the same purpose (below). For stand trees, LAI × crown projection area serves as a cross-check.

### Clumping and STAR explain why conifers read dark and gappy

Foliage is clumped at three levels: needles within shoots, shoots within branches, branches within crowns. Typical ground-measured canopy clumping indices Ω are **0.5–0.7 for conifer forests and 0.7–0.9 for broadleaf forests** ([Chen et al. 2012](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2010GB003996)). The same paper's satellite-derived global means do not separate the two (broadleaf deciduous 0.70, evergreen conifer 0.74), so use the ground ranges as crown targets and do not expect a satellite product to confirm them. The element clumping index Ω_E is 0.65 for mature black spruce ([Chen et al. 1997](http://professorpaul.com/publications/chen_et_al_1997.pdf)).

STAR, the ratio of a shoot's silhouette area to its total needle area, is typically below **1/4** ([TLS spruce study](https://www.researchgate.net/publication/347770917_Crown_level_clumping_in_Norway_spruce_from_terrestrial_laser_scanning_measurements)). Sun shoots of spruce are denser and self-shade more, while shade shoots are flatter with higher STAR. Total-to-projected needle area is 3.0–4.0 ([Stenberg et al. 1999](https://onlinelibrary.wiley.com/doi/abs/10.1046/j.1365-3040.1999.00484.x)). In Scots pine, optical LAI matches the shoot silhouette area rather than true needle area, so the **shoot, not the needle, is the effective leaf** ([Stenberg et al. 1994](https://agris.fao.org/search/en/records/64775a47bc45d9ecdbc20410)).

The Beer–Lambert relation (background) links these numbers to how see-through a crown looks:

P(θ) = exp(−G · Ω · LAI / cos θ)

where P is the gap fraction at view zenith θ and G ≈ 0.5 for a spherical leaf-angle distribution. A lower Ω means more see-through foliage at the same LAI, but concentrated in fewer, larger holes. That is the conifer look: dense opaque clumps with sky between whorls.

**Engine rules.**

- Build clumping into the hierarchy, not into noise.
- Conifer shoot cards are opaque, with ambient occlusion baked toward the shoot axis, on sparse whorls. Target crown Ω ≈ 0.5–0.6.
- Broadleaves get more, smaller clusters, Ω ≈ 0.7–0.85.
- Validation: render the silhouette against the sky, measure P per height band, and compare it with the formula above.

### Leaf angles, sun and shade, shoot types, needle cohorts

**Leaf angles.** Temperate broadleaves are mostly planophile (near horizontal) to plagiophile (inclined) rather than spherical. The measured species data exist in the Pisek et al. 2013 set ([RLeafAngle](https://search.r-project.org/CRAN/refmans/RLeafAngle/html/Pisek.html)) and the Chianucci et al. 2018 dataset of 138 species ([Mendeley](https://data.mendeley.com/datasets/4rmc7r8zvy/2)), but neither was read here.

**Sun and shade leaves.** Shade leaves have lower leaf mass per area (LMA), and the sun/shade difference is smaller in conifers than in broadleaves ([Poorter et al. review](https://www.researchgate.net/publication/301244048_Within-Canopy_Variations_in_Functional_Leaf_Traits_Structural_Chemical_and_Ecological_Controls_and_Diversity_of_Responses)).

The engine samples card inclination from a per-species Beta distribution and derives a sun factor s ∈ [0,1] from depth in the crown. Sun cards (s → 1) are steeper, about 0.7–0.8× smaller, darker and less translucent (E). Shade cards are flatter, larger and more translucent. Conifer shade shoots become planar sprays; sun shoots are bottle-brushes.

**Needle cohorts.** Scots pine keeps its needles for at least 2 and up to 6 years ([JRC](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)). Measured stands kept 3.4–6.0 needle sets, about 5.0 in northern Finland and 3.5–4.0 in the south ([Springer](https://link.springer.com/article/10.1007/BF00192193)). In a common garden, pine held 2.5–3.0 cohorts and spruce 6.4–7.2 ([Academia](https://www.academia.edu/78861853/Evidence_that_longer_needle_retention_of_spruce_and_pine_populations_at_high_elevations_and_high_latitudes_is_largely_a_phenotypic_response)).

`needleCohorts` sets how many annual segments behind each tip carry needles:

- pine 3 (south) to 5 (north), which gives tufted brushes at branch ends and bare limbs behind;
- spruce 6–7, which gives foliage along most of the branch.

The oldest cohort is thinned rather than cut.

**Leaf sizes** (S unless noted):

| Species | Leaf | Source |
|---|---|---|
| Beech | 10 × 7 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf) |
| Ash | pinnate, 9–13 leaflets of 3–12 cm, leaf 20–35 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf) |
| Norway maple | 10–15 (–20) cm, petiole 10–20 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf) |
| Pedunculate oak | ≈ 5–10 × 2–6 cm | [Bean](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/) |
| Aspen | 5–7 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf) |
| Rowan | pinnate 10–25 cm; leaflets 2–6 cm. JRC prints "9-19 (usually 15) pairs", which must mean 9–19 leaflets, about 4–9 pairs (E) | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf) |
| Scots pine | needles in pairs, 5–7 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf) |
| Silver birch | 3–7 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Betula_spp.pdf) |
| Downy birch | 2–5 cm | same |
| Black alder | obovate, 4–10 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Alnus_glutinosa.pdf) |
| Goat willow | broadly elliptic, 5–12 cm | [JRC](https://forest.jrc.ec.europa.eu/media/atlas/Salix_caprea.pdf) |
| Lime | 3–8 cm (E) | — |

Compound leaves (ash, rowan) should be whole-leaf atlas elements, not separate leaflets.

## Species sheets: few sourced numbers, many calibrated estimates

The sheets give starting values for the profiles. Source keys are listed under the tables. Every E value should be calibrated against reference photos and lidar crown statistics before it is trusted.

### Sheet A: architecture and growth

| Species | Model preset | Phyllotaxis / laterals | Shoot end | Apical control λ over life | Shade class | Mature height | Lifespan |
|---|---|---|---|---|---|---|---|
| Scots pine *Pinus sylvestris* | Rauh I (S Pf, genus) | whorls of 4–8 (E); means of 6.1–7.2 at breast height in 27–32-yr pine, peak at 2–4 m (s MäT); count rises with leader length (S Mä97, s MC99); branches evenly spaced round the stem, each whorl turned 30° from the last (S Mä97); 9.4 ± 1.3 in 8-yr pine (S Ku88) | continue | high young → low after ~100 yr: flat umbrella top (E) | intolerant, 1.67 (S NV) | 23–27 m, > 40 (S JRC) | 400+ yr (S JRC) |
| Norway spruce *Picea abies* | Massart (S Pf, genus; s CIRAD) | whorls 4–7 plus 0–15 interwhorl (E; the notes' two estimates are 0–10 and 5–15); interwhorl count rises with shoot length (s) | continue | very high throughout (E) | tolerant, 4.45 (S NV, JRC) | to 50–60 m; Sweden 25–35 (S JRC / E) | 200–300 yr (S JRC) |
| Silver birch *Betula pendula* | Rauh I (s: Rauh by congener Mi; I rather than II is E) | 2-ranked twigs (S FNA, genus); spiral on long shoots (E); short shoots ≤ 4 leaves (S) | sympodial (s congener Mi); by apical abortion (E) | medium → low (E); branches droop (S JRC, Portland) | intolerant, 2.03 (S NV) | 15–25 m, rarely 30 (S JRC) | 90–100 yr, rarely 150 (S JRC) |
| Downy birch *B. pubescens* | Rauh I (E) | as silver birch; branches grow upwards or horizontally (S JRC); young shoots never pendulous (S Teagasc) | apical abortion (E) | medium (E) | intolerant, 1.85 (S NV) | rarely beyond 20 m (S JRC) | 90–100 yr, rarely 150 (S JRC, both birches) |
| Aspen *Populus tremula* | Rauh II (s: Rauh by congener Mi; Pf excludes it from Rauh I, so II is E) | near-perpendicular light branches (S JRC) | continue (E) | medium; conic-pyramidal crown (S JRC) | intolerant, 2.22 (S NV) | rarely to 30 m (S JRC) | 50–100 yr per stem; clones far older (S JRC) |
| Black alder *Alnus glutinosa* | Rauh I (E) | mesotony with a decreasing gradient (S B&C) | continue (E) | high young, arched crown old (s Wiki) | intermediate, 2.71 (S NV); light-demanding, no shade leaves (S JRC, Cl) | 10–25 m, exceptionally 35–40 (S JRC); fast when young, 16 m at 14 yr on a good site (S USDA) | about 60 yr, at most 160 (S JRC) |
| Willows *Salix caprea*, *S. × fragilis* | goat willow: Champagnat-like (E); crack willow: Rauh II (E) | basitonic shoots, rods (E) | abort/sympodial (E) | low. Crack willow: a few heavy boughs, multi-trunk (S vdB, HBRC). Goat willow: flat, polyarchic adult crown (S Pf) | intolerant: goat willow 2.16, crack willow 1.42 (S NV) | goat willow to 10 m, rarely 15 (S JRC); crack willow 10–25 m (S, sources differ) | crack willow pollards to ~1000 yr (S TGUK) |
| Rowan *Sorbus aucuparia* | Rauh II (S Pf, genus); the notes' background list says Scarrone (E) | spiral, steep limbs (E) | long shoots continue; flowering shoots end in a corymb and relay (E) | medium → low (E) | intermediate, 2.73 (S NV) | 15–20 m; bush on poor sites (S JRC) | < 100 yr (S JRC) |
| Pedunculate oak *Quercus robur* | Rauh II (S Pf, genus) | spiral 2/5, terminal bud clusters (E); lammas shoots (S generic) | continue + lammas kinks (E) | drops earliest; open crown wider than high (S Bean) | intermediate, 2.45 (S NV); light-demanding (S JRC) | open 18–24 m (S Bean); usually 30 m, over 40 possible (S JRC) | many centuries, over 1,000 yr in some cases (S JRC); stag-head stage (S NE) |
| Beech *Fagus sylvatica* | Troll (S Pf, genus) | distichous, plagiotropic low-vigour GUs (s Ni, abstract) | apical abortion (E) | medium; high plasticity (S) | most shade-tolerant broadleaf, 4.56 (S NV, JRC) | 30–40 m, to 50 (S JRC) | 150–300 yr (S JRC) |
| Ash *Fraxinus excelsior* | Rauh I (s: Rauh at species level Le13, congener Mi; I rather than II is E) | opposite (S JRC); decussate (E) | continue; forks after frost, drought or browsing damage (S JRC); the bud-loss mechanism is E | medium; domed, open, ascending (S JRC) | intermediate, 2.66 (S NV); strong light demander when mature (S JRC) | 20–35 m, to 45 (S JRC) | 250–300 yr (s Le13) |
| Norway maple *Acer platanoides* | Rauh I (S Pf, genus) | opposite (S JRC) | flower → 2 relays on flowering shoots (E) | medium; dense, tall dome (S JRC) | tolerant, 4.20 (S NV) | 25–30 m (S JRC) | > 250 yr (S JRC) |
| Small-leaved lime *Tilia cordata* | Troll → Rauh with age (S Pf, genus; s Mi) | distichous (E) | apical abortion (E) | medium; narrow young, untidy dome old (s JRC, snippet) | tolerant, 4.18 (S NV) | 30–40 m (s JRC, snippet); to 45 m (s Le13) | about 400 yr, at most 1,000 (s Le13); a lime at stage 8 was over 300 yr old (S Ca) |
| Hornbeam *Carpinus betulus* | Troll (S Pf, genus) | distichous (E) | apical abortion (E) | medium (E) | tolerant, 3.97 (S NV) | 15–25 m (E); under 35 m (s Le13) | 150–300 yr (s Le13) |
| Horse chestnut *Aesculus hippocastanum* | Rauh I young → Scarrone adult (S Pf, genus) | opposite (E) | flower → 2 relays (S Pf, model) | medium (E) | intermediate, 3.43 (S NV) | 20–30 m (E) | — |
| European larch *Larix decidua* | no sourced model: Pfisterer omits *Larix* (E: tiers as Massart, with weaker regularity) | needles in bunches of 20–40 (S JRC), on short shoots; long shoots spiral (E) | continue (E) | high: monopodial, straight trunk (S JRC) | intolerant, 1.46 (S NV); needs light at all stages (S JRC) | to 45 m, rarely over 50 (S JRC) | 600–800 yr; over 1,000 at high elevation (S JRC) |
| Common juniper *Juniperus communis* | Attims (s Pf, family level) | needles in whorls of three (S JRC) | continue (E) | low to medium: multi-stemmed shrub or tree-like (S JRC) | intolerant, 1.71 (S NV) | — | —; slow-growing (S JRC) |

More sourced facts for calibration (S, JRC atlas chapters unless noted):

- Largest stem diameters: Norway spruce to 150 cm; aspen rarely 1 m; Norway maple 60–80 cm, exceptionally over 150; European larch 1–1.5 m, at most 2; the oaks usually to 1 m, with 3–4 m possible; goat willow occasionally 40 cm.
- Growth timing: aspen slows from about 20 years and its increment peaks at about 30. Black alder grows fastest in height in years 5–10 and in diameter in years 15–20 (Euforgen); on a good site it reached 16 m and 24 cm DBH at 14 years (USDA).
- Cones: Scots pine 5–8 cm; Norway spruce 12–15 cm, hanging; European larch about 2.5 cm, staying on the tree for up to 10 years.
- Heights and ages from a compiled trait table (s, Le13): ash under 40 m and 250–300 years; hornbeam under 35 m and 150–300 years; small-leaved lime 45 m and 400 years, at most 1,000; beech 50 m and 350 years, at most 900; sycamore under 40 m and 150–600 years.

### Sheet B: crown, wood and foliage

| Species | Crown radius cr(dbh) or CD/DBH | Live crown ratio | Branch angle (start → old) | Δ / mechanics | Foliage parameters | Bark rule | Dead wood | Multi-stem p |
|---|---|---|---|---|---|---|---|---|
| Scots pine | widest crowns ln cr = −1.294 + 0.711 ln d (S P19); 2015 fit −1.0345 + 0.6381 ln d (S P15); at DBH 30 cm: open CD/DBH 15–20, stand 10–14 (E) | stand 0.30–0.45 (E); deepest stand crowns 0.35 at 25 m height (S P19); open-grown 0.86 (S Vo) | 45 ± 5° → 70–90° (S Mä97 / E) | Δ ≈ 2.0 (E); thickest branch typically 0.10–0.15 × stem, at most about 1/3 (E, in a stand; old open pines carry limbs of about half the stem, see [part 4](simulator/part-4.md#open-after-the-second-build)) | needles 5–7 cm paired (S JRC), kept 2–6 yr (S JRC); cohorts 3–5 (S); LA/SA 0.34 m²/cm² (S, a model input); SLA 61.6 cm²/g (S, Swedish plantations) | smooth bark covers half the girth from HT1 = 1.8376 + (0.0586 d)^1.8532 m; connected rough bark ends at HT2 = 3.6428 + (0.0797 d)^1.6199 m; d = DBH in cm (S Wi21, stand pines of 64–84 yr; 4.7 and 7.7 m at d = 30 cm); ragged zone between the two (E); the first pass's k·DBH, k ≈ 0.15–0.25 m/cm, spans about the same heights (E); r = 0.95 with diameter (s Syd); bark 1.2–2.0 cm thick at breast height (S Wi21) | death 7 yr after growth stops (s Mä99); survival e^(−0.015 i) (S Mä97); stubs ~8 yr young (S) | ≤ 0.02 (E) |
| Norway spruce | widest crowns ln cr = −0.588 + 0.502 ln d (S P19); 2015 fit −0.6713 + 0.5083 ln d (S P15); open CD/DBH 15–20 at DBH 30 cm (E) | stand 0.5–0.7 (E); deepest stand crowns 0.53 at 25 m height (S P19); open-grown 0.91–0.94 (S Vo) | 40–70° young (S BR19); upper ascend, lower droop (S JRC) | Δ ≈ 2.0 (E) | needles 1–2 cm (S JRC), to 2.5 (E); cohorts 6.4–7.2 (S); SLA 50.2 cm²/g (S, Swedish plantations); comb / brush / plate (S) | orange-brown (S JRC); thin scales, for life (E) | dead skirt 20–50+ yr (E) | ≤ 0.02 (E) |
| Silver birch | widest crowns ln cr = −0.728 + 0.582 ln d (S P19); 2015 fit −0.9688 + 0.6483 ln d (S P15; 31 trees, d ≤ 38.7 cm); open CD/DBH 18–22 at DBH 30 cm (E) | stand 0.35–0.5 (E) | ascending then arching (E); fine branches droop (S JRC, Portland) | Δ ≈ 2.0 (E) | leaves 3–7 cm (S JRC); short:long shoots ≈ 10:1 (s) | black base ≈ (0.06–0.1 m/cm)·(DBH − 8) (E; qualitative S) | sheds readily (E) | 0.15 (E) |
| Downy birch | as silver birch (E) | as silver birch (E) | more upright (S) | — | leaves 2–5 cm (S JRC); ovate, hairy twigs (S) | smooth, dull, unfissured (S WT) | — | 0.3, higher north and on mires (E) |
| Aspen | open crown width 5–8 m (E) | 0.3–0.5 (E) | near-perpendicular (S JRC); 90° (E) | — | leaves 5–7 cm (S); LA/SA 0.27 m²/cm² (S); flutter (E) | green-grey, diamond lenticels (S JRC) | — | 0.05; clone groups of 5–50 stems (E) |
| Black alder | widest crowns ln cr = −1.001 + 0.636 ln d (s P19: printed as red alder, *Alnus rubra*); 2015 fit −0.8563 + 0.6507 ln d (s P15: printed as *Alnus nigra*, read as black alder; 51 trees); open crown width 6–8 m (E) | early pruning (S Cl) | near horizontal, small branches (S Cl / E) | — | leaves obovate, 4–10 cm (S JRC); dark, no shade leaves (S Cl) | brown and smooth, later dark, rough and fissured (S JRC, IFAS) | early self-pruning (S Cl) | 0.4 on shores (E) |
| Willows | crack willow: broad dome (S) | — | rods steep (E) | high sag (E) | goat willow leaves broadly elliptic, 5–12 cm (S JRC); crack willow narrow; *S. alba* silvery (E) | crack willow: deep criss-cross ridges (S TGUK); goat willow: smooth, later irregularly cracked (S JRC) | keeps dead twigs (E) | 0.6–0.7 (E) |
| Rowan | narrow (S JRC); widest crowns ln cr = −0.3534 + 0.4621 ln d (S P15; 19 trees, d ≤ 25.5 cm) | — | steep ascending (E) | — | pinnate 10–25 cm (S); berries ~1 cm through winter (S) | smooth grey (S JRC) | — | 0.4; browse multi-stem (S JRC / E) |
| Pedunculate oak | widest crowns ln cr = −1.452 + 0.817 ln d (S P19, both oaks); 2015 fit −1.4370 + 0.8157 ln d (S P15, *Q. robur*); open CD/DBH 22–28 at DBH 30 cm (E; the notes also give 20–25); crown wider than tall (S) | open 0.7–0.9 (E); deepest stand crowns 0.45 at 25 m height (S P19, sessile oak) | 50–80° main limbs (E); 3–8 great limbs (E); the trunk dissolves into irregular boughs in the crown (S JRC) | Δ 2.0–2.2 (E) | leaves 5–10 cm lobed (S); light, dappled (E) | fissured in rectangular blocks (S JRC), from DBH ≈ 10–30 cm (E) | stag-head fraction 0.1–0.5 at stage 9 (E); cladoptosis (s) | low fork into limbs on pasture trees (E) |
| Beech | widest crowns ln cr = 0.068 + 0.487 ln d (S P19); 2015 fit 0.0111 + 0.4710 ln d (S P15); open CD/DBH 22–28 at DBH 30 cm (E; both fits give more, see below) | open to ground; stand 0.3–0.5 (E); deepest stand crowns 0.63 at 25 m height (S P19) | insertion 45–60° (E); twigs leave the branch at 10–50° (s MT, *F. crenata*) | uniform-stress index 0.97 (s MT, *F. crenata*) | LAI 7.2–8.4 across stand surveys (S; 8.4 is s HL); leaves 10 × 7 cm (S); flat distichous sprays (s Ni) | smooth silver-grey for life (S JRC) | marcescent low branches (E) | single-stemmed (S JRC) |
| Ash | ln cr = −1.16 + 0.72 ln dbh (S Fr); widest stand crowns ln cr = −0.806 + 0.609 ln d (S P19); 2015 fit −0.8089 + 0.6052 ln d (S P15) | urban 0.73 (S Fr, computed); crown length ln cl = −0.16 + 0.71 ln dbh (S Fr) | 30–45°, ascending (E; S qualitative) | — | pinnate 20–35 cm (S); late leaf-out (S); open, see-through (E) | smooth pale grey, fissuring with age (S JRC) | — | forks after frost or browsing damage (S JRC) |
| Norway maple | ln cr = −0.76 + 0.63 ln dbh (S Fr) | urban 0.77 (S Fr); crown length ln cl = −0.27 + 0.73 ln dbh (S Fr) | 50–70° (E); "perpendicular shoots" (S) | — | 10–15 cm palmate leaf, petiole 10–20 cm (S); dense crown (S) | grey-brown smooth → network of narrow ridges (S JRC) | — | — |
| Small-leaved lime | ln cr = −0.95 + 0.67 ln dbh (S Fr); Berlin −0.0336 + 0.4342 ln d, r² = 0.24 (S Da); widest stand crowns ln cr = −0.050 + 0.450 ln d (S P19); widest crowns with Berlin city trees −0.3375 + 0.5728 ln d (S P15) | urban 0.75 (S Fr); crown length ln cl = −0.15 + 0.71 ln dbh (S Fr) | 40–60°, lower limbs arch (E) | — | leaves 3–8 cm (E); dense (E) | grey, longitudinal fissures (E) | dense epicormic masses on *T. × europaea* (s TSO) | — |
| Hornbeam | widest crowns ln cr = −0.008 + 0.466 ln d (S P19); 2015 fit −0.1744 + 0.5470 ln d (S P15; d ≤ 39.5 cm) | — | — | — | — | smooth, fluted "muscle" trunk (E) | marcescence (E) | — |
| Horse chestnut | ln cr = −0.55 + 0.54 ln dbh (S Fr); Munich ln cr = −0.9663 + 0.6431 ln d, r² = 0.52 (S Da); widest Munich crowns ln cr = −0.5481 + 0.6011 ln d (S P15; d 27–117 cm) | urban ≈ 0.79 (S Fr, from table means); crown length ln cl = −0.096 + 0.65 ln dbh (S Fr) | lower limbs sweep down, tips up (E) | — | large palmate leaves (E) | scaly, twisting plates (E) | — | — |
| European larch | widest crowns ln cr = −1.266 + 0.687 ln d (S P19); 2015 fit −1.2919 + 0.7131 ln d (S P15); Styrian stands: crown diameter ln CD = −0.682 + 0.685 ln d, height ln h = 1.29 + 0.599 ln d (S FS15) | — | — | — | deciduous needles 1.5–4 cm × 1 mm, light green, yellow in autumn (S JRC); cones ≈ 2.5 cm, persist up to 10 yr (S JRC) | fissured, reddish brown to light grey (S JRC) | — | — |
| Common juniper | — | — | — | — | needles 5–12(15) mm, sessile, one white band on the upper side (S JRC); cones purple-black, to 1 cm, ripen in year 2–3 (S JRC) | — | — | shrub form is multi-stemmed (S JRC) |

In the Franceschi models cr is crown radius in metres and dbh is in centimetres. They are urban means, so the maximum open-grown envelope probably sits 20–30% higher (E; the 2015 quantile fits for lime and horse chestnut further down sit 23–33% above these means). At DBH 30 cm they give crown diameters of about 7.2–8.0 m, a CD/DBH of 24–27, and the ratio falls with size because b < 1. The two lime models agree within 1% at DBH 50 cm, which supports using them as park defaults. Suggested context multipliers (E): solitary maximum ≈ 1.25 × the urban mean, closed stand ≈ 0.6–0.7 ×.

The Franceschi fits rest on 246 trees for ash, 356 for Norway maple, 676 for horse chestnut and 1,065 for lime, with R² of 0.68–0.83 for crown radius and 0.64–0.73 for crown length; mean DBH was 35–38 cm, and 50 cm for horse chestnut, so the fits are safest for mid-sized trees. The same paper counts crown shapes, which gives the default crown envelope: Norway maple 44% spherical and 38% ovoid; horse chestnut 56% half-ellipsoidal; lime 83% ovoid (S).

Dahlhausen's street-tree fits add height (S, tables 4 and 5 read in the PDF text). Lime in Berlin (240 trees, mean DBH 46 cm): ln h = 1.6825 + 0.2868 ln d with r² = 0.09, so the height of a street lime hardly follows its stem diameter. Horse chestnut in Munich (231 trees, mean DBH 64 cm): ln h = 0.1092 + 0.6410 ln d (r² = 0.44) and ln cr = −0.9663 + 0.6431 ln d (r² = 0.52).

**Widest crowns at a given stem diameter** (second pass). Pretzsch fitted 95%-quantile regressions ln(cr) = a0 + a1·ln(d), which describe the most extended crowns for a stem diameter ([Pretzsch 2019, supplementary table S1](https://www.mdpi.com/1999-4907/10/9/810/s1)). The table prints no units; the article uses d in centimetres and crown projection area in square metres, so cr is in metres. The last two columns are computed here. The data are crown measurements on long-term experimental plots in Germany, in pure and mixed stands over a wide range of ages and densities, most of them planted (S, read in the article's PDF text in the second pass). The article names the birch *Betula pendula* and the lime *Tilia cordata*. It names the alder *Alnus rubra*, the North American red alder. On German plots that is more likely black alder, which German calls *Roterle*, but that is our reading (E), so the alder row counts as s.

| Species (as printed) | a0 | a1 | cr at d = 25 cm | cr at d = 50 cm |
|---|---|---|---|---|
| Norway spruce | −0.588 | 0.502 | 2.8 m | 4.0 m |
| Scots pine | −1.294 | 0.711 | 2.7 m | 4.4 m |
| European larch | −1.266 | 0.687 | 2.6 m | 4.1 m |
| European beech | 0.068 | 0.487 | 5.1 m | 7.2 m |
| sessile/common oak | −1.452 | 0.817 | 3.2 m | 5.7 m |
| sycamore maple | −0.371 | 0.509 | 3.6 m | 5.1 m |
| common ash | −0.806 | 0.609 | 3.2 m | 4.8 m |
| hornbeam | −0.008 | 0.466 | 4.4 m | 6.1 m |
| white birch (*Betula pendula*) | −0.728 | 0.582 | 3.1 m | 4.7 m |
| lime tree (*Tilia cordata*) | −0.050 | 0.450 | 4.0 m | 5.5 m |
| wild cherry | −0.911 | 0.632 | 3.1 m | 4.8 m |
| red alder (printed as *Alnus rubra*; see the note above) | −1.001 | 0.636 | 2.8 m | 4.4 m |

**The 2015 fits from the same group** (**[verified]**, read as PDF text at the end of the second pass). [Pretzsch et al. 2015](https://academic.sun.ac.za/forestry/people/Bdt/2015%20Pretzsch%20et%20al%20Urban%20tree%20crowns%20UFUG%2014%283%29466-479.pdf), table 2, fit the same form for 22 species: ln(cr) = a + b·ln(d), so cr = e^a · d^b. Here cr is the crown radius in metres, taken as the quadratic mean of eight measured radii, and d is the stem diameter at breast height in centimetres. The fit is again a 95% quantile regression: 95% of the trees have a narrower crown than the line at the same stem diameter. The authors use this line to stand for open-grown trees. Their tables print coefficients for this line only.

The data are 39,057 trees. The species that matter in Sweden come almost only from long-term forest research plots in southern Germany, where by the paper's account the trees grew anywhere from alone to under a closed canopy. City trees from nine cities worldwide enter for a few species: all the horse chestnuts are Munich park and street trees, about half of the limes come from Berlin, most of those from streets, and 71 of the 4,839 oaks stood in Cape Town. Norway maple and aspen are not in the paper. The paper prints Latin names only. The last two columns are computed here.

| Species | Data | n | d range | a | b | cr at d = 30 cm | 2019 fit at 30 cm |
|---|---|---|---|---|---|---|---|
| Scots pine, *Pinus sylvestris* | plots | 1,609 | 5.3–76.2 cm | −1.0345 | 0.6381 | 3.11 m | 3.08 m |
| Norway spruce, *Picea abies* | plots | 10,775 | 2.2–98.9 cm | −0.6713 | 0.5083 | 2.88 m | 3.06 m |
| Silver birch, *Betula pendula* | plots | 31 | 5.0–38.7 cm | −0.9688 | 0.6483 | 3.44 m | 3.50 m |
| Pedunculate oak, *Quercus robur* | plots; 71 Cape Town city trees | 4,839 | 3.6–196.1 cm | −1.4370 | 0.8157 | 3.81 m | 3.77 m |
| Beech, *Fagus sylvatica* | plots | 14,963 | 2.9–191.4 cm | 0.0111 | 0.4710 | 5.02 m | 5.61 m |
| European larch, *Larix decidua* | plots | 340 | 4.9–80.4 cm | −1.2919 | 0.7131 | 3.11 m | 2.92 m |
| Sycamore, *Acer pseudoplatanus* | plots | 942 | 4.7–56.7 cm | −0.4446 | 0.5339 | 3.94 m | 3.90 m |
| Ash, *Fraxinus excelsior* | plots | 541 | 4.9–57.8 cm | −0.8089 | 0.6052 | 3.49 m | 3.54 m |
| Hornbeam, *Carpinus betulus* | plots | 778 | 4.3–39.5 cm | −0.1744 | 0.5470 | 5.40 m | 4.84 m |
| Small-leaved lime, *Tilia cordata* | plots and Berlin city trees | 353 | 5.1–81.1 cm | −0.3375 | 0.5728 | 5.01 m | 4.40 m |
| Alder, printed as *Alnus nigra* | plots | 51 | 6.5–47.0 cm | −0.8563 | 0.6507 | 3.88 m | 3.20 m |
| Horse chestnut, *Aesculus hippocastanum* | Munich parks and streets | 230 | 27.2–116.9 cm | −0.5481 | 0.6011 | 4.47 m | — |
| Rowan, *Sorbus aucuparia* | plots | 19 | 4.0–25.5 cm | −0.3534 | 0.4621 | beyond the data; 2.8 m at d = 20 cm | — |
| Wych elm, *Ulmus glabra* | plots | 46 | 5.2–16.6 cm | −0.2066 | 0.5763 | beyond the data; 3.9 m at d = 15 cm | — |

*Alnus nigra* is an old name for black alder (our reading, E). It supports reading the 2019 "red alder" on the same plots as black alder, but the two alder fits differ by a fifth, so both alder fits stay s.

What the comparison shows. At d = 30 cm pine, birch, oak, ash and sycamore agree within 2%, and oak and ash have almost the same coefficients in both papers. Spruce is 6% narrower in the 2015 fit and beech 11% narrower. Larch is 6–7% wider, hornbeam and lime 12–14% wider, and alder over 20%. Both sets are 95% quantile fits by the same research group to crowns on the same kind of plots, so they look like two fits to largely the same data (our reading, E; neither paper says so). The 2015 paper is therefore not an independent second source for pine, spruce, birch, oak or beech, and it holds no separate sample of solitary trees for them. Lime differs because the 2015 sample adds Berlin city trees.

The city trees do add something. The 2015 lime fit is 1.33 times the urban mean above at d = 30 cm and 1.26 times at 50 cm (5.0 against 3.8 m, and 6.7 against 5.3 m). The Munich horse chestnut fit is 1.23 and 1.27 times its urban mean. That supports the solitary multiplier of about 1.25 above. It stays E, because it rests on two species.

The paper also fits tree height at the 5% quantile, ln(h) = a + b·ln(d), with h in metres. This line follows the lowest trees for a stem diameter, which the authors again take as the open-grown side. The coefficients a and b are: Scots pine −0.3449, 0.9326; Norway spruce −0.1753, 0.9113; silver birch 0.6952, 0.5490; beech −0.2154, 0.8607; lime 1.7286, 0.2029; horse chestnut −0.1019, 0.6281 (S). At d = 30 cm that is 16.9, 18.6, 13.0, 15.1, 11.2 and 7.6 m. At d = 10 cm the pine and spruce lines give 6.1 and 6.8 m, close to the 5.6 and 6.4 m of the open-grown trees in the last bullet below. Use these lines as a floor for `calibration.height`, not as typical heights. The oak line (−0.5239, 0.7163; 6.8 m at d = 30 cm) is far lower than the others. Its sample is 69 trees if the n column is read in order, close to the 71 Cape Town trees, so do not use it for Swedish oaks (E). The sample sizes of the height table are uncertain in the extracted text; verification.md has the detail. The paper fits crown volume as well, but no crown length and no crown base.

How to use them:

- Both sets are sourced upper limits for `calibration.crownRadius` in stands and at stand edges (S). The 2015 authors read their line as the open-grown crown. This report does not, because city means reach or pass the plot-based fits. For ash the urban mean above is 5.2 m at d = 50 cm, against 4.8 m in both fits. For lime the urban mean of 5.3 m nearly reaches the 2019 fit of 5.5 m; only the 2015 fit, with its Berlin trees, clears it at 6.7 m. So a solitary tree of a species fitted from plots alone can exceed this envelope.
- They bracket the CD/DBH estimates in sheet B, which are for DBH 30 cm. At d = 30 cm the 2019 fits give 20 for pine and spruce, 23 for birch, 25 for oak and 37 for beech. The 2015 fits give 21, 19, 23, 25 and 33. The estimates are 15–20, 15–20, 18–22, 22–28 and 22–28. The conifers, birch and oak agree. Beech does not: its widest stand crowns are wider than the open-grown estimate in both fits, so raise the beech estimate towards 30–37 (E) when calibrating.
- Crown plasticity. At d = 25 cm the 2019 article compares the 95% and 5% quantiles of crown projection area. The widest crowns are 5.1 times the narrowest in beech, 4.7 in silver fir, 4.5 in sessile oak, 4.2 in Norway spruce, 4.0 in sycamore, 3.7 in Scots pine, 2.8 in alder and 2.6 in birch (S). As crown radius that is 2.3 times for beech, about 2 for spruce and pine, and 1.6 for birch. Use it as the span of `calibration.crownRadius` between a hard-pressed tree and a free one of the same stem diameter. An earlier draft of this section quoted crown areas of 58, 27 and 16 m² for solitary, thinned and unthinned beech; those numbers are not in the article's text and are removed **[corrected]**.
- Stand means. Mixed-model fits of the mean crown projection area in pure stands, ln(cpa) = a0 + a1·ln(d) with cpa in m² and d in cm (S, the 2019 article's table 1): Norway spruce −2.017, 1.396 (n = 4,734); Scots pine −3.691, 1.963 (2,734); beech −0.434, 1.160 (2,830); sessile oak −4.408, 2.204 (692). At d = 30 cm the mean crown radius is 2.2 m for spruce, 2.5 m for pine, 3.3 m for beech and 2.6 m for oak, which is 0.6–0.8 of the widest-crown fit. That supports the closed-stand multiplier of 0.6–0.7 above.
- Crown base in stands. The same table fits the lowest crown bases at a given tree height (25% quantile), ln(hcb) = a0 + a1·ln(h), both in metres: spruce −1.890, 1.354; pine −0.927, 1.155; beech −2.347, 1.422; sessile oak −0.953, 1.109 (S). At h = 25 m the deepest stand crowns therefore have a live crown ratio of 0.53 for spruce, 0.35 for pine, 0.63 for beech and 0.45 for oak. At h = 15 m the ratios are 0.61, 0.40, 0.70 and 0.48.
- Nordic check. Finnish forest-inventory trees average a largest crown diameter of 3.1 m at DBH 14.5 cm for pine, 3.3 m at 14.8 cm for spruce and 3.3 m at 11.5 cm for birch (Kalliovirta & Tokola 2005, Silva Fennica 39(2), table 1). That is a CD/DBH of 21, 22 and 29 for small forest trees.
- Open-grown crown ratios are 0.91–0.94 for Norway spruce and 0.86 for Scots pine; open-grown pine still carries dying branches from self-shading ([Vospernik et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2987550/), citing Lässig 1988 and Stampfer 1995). At a DBH of 10 cm the open-grown trees in the same paper are 6.4 m tall for spruce and 5.6 m for pine.

Source keys:

- Pf = [Pfisterer 2000](https://www.arboritecture.org/pdf/pfisterer/modern-models-in-tree-architecture-as-a-helpful-tool-for-natural-pruning-pfisterer-2000.pdf)
- Mi = [Millet et al. 1999](https://www.arboritecture.org/pdf_uploads/millet/relationship-between-architecture-and-successional-status-of-trees-in-the-temperate-deciduous-forest--millet-bouchard-and-edelin-1999.pdf)
- B&C = [Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949)
- Ni = [Nicolini 2000](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/69974025)
- MT = [Minamino & Tateno 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699)
- Mä97 = [Mäkelä et al. 1997](https://silvafennica.fi/pdf/5632)
- Du98 = [Duursma 1998](https://edepot.wur.nl/180457)
- Ku88 = [Kuuluvainen, Kanninen & Salmi 1988](https://silvafennica.fi/pdf/5347)
- Mä99 = [Mäkinen 1999](https://jukuri.luke.fi/items/9a747e86-bcff-43a0-b388-a0bf8a327b39/full)
- MC99 = [Mäkinen & Colin 1999](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)
- MäT = [Mäkinen thinning study](https://www.researchgate.net/publication/248427711_Evaluation_of_models_for_branch_characteristics_of_Scots_pine_in_Finland)
- BR19 = [BioResources 2019](https://bioresources.cnr.ncsu.edu/resources/crown-architecture-and-structural-development-of-young-norway-spruce-trees-picea-abies-karst-a-basis-for-more-realistic-growth-modelling/)
- Fr = [Franceschi et al. 2022](https://www.mdpi.com/1999-4907/13/5/748/html)
- Da = [Dahlhausen et al. 2016](https://www.mdpi.com/1999-4907/7/6/111)
- P19 = [Pretzsch 2019, supplementary table S1](https://www.mdpi.com/1999-4907/10/9/810/s1)
- P15 = [Pretzsch et al. 2015, tables 1, 2 and 4](https://academic.sun.ac.za/forestry/people/Bdt/2015%20Pretzsch%20et%20al%20Urban%20tree%20crowns%20UFUG%2014%283%29466-479.pdf)
- FS15 = [Fellner & Sterba 2015](https://sektionertragskunde.nw-fva.de/2015/Beitrag_03.pdf)
- Vo = [Vospernik, Monserud & Sterba 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2987550/)
- De = [Degenhardt, Wie viel Platz braucht ein Kiefernstamm?](https://www.waldwissen.net/assets/waldwirtschaft/waldbau/wachstum/lfe_waldwachstum_solitaerkiefern/download/lfe_waldwachstum_solitaerkiefern_original.pdf)
- NV = [Niinemets & Valladares 2006, appendix A](https://esapubs.org/archive/mono/M076/020/appendix-A.htm)
- HL = [Hagemeier & Leuschner 2019](https://www.mdpi.com/1999-4907/10/10/925)
- Le13 = [Legner et al. 2013](https://www.nw-fva.de/fileadmin/nwfva/publikationen/pdf/legner_2013_low_light_acclimation_in2.pdf)
- Syd = [Sydorenko et al. 2019](http://forestry-forestmelioration.org.ua/index.php/journal/article/view/242)
- Wi21 = [Wilms et al. 2021](https://www.mdpi.com/1999-4907/12/10/1386)
- Cl = [Claessens](https://orbi.uliege.be/bitstream/2268/3335/1/PST_08_008.pdf)
- Ca = [Campanella et al.](https://orbi.uliege.be/bitstream/2268/21981/1/Naissance%20et%20renaissance%20de%20v%c3%a9t%c3%a9rans.pdf)
- NE = [Natural England](https://publications.naturalengland.org.uk/file/115008)
- Bean = [Trees and Shrubs Online, *Q. robur*](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/)
- TSO = [Trees and Shrubs Online, *T. × europaea*](https://www.treesandshrubsonline.org/articles/tilia/tilia-x-europaea/)
- JRC = European Atlas chapters: [pine](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf), [spruce](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf), [aspen](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf), [rowan](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf), [beech](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf), [ash](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf), [maple](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf), [lime](https://ilvo.vlaanderen.be/uploads/documents/European_Atlas_of_Forest_Tree_Species_Winterlinde-Zomerlinde.pdf), [silver birch](https://forest.jrc.ec.europa.eu/en/european-atlas/qr-trees/silver-birch), [birches](https://forest.jrc.ec.europa.eu/media/atlas/Betula_spp.pdf), [oaks](https://forest.jrc.ec.europa.eu/media/atlas/Quercus_robur_petraea.pdf), [alder](https://forest.jrc.ec.europa.eu/media/atlas/Alnus_glutinosa.pdf), [goat willow](https://forest.jrc.ec.europa.eu/media/atlas/Salix_caprea.pdf), [larch](https://forest.jrc.ec.europa.eu/media/atlas/Larix_decidua.pdf), [juniper](https://forest.jrc.ec.europa.eu/media/atlas/Juniperus_communis.pdf)
- Portland = [Portland birch sheet](https://www.portland.gov/trees/get-involved/documents/betula-birches/download)
- Teagasc = [Teagasc](https://teagasc.ie/?p=128258)
- FNA = [Flora of North America](https://floranorthamerica.org/Betula)
- WT = [Woodland Trust](https://woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/downy-birch/)
- IFAS = [UF IFAS](https://ask.ifas.ufl.edu/publication/ST070)
- USDA = [USDA Silvics](https://research.fs.usda.gov/silvics/european-alder)
- Wiki = [Wikipedia, Common alder](https://en.wikipedia.com/wiki/Common_alder)
- vdB = [van den Berk](https://www.vdberk.co.uk/trees/salix-fragilis/)
- HBRC = [HBRC](https://www.hbrc.govt.nz/environment/pest-control/pest-hub/pests/pest/186?group=24)
- TGUK = [Tree Guide UK](https://www.treeguideuk.co.uk/crack-willow/)
- Hä74 = [Hägglund 1974, Site index curves for Scots pine in Sweden, read in the R package forester](https://rdrr.io/github/Silviculturalist/forester/src/R/Hagglund_1974_Sweden_height_trajectories_Pine.R)
- La82 = [Laasasenaho 1982, Taper curve and volume functions for pine, spruce and birch, the volume function read in the R package forester](https://rdrr.io/github/Silviculturalist/forester/src/R/Laasasenaho_1982_tree_volume_2_Finland.R)
- Mat23 = [Matisons et al. 2023, height increment of Scots pine in Finland, Estonia and Latvia](https://www.mdpi.com/1999-4907/14/4/791)

Larch and juniper rest on their atlas chapters, their shade scores and, for larch, crown fits. Neither has a sourced architecture model or branch numbers. Wych elm, sycamore, silver fir and yew appear in the preset and shade tables but have no sheet rows yet.

## A hybrid of four method families beats any single one

Each procedural family gets something right that the others miss. The engine should take the best part of each and leave the rest.

**Weber & Penn** is a purely geometric, recursive "stem levels" model. Its appendix lists 80 named parameters, most of them repeated per level. Its authors put the emphasis on overall geometric structure, not on strict botanical principles, and kept recursion to three or four levels ([Weber & Penn 1995](https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf)). It has no competition and no light response, branches can interpenetrate, and splits produce no junction geometry. But its vocabulary is the best profile language available. The formulas below were re-read in the PDF in the second pass **[verified]**:

- **ShapeRatio** crown curves, with r the relative position (0 at the crown top): 0 conical 0.2 + 0.8r; 1 spherical 0.2 + 0.8 sin(πr); 2 hemispherical 0.2 + 0.8 sin(0.5πr); 3 cylindrical 1; 4 tapered cylindrical 0.5 + 0.5r; 5 flame r/0.7 for r ≤ 0.7, else (1 − r)/0.3; 6 inverse conical 1 − 0.8r; 7 tend flame 0.5 + 0.5r/0.7 for r ≤ 0.7, else 0.5 + 0.5(1 − r)/0.3; 8 the pruning envelope.
- First-level branch length: length_child = length_trunk · length_child,max · ShapeRatio(Shape, (length_trunk − offset_child)/(length_trunk − length_base)). Deeper levels: length_child,max · (length_parent − 0.6 · offset_child).
- DownAngle. A negative DownAngleV varies the angle along the parent: downangle = DownAngle ± |DownAngleV| · (1 − 2 · ShapeRatio(0, (length_parent − offset_child)/(length_parent − length_base))).
- Rotate for phyllotaxis: a positive value turns each child about the parent axis from the previous one (a helix); a negative value alternates sides at 180° + Rotate (near-coplanar, the distichous look).
- RatioPower radius: r_child = r_parent · (l_child/l_parent)^RatioPower, capped at the parent's radius at the branch point. The trunk radius is length_trunk · Ratio · 0Scale.
- Taper (0 cylinder, 1 cone, 2 spherical end, 3 periodic; fractions allowed), Flare and Lobes.
- AttractionUp, a gravitropism weight: curve_up per segment = AttractionUp · declination · cos(orientation) / CurveRes. The paper applies it to sub-branches and beyond, not to the trunk and main branches. Its appendix uses −3 for weeping willow, 0.5 for quaking aspen and black tupelo, and 0.8 for California black oak.
- A pruning envelope. A point is inside when r/scale_tree < PruneWidth · ShapeRatio(8, ratio), where ratio runs from 0 at the tree top to 1 at the crown base and PruneWidthPeak is the height of the widest point as a fraction of the envelope. ShapeRatio(8, ratio) = (ratio/(1 − PruneWidthPeak))^PrunePowerHigh for ratio < 1 − PruneWidthPeak (above the widest point), and ((1 − ratio)/PruneWidthPeak)^PrunePowerLow otherwise (below it). The paper prints 1 − PruneWidthPeak in the second denominator as well. That makes the envelope jump at the widest point unless PruneWidthPeak is 0.5, so it is taken here as a misprint (our reading; Sapling uses PruneWidthPeak too). Branches are shortened and re-probed until they fit, not chopped, and PruneRatio blends the pruned and unpruned lengths.

Blender's Sapling add-on is not a faithful reference for these formulas. Its current `shapeRatio` uses 0.05 + 0.95r for the conical shape, it tests the pruning envelope with the horizontal distance only (the paper uses the full distance from the origin), it applies AttractionUp to the trunk as well, with the absolute value of the cosine term, and it has no 100^y flare ([`add_curve_sapling/utils.py`](https://raw.githubusercontent.com/blender/blender-addons/main/add_curve_sapling/utils.py), read in the second pass). Port from the paper.

**L-systems** are a compact encoding for topology and architecture rules, and open L-systems feed the environment back into growth (background: Měch & Prusinkiewicz 1996). Writing productions by hand for large trees is the bottleneck. Latent L-systems learn them from 150,000 tree geometries instead ([Lee, Li & Benes 2023](https://www.cs.purdue.edu/cgvlab/www/publications/Lee_2023_ToG)).

**Space colonisation** fills a crown envelope naturally. N attraction points mark free space, usually hundreds or thousands of them. Each point influences only the tree node closest to it, and only within the influence radius d_i. A node with points grows a new node at distance D in the direction n̂, the normalised sum of the unit vectors towards its points. A bias vector g for weight and tropisms can be added: ñ = (n̂ + g)/‖n̂ + g‖. A point is removed once a node comes closer than the kill distance d_k ([Runions et al. 2007](https://algorithmicbotany.org/papers/colonization.egwnp2007.pdf); **[verified]** in the second pass). The paper states no rule for choosing the three distances. Its figures use d_k = 2D and 20D, d_i = 8D for trees and 17D for shrubs (or no limit), and N from 375 to 12,000; a small d_k with many points gives dense twigs. Branch radii follow r^n = r1^n + r2^n with n usually between 2 and 3. The authors could not make strongly weeping trees this way. Species identity is weak, because the envelope does the work.

**Self-organisation** (Palubicki, Stava, Makowski) gives emergent, realistic crowns and a compact parameter set that can be fitted to data. It costs iterations and is harder to art-direct.

**Commercial tools** show which responses matter visually. The Grove simulates shade avoidance, gravitropism shade influence, lateral takeover, bending under own weight and branch drop ([CG Channel, Grove 3](https://www.cgchannel.com/2016/03/f12-ships-the-grove-release-3/); [Grove 5](https://www.cgchannel.com/2017/11/f12-ships-the-grove-release-5)). SpeedTree welds branch bases into the parent with spread segments, which makes a web where branches meet ([SpeedTree Subdiv](https://docs.unity3d.com/speedtree-modeler/manual/subdiv-generator-properties.html)), and uses forces for art direction ([SpeedTree forces](https://docs.unity.com/en-us/speedtree-modeler/10/forces)).

| Family | Take | Leave |
|---|---|---|
| Hallé–Oldeman / AMAP | model presets, axis categories, physiological age, stochastic bud fate | data-heavy calibration per field site |
| Weber & Penn | profile vocabulary, ShapeRatio as an optional envelope and a validation target, taper/flare/lobes | recursion as the growth engine |
| L-systems | typed module grammar for architecture rules (a node graph with production functions, not literal strings) | hand-written strings for whole trees |
| Space colonisation | free-space attraction as one environment signal; shyness gaps | envelope-driven identity |
| Palubicki / Stava / Makowski | metamer graph, shadow voxels, Borchert–Honda λ, shedding, shared grid for groups, calibration by simulated annealing or CMA-ES | nothing essential |
| SpeedTree / Grove | weld + spread junctions, forces, bending, branch drop | closed formats |
| ML (Li 2021; Latent L-systems) | later: photo-to-parameter initialisation | as the core (needs data, less control) |

Validation comes from forestry. Quantitative structure models (QSMs) such as TreeQSM are checked against destructive measurements ([USDA TreeQSM](https://research.fs.usda.gov/firelab/projects/treeqsm); [Lau et al. 2018](https://cifor-icraf.org/publications/pdf_files/articles/ALau1802.pdf)). TLS-derived QSMs badly miss thin branches: in one beech study, branch length was underestimated by about 75% at 45 m scan distance ([Springer](https://link.springer.com/article/10.1007/s10342-023-01651-z)). Per-order statistics from scans are therefore usable only for orders 1–3. Airborne lidar (in Sweden, Lantmäteriet's) gives crown height and width distributions per stand, but not branch structure.

## The 60–250 m band decides the look

### One ladder of representations, because nothing covers 2 m to 1 km

The literature and production practice agree on a ladder:

1. geometry near;
2. simplified geometry or billboard clouds mid-range (trees of **15–50 textured polygons** in [Fuhrmann et al. 2005](https://diglib.eg.org/items/f186ecb0-8e14-4f55-8a5c-1ea879aa100b/full));
3. image impostors far (octahedral atlases blend the nearest views, [write-up](https://smailikhappy.github.io/posts/Octahedral_imposters/));
4. an aggregate shading term very far ([Bruneton & Neyret 2012](https://diglib.eg.org/handle/10.1111/v31i2pp373-382)).

Unreal's Nanite Foliage replaces the ladder with voxels and assemblies; the Witcher 4 demo tree fell from 3.5 GB to about 29 MB. Epic itself discourages alpha-masked foliage for "a lot of overdraw" ([Epic: Nanite Foliage](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-foliage)). Nanite is Unreal-only and experimental, so Unity 6 keeps the ladder. The direction it shows is still the right one: opaque, tightly trimmed geometry plus aggregate representations.

### Alpha that survives distance: coverage-preserving mips and tight cards

Alpha-tested foliage thins with distance because averaged mip alpha drops below the cutoff. Castaño's fix runs offline:

1. Measure the base-level coverage at the cutoff A_r.
2. For each lower mip, find by bisection the cutoff a_r that gives the same coverage.
3. Scale that mip's alpha by A_r / a_r.

The target is always the base level's coverage, and A_r must be the alpha-test value the material uses ([Castaño](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/); **[verified]** in the second pass). NVTT implements it as `scaleAlphaToCoverage`. Its current source searches the scale directly, over 0–4 in ten bisection steps, and measures coverage with bilinear subsamples. That is a different search for the same result ([NVTT source](https://raw.githubusercontent.com/castano/nvidia-texture-tools/master/src/nvimage/FloatImage.cpp)). Hashed alpha testing is the runtime alternative: it keeps receding geometry with stable noise ([Wyman & McGuire 2017](https://research.nvidia.com/labs/rtr/publication/wyman2017hashed)).

The generator bakes coverage-preserving mips into every foliage atlas; there is no runtime cost. Unity's texture importer has the same idea built in (`TextureImporter.mipMapsPreserveCoverage` with `alphaTestReferenceValue`; background, not tried in this project), which is the fallback when the atlas ships without its own mip chain. The reference value must equal the material's clip threshold. It also stores a tight outline polygon (4–8 vertices) per atlas tile and cuts each card to it. The overdraw saving of 30–60% is a practitioner figure (E).

### Shading: translucency, crown normals, AO, and one tone across LODs

**Translucency.** Real-time leaf translucency is physically motivated ([Habel et al. 2007](https://www.cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT/)). The production form is Crysis's: a painted thickness map (128 × 128 in the example), double-sided leaves with their own back diffuse, hemisphere ambient, and AO from vertex alpha ([GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)). HDRP's Translucent type uses a thickness map and a Diffusion Profile ([HDRP docs](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/manual/Diffusion-Profile.html)).

**Crown normals.** A crown of cards with flat per-card normals shades as noise. Transferring normals from a half-sphere, ellipsoid or hull proxy, mixed at about 0.8, makes the crown shade as one volume ([UE forum](https://forums.unrealengine.com/t/spherical-normals-for-trees-blender/98732)). SpeedTree calls this Parent Puffiness. Its global anchor gives the spherical look ([SpeedTree docs](https://docs9.speedtree.com/modeler/doku.php?id=leaf_mesh_generator)).

The engine's normal for card vertex x is

n = normalise((1 − w)·n_card + w·normalise(x − c_crown) + β·ŷ)

where c_crown is the crown proxy centre, w ≈ 0.6–0.8 (lower on inner cards), ŷ is the up vector, and β is a small upward bias. n is clamped so no normal points below about −30°. Both faces of a card use the same normal, so no flipped backfaces appear. A leaf shader that flips the back-face normal by default must be set to keep it.

**One tone across LODs.** The normal blend, the AO (normalised depth from the crown hull, stored per vertex) and the albedo must be **identical in every LOD and in the billboard capture**. This single decision drives most of the "tone jumps at the switch" problem. Billboards must be lit dynamically from unlit albedo plus normals. SpeedTree's dynamically lit billboards match the 3D trees when tuned ([SpeedTree LOD](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail)). Per-instance tint must reach the billboard too, or distant trees look cloned.

### LOD transitions: bake area compensation, dither between levels

SpeedTree's best transitions are continuous: some leaf cards shrink away while the rest grow, vertices morph toward the next LOD, and alpha-to-coverage fades to the billboard ([SpeedTree LOD](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail)). Ghost of Tsushima's grass widens blades as fewer are drawn, which is the same area-compensation idea ([GDC Vault](https://gdcvault.com/play/1027214/contactUs)).

Common Unity vegetation shaders read no per-card LOD data; they support only the LODGroup's cross-fade (`LOD_FADE_CROSSFADE`). The generator therefore **bakes discrete, area-compensated LODs**:

1. Sort cards by an importance key (inner and occluded cards first, then random rank).
2. At LOD k, keep the top N_k cards.
3. Scale each survivor by s_k = √(A_total / A_kept), where A_total is the summed card area at LOD0 and A_kept is the summed area of the survivors. Interior survivors grow more than edge ones, so the silhouette stays stable.

Small outlying branches collapse to their centre line. Main-bend wind data stays identical in every LOD, and high-frequency flutter fades out.

Viewers on open ground often stand 150–250 m from tree lines, so the **60–250 m band is the most viewed** (E: an assumption about typical viewing, not a measurement). It deserves the most care: a mid LOD of larger clusters, or a billboard-cloud LOD of 15–50 planes, rather than an early flat billboard.

| Band | Representation | Shading | Transition |
|---|---|---|---|
| < 15 m | LOD0: trimmed cluster cards; crossed cards or leaf meshes on the silhouette; branches down to ~2 cm | a subsurface (translucent) foliage material with a diffusion profile; two-sided; crown-blended normals; vertex AO; per-cluster tint; full three-layer wind | dither cross-fade |
| 15–60 m | LOD1: ≈ 40–50% of cards, area-compensated, interior removed first | same materials; flutter faded with distance | short dither |
| 60–250 m | LOD2: ≈ 10–25% of cards as larger clusters, or a billboard cloud | same albedo, normals and AO; primary bend only | dither to the far billboard |
| > 250 m | billboard or impostor baked per tree | billboard brightness, backside and desaturation matched by A/B renders | cross-fade; billboards to several km |

The card shares per band are practitioner estimates (E). Hero-tree budgets of 10k–50k triangles at LOD0 are practitioner convention (E). With tens of thousands of trees in a scene, instance count in the 60 m–1 km band sets the frame cost, not LOD0 detail.

### Wind

The canonical real-time wind model is hierarchical: main bend of the whole plant scaled by height, branch bend, and leaf-edge flutter, with stiffness and phase in vertex colours ([GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)). The generator writes the masks for the three layers into the vertex colours (export contract below), so any vegetation shader that reads them can bend the tree without hand fixes. Phase is set per branch, not per card, so leaves stay on their branches while they sway.

## Recommended engine architecture

### Growth loop

```
input: profile P, seed, site {latitude, altitude, windE, θ_wind}, competitionHistory[], damageEvents[], targetAge or lifeStage
state: metamer graph G (node = internode + leaf slot + axillary buds incl. dormant bank), shared voxel grid V

for year in 1..A:
  V.reset(); V.addTerrain(); V.addNeighbours(competition(year)); V.addObstacles()
  for bud in G.activeBuds: V.castShadow(bud)                    # Δs = a·b^(−q)
  for bud in G.activeBuds: bud.Q = max(C − V.s(bud) + a, 0) · windSurvival(bud)
  G.basipetalSum()                                              # Q_node = Σ Q_children
  G.acropetalVigour(v0 = α·Q_root, λ = P.apicalControl(stage(year), k))   # Borchert–Honda
  for bud in G.activeBuds:
     fate = budFate(bud.pa_eff, tony(x), sideBias(φ), apicalDominance, light)   # grow / dormant / die
     if grow: n = n_pre(pa) + n_neo(v); emit GU of n metamers:
        internode = guLength(pa_eff, v) · baseEffect(j)
        dir = normalise(d_bud + ξ·d_opt(V) + η·GSA_vec[k] + w_photo·skyAsym + w_wind·leeward)   # ξ, η: Palubicki's weights
        lateral buds by phyllotaxis[k] (+ planarise[k]); sylleptic ones grow now
        at GU end: terminalFate[k] (continue | abort→relay | flower→1/2/n relays)
        pPolycyclic → second GU
  relativeVigour V_i = Q_i^κ / mean_top(Q^κ); suppressed shoots age; state machine alive→…→occluded
  cladoptosis; damageEvents(year) → break, promote relays, pollard, browse
  reiteration triggers (automatic threshold, adaptive light jump, traumatic, epicormic p)
  secondary growth: radius pass (Leonardo Δ with scars), Kozak taper below crown base
  bending pass: sag under subtree moment, correct toward GSA on young wood only
post: skeleton simplification (merge collinear internodes into splines), optional envelope pruning (W&P PruneRatio), stats for calibration
```

Groups and forest edges grow several trees in the same grid. Forest-edge asymmetry, crown displacement and shyness then come for free. Calibration fits the profile parameters to targets, as Stava did with simulated annealing (CMA-ES is an alternative, E). Stava's three distance terms (shape, geometry, structure) are a ready-made objective when a reference skeleton exists. Without one, the targets are:

- crown radius from the allometry tables;
- live crown ratio by context;
- height curve;
- insertion-angle histograms;
- Leonardo Δ at forks;
- silhouette and gap fraction against reference photos;
- lidar crown statistics.

### Species profile schema (outline)

Every leaf field carries `{value | range | curve, src: "S:<key>" | "s:<key>" | "E"}`.

```jsonc
{
  "id": "pinus-sylvestris", "version": 3, "names": {"sv": "tall", "en": "Scots pine"},
  "architecture": {
    "preset": "RauhI", "presetByStage": [{"stage": 7, "preset": "RauhI-flatTop"}],
    "K": 3,
    "categories": [ { "k": 1, "orientation": "orthotropic", "rhythm": "flush", "phyllotaxis": {"type": "whorl", "n": [4,8]},
                      "tony": {"type": "acro", "a": 2}, "sideBias": null, "syllepsis": 0.0,
                      "terminalFate": "continue", "pTerminalFlower": 0, "planarise": 0,
                      "guLength": {"curve": "..."}, "GSA": 0, "insertionAngle": {"mean": 45, "sd": 5, "src": "S:Mä97"} } ],
    "physAge": {"driftRate": 0.1, "baseEffect": 0.5}
  },
  "growth": { "apicalDominance": [...], "apicalControl": {"byStage": [...]}, "pPolycyclic": ..., "preNeo": {...}, "budBreakFraction": [...] },
  "light": { "Lmin": 0.15, "Vmin": ..., "nSuppressed": 3, "kappa": 1.5, "plasticity": 0.4, "wPhoto": ..., "shynessGap": [0.3,1.5] },
  "deadwood": { "suppressedToDeath": {"value": 7, "src": "s:Mä99"}, "deadPersistence": ..., "stubLength": ..., "occlusionYears": 40, "cladoptosis": 0.0 },
  "reiteration": { "automaticThreshold": ..., "pEpicormic": {"base": ..., "suppressed": ..., "stage9": ...}, "relaysOnTopBreak": [1,3] },
  "mechanics": { "delta": 2.0, "uniformStress": false, "Egreen": 8e9, "rhoGreen": 900, "kSag": ..., "kGrav": ..., "ovality": 0.2, "rMin": 0.003 },
  "stem": { "kozak": {"p": 0.2, "b": [0.42, 0.41, 1]}, "flare": {"lobes": [4,7], "height": "0.3-0.5*DBH", "amp": 0.4}, "lean": {"max": 10} },
  "bark": { "zones": [{"name": "plated", "d0": ..., "d1": ..., "half": "HT1(DBH)", "top": "HT2(DBH)", "src": "S:Wi21"}, {"name": "orange-flake"}], "materials": ["..."] },
  "foliage": { "type": "needle", "twigPrototypes": ["pine_tuft_A", "pine_tuft_B"], "LA_SA": {"value": 3400, "src": "S:PMC3851740"},
               "cohorts": [3,5], "LAD": {"beta": [3,2]}, "clumpingTarget": 0.55, "leafAngle": {"beta": [...]},
               "sunShade": {"scaleSun": 0.75}, "seasonal": {"autumn": null, "cones": {...}} },
  "lifecycle": { "stageAges": [...], "stagHead": [0.1,0.5] },
  "site": { "crownFormByLatitude": null, "windResponse": {"a": 0.3, "b": 0.3} },
  "calibration": { "crownRadius": {"a": ..., "b": ..., "src": "..."}, "liveCrownRatio": {"open": ..., "park": ..., "stand": ...},
                   "height": {"curve": "..."}, "multiStemP": 0.02 },
  "render": { "atlas": "pine_needles_2k", "lodCardShare": [1.0, 0.45, 0.18], "tint": {"hueVar": ..., "valVar": ...},
              "billboard": {"brightness": ..., "backside": ..., "desaturate": ...} }
}
```

### Mesher

The mesher sweeps a cross-section along Catmull-Rom spines with **parallel-transport frames**, which prevents twist. Ring count adapts to radius and curvature. Radius comes from the pipe and taper passes, modulated near the base by flare and lobes, and made elliptic by the ovality rule.

Junctions use **welds**: the child tube starts inside the parent, its first rings are projected onto the parent surface and blended over 1–2 parent radii. That reproduces SpeedTree's weld and spread. The branch collar adds 1.1–1.3 × the child radius locally. Narrow V-forks under about 30° get a bark-ridge crease and side "ears". These collar and fork values are E, because the Shigo and Mattheck sources were not read.

Bark UVs run U around the circumference with an integer repeat count, and V by arc length at constant texel density. They stay continuous through welds.

Twigs below about 2 cm become atlas-textured twig prototypes, instanced along surviving shoots. Leaf cards stay **unwelded**, one connected element each. Hero LOD0 can add crossed cards or leaf meshes on the crown silhouette.

### Foliage and LOD export contract

| Item | Contract | Why |
|---|---|---|
| Submeshes / materials per LOD | `<tree>_Leaves` (alpha clip **on**) and `<tree>_Bark` (alpha clip **off**), HDRP/Lit-style slots `_BaseColorMap` (+alpha), `_NormalMap`, `_MaskMap` | a converter can tell leaf from bark by material name or by alpha clip |
| Mask map packing | R metallic = 0, G AO, B leaf/subsurface mask, A smoothness | the HDRP mask-map layout |
| Foliage atlas | 2048² (hero 4096², E); albedo+alpha, normal, mask; **coverage-preserving mips**; per-tile tight outline | no thinning at 150 m; less overdraw |
| Vertex colour R | per-**branch** phase/variation (not per card) | leaves stay attached when swaying |
| Vertex colour G | AO from crown depth | one tone across LODs |
| Vertex colour B | leaf flutter mask (0 at petiole, 1 at tip; 0 on bark) | leaf flutter |
| Vertex colour A | height/bend mask, 0 at base → 1 at top | main bend |
| UV0.xy | atlas UVs; leaf-card **UV0.y 0 at stem → 1 at tip** | a flutter source for shaders that read UVs |
| Normals | generator's crown-blended normals, the same blend in every LOD | volume shading, billboard match |
| Prefab | pivot at trunk base; LODGroup with 2–3 mesh LODs, Fade Mode **Cross Fade**; area-compensated card reduction baked per LOD | dithered switches; the far billboard is baked by the host |

## Open gaps and papers worth fetching by hand

| Gap | What it blocks | Fetch |
|---|---|---|
| Authoritative model assignments for all 23 models and Nordic species (alder, willow, birch and aspen at species level) | presets for half the species | Hallé, Oldeman & Tomlinson 1978, ch. 3; Bell, *Plant Form*; Millet 2012, *L'architecture des arbres des régions tempérées*; the Polish 2020 paper on agro.icm.edu.pl (403 here) |
| True open-grown crown radius coefficients for oak, beech, birch, pine and spruce. Pretzsch et al. 2015 is now read: for these species its fits rest on forest plots, like the 2019 fits, so no measured solitary trees are in hand. The nearest sourced numbers are in the species section: both sets of widest-crown fits, stand means and plasticity ratios from German plots, and the urban fits | calibration targets for solitary trees | Hasenauer 1997, For. Ecol. Manage. 96:197–206 (open-grown trees in Austria; paywalled, no open restatement found); Jakobsons 1970 and the Heureka crown-width functions for Sweden; measurements of solitary pines, birches and oaks in Sweden, for which no source is known yet |
| Pine and spruce branch numbers, angles, diameters and death | whorl rules | Mäkinen & Colin 1998 (CJFR 28:1686) and 1999 (CJFR 29:1225); the coefficients of Mäkelä et al. 1997, which the paper does not print; Mäkinen et al. 2003, Forestry 76:525; Kantola & Mäkelä 2004/2006; Colin & Houllier 1992 |
| Birch crown ratio and height growth | birch calibration | Hynynen et al. 2010, Forestry 83; Skogforsk/SLU site-index curves |
| Growth constants that no paper prints: Palubicki's a, b, C, ξ, η and shedding threshold; ranges for Stava's 24 parameters; TreeSketch's supplementary table of ranges and defaults. The formulas themselves are verified | default growth constants | calibration against reference trees; TreeSketch supplementary material (not on algorithmicbotany.org); Pirk et al. 2012 for the light model Stava used |
| L-system and positional-information formalism | module grammar design | Prusinkiewicz & Lindenmayer, *ABOP*; Měch & Prusinkiewicz 1996; Prusinkiewicz et al. 2001 (algorithmicbotany.org unreachable here) |
| Apical dominance versus control magnitudes | λ and D_apical ranges | Brown, McAlpine & Kormanik 1967; Wilson 2000 full text |
| Light at the crown base of mature pine, spruce and birch; `L_min` for the species without a measured shade-leaf minimum. Shade-tolerance scores and seven measured minima are now in the light section | `L_min` per species | Kothari et al. 2025 data (Borealis, DOI 10.5683/SP3/OYURVJ; North American species); Ellenberg's relative light minima in print; Sprugel 1991 full text |
| Leaf angle distributions per species | card inclination Beta | Chianucci et al. 2018 Mendeley CSV; Pisek et al. 2013 (RLeafAngle) |
| LAI for Norway maple, alder, aspen, rowan and pedunculate oak; STAR per species. Birch, sessile oak, ash, sycamore, hornbeam, lime and beech are now filled | card counts, clumping targets | Bréda 2003 table; Stenberg 1995/1999 STAR values |
| Per-species Leonardo exponents, per-order length ratios | validation | Bentley et al. 2013 tables; Sone et al. 2009; Raumonen 2013 / Lau 2018 per-order data |
| Taper and bark-transition coefficients (Kozak's form is verified; no Nordic coefficients, and the 1988 paper itself is paywalled; Laasasenaho's pine volume function is read, his taper coefficients are not). The 375-tree Scots pine bark-transition study is now read (Wilms et al. 2021, bark section); it covers dense German stands of 64–84 years only | stem and bark rules | Kozak 1988, Can. J. For. Res. 18:1363; Laasasenaho taper (Finland); Stängle 2016/2018 coefficients; Luke birch rough-bark models; pine bark-transition heights for open-grown, old and Nordic pines; bark thickness above breast height |
| Root flare and root counts | flare lobes | Coutts 1983; Coutts, Nielsen & Nicoll 1999; Danjon; Silva Fennica root-plate appendix |
| Junction geometry (collar size, included bark) | weld parameters | Shigo, *A New Tree Biology*; Mattheck, *Body Language of Trees* |
| Ages per Raimbault/ARCHI stage for oak and beech; lime has only two data points (Campanella) | `stageAges` | Drénou ARCHI keys (INRAE HAL blocked here); Raimbault & Tanguy 1993 |
| Pollard and hagmarksträd form | Swedish pasture-tree presets | Jordbruksverket / Naturvårdsverket guidance on *hamlade träd* |
| Juniper and larch: a species-level architecture model, branching numbers, and juniper's height, age and bark. Their atlas facts, shade scores and the larch crown fits are now in the species sheets | two thinly covered species | Hallé, Oldeman & Tomlinson 1978 for the models; Swedish studies of juniper growth forms (column against spreading shrub) |
| Distance bands and budgets from shipped games; octahedral atlas details | LOD tuning | Brucks' shaderbits octahedral impostor article; Sanders GDC 2018 (Horizon); Unity *Book of the Dead*; Deussen 2002, Gilet 2005 and Remolar point/leaf-collapse papers |

## Conclusion

Species identity in this engine comes from development rules and light, not from crown curves. Once the metamer loop, shadow grid and Borchert–Honda allocation exist, the documented differences between beech and pine follow from a few profile fields: hollow interiors, deep shade-tolerant crowns, retrenched stag-headed oaks, and forest-edge trees with high crown bases kept after release. Those fields are λ over the life stages, shade threshold, branch orientation, shoot-end fate and dead-branch timings. Weber & Penn's shapes then serve as validation targets, and as art constraints when a designer needs them. Competition must be a history rather than a number. That is unusually relevant for open ground carved out of forest, because released stand trees never regain their lost crowns.

On the rendering side, the expensive, visible problem is not LOD0 fidelity. It is consistency across the 60–250 m switch into far billboards. Making crown-blended normals, crown-depth AO and per-instance tint invariant across LODs, and baking coverage-preserving mips, fixes more of the "fake at distance" look than any extra triangles near the camera. The biggest risk to realism is now data, not method: the Nordic branching and crown coefficients in the gap table. Hasenauer 1997 and the Mäkinen & Colin papers are the highest-yield fetches.
