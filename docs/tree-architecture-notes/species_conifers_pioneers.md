# Species architecture profiles: Nordic conifers and pioneer broadleaves

Scope: Pinus sylvestris, Picea abies, Betula pendula / B. pubescens, Populus tremula, Alnus glutinosa, Salix (S. caprea, S. alba / S. × fragilis), Sorbus aucuparia; Juniperus communis and Larix decidua only in passing. The aim is data sheets that can drive a procedural tree generator.

**How to read the values.** Every value in a "Cited Findings" list has a source. Values marked **[approx]** in the tables or Inferences come from general dendrology knowledge and were **not verified in this session**. Treat them as starting values to tune by eye, not as facts.

**Research limits (applies to the whole file).** About 17 search and fetch calls were made. I read four European Atlas of Forest Tree Species chapters in full: Pinus sylvestris, Picea abies, Populus tremula and Sorbus aucuparia. The Betula and Alnus chapter PDFs were too large to fetch. I did not reach full texts of Mäkinen & Colin or Kantola & Mäkelä, so I have no model coefficients. Swedish sources (SLU, Skogforsk, Den virtuella floran) were not fetched.

---

## Summary table (per species)

| Parameter | Scots pine | Norway spruce | Silver birch (B. pendula) | Downy birch (B. pubescens) | Aspen | Black alder | Willows (S. caprea / S. × fragilis, S. alba) | Rowan |
|---|---|---|---|---|---|---|---|---|
| Mature height, typical (max) | 23–27 m (>40) [JRC] | up to 50–60 m [JRC]; Sweden typically 25–35 [approx] | 15–25 m (rarely 30) [JRC birch page] | slightly lower than B. pendula, 15–20 [approx] | up to 30 m exceptionally [JRC] | ~12–15 m typical, 16 m at age 14 on a good site [IFAS; USDA] | crack willow 10–25 m (sources differ) [vdberk; Wildlife Trusts]; S. caprea 3–10 [approx] | 15–20 m on good sites, else a bush [JRC] |
| Max DBH | 0.5–1 m [approx] | up to 150 cm [JRC] | 0.4–0.6 [approx] | 0.4 [approx] | rarely up to 1 m [JRC] | 0.4–0.6 [approx] | 1 m+ pollards [approx] | 0.3–0.4 [approx] |
| Max age | 400+ years; one Lapland tree >750 [JRC] | normally 200–300 years [JRC]; clonal "Old Tjikko" ~9550 years by root re-sprouting [JRC] | commonly 90–100 years, rarely 150 [JRC]; FLS gives 120 | ~same [approx] | 50–100 years per stem; clones thousands of years [JRC] | 100–150 [approx] | pollards up to ~1000 years (UK) [treeguideuk] | usually <100 years [JRC] |
| Growth model | monopodial, rhythmic whorls; Rauh's model [approx] | monopodial, rhythmic whorls; Rauh [approx] | monopodial leader with sympodial tendency in old age [approx] | as B. pendula, more upright | monopodial leader, near-perpendicular branches [JRC] | strong single leader when young, arched crown when old [Wikipedia; Claessens] | sympodial, decurrent, multi-stem [approx] | monopodial when young, then decurrent / multi-stem [approx] |
| Crown when young → mature → old | cone → rounded / ovoid → flat-topped umbrella, high crown [approx] | narrow cone → broad column; upper branches ascend, lower ones droop [JRC] | open, narrow pyramid → ovoid with drooping twigs [Portland] | more upright, denser, no pendulous shoots [Teagasc] | cone-pyramid [JRC] → irregular, narrow | pyramidal / oval → arched, crooked branches [IFAS; Wikipedia] | crack willow: round crown on a few heavy boughs, spreading, multi-trunk [vdberk; HBRC] | narrow crown [JRC] → rounded, open |
| Bark | upper stem reddish-orange; lower stem furrowed brown / grey-brown, deeply fissured [JRC] | orange-brown [JRC]; reddish-grey with thin scales [approx]; resin drops [JRC] | silvery white, peeling; black, deeply fissured at the base with age, diamond fissures [Woodland Trust; RHS] | smooth, dull white to pale brown, not fissured [Woodland Trust; Portland] | greenish-grey, smooth, diamond lenticels [JRC] | dark brown, furrowed [IFAS] | crack willow: deep criss-crossed ridges [treeguideuk] | smooth grey-brown, greyish [JRC] |
| Foliage | needles in pairs, 5–7 cm, blue-green to grey-green, kept 2–6 years [JRC] | needles 1–2.5 cm [JRC, truncated]; dark green, kept 5–10+ years [approx] | small triangular leaves, light and airy [approx] | ovate leaves, hairy twigs [Portland] | round-ovate leaves, 5–7 cm, coppery in spring, golden yellow in autumn [JRC] | dark green, no shade leaves [Claessens] | narrow leaves (S. alba silvery) [approx] | pinnate leaves 10–25 cm, 9–19 leaflet pairs (usually 15), orange in autumn [JRC] |
| Fruit / cones | cones 5–8 cm, conic-oblong [JRC] | hanging cylindrical cones, 12–15 cm [JRC] | catkins | catkins | male catkins 5–10 cm; female catkins 10–12 cm when ripe [JRC] | small woody "cones" kept over winter [approx] | S. caprea: silver catkins in early spring [approx] | scarlet pomes ~1 cm that stay through winter [JRC] |
| Self-pruning | good in stands [approx; Mäkinen & Colin modelled it] | poor: keeps dead branches [approx] | good in stands [approx] | good | good [approx] | very early [Claessens] | poor | moderate [approx] |
| Multi-stem / suckers | rare | rare; layering at the treeline (Old Tjikko) [JRC] | stump sprouts [approx] | stump sprouts, multi-stem in the north [approx] | **root suckers, clones** [JRC] | **strong stump sprouting when young** [Euforgen] | multi-trunk, pollards [HBRC] | multi-stem from browsing; root clones on pioneer sites [JRC] |

---

## 1. Growth model, apical control and crown change with age

### Takeaway
The conifers grow by a strong leader that puts out rhythmic annual whorls: an excurrent, cone-shaped crown. Scots pine loses apical control in old age and gets a flat crown. Spruce stays conical. Its branch form varies between three regional types: comb, brush and plate. The pioneer broadleaves start excurrent (aspen, alder and birch have pyramidal young crowns) and become decurrent, arched or irregular with age. Willows and rowan are the most sympodial and multi-stemmed.

### Cited Findings
- Spruce crown: "regularly conic, columnar, with whorled, short and stout branches"; the upper branches ascend and the lower ones droop. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Spruce is shade-tolerant. It can survive decades under a closed canopy and grows fast after 5–10 years. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Spruce branching types (Gruber 1990): **Kammfichte** (comb, also called Hängefichte: hanging secondary branchlets), **Bürstenfichte** (brush, also called Pyramidenfichte: short, brush-like branchlets) and **Plattenfichte** (plate, also called Spitzfichte: horizontal branches, mainly in mountains). Plate spruces with very short branches and narrow crowns ("column forms") occur at high elevations. — [waldwissen.net](https://www.waldwissen.net/de/lebensraum-wald/baeume-und-waldpflanzen/nadelbaeume/die-fichte-picea-abies); [LWF Bayern, Die Fichte](https://www.lwf.bayern.de/mam/cms04/boden-klima/dateien/w80_aas__die_fichte__picea_abies___verwandtschaft__morphologie_und_%C3%96kologie.pdf); [Austria-Forum](https://austria-forum.org/af/AustriaWiki/Gemeine_Fichte)
- Comb and brush spruces generally grew better than plate spruces (Sylvén, Rubner); Schmidt (1952) studied whether the types are inherited. — [Schmidt 1952, Silvae Genetica](https://www.thuenen.de/media/institute/fg/PDF/Silvae_Genetica/1951_1952/Vol.1_Heft_3/01_3_81.pdf)
- Young Norway spruce: branching angles of about 40–70°, depending on branching order and on where the growth unit sits on its parent. — [Crown architecture of young Norway spruce (2019)](https://bioresources.cnr.ncsu.edu/resources/crown-architecture-and-structural-development-of-young-norway-spruce-trees-picea-abies-karst-a-basis-for-more-realistic-growth-modelling/)
- Spruce higher-order branching: the number and length of internodal laterals rise with the length of the parent shoot. — [Formalization of crown structure in Norway spruce (agris)](https://agris.fao.org/search/fr/records/6471e5372a40512c710e8376)
- Young spruces have narrow conic crowns; older ones are broadly columnar, with a thinning crown and dying lower branches. Secondary branchlets typically droop. — [Wikipedia, Picea abies](https://en.wikipedia.org/wiki/Picea_abies)
- Aspen: light branches stand "rather perpendicular", giving a conic-pyramidal crown. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)
- Black alder: young trees grow upright with a main axial stem; older trees develop an arched crown with crooked branches. — [Wikipedia, Common alder](https://en.wikipedia.com/wiki/Common_alder)
- Black alder stem: generally straight and without forks; branches are small because the tree makes no shade leaves; natural pruning starts very early (Claessens et al. review). — [Claessens poster, ULiège](https://orbi.uliege.be/bitstream/2268/3335/1/PST_08_008.pdf)
- Silver birch: fine branches droop; the crown is open and pyramidal. Downy birch is more upright, and shoots on young downy birches are never pendulous. — [Portland birch sheet](https://www.portland.gov/trees/get-involved/documents/betula-birches/download); [Teagasc](https://teagasc.ie/?p=128258)
- Crack willow: a round crown, usually formed from a few heavy boughs; elsewhere described as a spreading crown with multiple trunks. — [van den Berk](https://www.vdberk.co.uk/trees/salix-fragilis/); [HBRC NZ](https://www.hbrc.govt.nz/environment/pest-control/pest-hub/pests/pest/186?group=24)
- Rowan: slender, with a narrow crown; can stay a bush on poor sites. — [JRC Atlas, Sorbus aucuparia](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf)

### Inferences
- Hallé–Oldeman models **[approx, not verified]**:
  - Pine, spruce and larch: Rauh's model (monopodial, rhythmic, orthotropic branches).
  - Birch and alder: usually listed under Rauh or Troll-like behaviour in old age.
  - Willow and rowan: effectively sympodial in mature form.
  - For the generator, a per-species "apical control vs age" curve fits better than a fixed model.
- Scots pine age stages **[approx]**:
  - 0–30 yr: a regular cone, with branches on the full stem when open-grown.
  - 30–80 yr: an ovoid crown, rising in stands.
  - 100+ yr: a flat or umbrella top with a few heavy, sinuous, near-horizontal limbs high on a bare stem.
  - This flat old crown is the best-known Nordic pine silhouette, but the JRC chapter does not describe it.
- Comb spruce (hanging curtain branchlets) dominates the Swedish lowland and boreal look **[approx]**. In Lapland and the uplands, narrow column-like spruces (plate / "Spitzfichte" forms, snow adaptation) are common.
- Silver birch weeping: the twigs (not the main limbs) hang in curtains from ascending-then-arching branches. It grows stronger with age and is weak in young trees **[approx]**.

### Gaps
- No primary source found for the Hallé–Oldeman classification of each species.
- No quantified apical-control or decurrence metric for the broadleaves.

---

## 2. Branching: whorls, counts, angles, length profile

### Takeaway
For pine, published Finnish models tie the number of new whorl branches to that year's height increment, with fewer branches in dense stands. Exact counts and coefficients sit behind paywalls (Mäkinen & Colin 1998/1999). Spruce branch angles run about 40–70°. The broadleaves have scattered (alternate) branching with no whorls.

### Cited Findings
- Scots pine branch number model (19 thinning experiments, southern and central Finland): the number of new branches at the stem apex is closely tied to the current year's height increment, slightly modified by the h/DBH ratio. Branch survival depends on branch age, tree age, h/DBH and the branch's relative diameter within its whorl. — [Mäkinen & Colin 1999, CJFR 29(8), agris record](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)
- Branch angle and diameter of Scots pine can be predicted from usual tree measurements and stand structure (model exists; coefficients not retrieved). — [Mäkinen & Colin 1998, CJFR 28:1686–1696, Luke](https://jukuri.luke.fi/items/79d34196-d798-426d-ac1c-2373616da3db/full)
- Young pines in dense stands form fewer new branches at the apex. Living branches per whorl and per tree fall as stand density rises. — [Kellomäki & Tuimala 1981, via search abstract](https://libmast.utm.my/Record/doaj.art-b8d85905a91145059ec9d42fc634398c)
- Pines aged 17–26 years formed more branches around the apex on fertile sites than on poor sites. — [Kellomäki 1990, Luke](https://jukuri.luke.fi/bitstream/10024/522061/1/951-40-0526-0.pdf)
- Spruce: whorled, short, stout branches [JRC]; branching angle 40–70° depending on order and position [bioresources 2019]; interwhorl laterals rise with parent shoot length [agris]. Sources as in section 1.

### Inferences
- Starting values **[approx, tune visually]**:

| Parameter | Scots pine | Norway spruce |
|---|---|---|
| Branches per whorl | 4–6 (more on vigorous, open-grown trees) | 4–7, plus 0–10 small interwhorl branches per annual shoot (interwhorl branches are frequent in spruce) |
| Branch angle, young / upper crown | 50–70° | ascending branches in the upper crown |
| Branch angle, mid crown | 70–90° | near horizontal, with hanging 2nd-order twigs in comb forms |
| Branch angle, old lower limbs | 90°+, drooping then upturned at the tip | drooping, with the tip turned up |
| Longest branches | lower third of the live crown in open-grown trees | at the crown base (cone profile) |
| Live branch diameter | rarely more than about 1/3 of stem diameter at insertion | thinner relative to stem than pine |
| Orders | 3 | 4 |

- Broadleaf branching **[approx]**:
  - Birch: about 3–4 branch orders, long whippy shoots; silver birch twigs hang.
  - Aspen: few, rather thick, near-perpendicular limbs with short shoots, giving a sparse crown.
  - Alder: small, near-horizontal branches set regularly along a straight stem in youth.
  - Rowan: steep ascending limbs, few orders.
  - Willow: many long straight shoots from a few big boughs; pollards carry a "head" of rods.

### Gaps
- No sourced numeric branches-per-whorl for pine or spruce, and no interwhorl counts. The 1999 abstract does not give the numbers. Fetching the Mäkinen & Colin full text (DOI 10.1139/cjfr-29-8-1225) would close this.
- No Kantola & Mäkelä spruce crown-model values retrieved.

---

## 3. Shoot growth, size, crown ratio, longevity

### Takeaway
Size and age data are well sourced (JRC Atlas). Leader increments and Swedish open-grown vs stand-grown crown ratios were not found in this session.

### Cited Findings
- Scots pine: 23–27 m on average, can exceed 40 m; lives 400+ years; a Lapland tree is >750 years old. — [JRC Atlas, Pinus sylvestris](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)
- Norway spruce: up to 50–60 m with a trunk up to 150 cm in diameter; normally 200–300 years old; flowers from 20–30 years of age (up to 40 years in dense stands). — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Silver birch: 15–25 m, exceptionally 30 m; commonly 90–100 years, rarely 150 [JRC]. RHS gives up to 25 m. Forestry and Land Scotland gives up to 24 m and a lifespan of 120 years. — [JRC silver birch](https://forest.jrc.ec.europa.eu/en/european-atlas/qr-trees/silver-birch); [RHS](https://www.rhs.org.uk/plants/2261/betula-pendula/details); [FLS](https://www.forestryandland.gov.scot/learn/trees/silver-birch)
- Aspen: exceptionally 30 m; trunk long and slender, rarely 1 m in diameter. Growth slows from about age 20 as crown competition rises, the increment culminates around 30 years, and the average lifespan is 50–100 years. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)
- Black alder: grows fastest in height between years 5 and 10 and in diameter between years 15 and 20. — [Euforgen technical guidelines (Kajba & Gračan 2003)](https://www.euforgen.org/publications/publication/alnus-glutinosa-technical-guidelines-for-genetic-conservation-and-use-for-black-alder)
- Black alder at 14 years: 16 m tall, 24 cm DBH. — [USDA FS Silvics, European alder](https://research.fs.usda.gov/silvics/european-alder)
- Black alder typical mature height 40–50 ft (12–15 m), US landscape context. — [UF IFAS ST070](https://ask.ifas.ufl.edu/publication/ST070)
- Rowan: 15–20 m on good sites; seeds from about 15 years; usually under 100 years old. — [JRC Atlas, Sorbus aucuparia](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf)
- Crack willow height: sources disagree, from 10–15 m [van den Berk] to 20–25 m [Wildlife Trusts], with 20 m at Cambridge Botanic Garden. — [vdberk](https://www.vdberk.co.uk/trees/salix-fragilis/); [Wildlife Trusts](https://wildlifetrusts.org/node/590); [CUBG](https://www.botanic.cam.ac.uk/the-garden/plant-list/salix-x-fragilis-nothovar-basfordiana)

### Inferences
- Leader increments for central Sweden on mesic sites **[approx]**:
  - Pine: 30–60 cm/yr when young, under 10 cm when old.
  - Spruce: 30–70 cm/yr at peak (age 15–40).
  - Birch and aspen: 50–100 cm/yr in youth, the fastest early growth, slowing after 20–30 years.
  - Alder: up to ~1 m/yr in years 5–10 (consistent with the Euforgen statement above).
- Live crown ratio, open-grown vs stand-grown **[approx]**:

| Species | Open-grown | Stand-grown or forest edge |
|---|---|---|
| Spruce | 0.8–1.0 (green to the ground) | 0.5–0.7, dead branches kept below |
| Pine | 0.5–0.7 | 0.3–0.4 |
| Birch | 0.5–0.7 | 0.3–0.5 |
| Aspen | 0.3–0.5 | 0.3–0.5 |

- Crown width, open-grown **[approx]**: pine 8–12 m, spruce 6–8 m at the base, birch 6–10 m, aspen 5–8 m, alder 6–8 m.

### Gaps
- No sourced annual leader increments or Swedish height curves were retrieved. Hynynen birch models and Skogforsk site-index curves were not reached.
- No sourced crown ratio or crown width data.

---

## 4. Trunk: straightness, forking, multi-stem, suckers

### Takeaway
Aspen is clonal through root suckers. Alder and rowan sprout from stumps, and rowan becomes multi-stemmed when browsed. Crack willow forms a few heavy boughs or many trunks and splits if not pollarded. Spruce and pine stems are straight and single.

### Cited Findings
- Spruce: a straight, regular trunk; a shallow root system (prone to windthrow); can re-sprout from roots over millennia in the Swedish Scandes. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Aspen: root suckers come up abundantly from shallow lateral roots after damage. Stems from suckers form clones, and a clone can live thousands of years. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)
- Alder: strong ability to sprout from stumps, especially when young [Euforgen]. Stems generally straight and unforked [Claessens]. Multi-stemmed habit in planted specimens [IFAS]. Sources differ: forest-grown trees are single-stemmed, landscape and coppice trees multi-stemmed. — [Euforgen](https://www.euforgen.org/publications/publication/alnus-glutinosa-technical-guidelines-for-genetic-conservation-and-use-for-black-alder); [ULiège poster](https://orbi.uliege.be/bitstream/2268/3335/1/PST_08_008.pdf); [IFAS](https://ask.ifas.ufl.edu/publication/ST070)
- Rowan: deer and moose browsing causes multi-stemmed trees. Pioneer trees spread sideways by root clones; dominant trees regenerate by seed. — [JRC Atlas, Sorbus aucuparia](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf)
- Crack willow: unpollarded trees tend to split under their own weight; pollards can reach ~1000 years in the UK. — [Tree Guide UK](https://www.treeguideuk.co.uk/crack-willow/)

### Inferences
- Multi-stem probability per species for the generator, Nordic landscape **[approx]**:

| Species | Multi-stem probability |
|---|---|
| Pine | ≤0.02 |
| Spruce | ≤0.02 |
| Silver birch | 0.15 |
| Downy birch | 0.3 (higher in the north and on mires) |
| Aspen | 0.05 (but cluster stems as clones) |
| Alder | 0.4 on shores |
| Rowan | 0.4 |
| S. caprea | 0.7 |
| Crack willow | 0.6 |

- Aspen clones are a placement rule rather than a tree rule: groups of 5–50 same-age, same-colour stems.

### Gaps
- No sourced root-flare data.
- No sourced pine forking rates (e.g. after leader damage).

---

## 5. Bark by age and height

### Takeaway
Bark is the strongest near-field cue, and most of it is sourced:
- Pine: orange upper stem over grey-brown plated lower stem.
- Silver birch: white bark that is black and fissured at the base, with diamond fissures; downy birch stays smooth and dull.
- Aspen: grey-green with diamond lenticels.
- Alder: dark furrowed.
- Rowan: smooth grey.
- Crack willow: deep criss-crossed ridges.

### Cited Findings
- Pine: the upper stem turns a distinct reddish-orange; the lower stem is furrowed brown to grey-brown and deeply fissured. — [JRC Atlas, Pinus sylvestris](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)
- Spruce: orange-brown bark; resin droplets common on trunk and branches. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Silver birch: white peeling bark that turns black and rugged near the base; dark diamond-shaped fissures develop with maturity. — [RHS](https://www.rhs.org.uk/plants/2261/betula-pendula/details); [Woodland Trust, silver birch](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/Silver-Birch)
- Downy birch: smooth bark peeling in thin papery strips, dull white to pale brown, not becoming coarse or fissured. — [Woodland Trust, downy birch](https://woodlandtrust.org.uk/trees-woods-and-wildlife/british-trees/a-z-of-british-trees/downy-birch/); [Portland](https://www.portland.gov/trees/get-involved/documents/betula-birches/download)
- Aspen: greenish-grey, smooth, wrinkled, with diamond lenticels. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)
- Alder: dark brown, furrowed. — [IFAS](https://ask.ifas.ufl.edu/publication/ST070)
- Rowan: greyish bark; smooth grey-brown in young trees. — [JRC Atlas, Sorbus aucuparia](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf)
- Crack willow: criss-crossed ridges; deeply ridged. — [Tree Guide UK](https://www.treeguideuk.co.uk/crack-willow/); [SAPS](https://saps.org.uk/trees/willowc.htm)

### Inferences
- Height of the bark change **[approx]**:
  - Pine: the plated zone reaches 2–5 m in young-mature trees and rises to 1/3–1/2 of stem height (8–15 m) in old trees. The transition to orange is gradual over about 1 m.
  - Silver birch: the black rough base rises from 0.5–1 m at about 30 years to 3–6 m in old trees.
  - Aspen: old trees get a dark, fissured base of 1–2 m.
- Bark texture maps should be height-dependent blends with a per-species transition height that scales with age.

### Gaps
- No sourced numeric transition heights (pine plate-to-flake, birch rough-bark height). Finnish studies on birch rough-bark height (Luke) exist but were not reached.

---

## 6. Foliage, retention, seasonal look, cones and catkins

### Cited Findings
- Pine: needles in pairs, slightly twisted, 5–7 cm, blue-green or grey-green, kept at least 2 and up to 6 years. Female cones are rose-purple when young; cones are conic-oblong, 5–8 cm. — [JRC Atlas, Pinus sylvestris](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)
- Spruce: needle length begins "1-2…" in the extracted text (truncated, probably 1–2.5 cm). Cones are cylindrical, 12–15 cm, green, turning brown in autumn. New needles are pale green, from reddish buds. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Aspen: leaves 5–7 cm, round-ovate with wavy teeth; coppery-brown in spring, golden yellow in autumn. Flowers in February–March before leaf-out; male catkins 5–10 cm, female catkins 10–12 cm when ripe, shedding seed fluff. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)
- Rowan: pinnate leaves 10–25 cm, 9–19 (usually 15) pairs of 2–6 cm leaflets, dark green turning orange. White flower corymbs in May–June (as late as July in the north). Scarlet fruits ~1 cm that stay through winter. — [JRC Atlas, Sorbus aucuparia](https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf)
- Alder makes no shade leaves, so its branches are small. — [ULiège poster](https://orbi.uliege.be/bitstream/2268/3335/1/PST_08_008.pdf)
- Birch twigs: silver birch shoots are hairless and warty; downy birch shoots are downy. Leaf shape is the most consistent field trait; the chromosome number differs (2n = 28 vs 56). — [BSBI Plant Crib](https://bsbi.org/download/14900); [Portland](https://www.portland.gov/trees/get-involved/documents/betula-birches/download)

### Inferences
- Summer colour order, from darkest to lightest **[approx]**:
  1. Spruce: very dark, nearly black-green at distance.
  2. Pine: dark grey- or blue-green, with clumped tufts at branch tips and sky gaps between.
  3. Alder: dark, glossy, flat green.
  4. Aspen: mid-green and flickering (flattened petioles).
  5. Birch: bright yellow-green and fine-grained.
  6. Willow: grey-green to silver (S. alba).
- In autumn, aspen goes yellow to orange-red and birch golden. Alder drops its leaves still green.

### Gaps
- No sourced numeric leaf-area or density values.

---

## 7. Self-pruning and dead branches

### Cited Findings
- Scots pine: Finnish models predict branch death and self-pruning from branch age, tree age, h/DBH and relative branch size. — [Mäkinen & Colin 1999](https://agris.fao.org/search/en/records/65dee3f8b766d82b18fecc75)
- Spruce crowns thin and lower branches die off with age. — [Wikipedia, Picea abies](https://en.wikipedia.org/wiki/Picea_abies)
- Alder natural pruning starts very early. — [ULiège poster](https://orbi.uliege.be/bitstream/2268/3335/1/PST_08_008.pdf)

### Inferences
- **Spruce [approx]**: keeps dry dead branches on the lower stem for decades. In stands this makes the characteristic grey "dead skirt" beneath a green upper crown. At forest edges, live branches reach the ground on the open side.
- **Pine [approx]**: a clean stem. Dead stubs fall within years, so stand pines read as tall bare orange poles with a small crown.
- **Birch [approx]**: self-prunes well in stands.
- **Willow and rowan [approx]**: keep dead twigs inside the crown.

### Gaps
- No sourced dead-branch persistence times.

---

## 8. Recognition cues at 50–150 m (a backdrop seen from open ground)

### Takeaway
At distance, silhouette, crown texture and trunk colour identify these species. The fine detail does not.

### Cited Findings
- Pine is "often easily recognised" by its orange-red bark. — [JRC Atlas, Pinus sylvestris](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_sylvestris.pdf)
- Spruce: a regular cone-to-column, upper branches ascending, lower ones drooping. — [JRC Atlas, Picea abies](https://forest.jrc.ec.europa.eu/media/atlas/Picea_abies.pdf)
- Silver birch: an open pyramidal crown with drooping fine branches and white bark, black at the base. — [Portland](https://www.portland.gov/trees/get-involved/documents/betula-birches/download); [RHS](https://www.rhs.org.uk/plants/2261/betula-pendula/details)
- Aspen: perpendicular light branches, a conic-pyramidal crown, grey-green bark. — [JRC Atlas, Populus tremula](https://forest.jrc.ec.europa.eu/media/atlas/Populus_tremula.pdf)

### Inferences
Cue list per species **[observer knowledge, approx]**:
- **Pine**: an irregular, flat-topped or umbrella crown of a few dark clumps on a long, bare, orange-glowing upper stem. Lateral sun lights the orange. Crowns are see-through, with sky between clumps.
- **Spruce**: dark, solid, pointed spires, cone or column; a sawtooth skyline in groups. Comb forms show vertical hanging "curtains"; a grey dead skirt in stands. The darkest mass in the scene.
- **Silver birch**: a light, airy, yellow-green crown with hanging twig curtains (old trees) and white stems flashing in the edge.
- **Downy birch**: more upright and twiggy, dull bark, often multi-stemmed on wet ground.
- **Aspen**: a narrow, rather sparse crown on a tall, straight, grey-green column-like stem. Groups (clones) share leaf colour and timing, striking in autumn yellow. Leaves flicker in wind.
- **Black alder**: a dark, dense, ovoid to pyramidal crown with a straight central stem, in lines along water. Dark bark; winter cones and catkins give a purplish-brown winter haze.
- **Crack and white willow**: broad, dome-like, often leaning or multi-trunk trees by water. Pollards show a knobbly head with a burst of straight rods. White willow is silvery grey-green.
- **S. caprea**: a large bush or small multi-stem tree at edges, silver-yellow catkins in April.
- **Rowan**: a small tree with a narrow, steep-branched crown. Pinnate foliage gives a fine, feathery texture. White flower plates in June, red berries August–winter, orange-red autumn colour.
- **Juniper**: grey-green columns or spreading shrubs in grazed pasture (`hagmark`, pasture woodland).
- **Larch**: a soft, light-green cone in summer that turns golden in October, then bare.

### Gaps
- No perception-study sources on distance recognition. These cues come from dendrology observation, not sourced literature.

---

## Overall gaps and next sources

- **Missing numeric branch data**:
  - Mäkinen & Colin 1998/1999 full texts (pine branch number, angle, diameter, death).
  - Kantola & Mäkelä (spruce crown and branch models).
  - Hynynen et al. 2010 "Silviculture of birch (B. pendula and B. pubescens) in northern Europe", Forestry 83: crown ratio and height growth.
- **Missing Swedish sources**:
  - SLU / Skogforsk height-growth (site-index) curves for leader increments.
  - Den virtuella floran species pages (naturhistoriska riksmuseet) for Swedish heights.
- **Missing chapters**: the JRC Atlas chapters on Betula, Alnus, Salix, Juniperus and Larix were not read (PDF size limit). The remaining file list is on the [atlas download page](https://forest.jrc.ec.europa.eu/en/european-atlas/atlas-download-page/).
- **Juniperus communis and Larix decidua** got no sourced research this session. Only the cue lines above, which are approximate.
