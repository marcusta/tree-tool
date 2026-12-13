# Species architecture profiles: European noble broadleaves (oak, beech, ash, Norway maple, limes, wych elm, hornbeam, horse chestnut)

Scope note: this pass made about 17 tool calls. Primary numbers come from the JRC *European Atlas of Forest Tree Species* (2016) chapters for beech, ash and Norway maple (full text read), the Atlas lime chapter (via search snippet), Trees and Shrubs Online (oak, limes), Barthélémy & Caraglio 2007 (architecture review), Nicolini 2000 (beech growth units), Naturvårdsverket (Swedish giant-tree definitions) and UK veteran-tree guidance. The Atlas chapter for *Quercus robur/petraea* would not download (over 10 MB), and Hasenauer 1997 (open-grown crown width equations for Austria) was available only as an abstract. Anything marked **[unverified]** comes from general botanical knowledge and was not confirmed by a source in this session. The report writer should treat those values as placeholders.

## Growth model: architectural model, monopodial vs sympodial, apical control, development stages

### Takeaway
Barthélémy & Caraglio's architecture review uses Fagus sylvatica and Fraxinus excelsior as worked examples of stage-by-stage development and reiteration. It gives Acer as an example of monopodial axes and Ulmus as an example of sympodial modules. No source read here assigns a Hallé–Oldeman model to each species, so the commonly quoted assignments (oak = Rauh, beech/lime/elm/hornbeam = Troll, ash/maple = Rauh, horse chestnut = Scarrone) remain unverified. Beech's flat, layered crown has a documented cause: low-vigour growth units are plagiotropic, distichous and bilaterally symmetric.

### Cited Findings
- Rauh's model is "represented by numerous woody plants where growth and branching are rhythmic". Leeuwenberg's model is "a sympodial succession of equivalent sympodial units". — [Barthélémy & Caraglio 2007, Ann. Bot. 99:375–407](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/)
- Acer is cited as a case where each axis category "results from the succession of shoots in a monopodial system". Ulmus is cited for "the succession of modules in sympodial trees". Platanus is cited for sympodial branching. — [Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/)
- Castanea sativa is the review's example of determinate growth through apical abscission (shoot-tip abortion), the mechanism that also makes elm, lime, hornbeam and beech twigs sympodial and zig-zag. — [Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/)
- Polycyclism: "In some temperate species, shoot extension may occur in one, two or more successive events in a same growing season." This is lammas/second flushes, relevant to oak. — [Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/)
- Reiteration is the process by which the organism "duplicates its own elementary architecture". In Fraxinus excelsior the young plant builds its architectural unit "step by step" and then duplicates it, so the mature crown is a set of reiterated complexes. Adaptive reiterated complexes can follow local structural changes in the crown. — [Barthélémy & Caraglio 2007, Figs 25–26 (after Barthélémy et al. 1997)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/figure/MCL260F26)
- Fagus sylvatica architecture is shown across successive developmental stages (after Nicolini 1997; Nicolini & Chanson 1999). — [Barthélémy & Caraglio 2007, Fig. 27](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/figure/MCL260F27)
- Beech: less vigorous trees, such as young or suppressed ones, have a more leaning main axis made of less developed growth units. Those units are bilaterally symmetric and plagiotropic-distichous, and they give a flat crown. Vigorous units are more radially symmetric and orthotropic. — [Nicolini 2000, Can. J. Bot. (abstract via search)](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/69974025)
- Beech "is able to maintain a high rate of growth until a relatively mature age". — [JRC Atlas, Fagus sylvatica](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf)
- Ash: "Stem forking is undesirable and can be caused by frost injury, water stress, or animal browsing". This is consistent with opposite-bud forking after loss of the terminal bud. — [JRC Atlas, Fraxinus excelsior](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Ash flowers open before the leaves. Trees bear fruit annually from age 20–30. — [JRC Atlas, Fraxinus excelsior](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Norway maple flowers from 25–30 years of age. — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)
- Oak senescence: retrenchment is most visible in stag-headed oaks. A stag-headed tree is not necessarily dying, and the condition can last decades or centuries. Trunk hollowing is normal with age and is not a sign of ill health. — [Natural England veteran tree guidance](https://publications.naturalengland.org.uk/file/115008); [Woodland Trust, Ancient Tree Guide 4](https://www.dorsetcouncil.gov.uk/documents/35024/295791/Ancient+Tree+Guide+4+%28November+2008%29+%28Woodland+Trust%29.pdf/eb2309b7-2a0c-402f-697f-a6a3ce9508fb)

### Inferences
- **[unverified, standard Hallé–Oldeman–Tomlinson 1978 assignments]**
  - Quercus robur: Rauh. Rhythmic, monopodial orthotropic trunk with clustered (acrotonic) branching at the top of each flush, but the twigs often turn sympodial through terminal bud death and lammas shoots.
  - Fagus sylvatica: Troll. All axes start plagiotropic, and the trunk is built from the upturned bases of successive axes, which is why beech leaders nod.
  - Fraxinus excelsior: Rauh. Monopodial with opposite buds. A terminal inflorescence or lost terminal bud gives a fork, which tends toward Scarrone-like behaviour in old crowns.
  - Acer platanoides: Rauh, but terminal inflorescences make flowering shoots forked (dichasial).
  - Tilia, Ulmus, Carpinus: Troll (distichous, sympodial, apical abortion).
  - Aesculus hippocastanum: Scarrone or Leeuwenberg-like. Terminal panicles force forking.
  - These should be checked in Hallé, Oldeman & Tomlinson 1978 before coding.
- Generator implication: an "apical abortion" boolean per species (true for Tilia, Ulmus, Carpinus and Fagus twigs) drives zig-zag twigs. A "terminal flowering → fork" probability is needed for Aesculus, Acer and Fraxinus. Oak needs a "lammas / bud-death kink" probability on each segment.
- Excurrent vs decurrent: all of these are decurrent as mature open-grown trees. Beech and ash stay closest to excurrent in stands. Oak becomes decurrent earliest, with the leader dissolving into a few main limbs.

### Gaps
- No primary source confirmed the per-species Hallé–Oldeman model. Hallé et al. 1978 and Heuret/Nicolini/Sabatier papers were not reached.
- No quantitative apical-control indices or growth-unit counts per year (mono- vs polycyclic frequency) were found.
- Lime epicormic and basal-sucker frequency by age was not quantified.

## Branching: phyllotaxis, insertion angles, zig-zag/elbows, orders, main limb counts

### Takeaway
Phyllotaxis is confirmed opposite for maple and ash and distichous-plagiotropic for beech. Beyond that, the sources give only qualitative descriptions: ash crown "open with ascending branches", maple "short with perpendicular shoots", open-grown oak "a broad, spreading head of rugged branches". No numeric insertion angles or main-limb counts were found.

### Cited Findings
- Norway maple: leaves opposite. "The stem is straight, short with perpendicular shoots and the crown is dense". — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)
- Ash: "The crown is domed and open with ascending branches." Leaves compound (pinnate). — [JRC Atlas, Fraxinus excelsior](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Beech shoots are plagiotropic-distichous in low-vigour units. — [Nicolini 2000](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/69974025)
- Open-grown oak "develops in the open ground a broad, spreading head of rugged branches wider than the tree is high". — [Trees and Shrubs Online / Bean, Quercus robur](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/)
- Black alder is the review's example of a decreasing gradient of branch length and vigour up the trunk, the classic acrotonic/basitonic profile. Acrotony, basitony and mesotony terms are from Troll and Rauh. — [Barthélémy & Caraglio 2007](https://pmc.ncbi.nlm.nih.gov/articles/PMC2802949/)

### Inferences
- **[unverified]** Phyllotaxis:
  - Quercus: alternate spiral (2/5), buds clustered at the shoot tip.
  - Fagus, Tilia, Ulmus, Carpinus: alternate distichous.
  - Acer, Fraxinus, Aesculus: opposite decussate.
- **[unverified, approximate]** Insertion angles in open-grown mature trees, for the generator's starting values:

  | Species | Insertion angle | Notes |
  |---|---|---|
  | Ash | 30–45° | Ascending, upturned tips |
  | Norway maple | 50–70° | |
  | Oak | 50–80° | Main limbs, often near horizontal low on pasture oaks |
  | Beech | 45–60° | Leader-side, with distal plates flattening |
  | Lime | 40–60° | Lower branches arch down and up again |
  | Horse chestnut | | Lower limbs sweep down with upturned tips |

- **[unverified]** Main structural limbs in a mature open-grown crown: about 3–8 for oak (pasture oaks often fork low into 3–5 great limbs). Branch orders visible in silhouette: about 4–6.

### Gaps
- No measured branch-angle or limb-count data per species were found. Candidate sources: Sabatier & Barthélémy on Juglans/Fraxinus, and Heuret et al. on Quercus growth units.
- Branch length profile with height (acrotony coefficient) was not quantified for any species.

## Size: annual shoot length, height growth, mature height, DBH, crown width, crown/DBH ratios

### Takeaway
Heights and longevity are well sourced from the JRC Atlas. Open-grown crown-to-DBH ratios are not: Hasenauer 1997 (435 open-grown trees, 11 Austrian species) holds the equations, but only its abstract was reachable. The often-quoted "oak crown diameter ≈ 20–25 × DBH" was not confirmed.

### Cited Findings

| Species | Mature height | DBH | Lifespan / other | Source |
|---|---|---|---|---|
| Fagus sylvatica | "commonly reaches 30-40m", up to 50 m | — | 150–300 yr typical. Seeds from 40–50 yr. Mast every 5–8 yr. | [JRC Atlas](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf) |
| Fraxinus excelsior | "usually growing to 20-35m", occasionally 45 m | — | Fruits from 20–30 yr. Very rapid juvenile growth, needs full light. | [JRC Atlas](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf) |
| Acer platanoides | 25–30 m | "60-80cm", exceptionally >150 cm | >250 yr under optimal conditions. Height increment "about 1 m/year in the first 10 years". | [JRC Atlas](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf) |
| Tilia cordata / platyphyllos | 30–40 m | Straight trunks to about 1 m | — | [JRC Atlas (via search)](https://ilvo.vlaanderen.be/uploads/documents/European_Atlas_of_Forest_Tree_Species_Winterlinde-Zomerlinde.pdf) |
| Tilia cordata | Up to 40 m | dbh to 4 m (record) | — | [Trees and Shrubs Online](https://www.treesandshrubsonline.org/articles/tilia/tilia-cordata) |
| Quercus robur, open ground | "60 to 80 ft" (18–24 m) | Girth records to 37½ ft (≈ 11.4 m girth ≈ 3.6 m diameter), Fredville Park | Crown "wider than the tree is high" | [Trees and Shrubs Online / Bean](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/) |
| Quercus robur, close stands | "100 ft or more" (≈ 30 m+) | — | Tallest UK record 135 ft (≈ 41 m), Leeds Castle | [Trees and Shrubs Online](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/) |

- Swedish giant tree (jätteträd) means a living or dead tree more than 1 m in diameter at its narrowest point below breast height. A hollow tree (hålträd) is more than 40 cm DBH with a developed cavity in the main stem. — [Naturvårdsverket, bilaga 1 särskilt skyddsvärda träd](https://naturvardsverket.se/4acd32/contentassets/24a9914d7e26441dba783e756eba1d07/bilaga-1-sarskilt-skyddsvarda-trad.pdf)
- Among giant trees in one county inventory, oak (47 %) and beech (37 %) dominate. — [Länsstyrelsen catalogue (via search summary)](https://catalog.lansstyrelsen.se/store/13/resource/2015_06)
- Hasenauer 1997 (*For. Ecol. Manage.* 96:197–206): 435 open-grown trees of 11 species across Austria. It gives equations for crown width, DBH, height to live crown base and taper, and site effects were mostly negligible. Coefficients were not retrieved. — [abstract](https://data.zhenzhi.com/details/1/865431824)
- Crown projection area scales with diameter as cpa = a·d^α. Species differences and mixing effects are reviewed. — [Pretzsch 2019 review](https://www.waldwachstum.wzw.tum.de/fileadmin/publications/Pretzsch_The_effect_2019.pdf); stand-grown comparisons of hornbeam, field maple, elm and wild service tree against beech and oak in [Schmucker et al. 2022, Eur. J. For. Res.](https://link.springer.com/article/10.1007/s10342-022-01460-w)
- In pedunculate oak stands, crown radius rises with DBH and falls with stand density and site productivity. — [Attocchi & Skovsgaard 2015, Scand. J. For. Res.](https://informahealthcare.com/doi/full/10.1080/02827581.2014.1001782)

### Inferences
- **[unverified, approximate; replace with Hasenauer 1997 when obtained]** Open-grown crown diameter / DBH: about 20–25 for oak, beech, lime and Norway maple at DBH 0.3–1 m, and about 15–20 for ash. The ratio falls as DBH grows, because the allometric exponent is below 1.
- **[unverified, approximate]** Mature-tree dimensions:

  | Species | Height | Crown width | Annual shoot length (vigorous young / mature crown) | Typical DBH |
  |---|---|---|---|---|
  | Pasture oak (Sweden) | 15–22 m | 20–30 m | 30–60 cm / 5–20 cm | 1–2 m on veterans |
  | Wych elm | 25–35 m | — | — | — |
  | Hornbeam | 15–25 m | — | — | — |
  | Horse chestnut | 20–30 m | — | — | — |
  | Ash and Norway maple | — | — | 50–100 cm / — | — |
  | Beech | — | — | 20–60 cm / — | — |

- Crown ratio: open-grown trees keep live crown to near the ground (crown ratio 0.7–0.9). Stand trees of beech, ash and oak typically have 0.3–0.5 **[unverified]**.

### Gaps
- Hasenauer 1997 coefficients and the Atlas oak chapter were not read. Measured open-grown crown/DBH ratios per species are still missing.
- No Swedish crown-width data for park or avenue limes was found.

## Crown shapes per age, silhouettes at 50–150 m, winter silhouette

### Takeaway
The sources support these shapes:
- Oak: broad and rugged, wider than tall in the open.
- Ash: domed, open, ascending.
- Norway maple: tall-domed, sometimes very broad and dense.
- Lime: narrow and tidy when young, untidy and domed with age.
- Beech: flat-layered in low vigour.

### Cited Findings
- Ash "crown is domed and open with ascending branches". — [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Norway maple: "a large and tall-domed tree, sometimes very broad", with a "large, spreading crown" and dense foliage. With its wide crown it tends to shade out competitors. — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)
- Lime crown "narrower and tidier when young" and untidier with age. — [JRC Atlas, Tilia (via search)](https://ilvo.vlaanderen.be/uploads/documents/European_Atlas_of_Forest_Tree_Species_Winterlinde-Zomerlinde.pdf). Often domed with age. — [Trees and Shrubs Online, T. cordata](https://www.treesandshrubsonline.org/articles/tilia/tilia-cordata)
- Open-grown oak: "a broad, spreading head of rugged branches wider than the tree is high". — [Trees and Shrubs Online, Q. robur](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/)
- Beech low-vigour axes support a flat crown. — [Nicolini 2000](https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/69974025)

### Inferences
- **[unverified]** Winter silhouettes, for distant recognition:
  - Oak: crooked, angular limbs with dense, twiggy, clumpy ends. Stag-head dead tops on veterans.
  - Ash: few thick, upcurving twigs, sparse and "antler-like", with visible seed bunches.
  - Beech: fine, dense, fan-like twig mesh with smooth grey limbs.
  - Lime: very dense fine twigs, often a skirt of epicormics at the base and burrs (T. × europaea).
  - Norway maple: rounded, regular, fairly dense.
  - Horse chestnut: broad dome, drooping lower limbs with upturned ends, thick twigs.

### Gaps
- No source gave silhouette metrics (height/width ratios by age class) or distance-specific cues.

## Trunk: forks, multi-stems, buttressing, burrs/epicormics, lean

### Takeaway
Beech and limes are usually single-stemmed. Forking is a known defect in ash, caused by frost, drought or browsing. Atlas lime trunks are "largely free of suckers and epicormic growth", but T. × europaea clones can form dense masses of epicormic shoots.

### Cited Findings
- Beech "is usually single-stemmed with silver-grey bark". Shallow roots. — [JRC Atlas, Fagus](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf)
- Ash stem forking is caused by frost injury, water stress or browsing. — [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Norway maple stem: "straight, short". — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)
- Lime (Atlas): straight trunks "largely free of suckers and epicormic growth". — [JRC Atlas, Tilia (via search)](https://ilvo.vlaanderen.be/uploads/documents/European_Atlas_of_Forest_Tree_Species_Winterlinde-Zomerlinde.pdf). T. cordata trunk sometimes bears epicormic sprouts, though it is less often hidden by them than common lime. — [Trees and Shrubs Online, T. cordata](https://www.treesandshrubsonline.org/articles/tilia/tilia-cordata). T. × europaea clones vary in their propensity to make epicormic shoots, and some form dense masses. — [Trees and Shrubs Online, T. × europaea](https://www.treesandshrubsonline.org/articles/tilia/tilia-x-europaea/)
- Hollow trunks are normal in old trees. — [Woodland Trust, Ancient Tree Guide 4](https://www.dorsetcouncil.gov.uk/documents/35024/295791/Ancient+Tree+Guide+4+%28November+2008%29+%28Woodland+Trust%29.pdf/eb2309b7-2a0c-402f-697f-a6a3ce9508fb)

### Inferences
- **[unverified]** Trunk features:
  - Beech: strong root flare/buttress on old trees.
  - Oak: low forks into great limbs on pasture trees, and burrs plus epicormic tufts on trunks after release.
  - Park lime: basal sucker skirt and big burrs.
  - Horse chestnut: spiral-twisted bark on old trunks.

### Gaps
- No quantitative fork height or multi-stem frequency was found.

## Bark per age

### Takeaway
The sources document these bark patterns:
- Beech: silver-grey and thin throughout.
- Ash: smooth pale grey, thickening and fissuring with age.
- Norway maple: smooth grey-brown when young, later darker and shallowly furrowed in a network of long narrow ridges.

The diameter at which each transition happens was not found.

### Cited Findings
- Beech: silver-grey bark. "The thin bark provides little protection from fire". — [JRC Atlas, Fagus](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf)
- Ash: "smooth, pale grey bark that thickens and develops fissures with age". — [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Norway maple: young bark smooth and grey-brown. Older bark "darker and shallowly furrowed with long narrow ridges in a network". — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)

### Inferences
- **[unverified]** Other species' bark:
  - Oak: deeply, irregularly ridged grey-brown from roughly 20–30 cm DBH.
  - Lime: grey, with longitudinal fissures and flat ridges, forming a network.
  - Hornbeam: smooth grey with sinewy flutes ("muscle" trunk).
  - Wych elm: smooth when young, then fissured grey-brown.
  - Horse chestnut: scaly plates, twisting.

### Gaps
- No source gives the transition DBH for any species. The oak bark description was not covered by the sources read.

## Foliage: leaf shape and size, density, light transmission, retention, autumn colour

### Takeaway
Leaf dimensions are well sourced:

| Species | Leaf | Source |
|---|---|---|
| Beech | 10×7 cm | JRC Atlas |
| Ash | Pinnate, 9–13 leaflets, leaf 20–35 cm | JRC Atlas |
| Norway maple | 10–15 (–20) cm, 5-lobed | JRC Atlas |
| Oak | 5–10 cm, 3–6 rounded lobe pairs | Bean |

Beech is the most shade-tolerant broadleaf, and maple's wide crown suppresses competitors. Ash leafs out late.

### Cited Findings
- Beech leaves "typically 10×7cm, dark and shiny green", oval to elliptic with wavy margins. Beech is "the most shade-tolerant broadleaved tree in its range", and its predominance reduces understorey light. Litter is about 900 g/m² per year. — [JRC Atlas, Fagus](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf)
- Ash leaves: 9–13 stalkless serrated leaflets, each 3–12 × 0.8–3 cm, making leaves of 20–35 cm. Leaves unfold "relatively late in spring". Seeds hang in bunches through the end of summer. Ash is a strong light-demander when mature. — [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Norway maple leaves: 10–15 cm (10–20 cm in captions), five acuminate-toothed lobes, petiole 10–20 cm and reddish. Bright green turning yellow in autumn. Dense crown. — [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf)
- Oak leaves "ordinarily 2 to 4 in. long, 3/4 to 2 1/2 in. wide" (≈ 5–10 × 2–6 cm), obovate, three to six rounded lobes, two small basal lobes (auricles). — [Trees and Shrubs Online / Bean](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/)

### Inferences
- **[unverified]** Relative light under a crown (deep shade → light shade): beech ≈ lime ≈ Norway maple ≈ horse chestnut < hornbeam < elm < oak < ash. Ash and oak give the dappled, see-through look and beech/lime the opaque one.
- **[unverified]** Marcescence: juvenile and low branches of beech, hornbeam and oak keep brown leaves through winter. This is very visible in Swedish hedges and understorey.
- **[unverified]** Autumn colour:

  | Species | Autumn colour |
  |---|---|
  | Beech | Orange-copper |
  | Maple | Yellow to orange-red |
  | Lime | Yellow |
  | Ash | Drops mostly green or pale yellow, early |
  | Oak | Late, brown-yellow |
  | Hornbeam | Yellow |

- **[unverified]** Lime leaf sizes: T. cordata leaves 3–8 cm, heart-shaped. T. × europaea leaves 6–10 cm.

### Gaps
- No measured LAI or light-transmission figures per species were found.

## Self-pruning, deadwood retention, cladoptosis

### Takeaway
Old oaks retrench: they shed individual branches while the rest of the crown lives, and stag-heading can persist for decades to centuries. No source read here quantifies self-pruning or oak cladoptosis.

### Cited Findings
- Individual branches are shed while the rest of the crown stays alive. — [Woodland Trust, What are ancient trees](https://www.woodlandtrust.org.uk/media/1836/what-are-ancient-trees.pdf)
- Stag-headed trees are not necessarily dying, and the condition can last decades or centuries. — [Natural England veteran tree guidance](https://publications.naturalengland.org.uk/file/115008)
- Oak sapwood has a determinate lifespan. — [Natural England glossary (via search)](https://publications.naturalengland.org.uk/file/115003)

### Inferences
- **[unverified]** Self-pruning in stands: strong in beech and ash, giving clean boles, and moderate in oak. Oak sheds twigs by cladoptosis, an abscission zone at the base of small shoots, which thins its twig load. Lime keeps low branches and epicormics.
- Generator: add a "dead limb fraction" that rises with age class for oak (stag-head tops) and a "retained dead twig" fraction for beech and hornbeam in shade.

### Gaps
- Lonsdale (2013) and Mattheck were not accessed. Cladoptosis rates were not found.

## Signature recognition cues from distance

### Takeaway
The sourced cues are:
- Oak: crown wider than high in the open, rugged limbs.
- Beech: smooth silver-grey single trunk with a dark, glossy, dense canopy.
- Ash: open domed crown with ascending branches, late leafing, hanging seed bunches.
- Norway maple: dense, tall-domed, broad crown, yellow in autumn.
- Lime: tidy and narrow young, untidy and domed old. Epicormic masses on park limes.

### Cited Findings
- Cues as above. — [Trees and Shrubs Online, Q. robur](https://www.treesandshrubsonline.org/articles/quercus/quercus-robur/); [JRC Atlas, Fagus](https://forest.jrc.ec.europa.eu/media/atlas/Fagus_sylvatica.pdf); [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf); [JRC Atlas, Acer platanoides](https://forest.jrc.ec.europa.eu/media/atlas/Acer_platanoides.pdf); [Trees and Shrubs Online, T. × europaea](https://www.treesandshrubsonline.org/articles/tilia/tilia-x-europaea/)

### Inferences
- **[unverified]** In Swedish settings:
  - Pasture oak: a low, wide, gnarled dome, often lone in a field. Its trunk is very thick relative to height.
  - Avenue lime (T. × europaea): tall, regular columns with sucker skirts and pollard knuckles where pollarded.
  - Beech: forest hall with grey pillar trunks, or broad open-grown domes reaching the ground.
  - Ash (with dieback since the 1990s): thinning crowns and epicormic tufts on limbs.
  - Wych elm: broad and vase-like, but rare now because of Dutch elm disease.
  - Hornbeam: compact oval with a fluted trunk.
  - Horse chestnut: broad dome, white candles in May, leaves browned by leaf miner in late summer.

### Gaps
- Ash dieback crown symptoms and their visual frequency in Swedish ash were not researched here, though the Atlas notes that dieback has spread since 1992 in Poland. — [JRC Atlas, Fraxinus](https://forest.jrc.ec.europa.eu/media/atlas/Fraxinus_excelsior.pdf)
- Ulmus glabra, Carpinus betulus and Aesculus hippocastanum had no source fetched in this pass. All values for them are unverified.
