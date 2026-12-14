# Verification pass on the tree-architecture report

Second pass, 2026-12-12. The first research pass could not reach several primary sources, so some formulas in `reports/Trädarkitektur för trädgeneratorn.md` came from model memory. This file records what the second pass read, where, and what it found. The report carries the outcome inline as **[verified]**, **[corrected]** or "unverified". At the end of the pass two more sources were fetched as PDF text and checked: Pretzsch et al. 2015 (under "Crown size") and Wilms et al. 2021 (its own section after "Small fact checks").

Words used here:

- **verified**: the claim was read in the source named and matches.
- **corrected**: the source says something else; the report was changed.
- **unverified**: the source was not reached, or does not contain the claim; the report keeps its estimate tag.

Formulas are given as printed. Prose is paraphrased.

## Outcome at a glance

| Item | Outcome | Read in |
|---|---|---|
| Stava et al. 2014: parameter list, formulas, optimiser, distance | verified; "about 24" is exactly 24; no ranges exist in the paper; optimiser is simulated annealing | Konstanz open PDF |
| Weber & Penn 1995: ShapeRatio, flare, lobes, radius, DownAngle, Rotate, AttractionUp, pruning, taper | verified; flare clamp added; trunk radius uses 0Scale; taper semantics corrected; "about 80 parameters" is a count of the appendix, not a statement | Duke PDF |
| Blender Sapling as a W&P reference | corrected: it deviates in four places | `add_curve_sapling/utils.py`, four tags |
| Eloy 2011: 1.8 < Δ < 2.3, 1.93–2.21, length and diameter ratios, 5% sapwood | verified; example trees are illustrations, not fits (corrected) | ar5iv |
| Minamino & Tateno 2014: uniform-stress rule, indices, α exponents | verified; the 10–50° / 50–80° angles are twig-to-branch angles (corrected) | PLoS ONE PDF, PMC HTML |
| Kozak 1988 form | verified from Kozak's own restatement (2004); the 1988 paper itself was not reached | For. Chron. 80:507 |
| Kozak inflection point "default 0.2" | corrected: p = 0.1–0.3 by species; 0.2 is an R package default | Kozak 2004; McTague & Weiskittel 2021 |
| Castaño coverage-preserving alpha mips | verified | ludicon.com article; NVTT source |
| Pfisterer 2000 model assignments | verified; several genera added; limits for Nordic species stated | arboritecture.org PDF |
| Millet et al. 1999 quotes and assignments | verified; the Rauh/Troll remark is Oldeman's (1973) | arboritecture.org PDF |
| Pipe model statement and LA/SA values | verified with caveats; link corrected | Lehnebach 2018 (PMC5906905); Hölttä 2013 |
| Cantilever sag formula | verified by derivation (standard beam theory; no paper needed) | — |
| Rowan leaflets | corrected (source misprint) | JRC atlas PDF |
| Stängle spruce bark direction | unverified: the linked paper does not state it | Freiburg PDF |

| Palubicki et al. 2009: shadow propagation, bud light, light sum, Borchert–Honda with λ, metamer count, priority model, shedding, space-colonisation variant | verified; shadow index starts at 0 (corrected); no formula or weights for growth direction (corrected); λ examples span only 0.46–0.54 (report's 0.4–0.8 corrected); no values for a, b, C, ξ, η or the shedding threshold exist | first author's faculty copy; algorithmicbotany.org copy |
| Runions et al. 2007: d_i, d_k, D, direction, bias, radius exponent | verified; the paper gives figure values only, no rule relating the distances | algorithmicbotany.org PDF |
| TreeSketch (Longay et al. 2012) | read as a second source; its supplementary defaults table was not found | algorithmicbotany.org PDF |
| Pretzsch et al. 2015 crown coefficients | verified: tables 1–5 read as PDF text, row by row. The 95% quantile fits rest on forest plots for pine, spruce, birch, oak and beech, so they are not measured solitary trees; they nearly repeat the 2019 fits | Stellenbosch University copy of the PDF, pdftotext |
| Hasenauer 1997 crown coefficients | unverified: still not reached; substitutes are the Pretzsch 2015 and 2019 fits and the urban fits | — |
| Wilms et al. 2021, Scots pine bark transition heights | verified: both formulas, their errors and both landmark definitions match the other reviewer's summary; the fits use 366 of the 375 trees. The report's level line with a 0.5–1 m blend band was corrected | MDPI PDF, pdftotext |
| Shade tolerance, shade-leaf light minima, LAI, JRC facts for six more chapters | gaps filled with sourced numbers | see "Gap-fill" below |
| Pretzsch 2019, Hagemeier & Leuschner 2019, Dahlhausen 2016: values first taken through page summaries | re-read as PDF text: all confirmed except one. The "solitary / thinned / unthinned beech 58 / 27 / 16 m²" figures are not in Pretzsch 2019 and were removed (corrected) | MDPI PDFs, pdftotext |
| Species sheets and foliage tables against the notes | audited: about 70 findings applied (tags lowered or raised, cells labelled by species, contradictions removed) | see "Species-sheet audit" below |

## Palubicki et al. 2009, "Self-organizing tree models for image synthesis"

Sources: https://wp.faculty.wmi.amu.edu.pl/Self-organizing_tree_models_for_image_synthesis.pdf (first author's faculty page) and https://algorithmicbotany.org/papers/selforg.sig2009.small.pdf; the key lines are identical. algorithmicbotany.org had no working DNS on the day; the files were fetched from the university server by address, with normal certificate checking. Equations were checked on rendered pages, because text extraction drops floor brackets and fraction bars.

1. Shadow propagation: verified, start index corrected. Affected voxels are (I ± p, J − q, K ± p) with q = 0, 1, …, q_max and p = 0, 1, …, q; Δs = a·b^(−q), a > 0, b > 1; "pyramidal penumbra". The vertical axis is j. Fig. 5 draws one voxel, then 3 × 3, then 5 × 5. Δs depends only on q. The first pass had q starting at 1.
2. Light exposure: verified. Q = max(C − s + a, 0); C is full exposure; adding a means a bud does not shade itself.
3. Basipetal accumulation: verified. Cumulative light is stored in the internodes; Fig. 8a is labelled Q = Q_m + Q_l.
4. Extended Borchert–Honda: verified. v_base = α·Q_base; v_m = v·λQ_m/(λQ_m + (1 − λ)Q_l); v_l = v·(1 − λ)Q_l/(λQ_m + (1 − λ)Q_l); λ ∈ [0, 1] biases towards the main axis above 0.5 and towards the lateral below. The paper says λ controls the decurrent versus excurrent habit (Fig. 7); it never writes "λ > 0.5 = excurrent". Fig. 7: α = 2 and λ = 0.46, 0.48, 0.50, 0.52, 0.54, from a trunkless bush to a tall trunked tree.
5. Metamer count: verified. n = ⌊v⌋; internode length l = v/n.
6. Priority model: verified. v_i = v·Q_i·w_i / Σ_j Q_j·w_j over the N buds or branches supported by the axis. Branches are sorted by average light (total light divided by the number of buds); the terminal bud is placed first for apical control. The weights are given only by the graph in Fig. 8c: linear from w_max to w_min at i = κN, then flat. Fig. 9: w_max = 1, w_min = 0.006, κ = 0.5 or 0.35. Recomputing the Fig. 8b example shows that Q_i in the formula is the branch's total light, not its average (our arithmetic).
7. Growth direction: verified in words; there is no equation. The orientation is a weighted sum of the default orientation, the optimal growth direction (weight ξ) and a tropism vector (weight η). Optimal direction under shadow propagation: the negative gradient of the shadow, or the least-shaded voxel in the perception volume; under space colonisation: the normalised sum of normalised vectors to the bud's markers. Fig. 12 gives ξ and η only as "small" or "large". The first pass's normalised three-weight formula was its own.
8. Shedding: verified. Total light gathered by a branch over its size in internodes; below a threshold the branch is shed. No symbol or value. Suits shadow propagation only.
9. Space-colonisation variant: verified. θ ≈ 90°, ρ = 2 internode lengths (occupancy sphere), r = 4–6 internode lengths (perception cone). Markers in any occupancy zone are deleted; a marker goes to the closest perceiving bud; Q = 1 if a bud has markers, else 0. Whether θ is the full or half cone angle is not stated (Fig. 4 draws the full opening).
10. Values the paper gives: q_max typically 4–8 layers; shadow grid 200³ with a cell of about one internode; α = 2; λ as above; w and κ as above; example weights 2, 1, 0.5; diameter exponent n "usually between 2 and 3" in d^n = d1^n + d2^n; markers 1 to about 1000 interactive, up to 1,000,000. It gives no numbers for a, b, C, ξ, η or the shedding threshold, and names no species for any parameter set.

## Runions, Lane & Prusinkiewicz 2007, "Modeling Trees with a Space Colonization Algorithm"

Source: https://algorithmicbotany.org/papers/colonization.egwnp2007.pdf

- An attraction point influences only the closest tree node, and only within the radius of influence d_i: verified.
- New node at distance D from its parent, in direction n̂ = n/‖n‖, n = Σ (s − v)/‖s − v‖ over the node's points: verified. Bias: ñ = (n̂ + g)/‖n̂ + g‖, g for branch weight and tropisms; no magnitude given.
- A point is removed when a node is closer than the kill distance d_k: verified.
- No general rule relates d_i, d_k and D. Figure values: d_k = 2D or 20D (Fig. 3, N = 375 to 12,000); d_i = ∞ or 17D for shrubs (Fig. 4); d_i = ∞ or 8D for trees (Fig. 5). The authors say they have no criterion for choosing D.
- N: "usually hundreds or thousands". Radius: r^n = r1^n + r2^n, n usually 2–3. Strongly weeping trees could not be generated.

## TreeSketch (Longay et al. 2012)

Source: https://algorithmicbotany.org/papers/TreeSketch.SBM2012.pdf (also Longay's 2014 thesis on the same site).

- Uses Palubicki's extended Borchert–Honda with two changes: Q = b·L^κ (κ > 0, sensitivity of buds to light) and n = ⌊(v/v_max)·n_max⌋.
- b is the gravimorphism coefficient: b = cos²τ + d·sin²τ, τ the angle between the parent axis and the vertical, d the distance from the axis to a control ellipse in the bud's polar direction (epitony, amphitony or hypotony by ellipse shape and offset).
- Shedding on vigour per internode against a user threshold. Direction H′ = αH + βT + γE, α + β + γ = 1.
- Bud occupancy sphere of radius r; perception angle ζ and radius r + d.
- The paper refers to a supplementary table of ranges and default values. It is not in the PDF, not linked from the paper's page, and not in the thesis. Unverified.
- Symbols differ between the papers: Palubicki ρ = occupancy radius, r = perception distance, κ = weight-function knee, α = resource coefficient; TreeSketch r = occupancy radius, κ = light exponent, α/β/γ = direction weights.

## Stava et al. 2014, "Inverse Procedural Modelling of Trees"

Source: Computer Graphics Forum 33(6), 118–131. Open copy: https://kops.uni-konstanz.de/bitstreams/5e2b6f1b-96d1-4827-b190-b705a4fbf91e/download (a Peking University copy is byte-identical). The Purdue preprint was over the fetch size limit.

- Section 4.1: the model is controlled by 24 parameters in three groups: geometric, environmental, bud fate. Growth time t is a 25th row in Table 1 and is optimised with them.
- Table 1 has three columns (symbol, name, description). **There are no ranges and no defaults anywhere in the paper.** The only numbers are Table 2: values set by hand for the six example trees of Figure 6.

Table 1 (descriptions paraphrased):

| Symbol | Name | Meaning |
|---|---|---|
| AAV | Apical angle variance | variance of the angle between growth direction and apical bud direction |
| NLB | Number of lateral buds | lateral buds per node of a growing shoot |
| BAM, BAV | Branching angle mean, variance | angle between a lateral bud and its parent shoot |
| RAM, RAV | Roll angle mean, variance | angular difference in lateral bud orientation between two internodes |
| AB_D, LB_D | Apical, lateral bud extinction rate | probability that a bud dies during one growth cycle |
| LF_A, LF_L | Apical, lateral light factor | influence of light on a bud's growth probability |
| AD_BF, AD_DF, AD_AF | Apical dominance base, distance, age factor | auxin production and transport |
| GR | Growth rate | internodes generated per shoot per growth cycle |
| IBL, IL_AF | Internode base length, age factor | base internode length and its change with tree age |
| AC, AC_AF | Apical control level, age factor | effect of branch level on growth rate, and its change with age |
| PT, GT | Phototropism, gravitropism | effect of mean light direction and gravity on shoot direction |
| PF | Pruning factor | effect of incoming light on branch shedding |
| LB_PF | Low branch pruning factor | height below which all lateral branches are pruned |
| GBS, GBA | Gravity-bending strength, angle factor | structural bending under weight, and its relation to thickness |
| t | Growth time | age and size of the generated tree |

Table 2, as printed (read from the page image):

| Param | F6a | F6b | F6c | F6d | F6e | F6f |
|---|---|---|---|---|---|---|
| AAV | 38 | 0 | 10 | 5 | 2 | 12 |
| NLB | 4 | 2 | 2 | 1 | 60 | 2 |
| BAM | 38 | 41 | 51 | 45 | 3 | 43 |
| BAV | 2 | 3 | 4 | 5 | 130 | 3 |
| RAM | 91 | 87 | 100 | 130 | 10 | 80 |
| RAV | 1 | 2 | 30 | 3 | 0 | 4 |
| AB_D | 0 | 0 | 0 | 0 | 0.018 | 0 |
| LB_D | 0.21 | 0.21 | 0.015 | 0.01 | 0.03 | 0.21 |
| LF_A | 0.39 | 0.37 | 0.36 | 0.5 | 0.21 | 0.36 |
| LF_L | 1.13 | 1.05 | 0.65 | 0.03 | 0.5 | 1.05 |
| AD_BF | 3.13 | 0.37 | 6.29 | 5.59 | 0.55 | 0.38 |
| AD_DF | 0.13 | 0.31 | 0.9 | 0.5 | 0.91 | 0.31 |
| AD_AF | 0.82 | 0.9 | 0.87 | 0.979 | 2.4 | 0.9 |
| GR | 0.98 | 1.9 | 3.26 | 4.25 | 0.4 | 1.9 |
| IBL | 1.02 | 0.49 | 0.4 | 0.55 | 0.97 | 0.51 |
| IL_AF | 0.97 | 0.98 | 0.96 | 0.95 | 5.5 | 0.98 |
| AC | 2.4 | 0.27 | 6.2 | 5.5 | 0.92 | 0.25 |
| AC_AF | 0.85 | 0.90 | 0.9 | 0.91 | 0.05 | 0.70 |
| PT | 0.29 | 0.15 | 0.42 | 0.05 | 0.15 | 0.15 |
| GT | 0.61 | 0.17 | 0.43 | -0.01 | 0.22 | 0.13 |
| PF | 0.05 | 0.82 | 0.12 | 0.48 | 1.11 | 0.80 |
| LB_PF | 1.3 | 2.83 | 1.25 | 5.5 | 0.32 | 2.90 |
| GBS | 0.73 | 0.195 | 0.94 | 0.09 | 0.12 | 0.19 |
| GBA | 0.05 | 0.14 | 0.52 | 0.89 | 0.78 | 0.14 |
| t | 8 | 26 | 14 | 28 | 10 | 30 |

Do not use column F6e as reference values. As printed it has NLB 60, BAM 3, BAV 130, IL_AF 5.5 and AC_AF 0.05, which do not fit the row meanings. It looks misaligned in the publication (our inference; the paper does not say so).

Formulas:

- Apical bud orientation: spherical angle (θ, φ), θ ~ N(0, AAV), φ ~ U(0, 2π).
- Shoot length: n = round(GR) internodes; length = n · IBL.
- Internode ageing: IBL′ = IBL · IL_AF^t (t = tree age).
- Apical control (eq. 1): GR′ = GR / AC^ζ if AC > 1, otherwise GR / AC^(ζ − ζ_max). ζ is the level of the parent branch; ζ_max is not defined in the text.
- Apical control ageing: AC′ = AC · AC_AF^t.
- Apical bud flush (eq. 2): P = I^(LF_A).
- Lateral bud flush (eq. 3): P = I^(LF_L) · exp(−Σ_j δ_j · AD_BF · AD_AF^t · AD_DF^d(i,j)). The sum runs over all buds above bud i; δ_j is 1 if bud j flushed; d is the branch-wise distance between the two buds.
- Bud death: AB_D and LB_D are the probability that a bud died before the growth cycle started.
- Gravity bending (appendix A): f_b = GBS · m_c · |(c − p0) · h_H| · (1 − |h · g|); β_max(p0) = (π/2) · GBA^d(p0), d the thickness at the node; β(p0) = max(0, β_max · exp(−|f_b| / β_max) − β^(t−1)); accumulated β^t = β^(t−1) + β(p0).

Light: the paper has no light formula. Bud illumination comes from Pirk et al. 2012 ("Plastic trees"), tropism bending from Palubicki et al. 2009, foliage from Livny et al. 2011.

Distance between two trees: weighted sum of three terms, weights in [0, 1] summing to 1, equal weights in all results.

- Shape: tree height, and three horizontal crown slabs, each with height, mean radius in the two horizontal principal directions, and leaf-branch density. Per-descriptor difference (eq. 4): δ = 1 − exp(−(λ1 − λ2)² / (2σ²)), σ = (1/5) · min(λ1, λ2). Combined as a Minkowski distance of order 2.5.
- Geometry: per-branch length, thickness, deformation (accumulated deflection), straightness (end-point distance over length), slope, sibling angle, parent angle; weighted means and variances under two weightings (one emphasises main branches).
- Structure: constrained tree edit distance (after Ferraro & Godin, Zhang 1996) with split and merge operators; eq. 7 normalises it.

Optimiser (section 5.4): simulated annealing with Metropolis–Hastings sampling. Acceptance α = (p(x_i)/p(x_(i−1)))^(1/T_i), p(x) = exp(−Σ_j D(reference, sample_j)). Temperature falls linearly from 4 to 0 over 7500 iterations. Eight sample trees per evaluation. Table 4: 12–270 minutes for inputs of 298–2307 nodes. No proposal distribution or parameter bounds are described. The environmental parameters were not optimised.

## Weber & Penn 1995, "Creation and Rendering of Realistic Trees"

Source: https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf (read in full; formulas also checked on the rendered pages because text extraction drops some glyphs).

ShapeRatio(shape, ratio), section 4.3:

| Shape | Result |
|---|---|
| 0 conical | 0.2 + 0.8 · ratio |
| 1 spherical | 0.2 + 0.8 · sin(π · ratio) |
| 2 hemispherical | 0.2 + 0.8 · sin(0.5 · π · ratio) |
| 3 cylindrical | 1.0 |
| 4 tapered cylindrical | 0.5 + 0.5 · ratio |
| 5 flame | ratio/0.7 for ratio ≤ 0.7; (1.0 − ratio)/0.3 above |
| 6 inverse conical | 1.0 − 0.8 · ratio |
| 7 tend flame | 0.5 + 0.5 · ratio/0.7 for ratio ≤ 0.7; 0.5 + 0.5 · (1.0 − ratio)/0.3 above |
| 8 envelope | the pruning envelope (section 4.6) |

- Flare (4.4): y = 1 − 8Z, limited to a minimum of 0; flare_Z = Flare · (100^y − 1)/100 + 1. The scale runs from 1 to about 1 + Flare. The first pass lacked the clamp.
- Lobes: lobe_Z = 1.0 + LobeDepth · sin(Lobes · angle), multiplied with flare_Z.
- Radius: radius_child = radius_parent · (length_child/length_parent)^RatioPower, capped at the parent's radius at the spawn point. Trunk: radius_trunk = length_trunk · Ratio · 0Scale (the trunk-scaling parameter, not the tree's Scale).
- Length: first level, length_child = length_trunk · length_child,max · ShapeRatio(Shape, (length_trunk − offset_child)/(length_trunk − length_base)); deeper levels, length_child = length_child,max · (length_parent − 0.6 · offset_child).
- DownAngle: positive nDownAngleV gives nDownAngle ± nDownAngleV. Negative gives nDownAngle ± [nDownAngleV · (1 − 2 · ShapeRatio(0, (length_parent − offset_child)/(length_parent − length_base)))].
- Rotate: positive nRotate turns each child about the parent's z-axis by nRotate ± nRotateV from the previous child (helix). Negative gives 180 + nRotate ± nRotateV on alternating sides (near-coplanar).
- AttractionUp (4.8): declination = acos(transform_zz); orientation = acos(transform_yz); curve_up per segment = AttractionUp · declination · cos(orientation) / nCurveRes (radians). Not applied to the trunk and main branches. Magnitude 1 leaves the last segment vertical; negative droops; about 10 can snake. Appendix: Quaking Aspen 0.5, Black Tupelo 0.5, Weeping Willow −3, CA Black Oak 0.8.
- Pruning (4.6): r = sqrt(x² + y² + z²); ratio = (scale_tree − z)/(scale_tree · (1 − BaseSize)); inside when r/scale_tree < PruneWidth · ShapeRatio(8, ratio). ShapeRatio(8, ratio) = [ratio/(1 − PruneWidthPeak)]^PrunePowerHigh when ratio < 1 − PruneWidthPeak, else [(1 − ratio)/(1 − PruneWidthPeak)]^PrunePowerLow; 0 outside 0..1. Stems that puncture the envelope are shortened and re-probed. PruneRatio blends pruned and unpruned length.
  - The second denominator as printed makes the envelope discontinuous at the peak unless PruneWidthPeak = 0.5 (at ratio = 1 − Peak the first branch gives 1 and the second gives (Peak/(1 − Peak))^PowerLow). Blender Sapling divides by PruneWidthPeak there, which is continuous. The report treats the print as a misprint. This is our reading, not something a source states.
  - Appendix: Weeping Willow PruneRatio 1, PruneWidth 0.4, PruneWidthPeak 0.6, PrunePowerLow 0.001, PrunePowerHigh 0.5; the other three trees have PruneRatio 0.
- Taper: nTaper 0 = cylinder, 1 = cone, 2 = spherical end, 3 = periodic (concatenated spheres); fractions allowed. unit_taper = nTaper for 0 ≤ nTaper < 1; 2 − nTaper for 1 ≤ nTaper < 2; 0 for 2 ≤ nTaper < 3. taper_Z = radius_stem · (1 − unit_taper · Z). The spherical and periodic forms then modify taper_Z with Z2 = (1 − Z) · length_stem (see the paper for the full expression).
- "About 80 parameters" is not stated in the paper. The appendix list holds 80 named parameters by count (12 global, 13 trunk, 15 for each of levels 1–3, 10 for leaves, attraction and pruning).
- Recursion "can generally be limited to three or four" levels (section 3): verified. Aim (overall geometric structure over strict botany): verified.
- Species Shape values in the appendix (first pass, read from the PDF): Aspen 7, Tupelo 4, Willow 3, Oak 2.

Blender Sapling (`https://raw.githubusercontent.com/blender/blender-addons/<ref>/add_curve_sapling/utils.py`, refs v2.70, v2.76, blender-v2.79b-release, main):

- Original add-on (v2.70, v2.76): `shapeRatio` matches the paper for shapes 0–7. Shape 8 divides by `pruneWidthPeak` on the low side. No flare or lobe code. The prune test uses the horizontal `(co.xy).length`.
- Current add-on: shape 0 is `0.05 + 0.95 * ratio`, flame is `0.05 + 0.95 * ratio / 0.7`, shapes 8–10 are added; flare is only a multiplier on the first trunk point; `curveUpAng = attractUp * dec * abs(tempVec.z) / curveRes`, applied to every level including the trunk.

## Eloy 2011, "Leonardo's rule, self-similarity and wind-induced stresses in trees"

Source: https://ar5iv.labs.arxiv.org/html/1105.2591

- 1.8 < Δ < 2.3 "for a large number of species": verified (his refs: Mandelbrot, Aratsu, Sone et al.).
- 1.93 < Δ < 2.21: verified, with the assumptions. Beam model, eq. 8a: Δ = (3m − 2) · D · (s − s0) / {[(m − 1)D + 1](s − s0) + m · s}. For infinite branching (s0 = 0) and Weibull modulus m = 10 this is Δ = 28D/(9D + 11): 1.93 at D = 2, 2.21 at D = 3. m is typically 5–20 for wood. The constant-stress limit m → ∞ is Δ = 3D/(D + 1), 2.0–2.25. The two closed forms are our arithmetic from eq. 8a. The number of daughters N does not affect the result.
- Eq. 2: l_k/l_(k+1) = N^(1/D), d_k/d_(k+1) = N^(1/Δ): verified. D is the fractal (Hausdorff) dimension of the skeleton; it has never been measured directly on real trees. 2 < D < 3 is assumed from foliage dimensions 2.2–2.8.
- Example trees: numerical illustrations, not fitted to real trees (corrected). Fig. 2 deterministic: θ1 = −15°, θ2 = 30°, γ = 120°, r1 = r2 = 0.75, p = 1, K = 10, D = 2.41. Fig. 4 stochastic: mean θ1 = −20°, θ2 = 40°, γ = 100°, r1 = 0.75, r2 = 0.85, p = 0.98, K = 10, D = 2.85; angles and ratios drawn with SD 10° and SD 0.1. Eq. 9: D = −ln 2 / ln r, r = (r1 + r2)/2 · p.
- Sapwood "may be as low as 5%" in mature trees: verified as Eloy's own remark, without a citation.

## Minamino & Tateno 2014

Source: PLoS ONE 9(4) e93535; HTML https://pmc.ncbi.nlm.nih.gov/articles/PMC3979699

- Material: *Fagus crenata* (about 30 years) and *Abies homolepis*, Nikko Botanical Garden; 13 lower, near-horizontal branches per species, attached at about 1.5 m on trees about 14 m tall.
- Uniform stress (eq. 21): d_M³ = Σ d_i³ cos θ_i. θ_i is the branching angle of daughter i within the (horizontal) branch plane; the main daughter has angle 0. It is not an angle from vertical.
- Index Σ(d_i³ cos θ_i)/d_M³: Fagus 0.97 ± 0.02 SE; Abies 0.88 ± 0.02 (the paper concludes the model does not apply well to the fir). Both numbers are the uniform-stress index. A different 0.88 ± 0.03 exists in the paper: the elastic-similarity index for Fagus.
- Fit order for Fagus: uniform stress best, elastic similarity second, Leonardo worst. For Abies, two-daughter forks follow Leonardo closely.
- Table 2 bias against Leonardo = 1: Fagus 0.180, Abies 0.114 (two daughters) and 0.141 (total); so measured area ratios are about 1.18 and 1.11–1.14 (our reading of bias as measured minus 1).
- Angles (corrected in the report): "50–80° for Abies, 10–50° for Fagus" are the lateral daughters' branching angles off the mother branch, on the sampled low branches. They are not branch-to-trunk insertion angles. Basal slopes: Fagus 30.5 ± 15.0°, flattening towards the tip (20.6 ± 15.3° over the measured section); Abies 14.7 ± 7.8°, little variation. SD or SE is not stated for the slopes.
- Length–diameter exponents (x ∝ d^α): elastic similarity 2/3, uniform stress 1/2, geometric similarity 1: verified.

## Kozak taper

- Kozak 1988 (Can. J. For. Res. 18:1363) full text: not reached (paywall; UBC thesis blocked).
- Form verified from Kozak 2004, For. Chron. 80:507–515, p. 508, "Model 88" (https://pubs.cif-ifc.org/doi/pdf/10.5558/tfc80507-4): d_i = a0 · D^a1 · a2^D · X_i^(b1·z_i² + b2·ln(z_i + 0.001) + b3·z_i^(1/2) + b4·e^(z_i) + b5·(D/H)), X_i = [1 − (h_i/H)^(1/2)] / [1 − p^(1/2)], z_i = h_i/H. D = outside-bark dbh (cm), H = total height (m), d = inside-bark diameter (cm). The R documentation and the Manitoba appendix give the same form.
- p: Kozak 2004 says 0.1–0.3 depending on species. McTague & Weiskittel 2021 (Can. J. For. Res. review): typically 20–25% of total height. 0.2 is the default of R `biometrics::kozak.fx`. 0.225 is the Alberta/Manitoba value (Huang 1994). A SciELO Eucalyptus paper says Kozak's original value was 0.25; second-hand, not checked. The report's "default 0.2" was corrected.
- Kozak 2004 Model 02: d_i = a0 · D^a1 · H^a2 · X_i^(b1·z_i⁴ + b2·[1/e^(D/H)] + b3·X_i^0.1 + b4·[1/D] + b5·H^(Q_i) + b6·X_i), X_i = [1 − (h_i/H)^(1/3)] / [1 − p^(1/3)], Q_i = 1 − (h_i/H)^(1/3), p = 1.3/H.
- No coefficients for Nordic species were found in this pass.

## Castaño, "Computing Alpha Mipmaps"

Source: https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/

- coverage = Sum(a_i > A_r)/N on the first mip, A_r the application's alpha-test value: verified.
- Per mip, find a new reference a_r with the same coverage by bisection in [0, 1], then scale = A_r / a_r: verified. The article gives no iteration count.
- The target coverage is always the base level's. In the article's example loop each mip is built from the previous, already-scaled mip (our reading of the loop).
- NVTT source (`src/nvimage/FloatImage.cpp`, `scaleAlphaToCoverage`): the article's algorithm is in a disabled branch. The active branch bisects the scale itself over 0–4 in 10 steps and measures coverage with 4×4 bilinear subsamples per texel quad.
- A Wolfire post on coverage mips, named in the notes, was not found. The only related Wolfire post covers alpha test versus a blended second pass.

## Pfisterer 2000 and Millet et al. 1999

Pfisterer, "Modern models in tree architecture as a helpful tool for natural pruning" (arboritecture.org PDF, full text). Every assignment in the paper:

| Model | Genera or species as printed |
|---|---|
| Massart (Abies type) | Abies, Picea, Sequoia, Metasequoia, Cedrus, Taxodium, Taxus, Ginkgo, Ilex aquifolium; also Quercus palustris and young Liriodendron |
| Attims (Cupressus type) | one family only: Cupressaceae |
| Rauh I, candelabrum (Acer–Pinus type) | Pinus, Acer, Populus except P. tremula, Quercus rubra; young Aesculus |
| Rauh II, fruit tree (Malus type) | Quercus except Q. rubra and Q. palustris; Juglans, Crataegus, Sorbus; most temperate fruit trees |
| Rauh III, shrubs | Amelanchier, Chaenomeles, Malus × floribunda, Potentilla fruticosa, Prunus spinosa, Rosa; candelabrum shape: Cornus mas, Cotinus coggygria, Daphne cneorum, Hippophae rhamnoides |
| Troll (Fagus type) | Carpinus, Celtis, Fagus, Tilia, Ulmus, and one conifer genus, Tsuga |
| Champagnat (Sambucus type) | Buddleja, Forsythia, Philadelphus, Sambucus, Spiraea, Tamarix |
| Scarrone (Aesculus type) | adult Aesculus and Liriodendron |
| Koriba (Ailanthus type) | Ailanthus, Catalpa |
| Fagerlind (Cornus type) | Cornus controversa, C. florida, C. kousa, C. macrophylla; Arbutus, Enkianthus |
| Leeuwenberg | Rhus, Syringa, Pieris, Rhododendron |
| McClure | bamboo |

- Not in the paper at all: Betula, Fraxinus, Alnus, Larix, Robinia.
- Salix: only Salix caprea, in the competition section, with no model (adult crowns flat and polyarchic, young trees hierarchical).
- Populus tremula: excluded from Rauh I, no model given.
- Young Aesculus follows Rauh I; young Liriodendron follows Massart.

Millet, Bouchard & Édelin 1999, Écoscience 6(2):187–203 (arboritecture.org PDF), nine species in south-west Québec:

- Ulmus americana, Fagus grandifolia, Tsuga canadensis: Troll.
- Tilia americana: Troll, evolving toward Rauh.
- Betula populifolia, Populus tremuloides, Fraxinus americana: Rauh. Betula populifolia is related to Rauh "although it is sympodial".
- Carya cordiformis, Acer saccharum: related to Koriba, with sub-units following Rauh. This differs from Pfisterer's Acer = Rauh I.
- The remark that temperate trees mostly follow unspecialised models, particularly Rauh's and Troll's, is Oldeman's (1973); Millet et al. report it and say their results agree.

## Pipe model and leaf-to-sapwood ratios

- The report's link PMC5906963 was the correction notice. The review is Lehnebach, Beyer, Letort & Heuret 2018, Ann. Bot. 121(5):773–795, https://pmc.ncbi.nlm.nih.gov/articles/PMC5906905/.
- The theory as stated there: a unit amount of leaves goes with a downward continuation of non-photosynthetic tissue of constant cross-sectional area. "Sapwood area at a height is proportional to the foliage above" is the review's "property 1", an interpretation; the original used the whole stem section.
- The review's judgement: most properties are not valid as general rules; sapwood area increases from crown base to breast height, so the ratio is better taken at crown base; a constant leaf-to-sapwood ratio across age, season and site is an over-generalisation; Leonardo's rule does not hold in general conditions. It still calls the theory a unifying framework.
- LA/SA: Hölttä, Kurppa & Nikinmaa 2013, Front. Plant Sci. 4:496, table 3: 3400 m²/m² for Scots pine and 2700 m²/m² for European aspen, southern Finland. These are literature inputs to their model (pine from Martínez-Vilalta et al. 2009 for Hyytiälä; aspen from Niinemets 1997 and Hoffmann & Usoltsev 2002), not their measurements. The measurement height is not stated. The paper also cites a 14-study average of about 2700 (McDowell et al. 2002).

## Cantilever sag

Checked by derivation; this is textbook beam theory. Uniformly loaded cantilever: tip deflection δ = qL⁴/(8EI). With a round section I = πr⁴/4 and self-weight per length q = ρgπr²: δ/L = ρgL³/(2Er²). With L ∝ r^(2/3) the ratio is constant, which is the elastic-similarity argument. The engine's bending step Δθ = k · M · ℓ/(EI) is the beam curvature M/(EI) times the segment length. No change in the report.

## Small fact checks

- Rowan leaves, JRC atlas chapter (https://forest.jrc.ec.europa.eu/media/atlas/Sorbus_aucuparia.pdf): the text says the leaves are odd-pinnate, 10–25 cm, "9-19 (usually 15) pairs" of 2–6 cm leaflets. An odd-pinnate leaf with a usual count of 15 cannot have 15 pairs; the figure is the leaflet count. The report now says 9–19 leaflets (about 4–9 pairs) and flags the source wording.
- Spruce bark, the linked Freiburg PDF: it is Stängle, Weiskittel, Dormann & Brüchert, "Measurement and prediction of bark thickness in *Picea abies*: assessment of accuracy, precision, and sample size requirements" (Can. J. For. Res.). It names the predictors used by bark equations (outside-bark diameter; or diameter, relative height, total height and bark thickness at breast height) and reports that Swedish bark gauges overestimate by 13.6% ± 28.4%. It does not state the direction of the relative-height effect. The notes disagreed with themselves on that direction; the report now claims only what the paper supports.
- Chen et al. 2012 clumping: the notes record both ground ranges (conifer 0.5–0.7, broadleaf 0.7–0.9) and satellite-derived global means that do not separate the two (broadleaf deciduous 0.70, evergreen conifer 0.74, deciduous conifer 0.78). The report now carries the caveat. Not re-read in this pass.

## Wilms et al. 2021, bark transition heights of Scots pine

Wilms, Duppel, Cremer & Berendt 2021, "Bark Thickness and Heights of the Bark Transition Area of Scots Pine", Forests 12(10):1386, https://www.mdpi.com/1999-4907/12/10/1386. Read as PDF text (pdftotext -layout) at the end of the pass. The text layer prints parts of the pages twice, slightly offset, so in tables 3 and 4 the digits of two or three numbers interleave. How those were read is stated with each table.

Material (sections 2.1 and 2.2, table 1): 375 Scots pines, measured in November 2020 in three single-aged, pure stands in the forest district Heegermuehle near Eberswalde, Brandenburg, Germany. Mean annual temperature 10.0 °C and 498 mm precipitation (2010–2020). Three circular plots per stand; every pine inside the plot radius was measured.

| Quantity (mean ± SD) | Stand 1 | Stand 2 | Stand 3 | All |
|---|---|---|---|---|
| Stand age, years | 64 | 69 | 84 | |
| Trees measured | 156 | 118 | 101 | 375 |
| Stand density, trees per ha | 1,040 | 524 | 337 | |
| Plot radius, m | 12.62 | 15.45 | 17.84 | |
| DBH, cm | 18.5 ± 5.2 | 27.8 ± 4.9 | 34.5 ± 5.3 | 25.7 ± 8.4 |
| Bark thickness at 1.3 m, cm | 1.24 ± 0.41 | 1.68 ± 0.39 | 1.99 ± 0.39 | 1.58 ± 0.50 |
| Tree height H, m | 18.9 ± 2.8 | 25.5 ± 2.0 | 26.8 ± 1.9 | 23.1 ± 4.3 |
| Crown base height HC, m | 14.1 ± 2.2 | 19.2 ± 2.2 | 19.1 ± 2.3 | 17.0 ± 3.3 |
| HT1, m | 3.0 ± 0.9 | 4.3 ± 1.5 | 5.8 ± 1.7 | 4.2 ± 1.8 |
| HT2, m | 5.6 ± 1.8 | 7.1 ± 2.2 | 9.1 ± 2.5 | 7.0 ± 2.5 |

In the text layer the row labels of table 1 sit several lines off their numbers; each stand column was read in order. Checks: the ages and the DBH means are also in the running text; trees measured equal stand density times plot area (156, 118, 101; sum 375); the tree-weighted means of the three stand columns reproduce the "All" column for all six quantities (DBH 25.74, bark 1.58, H 23.10, HC 17.05, HT1 4.16, HT2 7.01); section 3.1 repeats the bark means as 1.2, 1.7 and 2.0 cm. The diameter range is not printed, only means and SD.

Definitions (section 2.2):

- DBH: mean of two caliper readings at 1.3 m. Bark thickness: five readings with a Swedish bark gauge at 1.3 m. Heights by hypsometer to 0.1 m.
- HC, crown base: the lowest whorl with three or more living branches and no dead branches above it.
- HT1: the lowest place where smooth bark occupies at least half of the stem circumference. Smaller single smooth patches further down are not counted.
- HT2: the uppermost end of the rough bark that is connected to the stem base. Fresh patches of grey or rough bark around knots, separate from the connected rough bark, are not counted.

Trees used: 366 for HT1 and HT2 and 373 for bark thickness, after removing measurement errors and trees far from their stand's DBH or height.

Non-linear models (section 3.2, table 4), HT = a + (b · DBH)^c, DBH in cm and HT in m:

| Model | a (SE; p) | b (SE; p) | c (SE; p) | Residual standard error, m |
|---|---|---|---|---|
| HT1 | 1.8376 (0.3766; 1.59 × 10⁻⁶) | 0.0586 (0.0102; 1.85 × 10⁻⁸) | 1.8532 (0.3121; 6.79 × 10⁻⁹) | 1.2527 |
| HT2 | 3.6428 (0.7179; 6.23 × 10⁻⁷) | 0.0797 (0.0247; 1.38 × 10⁻³) | 1.6199 (0.3613; 9.84 × 10⁻⁶) | 1.9323 |

No R² is printed for these two models. Reading table 4: both c values, their SE and both residual standard errors appear undoubled. The other numbers were separated from interleaved digit strings; for example "a01..08538766" holds 0.0586 and 1.8376. Checks: the running text states the model form and both residual standard errors, with the second about 54% above the first (1.9323/1.2527 = 1.54); each estimate divided by its SE gives a p-value of the printed size; and at the stands' mean DBH the models give 3.00, 4.31 and 5.52 m for HT1 (measured means 3.0, 4.3, 5.8) and 5.52, 7.27 and 8.79 m for HT2 (measured 5.6, 7.1, 9.1).

Computed from the two models: DBH 20 cm, 3.18 and 5.77 m; 30 cm, 4.68 and 7.75 m; 40 cm, 6.69 and 10.18 m; 50 cm, 9.17 and 13.03 m (beyond the stands' diameters). HT1/DBH is 0.16–0.17 m/cm and HT2/DBH 0.25–0.29 m/cm for DBH 20–40 cm.

Log-linear models (table 3, forward selection with 10-fold cross-validation; StD is stand density in trees per ha divided by 100):

- ln(HT1) = 0.7427 + 0.7618 · ln(DBH) − 0.2909 · ln(StD) − 0.4189 · ln(H), adjusted R² 0.5135, residual standard error 0.2965. ln(DBH) alone gives an adjusted R² of 0.4833; adding ln(StD) explains 1.5% more.
- ln(HT2) = −0.2233 + 0.6598 · ln(DBH), adjusted R² 0.3935, residual standard error 0.2781. No other predictor was significant.
- Crown base height was not significant for either height.
- The SE and p-values of table 3 were separated from doubled text in the same way and checked as estimate over SE: intercept 0.5469 and 0.175; ln(DBH) 0.0999 and 5.11 × 10⁻¹³; ln(StD) 0.0586 and 1.07 × 10⁻⁶; ln(H) 0.1985 and 0.0355; for ln(HT2), intercept 0.1378 and 0.106, ln(DBH) 0.0428 and 1.19 × 10⁻⁴¹.

Spearman correlations of the logs (table 2): ln(HT1) with ln(DBH) 0.7293, ln(H) 0.6391, ln(HC) 0.4975, ln(StD) −0.6675. ln(HT2) with ln(DBH) 0.6553, ln(H) 0.5532, ln(HC) 0.4157, ln(StD) −0.5409. The row labels of the second half are shifted in the text; the assignment agrees with the paper's statements that ln(DBH) and ln(H) correlate at 0.8486 and that the ln(HT2) correlations are about 0.1 weaker in the same order.

Length of the transition zone, HT2 − HT1: 2.87 ± 1.42 m over all trees (section 4.2).

Bark thickness (section 3.1), at 1.3 m only: y = 0.0564 · DBH − 0.0134 · H + 0.439, y in cm, DBH in cm, H in m, adjusted R² 0.705. At the stand means it gives 1.23, 1.67 and 2.03 cm (measured 1.24, 1.68, 1.99). Twice the bark thickness as a share of DBH: 12.5 ± 2.3% overall, 13.4 ± 2.4% in stand 1 and 11.7 ± 1.83% in stand 3. No effect of compass direction (ANOVA, p = 0.538). The paper has no bark thickness from higher up the stem.

Against the other reviewer's summary (`reports/Tree generator review and roadmap.md`, "Two missing sources recovered"):

| Claim | Source |
|---|---|
| 375 trees in three stands | matches for the measurements; the fits use 366 trees |
| HT1 = first height where smooth bark covers at least half the circumference | matches |
| HT2 = highest rough bark connected to the base | matches |
| HT1 = 1.8376 + (0.0586 × d)^1.8532 and HT2 = 3.6428 + (0.0797 × d)^1.6199, d in cm, heights in m | matches |
| 4.68 and 7.75 m at 30 cm | matches (4.683 and 7.747 recomputed) |
| Residual standard errors about 1.25 and 1.93 m | matches (1.2527 and 1.9323) |
| A broken transition several metres long; a level 0.5–1 m fade or a cap at the crown base would miss it | consistent with the source: zone length 2.87 ± 1.42 m, crown base height not significant, HT2 at 28–34% of tree height (computed from table 1) while crowns begin at 14–19 m |

What changed in the report: the pine bark rule (a level line at k·DBH with a 0.5–1 m blend, capped at the crown base) is replaced by a ragged boundary with its median at HT1 and its top at HT2. The median and the top follow from the two definitions. The noise shape, the blend width, the patches above HT2, the per-tree spread and the cap for short pines are estimates. Limits of the source: dense even-aged stands of 64–84 years in north-east Germany; no open-grown or old trees.

## Gap-fill

Numbers found for gaps the first pass left open. "Via page summary" means the value came through the fetch tool's summarising step, not from raw text; treat those as weakly sourced (s) until re-read.

### Crown size

Not reached: the coefficient table of Hasenauer 1997, "Dimensional relationships of open-grown trees in Austria" (For. Ecol. Manage. 96:197–206; paywalled, and six papers that cite it do not restate the coefficients). Only its abstract is confirmed: 435 open-grown trees, 11 species. Jakobsons 1970 and the Heureka crown-width functions were not found.

#### Pretzsch et al. 2015 (read at the end of the pass)

Pretzsch, Biber, Uhl, Dahlhausen, Rötzer and others 2015, "Crown size and growing space requirement of common tree species in urban centres, parks, and forests", Urban Forestry & Urban Greening 14(3):466–479. Read as PDF text (pdftotext -layout) of the open copy at https://academic.sun.ac.za/forestry/people/Bdt/2015%20Pretzsch%20et%20al%20Urban%20tree%20crowns%20UFUG%2014%283%29466-479.pdf. The TUM copy linked in the first pass is gone. Every number below is from that text; computed values are marked.

What the fits rest on (pp. 467–468 and table 1):

- 39,057 single-tree observations with crown size, 22 species.
- Two pools. Urban trees from nine cities worldwide: street trees, park trees and urban forests, sampled along a gradient from centre to rural edge. And long-term forest research plots, mainly in southern Germany (LTP in the table), where by the paper's account the trees grew under every level of competition, from standing alone to strong canopy closure. Pruned solitary trees were left out where possible.
- For the species that matter in Sweden the source is the plots only, with three exceptions: horse chestnut is Munich only; small-leaved lime is plots plus Berlin; pedunculate oak is plots plus 71 Cape Town trees. Norway maple and aspen are not in the paper.
- Measurements: d = diameter at breast height (1.3 m) in cm, by tape. Crown radii in eight compass directions, mostly by vertical sighting. cr = quadratic mean of the eight radii, in m. Crown projection area cpa = π·cr².
- Ages run from about 20 to over 100 years, in some cases over 200.

The model (eq. 2, p. 468): ln(cr) = a + β·ln(d), fitted by quantile regression (R package quantreg). A quantile regression at 95% places the line so that 95% of the trees lie below it at any stem diameter. The paper fits the 95% line to stand for the open-grown trees, and also the 50% and 5% lines for average and suppressed trees; only the 95% coefficients are printed (table 2), the other two are drawn in figure 2. Because quantile regression is unchanged by monotone transformations, cr = e^a · d^β needs no bias correction. The paper reads the 95% line as the maximum crown expansion of a tree without lateral restriction. It is a quantile of the pooled data, not a fit to a separate sample of solitary trees.

Table 2 (p. 473), 95% quantile, with the data source and diameter range from table 1. The last column is computed here.

| Species | Data in table 1 (f = forest, p = park, s = street) | n | d min / mean / max, cm | a | SE(a) | β | SE(β) | cr25 printed, m | cr at d = 30 cm, m |
|---|---|---|---|---|---|---|---|---|---|
| Abies alba | LTP 1079 f | 1,079 | 3.8 / 29.9 / 97.8 | −0.1366 | 0.0508 | 0.4239 | 0.0155 | 3.4 | 3.69 |
| Abies sachalinensis | Sapporo 36 f, 74 p | 110 | 20.0 / 33.4 / 77.5 | −1.0972 | 0.4040 | 0.6894 | 0.1163 | 3.1 | 3.48 |
| Acer pseudoplatanus | LTP 942 f | 942 | 4.7 / 17.6 / 56.7 | −0.4446 | 0.0447 | 0.5339 | 0.0162 | 3.6 | 3.94 |
| Aesculus hippocastanum | Munich 67 p, 163 s | 230 | 27.2 / 63.5 / 116.9 | −0.5481 | 0.4700 | 0.6011 | 0.1137 | 4.0 | 4.47 |
| Alnus nigra | LTP 51 f | 51 | 6.5 / 15.2 / 47.0 | −0.8563 | 0.2258 | 0.6507 | 0.0845 | 3.4 | 3.88 |
| Araucaria cunninghamii | Brisbane 46 p, 80 s | 126 | 15.7 / 40.7 / 129.5 | −0.6754 | 0.1232 | 0.3899 | 0.0340 | 1.8 | 1.92 |
| Betula pendula | LTP 31 f | 31 | 5.0 / 12.8 / 38.7 | −0.9688 | 0.0766 | 0.6483 | 0.0316 | 3.1 | 3.44 |
| Carpinus betulus | LTP 778 f | 778 | 4.3 / 13.9 / 39.5 | −0.1744 | 0.0711 | 0.5470 | 0.0276 | 4.9 | 5.40 |
| Fagus sylvatica | LTP 14,963 f | 14,963 | 2.9 / 23.1 / 191.4 | 0.0111 | 0.0135 | 0.4710 | 0.0045 | 4.6 | 5.02 |
| Fraxinus excelsior | LTP 541 f | 541 | 4.9 / 17.2 / 57.8 | −0.8089 | 0.1288 | 0.6052 | 0.0470 | 3.1 | 3.49 |
| Khaya senegalensis | Hanoi 163 s | 163 | 44.1 / 73.4 / 123.1 | −0.5889 | 0.3132 | 0.6461 | 0.0732 | 4.4 | 5.00 (below the data) |
| Larix decidua | LTP 340 f | 340 | 4.9 / 29.9 / 80.4 | −1.2919 | 0.0576 | 0.7131 | 0.0176 | 2.7 | 3.11 |
| Picea abies | LTP 10,775 f | 10,775 | 2.2 / 27.7 / 98.9 | −0.6713 | 0.0202 | 0.5083 | 0.0063 | 2.6 | 2.88 |
| Picea glauca | Prince George 87 f, 48 p, 10 s | 143 | 27.7 / 40.6 / 56.5 | −1.7910 | 0.2517 | 0.8276 | 0.0681 | 2.4 | 2.78 |
| Pinus sylvestris | LTP 1609 f | 1,609 | 5.3 / 23.4 / 76.2 | −1.0345 | 0.0527 | 0.6381 | 0.0172 | 2.8 | 3.11 |
| Platanus × hispanica | Paris 17 p, 154 s | 171 | 40.3 / 64.8 / 144.0 | −0.5540 | 0.1873 | 0.6532 | 0.0453 | 4.7 | 5.30 (below the data) |
| Pseudotsuga menziesii | LTP 1613 f | 1,613 | 10.8 / 32.7 / 64.4 | −1.2808 | 0.1006 | 0.7522 | 0.0291 | 3.1 | 3.59 |
| Quercus robur | LTP 4768 f; Cape Town 27 p, 44 s | 4,839 | 3.6 / 35.2 / 196.1 | −1.4370 | 0.0353 | 0.8157 | 0.0103 | 3.3 | 3.81 |
| Robinia pseudoacacia | Santiago de Chile 16 p, 119 s | 135 | 19.8 / 41.4 / 56.1 | −0.4345 | 1.1200 | 0.5822 | 0.3016 | 4.2 | 4.69 |
| Sorbus aucuparia | LTP 19 f | 19 | 4.0 / 14.0 / 25.5 | −0.3534 | 0.0750 | 0.4621 | 0.0289 | 3.1 | 3.38 (beyond the data) |
| Tilia cordata | LTP 152 f; Berlin 25 f, 10 p, 149 s | 353 | 5.1 / 36.6 / 81.1 | −0.3375 | 0.0728 | 0.5728 | 0.0208 | 4.5 | 5.01 |
| Ulmus glabra | LTP 46 f | 46 | 5.2 / 9.3 / 16.6 | −0.2066 | 0.2005 | 0.5763 | 0.0910 | 5.2 | 5.77 (beyond the data) |

How the rows were assigned. In the text layer the species names of tables 1 and 2 do not sit on the same lines as their numbers, and the n, a and cr25 columns of table 2 have gaps, with the missing values printed below the table. Read down each column there are exactly 22 values. The rule "the k-th value belongs to the k-th species in alphabetical order" was checked four ways:

1. n. The 22 values sum to 39,057, the paper's stated total. They equal the table 1 counts in the same order, and each city in table 1 fits its species (Sapporo for *Abies sachalinensis*, Brisbane for *Araucaria*, Hanoi for *Khaya*, Prince George for *Picea glauca*, Paris for *Platanus*, Santiago for *Robinia*, Munich for *Aesculus*, Berlin for *Tilia*, Cape Town for *Quercus robur*). Two counts differ between the tables as the text layer reads: *Tilia cordata* 152 + 25 + 10 + 149 = 336 in table 1 against 353 in table 2, and *Picea glauca* 145 against 143. Not settled; table 2's n is used.
2. cr25. e^a · 25^β reproduces the printed cr25 of all 22 species after rounding (largest difference 0.05 m).
3. a against its standard error and p-value, which sit on the species' own lines. a/SE gives the printed p for every row with p above 0.0001; for example *Fagus* 0.0111/0.0135 = 0.82, p 0.41 against the printed 0.4118, and *Aesculus* −0.5481/0.4700 = 1.17, p 0.24 against 0.2447. The text names those two as the species whose a does not differ from zero.
4. Statements in the text: β = 0.3899 for *Araucaria* and 0.8276 for *Picea glauca*; cr25 from 1.8 m (*Araucaria*) to 5.2 m (*Ulmus glabra*); β significant in all species except *Robinia* (p = 0.056; 0.5822/0.3016 gives 0.054). The mean β per allometric type in table 3 (0.5812, 0.6575, 0.7985, 0.4821) is reproduced by the rows of the type's member species.

The diameter ranges are the three d values on the line that carries a row's n in table 1; no d value stands on a line of its own. The crown-radius maxima and the minimum ages of table 1 are shifted between lines in the text and are not recorded here.

Against the other reviewer's table (`reports/Tree generator review and roadmap.md`, "Two missing sources recovered"):

| Claim | Source |
|---|---|
| Scots pine n 1,609, a −1.0345, b 0.6381, 3.11 m at 30 cm | matches; 3.11 recomputed |
| Norway spruce 10,775, −0.6713, 0.5083, 2.88 m | matches; 2.88 |
| Silver birch 31, −0.9688, 0.6483, 3.44 m | matches; 3.44 |
| Pedunculate oak 4,839, −1.4370, 0.8157, 3.81 m | matches; 3.81 |
| European beech 14,963, 0.0111, 0.4710, 5.02 m | matches; 5.02 |
| The 95th percentile is a proxy for open growth; cr = exp(a) × d^b, d in cm, cr in m | matches (eq. 2 and the quantile section, p. 468; units in table 1) |
| The 25 cm calculation reproduces the paper's rounded radii | matches for all 22 species |
| The birch sample reaches only 38.7 cm DBH | matches (table 1, the row with n = 31) |
| "Tables 1–2 and Eq. 2, p. 473" | differs in the page: only table 2 is on p. 473; table 1 and eq. 2 are on p. 468 |
| "Do not add a further solitary-tree multiplier" | the reviewer's advice, not a statement of the paper. The comparison with urban means below speaks against it for species fitted from plots alone |

Compared with the Pretzsch 2019 fits in the report (crown radius at d = 30 cm, 2015 against 2019, computed): Scots pine 3.11 / 3.08 m; Norway spruce 2.88 / 3.06; silver birch 3.44 / 3.50; oak 3.81 / 3.77; beech 5.02 / 5.61; larch 3.11 / 2.92; sycamore 3.94 / 3.90; ash 3.49 / 3.54; hornbeam 5.40 / 4.84; lime 5.01 / 4.40; alder 3.88 / 3.20. The ratios are 1.01, 0.94, 0.98, 1.01, 0.89, 1.06, 1.01, 0.98, 1.12, 1.14 and 1.21. Oak (−1.4370, 0.8157 against −1.452, 0.817) and ash (−0.8089, 0.6052 against −0.806, 0.609) have almost the same coefficients. Both papers come from the same group, use the same method and draw on long-term plots in Germany, so the two sets look like fits to largely the same data. That is our inference; neither paper states which trees are shared. The alder is printed as *Alnus nigra* Gilib. in 2015 and as *Alnus rubra* in 2019; reading both as black alder is ours.

Against urban means (computed): the 2015 lime fit is 5.01 m at d = 30 cm and 6.71 m at 50 cm, against 3.78 and 5.32 m from Franceschi's urban mean, ratios 1.33 and 1.26. The 2015 horse chestnut fit is 4.47 and 6.07 m against 3.62 and 4.77 m, ratios 1.23 and 1.27; at d = 63.5 cm it is 7.01 m against 5.49 m from Dahlhausen's Munich mean fit, ratio 1.28 (probably the same Munich trees: 230 here, 231 there). For ash, where the 2015 data are plots only, the urban mean passes the fit: 5.24 m against 4.75 m at d = 50 cm.

Table 4 (p. 475), tree height, 5% quantile, ln(h) = a + β·ln(d), h in m. The paper takes the lowest heights at a given diameter as the open-grown side. Table 5 (p. 476), crown volume, 95% quantile, ln(cv) = a + β·ln(d), with cv = cpa × crown length in m³. *Fraxinus excelsior* and *Ulmus glabra* were left out for lack of height measurements. The paper has no fit of crown length or crown base height.

| Species | n, height table (see note) | a (h) | β (h) | h25 printed, m | a (cv) | β (cv) | cv25 printed, m³ |
|---|---|---|---|---|---|---|---|
| Abies alba | 534 | 0.8278 | 0.6948 | 21.4 | 0.2255 | 1.8276 | 449.5 |
| Abies sachalinensis | 110 | 1.2821 | 0.3843 | 12.4 | 5.6954 | 0.5162 | 1567.2 |
| Acer pseudoplatanus | 3,248 | 0.9669 | 0.5858 | 17.3 | −1.1370 | 2.1341 | 308.7 |
| Aesculus hippocastanum | 231 | −0.1019 | 0.6281 | 6.8 | 0.9504 | 1.6274 | 487.2 |
| Alnus nigra | 687 | 0.0800 | 0.8645 | 17.5 | 0.5676 | 2.0317 | 1220.8 |
| Araucaria cunninghamii | 126 | 0.1012 | 0.6586 | 9.2 | −0.9404 | 2.1499 | 395.3 |
| Betula pendula | 26 | 0.6952 | 0.5490 | 11.7 | 0.5019 | 1.6244 | 308.2 |
| Carpinus betulus | 9,011 | 0.5009 | 0.7246 | 17.0 | 2.1880 | 1.4570 | 970.5 |
| Fagus sylvatica | 640 | −0.2154 | 0.8607 | 12.9 | 0.8528 | 1.6104 | 418.5 |
| Khaya senegalensis | 144 | −0.4335 | 0.7724 | 7.8 | 0.0830 | 1.9032 | 497.3 |
| Larix decidua | 833 | 0.8585 | 0.6378 | 18.4 | 0.7781 | 1.7334 | 576.9 |
| Picea abies | 6,713 | −0.1753 | 0.9113 | 15.8 | −0.1639 | 1.7394 | 229.3 |
| Picea glauca | 143 | 0.9573 | 0.5714 | 16.4 | −2.2211 | 2.4136 | 256.7 |
| Pinus sylvestris | 331 | −0.3449 | 0.9326 | 14.3 | −0.6073 | 1.8579 | 215.5 |
| Platanus × hispanica | 170 | −0.9138 | 0.8221 | 5.7 | 1.5408 | 1.5931 | 787.4 |
| Pseudotsuga menziesii | 2,677 | 0.1377 | 0.8005 | 15.1 | −0.2241 | 1.9781 | 465.5 |
| Quercus robur | 69 | −0.5239 | 0.7163 | 5.9 | −0.4008 | 1.7729 | 201.5 |
| Robinia pseudoacacia | 136 | 0.7198 | 0.3930 | 7.3 | 1.5883 | 1.5542 | 728.6 |
| Sorbus aucuparia | 45 | 0.3818 | 0.7431 | 16.0 | 1.1448 | 1.8151 | 1083.0 |
| Tilia cordata | 264 | 1.7286 | 0.2029 | 10.8 | 1.4866 | 1.5911 | 741.2 |

Checks on tables 4 and 5. The a and β values sit on the species' own lines. The h25 and cv25 columns have gaps; read in order, e^a · 25^β reproduces all 20 printed h25 (largest difference 0.05 m) and all 20 printed cv25 (within 0.02%). The text gives about 5 m for *Platanus* and over 20 m for *Abies alba*, and the mean β and mean h25 per allometric type in table 3 (0.6291 and 9.7; 0.6736 and 14.9; 0.6961 and 12.5; 0.7338 and 17.6) are reproduced by the member species' rows. So the coefficients belong to the species named.

Note on n in the height table: not settled. The n column has gaps like the others and is read in order; that order is supported by the standard errors (the four largest n, 9,011, 6,713, 3,248 and 2,677, fall on the four smallest SE(β)). But several n are larger than the species' crown sample in table 1 (*Acer pseudoplatanus* 3,248 against 942, *Carpinus* 9,011 against 778, *Alnus* 687 against 51), *Fagus* has only 640, and *Quercus robur* has 69, close to its 71 Cape Town trees. The crown-volume table repeats the same column except for 6,712 (*Picea abies*), 940 (*Quercus robur*) and 339 (*Tilia*). The paper does not explain this. The report therefore gives the height fits without n and advises against the oak height line.

Computed from the height fits at d = 30 cm: Scots pine 16.9 m, Norway spruce 18.6, silver birch 13.0, oak 6.8, beech 15.1, lime 11.2, horse chestnut 7.6. At d = 10 cm: pine 6.1 m, spruce 6.8 m, against 5.6 and 6.4 m for open-grown trees in Vospernik et al. 2010.

Table 3, mean relations per allometric type (crown radius 95%: a, β, cr25; height 5%: a, β, h25): type 1, large size and moderate slope (*Platanus*, *Khaya*, *Aesculus*, *Robinia*, *Tilia cordata*, *Ulmus glabra*, *Carpinus*, *Fagus*): −0.3512, 0.5812, 4.6; 0.2520, 0.6291, 9.7. Type 2, medium size and medium slope (*Larix*, *Abies sachalinensis*, *Betula pendula*, *Pinus sylvestris*, *Alnus nigra*, *Fraxinus*): −1.0065, 0.6575, 3.0; 0.5303, 0.6736, 14.9. Type 3, medium size and steep slope (*Picea glauca*, *Quercus robur*, *Pseudotsuga*): −1.4936, 0.7985, 2.9; 0.2832, 0.6961, 12.5. Type 4, medium size and flat slope (*Acer pseudoplatanus*, *Picea abies*, *Sorbus aucuparia*, *Abies alba*): −0.3947, 0.4821, 3.2; 0.5080, 0.7338, 17.6. The type labels of table 3 are also shifted in the text; the order above is the one the member species' means reproduce.

What changed in the report: the section on widest crowns got the 2015 table for 14 species, the comparison with the 2019 fits and with urban means, and the height fits; its first two "How to use them" bullets were reworded; the crown cells of twelve species in sheet B got the 2015 fit under the key P15; the dead TUM link in the competition section was replaced; the status table, the gap table and the conclusion no longer list the paper as missing. Nothing in the report was contradicted by the paper. The report keeps treating the fits as widest plot crowns, not as open-grown curves, for the reason given above.

#### Crown sources read earlier in the pass

Pretzsch 2019, Forests 10(9):810, supplementary table S1 (https://www.mdpi.com/1999-4907/10/9/810/s1): 95%-quantile regressions ln(cr) = a0 + a1·ln(d) and ln(cpa) = a0 + a1·ln(d), "to describe the most extending crowns for given stem diameters". Units are not printed for the cr model; the article uses d in cm and cpa in m², and cr in m is the only sensible reading. The dataset behind the fits was not in the extractable text.

| Species (as printed) | a0 (cr) | a1 (cr) | a0 (cpa) | a1 (cpa) |
|---|---|---|---|---|
| Norway spruce | −0.588 | 0.502 | −0.030 | 1.004 |
| silver fir | unreadable (−0.09 follows from cpa = π·cr²) | 0.416 | 0.966 | 0.831 |
| Scots pine | −1.294 | 0.711 | −1.440 | 1.421 |
| European larch | −1.266 | 0.687 | −1.385 | 1.373 |
| European beech | 0.068 | 0.487 | 1.280 | 0.973 |
| sessile/common oak | −1.452 | 0.817 | −1.758 | 1.634 |
| Douglas-fir | −0.845 | 0.639 | −0.545 | 1.279 |
| sycomore maple | −0.371 | 0.509 | 0.403 | 1.018 |
| common ash | −0.806 | 0.609 | −0.468 | 1.217 |
| hornbeam | −0.008 | 0.466 | 1.129 | 0.933 |
| white birch | −0.728 | 0.582 | −0.311 | 1.165 |
| lime tree | −0.050 | 0.450 | 1.044 | 0.900 |
| wild cherry | −0.911 | 0.632 | −0.677 | 1.264 |
| red alder | −1.001 | 0.636 | −0.857 | 1.272 |

"White birch" and "red alder" are as printed; reading them as *Betula pendula* and *Alnus glutinosa* was an inference when only the supplement had been read.

The article itself was then read as PDF text (pdftotext on the MDPI PDF), which settles several points:

- Species names. The article prints "white birch *Betula pendula* Roth", "lime tree *Tilia cordata* Mill." and "red alder *Alnus rubra* Bong." So birch and lime are confirmed. The alder is printed as the North American red alder. The plots are German long-term experiments, where black alder (German *Roterle*) is far more likely, but that is our reading; the report tags the alder row s.
- Data. Crown measurements on long-term experimental plots in Germany (over 30,000 crown sizes in South Germany for the height model), pure and mixed stands, a wide range of ages and densities, most stands planted. No open-grown trees.
- Model 5 (table S1) is a 95% quantile regression "to describe the most extending crowns for given stem diameters", as the supplement says.
- **Corrected.** The first fetch (page summary) reported solitary beech ln(cpa) = 1.11 + 0.92·ln(d) with about 58 m² at d = 25 cm, against 27 m² in moderately thinned and 16 m² in unthinned stands. None of these numbers is in the article's text; the summariser invented them or took them from another paper. They are removed from the report.
- What the article does give for plasticity: CPL, the ratio of the 95% to the 5% quantile of crown projection area at d = 25 cm. Beech 5.1, silver fir 4.7, sessile oak 4.5, Norway spruce 4.2, sycamore 4.0, Scots pine 3.7; from Pretzsch 2014, alder 2.8 and birch 2.6 are the lowest of 14 species.
- Model 3, table 1: 25% quantile regression of height to crown base on tree height, ln(hcb) = a0 + a1·ln(h), "the species-specific lowest height to crown base": Norway spruce −1.890, 1.354 (n = 11,783); Scots pine −0.927, 1.155 (4,483); Douglas-fir −2.836, 1.582 (1,689); beech −2.347, 1.422 (11,802); sessile oak −0.953, 1.109 (3,919). Crown ratios in the report (0.53, 0.35, 0.63, 0.45 at h = 25 m) are computed from these.
- A mature beech can occupy 200–250 m² of ground and about 5,000 m³ of canopy space (discussion section).

Model 2, table 1 (now read in the PDF text; mixed-effects, fixed effects shown), mean stand-grown ln(cpa) = a0 + a1·ln(d): Norway spruce −2.017, 1.396 (n = 4734); Scots pine −3.691, 1.963 (2734); Douglas-fir −1.606, 1.341 (1480); beech −0.434, 1.160 (2830); sessile oak −4.408, 2.204 (692).

Franceschi et al. 2022, Forests 13:748 (urban, 3852 trees in eight German cities, single-standing where possible), table 4, ln(cr) = a + b·ln(dbh) and ln(cl) = a + b·ln(dbh), dbh in cm, cr and crown length cl in m:

| Species | n | cr a | cr b | cr R² | cl a | cl b | cl R² |
|---|---|---|---|---|---|---|---|
| Acer platanoides | 356 | −0.76 | 0.63 | 0.69 | −0.27 | 0.73 | 0.67 |
| Acer pseudoplatanus | 245 | −0.53 | 0.54 | 0.46 | 0.03 | 0.67 | 0.51 |
| Aesculus hippocastanum | 676 | −0.55 | 0.54 | 0.68 | −0.096 | 0.65 | 0.65 |
| Fraxinus excelsior | 246 | −1.16 | 0.72 | 0.83 | −0.16 | 0.71 | 0.73 |
| Platanus × acerifolia | 659 | −0.75 | 0.67 | 0.73 | 0.12 | 0.65 | 0.76 |
| Robinia pseudoacacia | 605 | −0.44 | 0.53 | 0.63 | 0.29 | 0.56 | 0.58 |
| Tilia cordata | 1065 | −0.95 | 0.67 | 0.72 | −0.15 | 0.71 | 0.64 |

Table 1 means (dbh cm / height m / crown radius m / crown length m): *A. platanoides* 37.5 / 14.1 / 4.6 / 10.8; *F. excelsior* 34.9 / 14.3 / 4.1 / 10.5; *T. cordata* 37.1 / 14.8 / 4.3 / 11.1. Crown shape shares (cylindrical / half-ellipsoidal / ovoid / spherical): *A. platanoides* 3 / 15 / 38 / 44%; *A. hippocastanum* 0 / 56 / 20 / 24%; *T. cordata* 1 / 12 / 83 / 4%.

Dahlhausen et al. 2016, Forests 7(6):111 (first via page summary, then read as PDF text; tables 4 and 5), ln h and ln cr against ln d: *Aesculus hippocastanum* (Munich, 231 trees) h 0.1092 + 0.6410 (r² 0.437), cr −0.9663 + 0.6431 (r² 0.518); *Tilia cordata* (Berlin, 240 trees) h 1.6825 + 0.2868 (r² 0.090), cr −0.0336 + 0.4342 (r² 0.236). In the extracted text the species labels of both tables sit one row below their numbers. The assignment above was checked two ways: each fit reproduces its species' table 2 means (horse chestnut: mean dbh 63.6 cm gives h 16.0 m and cr 5.5 m against 16.1 and 5.5; lime: 45.5 cm gives 16.1 m and 5.1 m against 16.3 and 5.1), and the F values give n of about 231 and 239.

Larch, Fellner & Sterba 2015 (https://sektionertragskunde.nw-fva.de/2015/Beitrag_03.pdf), stand-grown, ln(CD) = α + β·ln(BHD), crown diameter in m, BHD in cm: Styria pure −0.682 + 0.685; Styria mixed −0.64 + 0.708; South Tyrol pure −1.50 + 0.839; South Tyrol mixed −1.98 + 0.971. Height, Styria pure: ln(h) = 1.29 + 0.599·ln(BHD).

Open-grown crown ratio, Vospernik, Monserud & Sterba 2010 (PMC2987550): 0.91–0.94 for open-grown spruce (Lässig 1988; Stampfer 1995) and 0.86 for open-grown pine (Stampfer 1995), which still has dying branches from self-shading. Open-grown height at dbh 10 cm: 6.4 m spruce, 5.6 m pine.

Finland, Kalliovirta & Tokola 2005, Silva Fennica 39(2) (forest-grown NFI trees), table 1 means (dbh / maximum crown diameter): pine 14.5 cm / 3.1 m (n = 5303); spruce 14.8 cm / 3.3 m (3661); birch 11.5 cm / 3.3 m (2282). It reports Jakobsons 1970 as finding smaller crown diameters in conifers than in deciduous trees, larger crowns in southern than in northern Sweden, and an almost linear relation between crown diameter and dbh.

Hasenauer 1994 (BOKU Schriftenreihe 8, table 4), stand-grown crown width against dbh: spruce N = 3732, a0 = 0.495, a1 = 0.662; pine N = 670, 0.034, 1.320; beech N = 340, 0.882, 0.604. The equation is an image; the form width[m] = a0·d[cm]^a1 is inferred. Not used in the report.

### Shade tolerance

Niinemets & Valladares 2006, Ecological Monographs, appendix A (https://esapubs.org/archive/mono/M076/020/appendix-A.htm). Scale 0 (no tolerance) to 5 (maximal); ± is the SE across data sources.

| Species | Shade | Drought | Waterlogging |
|---|---|---|---|
| Pinus sylvestris | 1.67 ± 0.33 | 4.34 ± 0.47 | 2.63 ± 0.08 |
| Picea abies | 4.45 ± 0.5 | 1.75 ± 0.41 | 1.22 ± 0.12 |
| Betula pendula | 2.03 ± 0.09 | 1.85 ± 0.21 | 1.67 ± 0.12 |
| Betula pubescens | 1.85 ± 0.07 | 1.27 ± 0.18 | 2.98 ± 0.21 |
| Populus tremula | 2.22 ± 0.07 | 2.85 ± 0.25 | 2.07 ± 0.04 |
| Alnus glutinosa | 2.71 ± 0.5 | 2.22 ± 0.66 | 3.9 ± 0.2 |
| Salix caprea | 2.16 ± 0.08 | 2.24 ± 0.23 | 2.84 ± 0.34 |
| Sorbus aucuparia | 2.73 ± 0.21 | 2.11 ± 0.34 | 1.76 ± 0.13 |
| Quercus robur | 2.45 ± 0.28 | 2.95 ± 0.31 | 1.89 ± 0.18 |
| Fagus sylvatica | 4.56 ± 0.11 | 2.4 ± 0.43 | 1.02 ± 0.01 |
| Fraxinus excelsior | 2.66 ± 0.13 | 2.5 ± 0.25 | 2.7 ± 0.3 |
| Acer platanoides | 4.2 ± 0.37 | 2.73 ± 0.16 | 1.46 ± 0.23 |
| Tilia cordata | 4.18 ± 0.16 | 2.75 ± 0.15 | 1.83 ± 0.16 |
| Carpinus betulus | 3.97 ± 0.12 | 2.66 ± 0.16 | 1.65 ± 0.06 |
| Aesculus hippocastanum | 3.43 ± 0.27 | 2.82 ± 0.15 | 1.39 ± 0.17 |
| Ulmus glabra | 3.53 ± 0.13 | 2.41 ± 0.13 | 2.03 ± 0.44 |
| Larix decidua | 1.46 ± 0.29 | 2.31 ± 0.55 | 1.1 ± 0.08 |
| Juniperus communis | 1.71 ± 0.52 | 4.41 ± 0.59 | 2.07 ± 0.07 |
| Abies alba | 4.6 ± 0.06 | 1.81 ± 0.28 | 1.02 ± 0.02 |

More shade scores from the same table: Acer pseudoplatanus 3.73; Acer campestre 3.18; Quercus petraea 2.73; Alnus incana 2.3; Prunus avium 3.33; Prunus padus 3.26; Corylus avellana 3.53; Malus sylvestris 2.32; Tilia platyphyllos 4.0; Ulmus laevis 3.67; Taxus baccata 4.43; Pinus mugo 1.72; Salix alba 1.99; Salix fragilis 1.42; Populus nigra 2.46; Sorbus intermedia 2.66; Crataegus monogyna 1.93; Larix sibirica 1.35.

### Light minima

- Hagemeier & Leuschner 2019, Forests 10(10):925 (first via page summary; then read as PDF text, which confirmed every number below, so the report tags them S). Table 5, means of two stands per species, in the order birch, sessile oak, hornbeam, lime, beech: LAI 4.6, 5.5, 8.3, 7.1, 8.4 (litter buckets, 1998 and 1999); extinction coefficient K_PAR 0.37, 0.48, 0.51, 0.48, 0.51; the paper's own clumping index 0.42, 0.51, 0.55, 0.51, 0.55 (solved from a Monsi–Saeki transmittance model with leaf area, leaf angle and leaf transmittance; not the satellite Ω). Shade-leaf minima are medians of 120–150 readings per species. Mature closed stands in Germany, quantum sensors, overcast sky. Minimum light demand of shade leaves, % of incident light: *B. pendula* 21.0, *Q. petraea* 6.3, *C. betulus* 2.5, *T. cordata* 3.0, *F. sylvatica* 0.8. Saplings 50–90 cm tall: 21.0, 11.4, 3.3, 3.6, 3.4. Forest-floor light, median %: 14.8, 8.4, 1.3, 1.4, 1.3. Litter-trap LAI: 4.6, 5.5, 8.3, 7.1, 8.4. Light extinction coefficients from 0.37 (birch) to 0.51 (beech, hornbeam).
- Legner, Fleck & Leuschner 2014, Trees 28:263–280 (nw-fva.de PDF). 26 adult trees in Hainich, relative irradiance from hemispherical photos at each leaf. Lowest values near shade leaves: not below 0.05 (*F. excelsior*) or 0.03 (*A. pseudoplatanus*); 0.02 or 0.01 for *C. betulus*, *T. cordata*, *F. sylvatica*. *F. excelsior* lacked shade leaves at relative irradiance below 0.1.
- Legner et al. 2013, Ann. For. Sci. 70:557–570, table 1: LAI *F. excelsior* 5.8, *A. pseudoplatanus* 5.2, *C. betulus* 8.3, *T. cordata* 7.1, *F. sylvatica* 7.4; architectural model Rauh, Scarrone, Troll, Troll, Troll in the same order (rows matched from an extracted table by family column; the five species are in five families, so the match is unambiguous). Same table: maximum height under 40, under 40, under 35, 45 and 50 m; longevity 250–300, 150–600, 150–300, 400 (to 1,000) and 350 (to 900) years. The table is a compiled trait table (LAI from 20 beech stands and one or two stands for the others), so the report tags its values s. Light under closed stands: 0.5–3% for beech, lime and hornbeam; about 2–5% under sycamore; over 5% under ash.
- Evstigneev 2018, Russian Journal of Ecosystem Ecology 3(3), table 1: light minimum of undergrowth, % of full light, at four sizes (≤ 10 cm, about 0.8 m, 2 m, 6 m). Pinus sylvestris 6.0 / 11.0 / 13.9 / 34.3; Betula pendula 3.1 / 4.5 / 9.6 / 23.0; Populus tremula 2.7 / 4.3 / 6.6 / 17.9; Salix caprea 1.5 / 2.8 / 6.4 / 13.9; Quercus robur 1.2 / 2.6 / 4.5 / 10.4; Picea abies 1.04 / 1.06 / 1.17 / 1.33; Carpinus betulus 0.71 / 1.47 / 1.50 / 1.84; Fraxinus excelsior 0.38 / 0.50 / 0.88 / 4.19; Tilia cordata 0.60 / 0.71 / 0.81 / 0.98; Ulmus glabra 0.48 / 0.58 / 0.66 / 1.08; Acer platanoides 0.28 / 0.36 / 0.45 / 0.78. Whole-plant survival of undergrowth in Bryansk forests, luxmeter; not branch level.
- Wyka et al. 2012, Oecologia (PMC3422461), Polish common garden: relative irradiance at the lowest living branch was below 10% in all species, lowest in *Thuja plicata* (1.5%) and two *Acer* (below 3%). No Nordic natives.
- Kothari et al. 2025: L_base = ln(I_base/I_0); 12 North American species; 51.3% of variation explained by species identity; negative correlation with shade tolerance (R² = 0.411). Per-species values are in a figure only (data at Borealis, DOI 10.5683/SP3/OYURVJ, not fetched).
- Not found: Ellenberg's or Wiesner's relative light minima in a citable online source; measured crown-base light for mature *Pinus sylvestris*, *Picea abies* or *Betula pendula*.
- Bequet et al. (orbi.uliege.be author manuscript), hemispherical photography in Flanders: average LAI about 2.3–3.5 for beech, 2.2–3.0 for oak, 1.6–2.3 for pine.

### JRC atlas chapters read in this pass

- *Juniperus communis*: slow-growing evergreen; multi-stemmed shrub or tree-like; needles in whorls of three, sessile, 5–12(15) mm, one white band on the upper side; seed cones purple to black, up to 1 cm, ripening in the second or third year; drought and cold tolerant, needs plenty of light. No height, lifespan or bark statement.
- *Larix decidua*: to 45 m, rarely over 50 m; 600–800 years, over 1000 at high elevation; trunk monopodial, straight or curved at the base on slopes, diameter 1–1.5 (2) m; bark fissured, reddish brown to light grey; needles in bunches of 20–40, 1.5–4 cm long, 1 mm wide, light green, yellow in autumn; seed cones about 2.5 cm, persisting up to 10 years; light-demanding pioneer.
- *Betula*: *B. pendula* to 30 m, *B. pubescens* rarely beyond 20 m; *B. pendula* branches droop, *B. pubescens* grow upwards or horizontally; leaves 3–7 cm against 2–5 cm; bark silvery-white with dark lenticels, darkening and fissuring with age; 90–100 years, rarely 150; light-demanding; free-standing trees can flower at ten.
- *Quercus robur* and *Q. petraea*: usually 30 m and up to 1 m diameter, over 40 m and 3–4 m possible, over 1000 years in some cases; the main trunk of *Q. robur* tends to disappear in the crown with irregular boughs, *Q. petraea* keeps a main stem; bark grey, fissured in rectangular elongate blocks; leaf stalk 2–7 mm (*Q. robur*) against 13–25 mm; both light-demanding, canopies let much light through.
- *Alnus glutinosa*: normally about 60 years (maximum to 160), 10–25 m, exceptionally 35–40 m; leaves obovate, 4–10 cm; bark brown and smooth, later dark, rough and fissured; light-demanding; shaded branches die off, so the live crown shrinks relative to the tree.
- *Salix caprea*: tree or shrub to 10 m, exceptionally 15 m; trunk occasionally 40 cm; leaves broadly elliptic, 5–12 cm; bark smooth, later irregularly cracked; very shade-intolerant, yet one of the few willows found in forest understories.

## Species-sheet audit

A read-only audit compared the species sheets, the foliage tables and the model-preset table with the notes. What changed in the report:

- **Tags lowered to s** where the notes record only an abstract, a snippet or a congener: Nicolini 2000 (beech, abstract); the JRC lime chapter (snippet); Mäkinen 1999 (7 years to branch death, more than 40 years to occlusion: abstract summary); Sydorenko 2019 (abstract page); Minamino & Tateno's beech values (*Fagus crenata*, a congener); oak cladoptosis; the *T. × europaea* epicormic remark; the Wikipedia alder crown note; the CIRAD spruce page.
- **Tags split** where one cell mixed a sourced word with an estimate: ash "opposite" (S) and "decussate" (E); ash forking (S: caused by frost, drought or browsing; the bud-loss mechanism is E); birch 2-ranked twigs (S, genus) and spiral long shoots (E); aspen near-perpendicular branches (S) and 90° (E); spruce needles 1–2 cm (S) and the 2.5 cm upper bound (E); spruce bark colour (S) and "thin scales for life" (E); larch needle bunches (S) and long-shoot phyllotaxis (E).
- **Tags raised** where a second-pass source exists: silver birch leaves 3–7 cm and downy birch 2–5 cm (JRC); birch sympodial shoot ends (congener in Millet, s); Pretzsch 2019 fits added to the crown cells of pine, spruce, birch, alder, oak, beech, ash, lime and hornbeam.
- **Wrong context fixed**: beech "10–50°" was a twig-to-branch angle in the branch-angle column; willow cells mixed crack willow sources with goat willow; the USDA alder height is for a good site; the Swedish-plantation context of the SLA values; the pine whorl counts' stand age; the CD/DBH comparison now uses DBH 30 cm, the size the estimates are for (beech falls outside its estimate at both sizes, which the report now says).
- **Contradictions removed**: Rauh I / Rauh II now written out in sheet A to match the preset table; alder and crack willow added to the preset table; goat willow has one wording in both tables; rowan's shoot end; beech LAI 7.2–8.4 in the sheet; the two sentences that said juniper and larch were missing; "no ages per stage" (lime has two data points in Campanella).
- **Recomputed**: three cells of the Pretzsch table (hornbeam 4.4 m, lime 4.0 m, alder 2.8 m at d = 25 cm).
- **Added from the notes**: Franceschi crown-length fits, sample sizes, R² and crown-shape shares; Dahlhausen height fits; Finnish inventory crown means; open-grown height at DBH 10 cm; largest stem diameters; growth timing for aspen and alder; cone sizes; seed-onset ages; pine needle retention; compass angles in pine whorls (added as random, corrected on 2026-12-14: Mäkelä et al. 1997 space them evenly); leaf sizes for alder and goat willow.

Not applied: a "max DBH" column (given as a list under sheet A instead); the needle-biomass turnover figure, which was not found in the notes.

## Sources not reached in this pass

Kozak 1988 full text; Hasenauer 1997 coefficient table; Jakobsons 1970 and Heureka crown-width documentation; TreeSketch supplementary table; Kothari 2025 per-species data; Bréda 2003; Schmucker et al. 2022 supplementary table (oak and beech quantile coefficients); web.archive.org copies in general (the fetch tool refuses it); docs.boxophobic.com (certificate error in the first pass, not retried).
