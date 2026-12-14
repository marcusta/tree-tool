# Gap fill: missing numbers for Nordic/European tree species profiles

Scope: the numbers the procedural tree generator's species profiles still lack. The run used 25 tool calls. Several key sources could not be fetched: the TUM mediaTUM mirror and the Universidad de Chile mirror of Pretzsch et al. 2015 sit behind Anubis bot checks; ResearchGate, core.ac.uk and agro.icm.edu.pl returned 403; OUP Forestry served only the abstract. Each number below is labelled with how it was read:

- **[FT]**: I read the full text (the PDF was downloaded and run through pdftotext, or the HTML article was fetched).
- **[ABS]**: abstract or record page only.
- **[SNIP]**: search-engine snippet only. Treat it as unverified.
- **[EST]**: my best estimate, not sourced. The reasoning is given.

---

## 1. Hallé–Oldeman architectural model per species

### Takeaway
Two sources give usable assignments:
- Pfisterer (2000) is a German arboricultural paper that splits Rauh's model into Rauh I (candelabrum: Acer, Pinus, Populus) and Rauh II (irregular, fruit-tree shape: Quercus, Sorbus). It puts Fagus and Tilia in Troll and Picea in Massart.
- Millet, Bouchard & Édelin (1999) give the North American congeners: Betula, Populus and Fraxinus in Rauh; Fagus in Troll; Tilia as Troll evolving toward Rauh.

No source names a model for Alnus glutinosa or Salix caprea. Those two are estimates.

### Cited findings
- Pfisterer, "Modern models in tree architecture as a helpful tool for natural pruning", Mitt. Biol. Bundesanst. 370 (2000) [FT]. [PDF](https://www.arboritecture.org/pdf/pfisterer/modern-models-in-tree-architecture-as-a-helpful-tool-for-natural-pruning-pfisterer-2000.pdf)
  - **Massart (Abies type).** Regular tiers of plagiotropic branches on an orthotropic trunk. Examples: "Abies, Picea, Sequoia, Metasequoia, Cedrus, Taxodium, Taxus, Ginkgo, Ilex aquifolium".
  - **Rauh I (candelabrum, Acer–Pinus type).** Examples: "Pinus, Acer, Populus, except P. tremula, Quercus rubra". Lateral branches develop mainly at the shoot's top, which gives dense crown surfaces and bald inner parts.
  - **Rauh II (fruit-tree shape, Malus type).** Lateral buds sit in a spiral along the axis, and aged crowns are more or less polyarchic. Examples: "Quercus, except Q. rubra (Rauh I) and Q. palustris (Massart); Juglans, Crataegus, Sorbus".
  - **Troll (Fagus type).** All axes plagiotropic, and the crown is built by their superposition. Young trees may have a leader, and aged crowns are polyarchic. Genera: "Carpinus, Celtis, Fagus, Tilia, Ulmus … Tsuga".
  - **Scarrone (Aesculus type).** Young Aesculus grows by Rauh I like Acer and moves to Scarrone when adult. This is a template for "model changes with age".
- Millet, Bouchard & Édelin, "Relationship between architecture and successional status of trees in the temperate deciduous forest", Écoscience 6(2):187–203 (1999) [FT]. [PDF](https://www.arboritecture.org/pdf_uploads/millet/relationship-between-architecture-and-successional-status-of-trees-in-the-temperate-deciduous-forest--millet-bouchard-and-edelin-1999.pdf)
  - "Ulmus americana, Fagus grandifolia and Tsuga canadensis: Troll's model"
  - "Tilia americana: Troll's model, evolving toward Rauh's model"
  - "Betula populifolia, Populus tremuloides and Fraxinus americana: Rauh's model"
  - "Acer saccharum: model related to Koriba's model with sub-units corresponding to Rauh's model"
  - Temperate trees mostly follow unspecialised models with equivalent axes, "particularly Rauh's and Troll's models" (citing Oldeman 1973).
- A search snippet lists "ash, oak, pine, maple, and larch" as temperate examples of Rauh [SNIP]. Its origin is unclear.
- Not obtained:
  - The Polish 2020 table on agro.icm.edu.pl: HTTP 403.
  - The species list in Hallé, Oldeman & Tomlinson 1978 itself.

### Per-species table

| Species | Model | Basis |
|---|---|---|
| Pinus sylvestris | **Rauh** (Rauh I, candelabrum) | Pfisterer [FT] |
| Picea abies | **Massart** in Pfisterer [FT]. Note: other authors often call spruce Rauh; see the inferences below | Pfisterer [FT] |
| Betula pendula | **Rauh** | congener B. populifolia, Millet 1999 [FT]; species not stated |
| Populus tremula | **Rauh** [EST] | congener P. tremuloides is Rauh (Millet [FT]). Pfisterer explicitly takes P. tremula out of Rauh I without naming its model, which suggests Rauh II (irregular) |
| Alnus glutinosa | **Rauh** [EST] | monopodial, rhythmic, orthotropic branches with a persistent leader. Not sourced |
| Salix caprea | **Troll / Champagnat-like** [EST] | shrubby, sympodial, decurrent, often multi-stemmed. Not sourced |
| Sorbus aucuparia | **Rauh II** | Pfisterer [FT], genus level |
| Quercus robur | **Rauh II** | Pfisterer [FT], genus level ("Quercus except Q. rubra … Q. palustris") |
| Fagus sylvatica | **Troll** | Pfisterer [FT]; congener F. grandifolia, Millet [FT] |
| Fraxinus excelsior | **Rauh** | congener F. americana, Millet [FT]; the "ash" in the Rauh list is [SNIP] |
| Acer platanoides | **Rauh I** | Pfisterer [FT], genus. Millet [FT] sees Koriba-like behaviour in the adult A. saccharum, with Rauh sub-units |
| Tilia cordata | **Troll**, moving toward Rauh | Pfisterer [FT] (Troll); T. americana in Millet [FT] |

### Inferences
- **Picea conflict.** Massart means plagiotropic tier branches and Rauh means orthotropic branches. A spruce's first-order branches are plagiotropic, flattened and distichous-ish, so Massart (Pfisterer) fits the visible form better. This matches the Abies-like Massart tiers.
- **Generator mapping:**
  - Rauh I: monopodial leader, rhythmic whorls or pseudo-whorls, orthotropic laterals that repeat the trunk, branching concentrated at the shoot tops. Use for pine, Norway maple, young aspen and birch.
  - Rauh II: spiral laterals along the shoot, older crowns turning polyarchic through reiteration. Use for oak and rowan.
  - Troll: every axis plagiotropic; the "trunk" is a superposition of the arching bases of successive axes, which makes a decurrent, polyarchic crown. Use for beech and lime.
  - Massart: an orthotropic trunk with regular tiers of plagiotropic branches. Use for spruce.
  - Age switch: Rauh to polyarchic/decurrent once mature (oak, lime, Acer).

### Gaps
- No primary source for Alnus glutinosa or Salix caprea.
- No species-level (rather than genus-level) source for Betula pendula, Populus tremula or Fraxinus excelsior.
- The Hallé 1978 and Polish 2020 tables were not reachable.

---

## 2. Crown width vs DBH (open-grown and urban)

### Takeaway
Pretzsch et al. 2015 was not reachable: both full-text mirrors were bot-blocked. Two open MDPI papers that reuse the same Munich-led urban dataset give log-log crown radius coefficients for Tilia cordata, Acer platanoides, A. pseudoplatanus, Fraxinus excelsior and Aesculus. For broadleaves at DBH 30–50 cm they give a crown diameter of about 20–27 × DBH. No open-grown Nordic conifer or birch coefficients were found.

### Cited findings
- **Franceschi et al. 2022**, "Crown Shapes of Urban Trees…", Forests 13(5):748 [FT, HTML]. Urban trees in eight German cities. [MDPI](https://www.mdpi.com/1999-4907/13/5/748/html)
  - Model: ln(cr) = a + b·ln(dbh). cr is the crown radius in m; dbh is in cm.

  | Species | n | a | b | R² | Mean DBH (cm) | Mean height (m) | Mean crown radius (m) | Mean crown length (m) |
  |---|---|---|---|---|---|---|---|---|
  | Acer platanoides | 356 | −0.76 | 0.63 | 0.69 | 37.5 | 14.1 | 4.6 | 10.8 |
  | Acer pseudoplatanus | 245 | −0.53 | 0.54 | 0.46 | 37.8 | 15.6 | 4.3 | 11.9 |
  | Aesculus hippocastanum | 676 | −0.55 | 0.54 | 0.68 | 50.5 | 14.6 | 4.9 | 11.5 |
  | Fraxinus excelsior | 246 | −1.16 | 0.72 | 0.83 | 34.9 | 14.3 | 4.1 | 10.5 |
  | Tilia cordata | 1065 | −0.95 | 0.67 | 0.70 | 37.1 | 14.8 | 4.3 | 11.1 |

- **Dahlhausen et al. 2016**, "Tree Species and Their Space Requirements in Six Urban Environments Worldwide", Forests 7(6):111 [FT, HTML]. [MDPI](https://www.mdpi.com/1999-4907/7/6/111)
  - Model: ln(cr) = β0 + β1·ln(d).
  - Tilia cordata, Berlin: β0 = −0.0336, β1 = 0.4342 (r² = 0.236). Mean DBH 45.5 cm, mean cr 5.1 m.
  - Aesculus, Munich: β0 = −0.9663, β1 = 0.6431.
  - Height, Tilia: ln h = 1.6825 + 0.2868·ln d.
  - The paper says its data are a subset of Pretzsch's dataset.
- **Pretzsch et al. 2015**, UF&UG 14:466–479, doi:10.1016/j.ufug.2015.04.006 [ABS].
  - Covers 22 urban species with species-specific crown radius–diameter relations for open-grown conditions.
  - A snippet says the relations were fitted by 95% quantile regression, with a reference radius at d = 25 cm [SNIP].
  - The coefficients were not obtained. [Record](https://repositorio.uchile.cl/handle/2250/135852)
- **Hasenauer 1997**, For. Ecol. Manage. 96:197–206 [ABS]. 435 open-grown trees of 11 species in Austria, with equations for crown width, DBH, crown base height and taper. [ADS](https://ui.adsabs.harvard.edu/abs/1997ForEM..96..197H/abstract)
  - A snippet shows the row "Norway spruce and other coniferous trees" with values −0.323 and 0.6441. The column meanings are unknown [SNIP; do not use as-is].
- A snippet from Copenhagen urban Tilia data gives DBH 55 (±14) cm and crown diameter about 14 (±5) m at about 100 years, a ratio of about 25 [SNIP].

### Computed crown diameter / DBH ratios
I computed these from the Franceschi coefficients, with CD = 2·exp(a)·dbh^b:

| Species | CD at DBH 30 cm | CD/DBH | CD at DBH 50 cm | CD/DBH |
|---|---|---|---|---|
| Acer platanoides | 8.0 m | 26.6 | 11.0 m | 22.0 |
| Acer pseudoplatanus | 7.4 m | 24.6 | 9.7 m | 19.5 |
| Fraxinus excelsior | 7.3 m | 24.2 | 10.5 m | 21.0 |
| Tilia cordata | 7.6 m | 25.2 | 10.6 m | 21.3 |
| Tilia cordata (Dahlhausen, Berlin) | 8.5 m | 28.2 | 10.6 m | 21.1 |
| Aesculus | 7.2 m | 24.1 | 9.5 m | 19.1 |

### Inferences
- The two Tilia models agree within 1 % at DBH 50 cm. That supports using the Franceschi coefficients as "urban/park free-growing" defaults.
- CD/DBH falls with size because b is below 1.
- These are urban means, not the maximum open-grown envelope. Pretzsch's 95 % quantile would sit higher, perhaps +20–30 % [EST].
- **Conifers and birch [EST]**, from typical forest-mensuration experience:
  - Open-grown Scots pine and Norway spruce: CD/DBH about 15–20 at DBH 30 cm.
  - Stand-grown: about 10–14.
  - Open-grown birch: about 18–22.
  - Oak and beech open-grown: about 22–28, similar to or above the broadleaves above.
- **Generator mapping:** `crownRadius_m = exp(a) * dbh_cm^b`, with the table above for Acer, Fraxinus and Tilia. Add a `growthContext` multiplier: open/park 1.0 (urban mean), solitary maximum about 1.25, closed stand about 0.6–0.7 [EST].

### Gaps
- Pretzsch 2015 coefficients for the other species, including Quercus, Fagus, Betula, Pinus and Picea.
- Hasenauer 1997 table.
- Any Nordic open-grown crown width model. Sharma et al. 2017 (Scots pine, Czech, Trees 31) is stand-grown; [Springer](https://link.springer.com/article/10.1007/s00468-017-1593-8) [ABS].

---

## 3. Scots pine and Norway spruce branching

### Takeaway
Scots pine has about 6–7 whorl branches at breast height in 27–32-year-old managed trees. The count peaks 2–4 m above ground and is about 2 lower in old stands. The number of branches in a new whorl rises with that year's leader length. Branches start at about 45° from the stem above and become more horizontal as the whorl ages. For Norway spruce, no per-whorl numbers could be read: the Mäkinen et al. 2003 Forestry paper was abstract only.

### Cited findings
- **Mäkelä, Vanninen & Ikonen 1997**, "An application of process-based modelling to the development of branchiness in Scots pine", Silva Fennica 31(3):369–380 [FT]. [PDF](https://silvafennica.fi/pdf/5632)
  - **Number of new branches per whorl.** P(n_br > n) = 1/(1 + exp(a_n + b·Δh)), where Δh is the leader length. It was fitted on the 10 topmost whorls of 8 dominant trees. The paper does not print the coefficients.
  - **Branch mortality.** N_i = N0(Δh)·e^(−k·i), with k = 0.015 per year (i is whorl age). N0 is linear in leader length.
  - **Branch angle.** "Insertion angle … initially set to 45° + δ, δ ~ N(0, 5°)". The angle "is assumed to increase with whorl age … following a saturating function". Read from the page image, with i the whorl age in years: α(i) = 45° + 90° · (i − 1) / (30 + i − 1).
  - **Compass angles.** Branches are placed at even intervals round the stem, with a 30° clockwise shift between the first branches of consecutive years. An earlier note here said random, which is wrong.
  - **Shedding.** Young trees shed dead branches after about 8 years (citing Kellomäki et al. 1992). Older trees keep them longer: the time before shedding grows linearly with tree age.
- **Duursma 1998**, "The crown form of Scots pine (Pinus sylvestris L.)", student thesis, Wageningen [FT, page images]. 38 trees of 4 to 12 years on the Veluwe. [PDF](https://edepot.wur.nl/180457)
  - **Side shoot over leader shoot.** 0.635 ± 0.100 (398 shoots). It did not depend on site, growth rate or tree age. A denser unthinned stand had 0.585 ± 0.106.
  - **Angle of one-year branches.** 74.4° − 1.00° per cm of shoot length, R² 0.30, n = 136, shoots of about 16 to 38 cm. The mean over branches of all ages is 51 to 52°, with no trend with length.
  - Whorls of "ca. 4-7". Side shoots were equally long on all sides of the stem.
- **Kuuluvainen, Kanninen & Salmi 1988**, Silva Fennica 22(2):147–161 [FT, page images]. 12 eight-year-old trees, planted 1.5 × 0.75 m apart, Punkaharju. [PDF](https://silvafennica.fi/pdf/5347)
  - Height 273 ± 33 cm, crown width 170 ± 17 cm (132 to 198), 9.4 ± 1.3 branches per whorl (6.4 to 10.8), all shoots together 110.6 ± 36.2 m (46.7 to 175.5).
  - Branch inclination from straight up, by whorl from the top: 57.0, 74.2, 89.6, 93.5, 81.9°. Compass bearings uniform.
- **Mäkinen & Colin 1999**, Predicting the number, death and self-pruning of branches in Scots pine [ABS]. 229 trees, 19 Finnish thinning trials. [AGRIS](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)
  - The number of new branches is "closely connected to the height increment of the current year, slightly modified by h/DBH".
  - The probability that a branch is alive depends on its age, tree age, h/DBH and its relative diameter in the whorl.
- **Mäkinen & Colin 1998**, CJFR 28:1686–1696, branch angle and diameter models [ABS, title only].
- Mean branches per whorl at breast height in 27–32-year-old Scots pine: 7.2 (trial group 1) and 6.1 (group 2) [SNIP, Mäkinen thinning paper on ResearchGate]. [Link](https://www.researchgate.net/publication/248427711_Evaluation_of_models_for_branch_characteristics_of_Scots_pine_in_Finland)
- Björklund 1997: branches per whorl peak 2–3 m above ground, then fall toward the apex [SNIP, cited secondarily].
- Whorl spacing and knots per whorl both rise with site index and peak at 2–4 m stem height [SNIP].
- Stands 22–76 years old had on average two more branches per whorl than stands 108–173 years old [SNIP].
- **Norway spruce.** Mäkinen, Ojansuu, Sairanen & Yli-Kojola 2003, Forestry 76(5):525–546 [ABS].
  - 677 trees, Finland and northern Sweden.
  - Models for crown ratio, self-pruning ratio, living and total branches per whorl, branch diameters and branch angle.
  - No values were obtained. [OUP](https://academic.oup.com/forestry/article-pdf/76/5/525/6746619/cpg049.pdf)
- Another spruce snippet: the mean branching angle falls as branching order rises [SNIP].

### Inferences and estimates
- Scots pine whorl branches: 4–8, mode about 5–6 in the upper crown, rising to 6–7 at 2–4 m height [sourced range plus EST for the upper crown]. Interwhorl branches: practically none in pine [EST; pine forms nearly only whorl branches].
- Pine insertion angle: about 45 ± 5° at formation, widening to about 70–90° in older whorls. Lower dead branches are near horizontal to slightly drooping [the start value is FT; the end value is EST, because the saturating curve could not be read].
- Norway spruce [EST, from general literature knowledge, not verified this session]:
  - Whorl branches: 4–7.
  - Interwhorl branches: 5–15 per annual shoot, much thinner than whorl branches.
  - Whorl branch angle about 60–80° from vertical, drooping toward 90–110° low in the crown.
- Branch diameter vs stem [EST]:
  - Pine: thickest whorl branch about 0.10–0.15 × stem diameter at that height.
  - Spruce: about 0.08–0.12 × stem diameter.
- Leader increment [EST]:
  - Scots pine on a fertile site: about 0.4–0.7 m/yr at ages 10–30, falling to about 0.1–0.2 m/yr after 80 years.
  - Spruce: about 0.3–0.6 m/yr in youth, with a similar decline.
- **Generator mapping:**
  - `whorlBranchCount = clamp(round(2 + 6*leaderLen_m), 3, 9)`, with a ±1 random term. This is an estimate shaped like Mäkelä's linear N0(Δh).
  - `branchAngleDeg = 45 + N(0,5)` at birth, rising toward 75–85 over about 10 whorls (pine). Spruce starts at about 60 and droops further.
  - Branch survival: `exp(-0.015*age)` per year (pine).
  - Dead stubs stay about 8 years in young trees and longer with age.

### Gaps
- Coefficients a_n and b (Mäkelä 1997, not printed in the paper).
- Spruce whorl and interwhorl numbers (Mäkinen 2003, Colin & Houllier 1992, Kantola & Mäkelä 2004/2006 not reached).
- Branch-to-stem diameter ratios from Mäkinen & Colin 1998.

---

## 4. Live crown ratio

### Takeaway
I could compute only urban broadleaf values (Franceschi 2022, ratio of means): Acer platanoides 0.77, A. pseudoplatanus 0.76, Fraxinus 0.73, Tilia 0.75. No sourced managed-forest values for pine, spruce or birch were found.

### Cited findings
- Crown length / height from the Table 1 means in [Franceschi et al. 2022](https://www.mdpi.com/1999-4907/13/5/748/html) [FT]: Acer platanoides 10.8/14.1; Fraxinus 10.5/14.3; Tilia 11.1/14.8.
- Mäkinen et al. 2003 model crown ratio for Norway spruce, but the values were not obtained [ABS].

### Inferences
- **[EST] Managed Fennoscandian stands:**
  - Scots pine 0.30–0.45.
  - Norway spruce 0.50–0.70; spruce keeps a long crown.
  - Birch 0.35–0.50.
  - All open-grown: 0.8–1.0; spruce reaches the ground.
- **Generator mapping:** `liveCrownRatio` as a profile default by growth context: open 0.85–1.0, park 0.75, stand values as estimated above.

### Gaps
- Sourced Nordic stand values.

---

## 5. Bark transitions

### Takeaway
Scots pine's rough-bark height correlates strongly with diameter and age: r = 0.95 with diameter, and R² = 0.93 for a diameter-plus-age model. The absolute heights in metres were not in the accessible text. A dedicated 375-tree study defining transition heights HT1 and HT2 exists but was not readable. For birch I found only qualitative descriptions.

### Cited findings
- **Sydorenko et al. 2019**, Forestry and Forest Melioration 135:149–156, Ukraine [ABS page]. [Link](http://forestry-forestmelioration.org.ua/index.php/journal/article/view/242)
  - Rough-bark height vs diameter: r = 0.95. Vs stand age: R² = 0.81. Model on diameter and age: R² = 0.93.
  - Variability 25–51 %.
  - Bark thickness at the transition: 0.5–1.6 mm. One metre below it: 2–4 mm.
  - Near-root bark is 10–15 times thicker than bark in cracks.
- "Bark Thickness and Heights of the Bark Transition Area of Scots Pine": 375 trees, with transition heights HT1 and HT2, DBH and crown base [SNIP]. [RG](https://www.researchgate.net/publication/355208825_Bark_Thickness_and_Heights_of_the_Bark_Transition_Area_of_Scots_Pine)
- Birch: older silver birch have darker, fissured bark at the base, and "the pattern may extend several metres up the trunk in older trees" [SNIP, horticultural sources, low quality]. Downy birch has less fissured bark [SNIP].

### Inferences
- **[EST]**:
  - Pine rough plated bark reaches about 20–40 % of tree height in mature trees, often roughly up to the base of the live crown, with a thin orange flaky zone above.
  - Young pine under about 10 cm DBH is plated only in the lowest 0.5–1 m.
  - Silver birch black rough base reaches about 1–3 m at DBH 25–35 cm and grows with DBH. It is absent under about 10 cm DBH.
- **Generator mapping:**
  - `barkRoughHeight = k * DBH_cm` (pine k ≈ 0.15–0.25 m/cm, capped at crownBase) [EST].
  - Blend zone 0.5–1 m wide, which matches the 1 m thickness drop in Sydorenko.
  - Birch: `blackBaseHeight ≈ 0.06–0.1 m/cm * max(0, DBH−8)` [EST].

### Gaps
- Metre values for both species.
- No Finnish (Laasasenaho-type) bark-height model was reached.

---

## 6. Root flare and lateral roots

### Takeaway
No numeric root count vs DBH was obtained. A Silva Fennica appendix has a DBH-based equation for the number of first-order lateral roots at the root-plate perimeter (0.5 m from the stump) for spruce, pine and birch, but only its definition was visible [SNIP]. Two qualitative points are sourced: pine relies on a taproot and sinkers, and spruce on thickened proximal laterals.

### Cited findings
- A Silva Fennica appendix defines n, the number of main lateral roots at the root-plate perimeter 0.5 m from the stump edge, as a function of DBH in mm. Root-plate area comes from stump diameter. The coefficients were not visible [SNIP].
- In mixed boreal stands, half of the Pinus sylvestris had developed a taproot, while Picea abies showed pronounced secondary growth of proximal roots [SNIP; Kalliokoski et al., coarse root architecture]. [RG](https://www.researchgate.net/publication/255583113_Coarse_Root_Architecture_of_Three_Boreal_Tree_Species_Growing_in_Mixed_Stands)
- Norway spruce root review: about 5–10 vertical structural roots [SNIP]. [RG](https://www.researchgate.net/publication/222514472_Growth_and_development_of_the_root_system_of_Norway_spruce_Picea_abies_in_forest_stands_-_A_review)
- Suppressed Scots pine: lateral roots are minor for anchorage, which rests mainly on the taproot and sinkers [SNIP].

### Inferences
- **[EST]** Visible major laterals at the flare:
  - Spruce 5–9, strong, shallow, with a pronounced buttress flare.
  - Pine 4–7, weaker flare.
  - Birch 4–6.
  - Oak 5–8.
  - Beech 5–8, with a strong buttress flare.
- **[EST]** Flare height about 0.5–1.0 × DBH for spruce and beech, and 0.3–0.5 × DBH for pine and birch.
- **Generator mapping:** `rootFlareCount` and `rootFlareHeight = f * DBH`, using the ranges above as [EST] defaults.

### Gaps
- All coefficients: the Silva Fennica appendix, Nicoll, Coutts, Danjon and Štofko were not reached.

---

## 7. Branch orders from TreeQSM / TLS

### Takeaway
Nothing usable was obtained.

### Cited findings
- TLS-based QSMs badly miss thin branches. In a beech study, cumulative branch length was underestimated by about 75 % at 45 m scan distance and volume overestimated by up to 539 % [SNIP]. [Springer](https://link.springer.com/article/10.1007/s10342-023-01651-z)
- Older TreeQSM versions do not reconstruct higher-order branches well [SNIP].

### Inferences
- Any per-order counts from TLS undercount orders above 3. Use them only for orders 1–3.
- **[EST]** Order counts:
  - Mature broadleaves: 5–7 orders, about 3–4 of them structural.
  - Conifers: 3–4.

### Gaps
- Lau et al. 2018, Raumonen, Bentley 2013 and Disney per-order tables were not reached in this budget.
