// Trees from parameters, for the web tree editor and the `trees` CLI alike: a stem, a few main limbs
// well apart, side branches leaving them at irregular nodes, twigs, and needle cards cut from a texture
// atlas. Inspired by ez-tree's per-level knobs (angle, children, length, gnarliness, a lifting force),
// with what it lacks for a Scots pine: every branch gets its own angle, turn and length, branches leave
// in nodes, limbs sag and turn up, and the crown starts part-way up the stem.
//
// Space: metres, z up, the stem's foot at the origin (the NatureManufacture wind bends a tree by the
// distance to its origin). What a mesh carries for the NM tree shaders:
//   alpha  the leaf shader's shiver mask (0 = still): 0 on all bark and at a card's stem, rising along it
//   uv     bark: NatureManufacture's trunk textures run foot to top once over the stem (pine: grey to orange)
//          and limbs take their top; a tiling bark (materials.barkTileM) tiles on stem and limbs alike;
//          leaves: the card's rectangle in the atlas
//   uv3    bark detail tiling (the bark shader's third uv set)
//   shade  light reaching the leaves inside the crown or the hollows between buttresses, 1 on other wood
//   wind   per vertex, for a wind shader of one's own (Godot's, Unity 6's): flutter (0 at a card's stem -> 1 at its
//          far end, 0 on bark), sway (0 on the stem and the main boughs -> 1 at the outermost twig tips; a card takes
//          its branch's value where it sits, so it moves with the wood), phase (0..1, one per main bough, a little
//          apart on each branch of it: a bough's leaves move together)
// Two sub-meshes in this order: bark, leaves.

import { footCorner, footRingsM, footSample, growFoot, type Foot, type FootParams } from './foot';
import { mountNeedles, type Shoot } from './needles';
import { TreeRng } from './rng';
import { DEFAULT_LAYOUT, growLayout, type LayoutNote, type TreeLayout } from './layout';
import { DEFAULT_WHORLED, growWhorled, type WhorledCrown, type WhorledParams } from './whorled';
import { pointAt, Reduction, type ReduceLevel, type ReduceSprite } from './reduce';
import { grow as growTree, radiusAt, startTree, type GrownTree, type TreeGrowth } from './simulator/grow';
import { withoutLowWhorls } from './simulator/cut';
import type { Neighbours } from './simulator/light';
import { profile as growthProfile } from './simulator/profiles';
import type { SideLight } from './simulator/settings';
import type { Damage } from './simulator/shedding';
import { createSkyField, createThinGraph, evalSkyExposure, evalWoodSkyShade, querySkyOne, runThin, type WasmSky, type WasmThin } from './wasm/bridge';

export { TreeRng };
export type V3 = [number, number, number];

export interface TreeSprite {
    id: string;
    /** u0, v0, u1, v1 in the atlas, origin bottom left. */
    rect: [number, number, number, number];
    /** Where the twig's stem starts. */
    base: [number, number];
    weight: number;
    /** A twig that hangs from its base (birch, willow): the card falls nearly straight down from its base, whatever
     *  way its branch points and whichever end of the rectangle the base is at. */
    hang?: boolean;
    /** The base is at the rectangle's top, but the twig follows its branch outwards instead of hanging (a spruce
     *  spray drawn stem up). */
    along?: boolean;
    /** The card's width as a part of the picture's own (0.6 = leaves drawn narrower: a broad-leaved shoot as a
     *  narrow-leaved one). */
    width?: number;
    /** The real size of what the rectangle shows: the metres its height stands for. With leafAreaM2, a simulated
     *  tree's cards (TreeParams.simulated) are drawn so that their pictures hold the grown tree's needles. */
    sizeM?: number;
    /** The one-sided leaf area the picture shows at sizeM, square metres. A card drawn s times as high holds s² times it. */
    leafAreaM2?: number;
    /** Signed angle from picture up towards the alpha centroid, measured at the twig base. */
    aimRad?: number;
    /** Where the picture's alpha lies across the rectangle: u0, u1 in the atlas for equal bands from v0 to v1. A
     *  card's outer vertices follow it, so a fan of leaves gets a narrow card at its stem (less overdraw). */
    profile?: [number, number][];
    /** Dead leaves: only the cards that are dry by rule (needles.dry) get it, never one picked by weight. */
    dry?: boolean;
}

export interface TreeMaterials {
    /** Names of the materials the tree is drawn with (NatureManufacture's, copied per course in Unity). */
    bark: string;
    leaves: string;
    sprites: TreeSprite[];
    /** Set for a bark texture that tiles (metres one picture covers round the stem); unset for NatureManufacture's
     *  trunk textures, which run foot to top once over the stem. */
    barkTileM?: number;
    /** The leaf atlas' width over its height when it is not square (0.5 = twice as tall as wide). */
    atlasAspect?: number;
    /** Include each card's attachment point for the CTI wind vertex layout. */
    cti?: boolean;
    /** Leaf shoots: at a level with leafCount set, each card is drawn as one shoot of single leaves instead of one
     *  picture of a spray, each leaf one sprite of the atlas (a leaf picked by weight). Unset = cards as pictures. */
    leafShoot?: TreeLeafShoot;
}

/** One leaf shoot, in the shoot's own metres: y runs along the shoot from its foot (the card's point), x and z across.
 *  A card of length len draws the shoot scaled by len x cardScale / lengthM. A leaf's stem sits at its sprite's base. */
export interface TreeLeafShoot {
    lengthM: number;
    /** Leaves on a whole shoot; the first sits firstM up the shoot, the next ones stepM apart. */
    leaves: number; firstM: number; stepM: number;
    /** Each leaf turns this far (radians) round the shoot from the one below, plus or minus turnJitter. */
    turn: number; turnJitter: number;
    /** A leaf's length in metres, from min to max. */
    leafM: [number, number];
    /** How far a leaf rises along the shoot per metre it reaches out, from min to max. */
    rise: [number, number];
    /** How far a leaf's width tilts along the shoot, plus or minus, per metre across. */
    tilt: number;
    /** A leaf's half width over its length: the atlas cell's width over its height, halved. */
    width: number;
    /** The leaf folded along its middle rib: the rib's arch and the edges' lift, in parts of its length. */
    arch: number; edge: number;
    /** Each leaf's brightness, from min to 1 (the vertex shade): leaves of one shoot are not all alike. */
    shadeMin: number;
    /** How much of a leaf's own normal it is lit with (0 = the crown's rounded light alone, as a card is). */
    ownNormal: number;
    /** A leaf shoot's own stem at a level with leafStem set: radius at its tip and at its foot, in metres. */
    stemR: [number, number];
}

export interface TreeParams {
    /** Tiling bark size multiplier and local spacing variation. Relief and parallax go to the engine materials.
     *  tileM: above 0, this tree's bark tiles whatever the species' materials say, one picture this many metres
     *  wide and high (a preset drawn with a tiling bark in a species whose other presets take a trunk picture).
     *  0 = the species' own (materials.barkTileM, or the trunk picture). */
    bark: { size: number; variation: number; normalScale: number; parallax: number; tileM: number;
        /** The bark set this tree's pictures come from: '' the species' own (<id>-bark*.jpg/png), else
         *  <id>-bark-<set>*.jpg/png in the species folder. The lab and the export read it; the generator does not. */
        set: string;
        /** A trunk-picture tree drawn with tiling pictures laid over the same texture coordinates (the engines' lower and
         *  upper bark): v follows the girth, so that a step of v is as many metres up the wood as the same step of u is
         *  round it, and a tile is as tall as it is wide on the stem and on every branch, however thin. The trunk
         *  picture itself cannot be drawn with it. Unset = v is the height on the stem. */
        byGirth?: boolean };
    heightM: number;
    trunkRadiusM: number;
    /** Where the crown starts, as a part of the height. */
    crownBase: number;
    crownRadiusM: number;
    leanDeg: number;
    /** How far the stem wanders sideways towards its top. */
    wobbleM: number;
    /** The same tree without its lowest limb nodes. On a simulated tree: the lowest stem nodes that still carry a
     *  branch, living or dead, cut after the growth (simulator/cut.ts). */
    skipWhorls: number;
    /** The stem's radius at its very top, and its least anywhere (0.03 = as before). A young conifer's leader is a
     *  shoot as thick as a finger. */
    stemTipRadiusM: number;
    /** The part of the height where the stem ends. 1 = a stem right through the crown (pine, spruce); about a half =
     *  the stem gives way to its limbs (oak, most broadleaves). */
    stemEndsAt: number;
    /** Root flare: the stem's foot widens into `count` buttress ridges that run into the ground. amount = how much
     *  wider the foot is (1 = twice the radius, ridges on top), heightM = how far up it fades (e-folding), sinkM = how
     *  far the stem goes on below the ground. amount 0 = a round foot, as before.
     *  rough (0..1, optional): the ridges differ in size and spacing, stand sharp with hollows between, run out along
     *  the ground as roots and on up the stem as faint ribs; the foot's rings lie closer and go round in more sides.
     *  irregular (optional, a part of the radius): the stem is that much oval and lumpy on its way up, the oval
     *  turning slowly with height, gone where the boughs grow from it.
     *  rootReach (optional, in basal radii at amount 0.5): form distinct, tapering roots on the buttress ridges.
     *  Zero keeps the original flare.
     *  rootExposure (0..1): lift the surface roots out of the soil without moving the tree.
     *  fluting (part of the local radius): ridges and hollows above the soil, even with buried roots. */
    flare: { count: number; amount: number; heightM: number; sinkM: number; rough?: number; irregular?: number; rootReach?: number; rootExposure?: number; fluting?: number };
    /** The stem's foot by rule (foot.ts): one broad lobe per main root from a height in stem diameters down into the
     *  ground. With lobes above zero it uses the flare's irregularity, fluting and root exposure.
     *  With lobes zero the original flare shapes the foot. */
    foot: FootParams;
    /** The stem's taper: r(z) = R (1 - amount (z/H)^power) + R butt exp(-z / 0.35 m), never under stemTipRadiusM.
     *  0.78, 1.15 and 0.45 are the stem as it always was. An open-grown tree tapers more and sooner (power under 1);
     *  butt is the stem's own swell at the ground, on top of which a foot by rule adds its roots. */
    stemTaper: { amount: number; power: number; butt: number };
    /** Slow unevenness of the stem's outline at the nearest level (bark plates and old knots that a bark picture
     *  cannot put on the edge): a few crossing waves, about sizeM apart round the stem and twice that along it,
     *  amountM their spread in metres, from the ground to toM and fading out over 2 sizeM above. It adds a ring every
     *  half sizeM up to there. amountM 0 = a round stem. */
    stemRelief: { amountM: number; sizeM: number; toM: number };
    /** A spreading crown forks above the clear stem into a few curved boughs. */
    crownForm: 'tiered' | 'spreading';
    /** Inclination of a spreading crown's living shoots towards the leaning side. */
    crownSlopeDeg: number;
    /** Upper UV limit on a non-tiling bark atlas. Old pines retain grey plated bark high up the stem. */
    barkTopV: number;
    /** Stem centreline for a reference tree. XY in crown radii and Z as a fraction of stem height. */
    stemPath: V3[];
    /** Small bends between the traced branch landmarks, in metres. */
    guideWanderM: number;
    /** Above 0, every tree gets a scaffold of its own out of the drawn one (spreadGuides): each bough off the stem
     *  turned about it, leaning further out or less, ending higher or lower and leaving the stem a little higher or
     *  lower; each bough off a bough carried along with its parent and then turned, stretched and moved along it in
     *  its own right. 1 = the spread the park tree was tuned with, 0 = every tree the drawn scaffold. The numbers
     *  come from a random stream of their own, so the rest of the tree keeps its own for a given seed. */
    guideSpread: number;
    /** Above 0, the scaffold reaches the whole crown (reachGuides): where the shell the leaves fill lies further than
     *  this many metres from every bough, a new bough grows there from the wood that reaches it best at a natural
     *  fork angle, until no part of the shell is that far from big wood. Without it the far parts of the crown are
     *  filled by long thin shoots from the nearest drawn bough, which hang. 0 = the drawn boughs only. */
    guideReachM: number;
    /** Above 0, a guided bough grows out of its parent instead of being stuck into it: it leaves along the
     *  parent's own direction at nearly the parent's girth, then bends out to its first point and thins to its own
     *  girth over this many of the parent's radii. The fork reads as one piece of wood, like a real crotch, without
     *  a cut line where two tubes meet. 0 = straight out at the bough's own girth. */
    boughWeld: number;
    /** A measured or sketched crown. Each path starts on the trunk (-1) or an earlier bough. */
    boughGuides: {
        parent: number; at: number; radius: number; foliageFrom: number;
        /** Fraction of this bough with solid wood collision, measured along its sampled path. */
        colliderTo?: number;
        /** Retained dead wood with bare lateral twigs, visible below an open crown. */
        bare?: boolean;
        /** Where this bough's small bends (guideWanderM) start in their wave: set per tree by spreadGuides. */
        wanderPhase?: number;
        /** X and Y in crown radii, Z in fractions of tree height, relative to the stem's foot. */
        points: V3[];
    }[];
    /** The crown base the guides were drawn at: the preset's own crownBase, filled in when a preset is read
     *  (species.ts). A crownBase other than this moves the guided crown with it (guideShift): the stem's end, the
     *  boughs' feet and the guides' heights slide so that what sat at guideBase sits at crownBase, while the ground
     *  and the top stay. Without it the guides stand where they were drawn, whatever crownBase says. */
    guideBase?: number;
    limbs: {
        /** Limbs per node: one is drawn from this list each time. */
        perNode: number[];
        spacingBottomM: number;
        spacingTopM: number;
        /** 0.35 = each gap is 65..135 % of its spacing. */
        spacingJitter: number;
        /** The part of the height where the last limb leaves the stem. */
        topAt: number;
        /** Angle above level at the stem, lowest and highest limb. */
        elevBottomDeg: number;
        elevTopDeg: number;
        elevJitterDeg: number;
        sagBottom: number;
        sagTop: number;
        upturnBottom: number;
        upturnTop: number;
        crooked: number;
        /** The top limbs' length as a part of the crown radius: small = a crown that narrows upwards. */
        topLength: number;
        /** How the crown narrows from its base to topLength: 1 = a straight cone (spruce), 2.5 = wide until near the top. */
        taper: number;
        /** No limb is shorter than this, for a 16 m tree (it scales with the height). */
        minLengthM: number;
        /** The lowest limbs' length against the crown's outline (0.82 = as before), growing to the full length over
         *  the lowest `bottomOver` of the crown's height (0.2 = as before). A young pine's lowest whorls are its
         *  oldest and most shaded: shorter than those above them. */
        bottomLength: number;
        bottomOver: number;
        /** Fractional difference in limb length towards and away from the stem's lean. */
        windBias: number;
        /** The limbs' thickness against the generator's own (1 = as before). A pine in whorls carries four or five
         *  limbs at one height, each thin against the stem; their side branches and twigs thin with them (by less). */
        thickness: number;
    };
    sides: {
        /** Where along a limb the first node sits. */
        startAt: number;
        spacingMinM: number;
        spacingMaxM: number;
        perNode: number[];
        angleMinDeg: number;
        angleMaxDeg: number;
        /** Length as a part of the limb's, before it shortens towards the limb's tip. */
        lengthMin: number;
        lengthMax: number;
        /** 1 = branches leave all the way round the limb, 0 = only sideways. */
        upDown: number;
        crooked: number;
        /** How much a side branch's outer part falls instead of turning up (0 = pine, oak; 1 = a weeping birch). */
        droop: number;
    };
    twigs: {
        perM: number;
        angleMinDeg: number;
        angleMaxDeg: number;
        lengthMinM: number;
        lengthMaxM: number;
    };
    needles: {
        /** Cards per clump at a limb's tip, a side branch's tip, a twig's tip and a twig's middle. */
        limbTip: number;
        sideTip: number;
        twigTip: number;
        twigMid: number;
        /** A twig-tip card's length; the other clumps scale from it. */
        sizeM: number;
        /** How much a card rises instead of following its branch, and how much the cards of a clump spread. */
        upward: number;
        scatter: number;
        /** How much the cards shrink on limbs shorter than the crown radius (0 = one size everywhere; 0.8 = a spruce's
         *  pointed top). */
        shrinkTop: number;
        /** How much a card points away from the crown's middle instead of along its branch (a globe willow's shoots). */
        outward: number;
        /** Above 0, no card starts outside a ball round the stem's top: its radius is this part of the crown radius
         *  sideways and ballHeight times that up and down (a globe willow's even dome). 0 = no such limit. */
        ball: number;
        ballHeight: number;
        /** Above 0 the ball is a smaller core (1 - this of its radius) with a dozen small balls of their own sizes
         *  standing out of it (a globe willow's crown of small globes). 0 = one smooth ball. */
        ballBumps: number;
        /** With a ball: a clump that starts nearer its middle than this part of its radius is moved straight out into
         *  the band between that and the surface. Nobody sees into a closed crown, so every card goes where it shows
         *  (0 = leaves all through). */
        shell: number;
        /** With a ball: 1 = the cards lie over its surface like shingles, pointing up and a little out, instead of
         *  following their branches (a card that points straight out of a crown is seen edge-on). */
        shingle: number;
        /** Above 0, each main limb's cards also stay inside a ball of their own near the limb's end, this part of
         *  the crown radius wide: the crown becomes a cluster of rounded lobes (a globe willow). 0 = off. */
        lobe: number;
        /** Hanging twigs (sprites with `hang`) only. alongPerM = strands hung per metre along the outer part of
         *  every limb and side branch, besides the clumps at the tips. hangTaper = how much shorter the strands are
         *  at the top of the crown than at its base. hangReach = how far a strand goes out with its branch before
         *  it falls, as a part of its length. innerShade = how much darker the leaves are towards the stem. */
        alongPerM: number;
        hangTaper: number;
        hangReach: number;
        /** How far a strand's tip ends below its base, as a part of its length: 1 = it hangs (weeping willow), about
         *  0.4 with a long hangReach = a shoot that stands out from the crown and nods at its tip (globe willow;
         *  with `outward` the shoots leave away from the crown's middle). */
        hangDrop: number;
        innerShade: number;
        /** How much a card's sides curl up across it (a part of its length; 0 = flat across). */
        cup: number;
        /** Metres a clump's cards stray from its point (a normal spread, this twice its deviation): above 0 a broadleaf
         *  crown is an even, see-through spray of leaves instead of balls of cards with holes between them.
         *  On grown shoots the spread is measured along a growth step, up to its full length. */
        spread: number;
        /** How far a card may follow a twig that bows down instead of rising off it (0 = never down: needles;
         *  1 = a leaf spray hangs with its falling twig). */
        nod: number;
        /** Grown shoots: degrees a side spray stands off its shoot (0 = 38-62, close along it), and how much it then
         *  hangs (0 = not; 1 = as much down as out). Wide and hanging, the sprays stand out from the twig
         *  instead of lying round it like a sleeve. */
        sprayDeg: number;
        sprayDrop: number;
        /** Grown shoots, 0 = off (as before): a shoot's sprays as a tapering run of leaves instead of one clump of
         *  like cards per bud. At 1: the sprays shrink towards the shoot's tip (by the wood left beyond their bud) and
         *  within a bud's clump towards the bud, their sizes spread wider, their attachments reach further back along
         *  the wood, neighbouring cards are turned well apart round their own axis (never two in one plane), and the
         *  small twig a spray hangs on (grown.leafTwigM) shortens with the spray. The leaves' total area and the card
         *  count stay as they are. Between 0 and 1 the changes scale. */
        sprayRun: number;
        /** 0 = off (as before). Above 0, each leaf vertex's shade (the light the leaf shader darkens it by) also falls
         *  with the foliage between it and the open sky: the leaf area met by rays over the sky's hemisphere through a
         *  density grid of every card (inside the crown and under each clump little sky is left; the top and the
         *  outer faces keep theirs). 1 = the shade is that sky exposure (in place of the crown envelope's depth, which
     *  dims the outer leaves too); in between, a mix of the two. The same
         *  cards' grid for every LOD. The Unity leaf shader's Crown Shade sets how much of the shade it applies
         *  (engine.ts --leaf-crown-shade). */
        skyShade: number;
        /** 0 = off (as before): every card of a clump takes its own way. 1 = the cards at a shoot's end stand
         *  crossed on one axis, in sets of three turned 60 degrees apart (two left over: 90 degrees), the picture's
         *  foot at the wood: a tuft with a face to every side. The axis is the shoot's way, lifted by `upward` and
         *  strayed by `scatter`; a second set sits 0.4 card back along the wood. For a picture that is itself a
         *  branch end with its twigs (pine). */
        crossed: number;
        /** 0 = off (as before): a card is lit as part of one round crown. Above 0 (with `crossed`), by this part as
         *  a ball of its own round the middle of its set of cards: each tuft light above and dark below. */
        tuftRound: number;
        /** 0 = off (as before). Above 0, the wood inside the crown (from the lowest leaf card up) takes the same sky
         *  exposure as the leaves round it (needles.skyShade's measure, at each wood vertex): its vertex shade (vertex
         *  colour a, which the bark shader's Stem Occlusion and Crown Shade read) becomes a mix of its own and that
         *  exposure, by woodShade. The stem below the crown keeps its own. Optional: unset = 0. */
        woodShade?: number;
        /** 0 = off (as before). Above 0, the darkest leaf shade (vertex colour a, after skyShade) is lifted on a soft
         *  curve: a leaf with no light left keeps shadeFloor of it, shades from 2 x shadeFloor up stay as they are,
         *  and in between the curve joins them smoothly (quadratic, the same slope at the knee). The contrast between
         *  lit and half-shaded leaves stays; only the darkest tail is compressed. Optional: unset = 0. */
        shadeFloor?: number;
        /** 0 = off (as before). Grown crowns only: on exposed shoots (open sky at the wood above SHOOT_SKY) foliage
         *  builds up along the bare wood before the leafy part and runs out beyond each tip. Along wood a little
         *  thicker than grown.leafRadiusM (up to 2.2 x), small single leaves at irregular spacing, smaller and rarer
         *  the thicker the wood; beyond each exposed tip 1 to 3 small leaves further out. shootLeaves scales how many
         *  (1 = about one per 0.2 m of bare exposed wood). Their own random stream: the rest of the tree is unchanged.
         *  Optional: unset = 0. */
        shootLeaves?: number;
        /** 0 = off (as before). Whorled crowns only: the cards sit along the outer shoots with their feet on the wood
         *  (needles.ts) in place of one clump at each tip. The farthest from a tip that a card sits, for a 16 m tree,
         *  metres. limbTip, twigTip, twigMid, crossed and tuftRound then have no say. Optional: unset = 0. */
        shootM?: number;
        /** With shootM: metres of wood between two side cards, for a 16 m tree. Like sizeM and shootM it is scaled by
         *  the tree's height, so a low tree states larger numbers for the same cards. */
        shootStepM?: number;
        /** With shootM: the most of a branch's length that has cards, 0..1. Default 0.6. */
        shootPart?: number;
        /** How far a card is folded along its middle, degrees, its sides up (tapered organic cup + twist on even
         *  lod.cardCols, subtle tip twist on 1-column cards). */
        foldDeg?: number;
        /** How much of a card's light comes from straight up (the rest as from one rounded crown). */
        upLit?: number;
        /** With shootM: the part of the most shaded branches whose innermost card is dry. */
        dry?: number;
    };
    /** A crown grown towards a cloud of points in its envelope (space colonisation), from the guided boughs out: the
     *  wood forks again and again, thinner each time, and every branch bows under the weight it carries. 0 attractors
     *  = off. */
    grown: {
        attractors: number;
        /** The envelope: its foot and its widest point as parts of the height (top = the tree's height, width = the
         *  crown radius), and the inner part of it, as a part of the way out, that grows little (a hollow crown). */
        base: number;
        middle: number;
        hollow: number;
        /** How far a point draws the nearest shoot, how near a shoot takes it away, and a shoot's step, in metres. */
        reachM: number;
        killM: number;
        stepM: number;
        /** How much a shoot turns up towards the light as it grows, and how much it wavers off its way. */
        up: number;
        crooked: number;
        /** How far off its parent's way a shoot leaves that grew straight out from its bud, in degrees (0 = every
         *  shoot as it grew, most of those on a guide straight out). A shoot that grew wider than about half of
         *  this is turned towards its parent's way at the foot (one at a right angle to this angle, a narrower one by
         *  less), and the turn eases out over the next spans: it leaves along its parent and curves into its course.
         *  Its first point is smoothed like the others (no corner at the first ring). What it carries moves with it
         *  unturned: no branch, fork or leaf is added or lost, the leaves end up half a metre or so from where they
         *  grew (a good metre at most) and the crown a hand or two wider. */
        leaveDeg: number;
        /** Upward turn of the free ends after sag, from 0 (unchanged) to 1 (full response). */
        tipLift: number;
        /** Target bend radius in metres during shoot smoothing. Positive values also restore growth lengths
         *  before setting the fork angles and lifting the tips. Zero keeps the original point averaging. */
        bendRadiusM: number;
        /** Metres between the buds a guide sprouts from. */
        budM: number;
        /** A tip's radius, and the pipe exponent that thickens the wood towards the boughs (2 = area kept). */
        tipRadiusM: number;
        pipe: number;
        /** Girth a shoot gains per metre of wood beyond it, whatever it carries (a long lone shoot is not a tip). */
        taperPerM: number;
        /** How much a branch bows under its load: the moment over the fourth power of its girth (thin shoots carrying
         *  leaves fall, thick wood barely moves). */
        sag: number;
        /** The most a shoot bows under its load, in degrees from the way it grew (a living branch holds its angle
         *  with new wood: mid-crown branches sag 5-20 degrees, they do not go on falling along their length).
         *  0 = no limit but the steepest hang. */
        sagMaxDeg: number;
        /** How much a guide thickens to support the shoots it carries (0 = fixed taper, 1 = full demand). */
        loadSupport: number;
        /** Wood thicker than sideRadiusM is a limb; thinner than twigRadiusM a twig (a LOD drops twigs first). */
        sideRadiusM: number;
        twigRadiusM: number;
        /** Leaves sit along shoots thinner than this, besides the tips. */
        leafRadiusM: number;
        /** A leaf spray on wood thicker than leafTwigFromM (radius) hangs out on its own small twig this long (a third
         *  either way), as leaves do: on thin twigs out from the branch, not straight on it. 0 = cards sit on the wood. */
        leafTwigM: number;
        leafTwigFromM: number;
        /** Tips lit as one rounded cluster of leaves: lit on top, shaded underneath. */
        clusterTips: number;
        /** Above 0, the points gather in this many balls of clumpM radius: the leaves grow in clusters with air
         *  between them, each lit round its own middle, the outer ones standing out of the envelope. 0 = points evenly
         *  through the envelope. */
        clumps: number;
        clumpM: number;
    };
    /** A pine's crown grown year by year in whorls (whorled.ts). years 0 = off; on, it stands in for limbs, sides and
     *  twigs, whose numbers then do nothing. */
    whorled: WhorledParams;
    /** The main limbs and their forks as given (layout.ts), the rest grown on them by the whorled rules. With limbs
     *  it stands in for the whorled crown and for limbs, sides and twigs. */
    layout: TreeLayout;
    /** A tree grown by the simulator (docs/tree-simulator.md) and reduced to what each level draws (reduce.ts):
     *  profile '' = off. On, the stem, its wood and its needles are the grown tree's, at this age on a site of
     *  Hägglund's curve, open-grown; heightM, the crown's numbers and every crown form above do nothing. The tree's
     *  seed is the simulator's. Its levels need a triangle budget and a card size (TreeLodSpec.budget, cardM), and
     *  its sprites their real size and leaf area (TreeSprite.sizeM, leafAreaM2). */
    simulated: {
        profile: string; age: number; curve: 'hagglund-1974-pine'; index: number; regeneration: 'natural' | 'planted';
        light?: SideLight[]; neighbours?: Neighbours[]; damage?: Damage[]; inputs?: Record<string, number>;
    };
}

export const DEFAULT_PARAMS: TreeParams = {
    bark: { size: 1, variation: 0, normalScale: 1, parallax: 0.025, tileM: 0, set: '' },
    heightM: 16, trunkRadiusM: 0.36, crownBase: 0.3, crownRadiusM: 7.4, leanDeg: 0, wobbleM: 0.3, skipWhorls: 0, stemTipRadiusM: 0.03, stemEndsAt: 1,
    flare: { count: 5, amount: 0, heightM: 0.45, sinkM: 0, rough: 0, irregular: 0, rootReach: 0, rootExposure: 0, fluting: 0 },
    foot: { lobes: 0, lobesMax: 0, heightDbh: 0.9, amount: 0.5, swell: 0.12, toe: 0.35, toeHeight: 0.12, roots: 0, uneven: 1, variation: 0, ribs: 0.04, sinkM: 0.3 },
    stemTaper: { amount: 0.78, power: 1.15, butt: 0.45 },
    stemRelief: { amountM: 0, sizeM: 0.12, toM: 2.5 },
    crownForm: 'tiered', crownSlopeDeg: 0, barkTopV: 1, stemPath: [], guideWanderM: 0, guideSpread: 0, guideReachM: 0, boughWeld: 0, boughGuides: [],
    limbs: {
        perNode: [1, 1, 1, 2], spacingBottomM: 1.45, spacingTopM: 0.75, spacingJitter: 0.35, topAt: 0.87,
        elevBottomDeg: 14, elevTopDeg: 50, elevJitterDeg: 7, sagBottom: 0.5, sagTop: 0.12, upturnBottom: 0.9, upturnTop: 0.4, crooked: 0.3, topLength: 0.28, taper: 2.5, minLengthM: 2.2, bottomLength: 0.82, bottomOver: 0.2, windBias: 0, thickness: 1,
    },
    sides: {
        startAt: 0.2, spacingMinM: 0.35, spacingMaxM: 1.25, perNode: [1, 1, 2, 2, 3], angleMinDeg: 25, angleMaxDeg: 70,
        lengthMin: 0.25, lengthMax: 0.8, upDown: 0.6, crooked: 0.4, droop: 0,
    },
    twigs: { perM: 3.3, angleMinDeg: 25, angleMaxDeg: 80, lengthMinM: 0.35, lengthMaxM: 1.1 },
    needles: { limbTip: 6, sideTip: 5, twigTip: 4, twigMid: 2, sizeM: 1.1, upward: 0.5, scatter: 0.8, shrinkTop: 0, outward: 0, ball: 0, ballHeight: 0.85, ballBumps: 0, shell: 0, shingle: 0, lobe: 0, alongPerM: 0, hangTaper: 0, hangReach: 0, hangDrop: 1, innerShade: 0, cup: 0, spread: 0, nod: 0, sprayDeg: 0, sprayDrop: 0, sprayRun: 0, skyShade: 0, crossed: 0, tuftRound: 0, woodShade: 0, shadeFloor: 0, shootLeaves: 0, shootM: 0, shootStepM: 0.3, shootPart: 0.6, foldDeg: 0, upLit: 0, dry: 0 },
    grown: { attractors: 0, base: 0.22, middle: 0.6, hollow: 0.4, reachM: 1.8, killM: 0.5, stepM: 0.22, up: 0.25, crooked: 0.1, leaveDeg: 0, tipLift: 0, bendRadiusM: 0, budM: 0.9, tipRadiusM: 0.005, pipe: 2.3, taperPerM: 0.006, sag: 0.15, sagMaxDeg: 0, loadSupport: 0,
        sideRadiusM: 0.035, twigRadiusM: 0.011, leafRadiusM: 0.012, leafTwigM: 0, leafTwigFromM: 0.0075, clusterTips: 10, clumps: 0, clumpM: 1 },
    whorled: DEFAULT_WHORLED,
    layout: DEFAULT_LAYOUT,
    simulated: { profile: '', age: 0, curve: 'hagglund-1974-pine', index: 24, regeneration: 'natural', light: [], neighbours: [], damage: [], inputs: undefined },
};

/** A preset (any part of TreeParams) laid over `base` (the generator's defaults, or a species' own). */
export function resolveParams(preset: DeepPartial<TreeParams>, base: TreeParams = DEFAULT_PARAMS): TreeParams {
    const merge = (base: any, over: any): any => {
        if (over === undefined) return Array.isArray(base) ? [...base] : typeof base === 'object' ? merge(base, {}) : base;
        if (Array.isArray(base) || typeof base !== 'object') return Array.isArray(over) ? [...over] : over;
        const out: any = {};
        for (const k of Object.keys(base)) out[k] = merge(base[k], over[k]);
        return out;
    };
    return merge(base, preset);
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

export interface TreeLodSpec {
    /** Sides of the tubes per branch order; 0 = not drawn. */
    trunk: number; limb: number; side: number; twig: number;
    /** Share of the needle cards kept, and how much the kept ones grow to fill in. */
    cards: number; cardScale: number;
    cardRows: number;
    /** Columns of a card's grid (1 when unset); with a sprite's profile the outer columns follow its leaves. */
    cardCols?: number;
    /** Every n-th point of a branch's centre line is kept. */
    segStep: number;
    /** Redistribute this fraction (0..1) of the spare segStep rings to bends and changes in
     *  taper on side branches and twigs. Zero or unset keeps the usual stride. */
    curveShare?: number;
    /** Points put into each kept span of a limb's centre line along a smooth curve (0 when
     *  unset): a bend seen up close is then round, not a corner between straight pieces. */
    smooth?: number;
    /** Minimum radius in metres for a collar on a grown branch at this level. Off when absent. */
    collarMinM?: number;
    /** With collarMinM: how much the parent's own wood swells towards a branch of that girth where the parent goes
     *  round in six sides or more (0 or unset = not at all, 1 = as tuned): a shoulder that runs back towards the
     *  parent's foot under the branch, a shorter rise in the crotch, and on a parent whose girth does not step down
     *  at the fork (a guide) the girth the branch's wood adds below it. No rings are added. */
    shoulder?: number;
    /** With boughs welded to the stem or to each other (boughWeld): the seam where two of them meet, or one and the
     *  stem, lit as one valley, not as a cut (0 or unset = off; the value is how far from the seam it reaches, in
     *  parts of the other one's radius, 0.6 as tuned). Along the seam both take the light of the two together (their
     *  normals lean to each other's), and the deeper the fold the less sky reaches it (the vertex shade, which the
     *  bark's occlusion reads). Normals and shade only: no ring, no triangle, no moved point, but for the bough that
     *  carries on from the stem's top: it gets one ring more, inside the stem under its foot, so that no light
     *  shows between the stem's last ring and the bough's first. */
    seam?: number;
    /** With collarMinM: the bark led over the collar from the parent into the branch (1; 0 or unset = the branch's own
     *  bark down to the rim, a line where the two patterns meet). The rim takes the parent's own bark and light where
     *  it meets it (the light all round, the bark under the branch), the collar's rings go over to the branch's own,
     *  and the branch's bark is slid along and round so that under the branch, on the lower lip, it is the parent's:
     *  the pattern runs from the parent into the branch there. Towards the crotch the two barks run against each
     *  other round the branch, so there the branch keeps its own down to the rim, as bark does where a ridge is pushed
     *  up between branch and stem. Texture coordinates and normals only: no ring, no triangle, no moved point. */
    collarBark?: number;
    /** With collarMinM: how many times wider and longer the collar's foot lies on the parent than the plain collar's
     *  (2 = twice), where the branch's first span has room: the parent's wood runs out into the branch in a long hollow
     *  curve. Unset or 1 = the plain collar, a low rim round the branch. */
    collarWide?: number;
    /** 1 = the mesh carries `lead` at this level (TreeMesh.lead): at a collar and at the seam of a welded bough the
     *  parent's bark, carried on over the branch, with a weight that falls from the joint. Nothing else changes: no
     *  point, normal or texture coordinate of the mesh, so a shader that does not read it draws what it drew. */
    barkBlend?: number;
    /** A grown branch without a collar (too thin for one, or at a level without collars) stands on its parent's wood:
     *  its first ring, a plain ring at the parent's centre line otherwise, is laid on the parent's surface just under
     *  the skin (each point where its own line along the branch comes out of the round the parent's sides hold),
     *  made this many times wider where the parent has the girth for it, and lit half as the parent is there; the
     *  branch narrows to its own girth at its next ring. 1 = laid on and lit, no wider; 0 or unset = the plain ring. No ring
     *  and no triangle is added. Not for the small twigs the leaf sprays hang on. */
    smallFoot?: number;
    /** Side branches shorter than this are not drawn (their needles stay). */
    sideMinM: number;
    /** A simulated tree (TreeParams.simulated): the most triangles this level may have, wood, collars and cards
     *  together, and the height its cards are drawn at on average, metres. The reduction chooses the wood and groups
     *  the needles to fit; a level that does not fit is reported (TreeBuild.notes), never cut short. A level
     *  without a budget draws the wood and cards of the level before it with its own numbers. On other trees
     *  with rectangular cards, reserve the wood first, then fit whole cards into the remaining triangles. */
    budget?: number;
    cardM?: number;
    /** With twig 0: the share (0..1) of the grown crown's thinnest shoots drawn all the same, those carrying the most
     *  exposed sprays first (needles.skyShade's measure), as 3-sided tubes no thinner than TWIG_KEEP_MIN_R (about a
     *  pixel at 3 m); the small twigs a spray hangs on (grown.leafTwigM) stay out. 0 or unset = none (as before). */
    twigKeep?: number;
    /** With cards < 1: 0 or unset = the kept cards are a random share (as before). Above 0, cards are dropped where
     *  they are densest first (leaf cards within THIN_R of a card's middle that are still kept), the sheltered ones
     *  (needles.skyShade's measure) before the exposed ones, so that sparse sprays crossing openings stay and dense
     *  bunches thin out; 1 = that order alone, between 0 and 1 a mix with the random order. The same number of
     *  cards is kept. */
    thinEven?: number;
    /** With materials.leafShoot: the leaves drawn on each card's shoot (all of them when above the shoot's own
     *  count; fewer are spread along it). 0 or unset = the card is one picture, as before. */
    leafCount?: number;
    /** With leafCount: points along and across one leaf, 3 = folded along its rib (8 triangles), 2 = flat (2). */
    leafGrid?: number;
    /** With leafCount: sides of each shoot's own stem (in the bark), 0 or unset = none. */
    leafStem?: number;
}

export const DEFAULT_LODS: TreeLodSpec[] = [
    { trunk: 10, limb: 6, side: 4, twig: 3, cards: 1.0, cardScale: 1.0, cardRows: 2, segStep: 1, sideMinM: 0 },
    { trunk: 8, limb: 5, side: 3, twig: 0, cards: 0.72, cardScale: 1.18, cardRows: 1, segStep: 3, sideMinM: 0 },
    { trunk: 6, limb: 4, side: 3, twig: 0, cards: 0.46, cardScale: 1.42, cardRows: 1, segStep: 4, sideMinM: 1.3 },
];

export interface TreeMesh {
    /** Flat per-vertex arrays: xyz, xyz, uv, uv, a. */
    positions: number[];
    normals: number[];
    uv: number[];
    uv3: number[];
    alpha: number[];
    /** flutter, sway, phase per vertex (see the head of this file). */
    wind: number[];
    /** Light reaching each vertex, 0..1 (see the head of this file). */
    shade?: number[];
    /** With TreeLodSpec.barkBlend: u, v, weight per vertex. Where a branch grows out of other wood (a collar's rings,
     *  a welded bough near its seam), u and v are that wood's bark carried on over the branch and the weight is how
     *  much of it shows there (1 at the joint, 0 where the branch's own bark is alone; 0 on everything else). For a
     *  shader that lays the one bark over the other; one that does not read it draws the branch's own bark. */
    lead?: number[];
    /** Triangle indices per sub-mesh. Bark faces point outwards; leaves are drawn two-sided. */
    bark: number[];
    leaves: number[];
    cardPivots?: V3[];
    /** Branches of a collar's girth (TreeLodSpec.collarMinM) drawn without one: the collar found no room on the parent. */
    missedCollars?: number;
}

export interface TreeBuild {
    heightM: number;
    /** Sampled stem centre line and radii in generator space, for the trunk's collision capsules. */
    stem: { point: V3; radiusM: number; startsFork?: boolean }[];
    counts: { limbs: number; sides: number; twigs: number; cards: number };
    lods: TreeMesh[];
    /** What did not come out as asked (a simulated tree's level over its budget, a collar that found no room). */
    notes?: string[];
    /** A simulated tree's levels as the reduction chose them: the reach (how far needles may be from drawn wood), the branches
     *  and metres of wood drawn and left out, the cards, and the one-sided needle area they hold and the grown tree had. */
    reduced?: { reachM: number; branches: number; woodM: number; omittedWoodM: number; cards: number; leafAreaM2: number; grownLeafAreaM2: number }[];
}

// ---- vectors and random numbers ---------------------------------------------------------------

const UP: V3 = [0, 0, 1];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const n = length(a); return n > 1e-9 ? mul(a, 1 / n) : a; };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rad = (deg: number): number => deg * Math.PI / 180;

// ---- skeleton ------------------------------------------------------------------------------------

/** v0: how far along the bark the branch's foot already is (its parent's length to the fork), so the bark's
 *  pattern runs on from the parent into the branch instead of starting afresh at the fork. */
export interface Branch { pts: V3[]; radii: number[]; len: number; sway?: number[]; phase?: number; v0?: number;
    /** The small twig one leaf spray hangs on (grown.leafTwigM), not a shoot of the crown. */
    leafTwig?: boolean;
    /** Original parent samples supporting this foot. One at a fork, both ends for a foot between samples. */
    support?: V3[];
    /** Welded to the stem: its foot's radius over the stem's there (its bark then wraps near the stem's density). */
    stemFoot?: number;
    /** A whorled crown's limb: its foot is one of the stem's own points, and the stem takes its collar. */
    onStem?: boolean;
    /** With a trunk picture for bark: where in the picture (0..1 up the stem) the foot is, and how much of it a metre
     *  of the branch runs through. Unset = the picture's top. */
    barkAt?: { from: number; perM: number } }
export interface Card { p: V3; a: V3; w: V3; len: number; sprite: number; keep: number; bend: number; sway: number; phase: number; out?: V3; reach?: number; shade?: number; drop?: number; round?: V3;
    /** needles.tuftRound only: how much of the card's light comes from the ball round `round` (the rest from the crown's). */
    roundK?: number;
    /** needles.shootM only: the rise of its sides over its middle, per metre of width, and needles.upLit. */
    fold?: number; upLit?: number;
    /** needles.sprayRun only: metres of wood beyond the bud the card's clump sits at (0 at a shoot's tip). */
    fromTip?: number;
    /** Simulated trees: the drawn support branch this card grows on, so its foot snaps to the exact meshed polyline. */
    on?: Branch }
export interface Skeleton { trunk: Branch; limbs: Branch[]; sides: Branch[]; twigs: Branch[]; cards: Card[]; centre: V3; stemHeight: number; crownR: number;
    /** The root flare's ridges: azimuth (in the trunk tube's own frame) and strength. */
    ridges: { az: number; k: number }[];
    /** The stem's foot by rule (TreeParams.foot), when it is on. */
    foot?: Foot;
    /** TreeParams.stemRelief, when it is on: its waves (n round the stem, m radians per metre up, phase, amplitude). */
    relief?: StemRelief;
    /** A simulated tree (TreeParams.simulated): the wood of its finest level is in limbs, sides and twigs; its cards
     *  are chosen level by level when it is meshed. */
    simulated?: SimulatedSkeleton;
    /** A laid-out tree (TreeParams.layout): what its check found. */
    notes?: LayoutNote[] }
/** A simulated tree's skeleton before its levels are chosen. */
export interface SimulatedSkeleton {
    tree: GrownTree;
    reduction: Reduction;
    /** Each grown branch's drawn branch: the finest level's wood, undefined for the rest. */
    wood: (Branch | undefined)[];
    /** The levels with a budget, as the reduction reads them (one per TreeLodSpec; null without a budget). */
    levels: (ReduceLevel | null)[];
    /** How far from drawn wood the needles of `wood` may be, metres (Reduction.reach). */
    reach: number;
    /** The sprites' sizes and needle areas as the reduction reads them (dry ones hold none). */
    sprites: ReduceSprite[];
    /** The cards of one level on the wood `drawn` (by grown branch). */
    cardsOf(level: number, drawn: boolean[]): Card[];
}
export interface StemRelief { amountM: number; toM: number; fadeM: number; waves: { n: number; m: number; ph: number; a: number }[];
    /** The meshed stem's rings that are there for the relief alone: the far levels leave them out. */
    rings: number[] }

/** Every branch of a skeleton in one list: the stem, the limbs, the side branches, the twigs. Wood that
 *  carries other wood comes before it (parts.ts finds each branch's parent among the ones before it). */
export const skeletonBranches = (sk: Skeleton): Branch[] => [sk.trunk, ...sk.limbs, ...sk.sides, ...sk.twigs];

/** Where each branch and card of the skeleton lies in one mesh's index arrays (generateTreeParts): `wood` holds
 *  from, to in `bark` for each branch in skeletonBranches order, `cards` from, to in `leaves` for each card;
 *  from = to where the level does not draw it. `rings` holds each branch's two end rings in the vertices: the
 *  foot ring's first vertex and count, then the far ring's (a ring's last vertex is a copy of its first). */
export interface TreeSpans { wood: number[]; cards: number[]; rings: number[] }

/** A branch's sway at a fractional point index. */
function swayAt(b: Branch, u: number): number {
    if (!b.sway) return 0;
    const i = Math.max(0, Math.min(Math.floor(u), b.sway.length - 2));
    return mix(b.sway[i]!, b.sway[i + 1] ?? b.sway[i]!, Math.max(0, Math.min(1, u - i)));
}
const wrap01 = (x: number): number => x - Math.floor(x);
/** 0..1 from a counter, without drawing from a tree's random stream (wind data must not move any branch). */
const hash01 = (a: number): number => wrap01(Math.sin(a * 12.9898 + 78.233) * 43758.5453);
/** A branch's phase: near its parent's, a little apart. */
const phaseNear = (parent: number, key: number): number => wrap01(parent + (hash01(key) - 0.5) * 0.1);
/** Sway along a new branch: from its parent's value where it leaves, rising by `gain` to its tip. */
const swayAlong = (n: number, from: number, gain: number): number[] => Array.from({ length: n }, (_, i) => from + gain * i / Math.max(1, n - 1));

/** A branch's centre line: sags under its own weight mid-way, turns up towards the tip, and only its thin outer part is crooked. */
function grow(rng: TreeRng, origin: V3, d0: V3, len: number, n: number, sag: number, upturn: number, crooked: number): V3[] {
    const seg = len / n;
    let pts: V3[] = [origin];
    let d = unit(d0), p = origin;
    for (let i = 1; i <= n; i++) {
        const t = i / n;
        const lift = upturn * Math.pow(t, 1.6) - sag * Math.sin(Math.PI * Math.min(t * 1.25, 1));
        d = unit(add(add(d, mul(UP, lift * seg * 0.35)), rng.normal3(crooked * seg * (0.12 + 0.88 * t * t))));
        p = add(p, mul(d, seg));
        pts.push(p);
    }
    for (let pass = 0; pass < 2; pass++) {   // no kinks: each inner point towards the middle of its neighbours
        pts = pts.map((q, i) => (i === 0 || i === n ? q : add(mul(q, 0.5), mul(add(pts[i - 1]!, pts[i + 1]!), 0.25))));
    }
    return pts;
}

/** A direction leaving `tan` at angleDeg; turn = where around it, squeezed towards sideways by upDown < 1. */
function fork(rng: TreeRng, tan: V3, angleDeg: number, turn: number, upDown: number): V3 {
    let side = cross(tan, UP);
    side = length(side) < 1e-6 ? [1, 0, 0] : unit(side);
    const up = cross(side, tan);
    const radial = unit(add(mul(side, Math.cos(turn)), mul(up, upDown * Math.sin(turn))));
    const th = rad(angleDeg);
    return unit(add(add(mul(tan, Math.cos(th)), mul(radial, Math.sin(th))), rng.normal3(0.08)));
}

/** A mature pine's stem divides into load-bearing forks. Their smaller arms turn out into one
 *  sloping canopy. Both the inside and the rim have living shoots, all attached to wood. */
function spreadingCrown(P: TreeParams, rng: TreeRng, wind: number, trunkAt: (z: number) => V3, trunkRadius: (z: number) => number,
    limbs: Branch[], dress: (r: TreeRng, b: Branch) => void): void {
    const radius = P.crownRadiusM, base = P.heightM * P.crownBase, depth = P.heightM - base;
    const forkTop = P.heightM * P.stemEndsAt, origin = trunkAt(forkTop);
    const c = Math.cos(wind), s = Math.sin(wind), slope = Math.tan(rad(P.crownSlopeDeg));
    const target = (az: number, reach: number, level: number): V3 => {
        const u = Math.cos(az) * reach * radius, v = Math.sin(az) * reach * radius * 0.86;
        return [origin[0] + c * u - s * v, origin[1] + s * u + c * v, base + depth * level + slope * u];
    };
    const bough = (a: V3, b: V3, r0: number, r1: number, rise: number): Branch => {
        const span = sub(b, a), bend = rng.uniform(-0.16, 0.16) * (0.5 + P.limbs.crooked);
        const elbow: V3 = [a[0] + 0.28 * span[0] - span[1] * bend, a[1] + 0.28 * span[1] + span[0] * bend, a[2] + rise * span[2]];
        const n = Math.max(6, Math.ceil(length(span) / 0.35)), pts: V3[] = [], radii: number[] = [];
        let len = 0;
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            pts.push(mix3(mix3(a, elbow, t), mix3(elbow, b, t), t));
            radii.push(mix(r0, r1, t));
            if (i) len += length(sub(pts[i]!, pts[i - 1]!));
        }
        const branch: Branch = { pts, radii, len, sway: swayAlong(pts.length, 0, 0.3), phase: hash01(limbs.length + 0.5) };
        limbs.push(branch);
        return branch;
    };
    const count = 5, first = rng.uniform(0, 2 * Math.PI);
    for (let i = 0; i < count; i++) {
        const az = first + i * 2.39996 + rng.uniform(-0.18, 0.18);
        const z = mix(base, forkTop, i / (count - 1));
        const lower = i === 0 ? 0.10 : 0;
        const joint = target(az, rng.uniform(0.25, 0.42), rng.uniform(0.32, 0.44) - lower);
        const r = trunkRadius(z) * (i === count - 1 ? 0.9 : 0.64);
        const parent = bough(trunkAt(z), joint, r, r * 0.65, 0.72);
        // Two spreading distal arms and a shorter upright fork. The latter fills the space over
        // the stem, connecting neighbouring sprays without adding a vertical leader.
        for (const side of (i === 1 || i === 4 ? [-1, 1, 0] : [-1, 1])) {
            const inner = side === 0;
            const start = inner ? parent.pts[Math.floor((parent.pts.length - 1) * 0.68)]! : joint;
            const angle = az + (inner ? rng.uniform(-1.1, 1.1) : side * rng.uniform(0.23, 0.64));
            const reach = (inner ? rng.uniform(0.12, 0.46) : rng.uniform(0.7, 1.0)) * (1 + 0.35 * P.limbs.windBias * Math.cos(angle));
            const level = (inner ? rng.uniform(0.71, 0.78) : rng.uniform(0.66, 0.74)) - lower;
            const branch = bough(start, target(angle, reach, level), r * (inner ? 0.38 : 0.48), 0.014, rng.uniform(0.62, 1.1));
            dress(new TreeRng(rng.seed()), branch);
        }
    }
    // A surviving low bough reaches out beneath the raised side. Its two ends spread almost
    // level, leaving a strip of daylight under the upper sprays.
    const lowAz = rng.uniform(-0.38, 0.38);
    const lowPoint = (angle: number, reach: number, level: number): V3 => {
        const p = target(angle, reach, level);
        p[2] = base + depth * level;
        return p;
    };
    const lowerFork = lowPoint(lowAz, 0.44, 0.33);
    const lowerRadius = trunkRadius(base) * 0.50;
    bough(trunkAt(base), lowerFork, lowerRadius, lowerRadius * 0.62, 0.95);
    for (const side of [-1, 1]) {
        const tip = lowPoint(lowAz + side * rng.uniform(0.17, 0.43), rng.uniform(0.82, 1.05), rng.uniform(0.40, 0.48));
        dress(new TreeRng(rng.seed()), bough(lowerFork, tip, lowerRadius * 0.45, 0.012, 0.55));
    }
}

/** Where a height (a part of the tree's height) of a guided crown goes when crownBase is not the one the guides were
 *  drawn at: what was at guideBase is at crownBase, the ground and the top stay, and the rest slides evenly between
 *  them. null when the guides stand as drawn. */
function guideShift(P: TreeParams): ((z: number) => number) | null {
    const drawn = P.guideBase;
    if (!P.boughGuides.length || drawn === undefined || !(drawn > 0.01 && drawn < 0.99)) return null;
    const base = Math.min(0.9, Math.max(0.03, P.crownBase));
    if (Math.abs(base - drawn) < 1e-9) return null;
    return z => z <= drawn ? z * base / drawn : base + (z - drawn) * (1 - base) / (1 - drawn);
}

/** The drawn scaffold as this tree has it (guideSpread). A bough off the stem turns about the stem (no two of them
 *  closing more than 40 % of the gap they were drawn with), leans out more or less, ends higher or lower and leaves
 *  the stem a little higher or lower; the leader off the stem's top stays there. A bough off a bough first goes
 *  where its parent's change puts it, then turns about its own foot, stretches and moves along its parent. Every
 *  point stays inside the crown the guides were drawn for. */
export function spreadGuides(P: TreeParams, seed: number): TreeParams['boughGuides'] {
    const s = P.guideSpread, guides = P.boughGuides;
    if (!(s > 0) || !guides.length) return guides;
    const rng = new TreeRng((Math.imul(seed | 0, 0x9e3779b1) ^ 0x5ca1ab1e) >>> 0);
    const endAz = (i: number): number => { const e = guides[i]!.points[guides[i]!.points.length - 1]!; return Math.atan2(e[1], e[0]); };
    const gap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const mains = guides.flatMap((g, i) => g.parent === -1 ? [i] : []);
    let turns = mains.map(() => 0);
    for (let tries = 0; tries < 12; tries++) {
        const drawn = mains.map(() => rad(26 * s) * rng.uniform(-1, 1));
        if (mains.every((a, i) => mains.every((b, j) => j <= i || gap(endAz(a) + drawn[i]!, endAz(b) + drawn[j]!) >= 0.6 * gap(endAz(a), endAz(b))))) { turns = drawn; break; }
    }
    const maps: ((p: V3) => V3)[] = [], knots: V3[][] = [];
    return guides.map((g, i) => {
        const main = g.parent === -1, from = main ? (p: V3): V3 => p : maps[g.parent]!;
        const at = main ? (g.at >= 0.98 ? g.at : Math.min(0.96, Math.max(0.5, g.at + 0.06 * s * rng.uniform(-1, 1))))
            : Math.min(0.9, Math.max(0.3, g.at + 0.12 * s * rng.uniform(-1, 1)));
        // its foot, near enough to turn and stretch about: on the stem's line, or along its parent's points
        let foot: V3 = [0, 0, P.stemEndsAt * at];
        if (!main) {
            const pk = knots[g.parent]!, u = at * (pk.length - 1), k = Math.min(Math.floor(u), pk.length - 2);
            foot = mix3(pk[k]!, pk[k + 1]!, u - k);
        }
        const turn = main ? turns[mains.indexOf(i)]! : rad(18 * s) * rng.uniform(-1, 1);
        const reach = 1 + s * rng.uniform(-0.22, 0.28), rise = 1 + s * rng.uniform(-0.15, 0.15);
        const c = Math.cos(turn), sn = Math.sin(turn);
        const own = (p: V3): V3 => {
            const q = from(p), x = (q[0] - foot[0]) * reach, y = (q[1] - foot[1]) * reach;
            const o: V3 = [foot[0] + x * c - y * sn, foot[1] + x * sn + y * c, Math.min(0.9, foot[2] + (q[2] - foot[2]) * rise)];
            const out = Math.hypot(o[0], o[1]);
            return out > 0.88 ? [o[0] * 0.88 / out, o[1] * 0.88 / out, o[2]] : o;
        };
        maps.push(own);
        const points = g.points.map(own);
        knots.push([foot, ...points]);
        return { ...g, at, points, wanderPhase: rng.uniform(0, 2 * Math.PI) };
    });
}

/** The scaffold reaching the whole crown (guideReachM). The shell the leaves fill is sampled at 0.72 of the grown
 *  crown's depth; while some point of it lies further than guideReachM from every bough, one of the worst served
 *  gets a bough of its own. It leaves the wood that reaches the point with the shortest bough at a fork angle of
 *  28-80 degrees (other angles cost length), outwards and no more than a few degrees below level, a little down from the straight line at its
 *  first third and turned up at its end the more level it runs, with a bow to one side. New boughs carry new
 *  boughs in turn. At most twelve. */
export function reachGuides(P: TreeParams, seed: number, guides: TreeParams['boughGuides']): TreeParams['boughGuides'] {
    const need = P.guideReachM;
    if (!(need > 0) || !guides.length || !(P.grown.attractors > 0)) return guides;
    const rng = new TreeRng((Math.imul(seed | 0, 0x85ebca6b) ^ 0x2545f491) >>> 0);
    const H = P.heightM, R = P.crownRadiusM, zb = P.grown.base * H, zm = P.grown.middle * H;
    const alongLine = (line: V3[], f: number): { p: V3; t: V3 } => {
        const lens = line.slice(1).map((q, k) => length(sub(q, line[k]!))), total = lens.reduce((a, b) => a + b, 0);
        let d = Math.max(0, Math.min(1, f)) * total;
        for (let k = 0; k < lens.length; k++) {
            if (d <= lens[k]! || k === lens.length - 1) return { p: mix3(line[k]!, line[k + 1]!, lens[k]! > 0 ? Math.min(1, d / lens[k]!) : 0), t: unit(sub(line[k + 1]!, line[k]!)) };
            d -= lens[k]!;
        }
        return { p: line[0]!, t: UP };
    };
    // every bough's line in metres (its foot near enough, then its points) and samples of the wood along it
    const out = guides.slice(), lines: V3[][] = [];
    const wood: { p: V3; t: V3; guide: number; f: number }[] = [];
    const addLine = (g: typeof guides[number], index: number): void => {
        const foot: V3 = g.parent === -1 ? [0, 0, P.stemEndsAt * g.at * H] : alongLine(lines[g.parent]!, g.at).p;
        const line = [foot, ...g.points.map(([x, y, z]): V3 => [x * R, y * R, z * H])];
        lines.push(line);
        const total = line.slice(1).reduce((a, q, k) => a + length(sub(q, line[k]!)), 0), n = Math.max(2, Math.ceil(total / 0.35));
        for (let j = 0; j <= n; j++) wood.push({ ...alongLine(line, j / n), guide: index, f: j / n });
    };
    guides.forEach(addLine);
    const targets: V3[] = [];
    for (let k = 0; k < 220; k++) {
        const az = rng.uniform(0, 2 * Math.PI), sinE = rng.uniform(-0.75, 1), v = 0.72 * sinE, rho = 0.72 * Math.sqrt(1 - sinE * sinE);
        targets.push([rho * R * Math.cos(az), rho * R * Math.sin(az), zm + v * (v < 0 ? zm - zb : H - zm)]);
    }
    const gap = targets.map(q => Math.min(...wood.map(w => length(sub(q, w.p)))));
    const given = targets.map(() => false);
    for (let made = 0; made < 12;) {
        let worst = 0;
        gap.forEach((d, k) => { if (!given[k] && d > worst) worst = d; });
        if (worst < need) break;
        const open = targets.flatMap((_, k) => !given[k] && gap[k]! >= Math.max(need, 0.85 * worst) ? [k] : []);
        const k = open[Math.min(open.length - 1, Math.floor(rng.next() * open.length))]!, E = targets[k]!;
        given[k] = true;
        let best = -1, bestCost = Infinity;
        wood.forEach((w, j) => {
            if (w.f < 0.2 || w.f > 0.85) return;
            const to = sub(E, w.p), d = length(to), way = mul(to, 1 / d);
            if (d < 1.2 || way[2] < -0.1 || Math.hypot(E[0], E[1]) < Math.hypot(w.p[0], w.p[1]) + 0.3) return;
            const a = Math.acos(Math.max(-1, Math.min(1, dot(w.t, way)))) * 180 / Math.PI;
            const crowded = out.some(g => g.parent === w.guide && Math.abs(g.at - w.f) * 6 < 0.7);
            const cost = d * (1 + 1.5 * Math.max(0, (28 - a) / 28) + Math.max(0, (a - 80) / 40)) * (crowded ? 1.6 : 1);
            if (cost < bestCost) { bestCost = cost; best = j; }
        });
        if (best < 0) continue;
        const w = wood[best]!, to = sub(E, w.p), L = length(to), way = mul(to, 1 / L);
        const level = Math.hypot(way[0], way[1]), side = unit(cross(way, UP)), bow = 0.07 * L * rng.uniform(-1, 1);
        const pts: V3[] = [
            add(add(w.p, mul(way, 0.35 * L)), add(mul(UP, -0.05 * L * level), mul(side, bow))),
            add(add(w.p, mul(way, 0.72 * L)), add(mul(UP, -0.035 * L * level), mul(side, 0.4 * bow))),
            add(E, mul(UP, 0.05 * L * level)),
        ];
        const bough = { parent: w.guide, at: w.f, radius: rng.uniform(0.5, 0.65), foliageFrom: 0.5, wanderPhase: rng.uniform(0, 2 * Math.PI),
            points: pts.map((q): V3 => [q[0] / R, q[1] / R, q[2] / H]) };
        const from = wood.length;
        out.push(bough); addLine(bough, out.length - 1);
        targets.forEach((q, i) => { for (let j = from; j < wood.length; j++) gap[i] = Math.min(gap[i]!, length(sub(q, wood[j]!.p))); });
        made++;
    }
    return out;
}

/** The boughs a tree is built on: the drawn ones, spread for this tree (guideSpread), and the ones that reach the
 *  rest of its crown (guideReachM). */
export const scaffoldGuides = (P: TreeParams, seed: number): TreeParams['boughGuides'] => reachGuides(P, seed, spreadGuides(P, seed));

/** Fit a smooth branch through the guide points. Children attach to the sampled wood, even at a bend.
 *  footAt (a moved crown base, guideShift): the height a bough off the stem leaves it at, from the height its `at`
 *  gives on this stem. */
function guidedCrown(P: TreeParams, rng: TreeRng, trunk: Branch, limbs: Branch[], bareTwigs: Branch[], dress: (r: TreeRng, b: Branch, from: number) => void, footAt?: (z: number) => number): void {
    for (const guide of P.boughGuides) {
        const parent = guide.parent === -1 ? trunk : limbs[guide.parent]!;
        let u = guide.at * (parent.pts.length - 1);
        if (footAt && guide.parent === -1) {
            const at = Math.min(Math.floor(u), parent.pts.length - 2);
            const z = footAt(mix(parent.pts[at]![2], parent.pts[at + 1]![2], u - at));
            let k = 0;
            while (k < parent.pts.length - 2 && parent.pts[k + 1]![2] < z) k++;
            const z0 = parent.pts[k]![2], z1 = parent.pts[k + 1]![2];
            u = k + (z1 > z0 ? Math.min(1, Math.max(0, (z - z0) / (z1 - z0))) : 0);
        }
        const i = Math.min(Math.floor(u), parent.pts.length - 2);
        const origin = mix3(parent.pts[i]!, parent.pts[i + 1]!, u - i);
        const parentR = mix(parent.radii[i]!, parent.radii[i + 1]!, u - i), radius = guide.radius * parentR;
        const parentTan = unit(sub(parent.pts[i + 1]!, parent.pts[i]!));
        let v0 = parent.v0 ?? 0;
        for (let j = 0; j < i; j++) v0 += length(sub(parent.pts[j + 1]!, parent.pts[j]!));
        v0 += (u - i) * length(sub(parent.pts[i + 1]!, parent.pts[i]!));
        const knots = [origin, ...guide.points.map(([x, y, z]): V3 => [x * P.crownRadiusM, y * P.crownRadiusM, z * P.heightM])];
        const pts = [origin], distance = [0];
        let len = 0;
        for (let k = 1; k < knots.length; k++) {
            const a = knots[k - 1]!, b = knots[k]!;
            // One-sided tangents at the ends; at the interior knots the centred tangent scaled by the chord lengths
            // (a short span next to a long one no longer overshoots into an elbow). A bough welded to the stem leaves
            // along it and bends out; one off a bough leaves in its own direction (hugging the parent first reads as a
            // kink where it turns away).
            const ab = length(sub(b, a));
            const da = k === 1 ? (P.boughWeld > 0 && guide.parent === -1 ? mul(unit(add(mul(parentTan, 1.2), unit(sub(b, a)))), ab) : sub(b, a))
                : mul(sub(b, knots[k - 2]!), ab / (length(sub(a, knots[k - 2]!)) + ab));
            const db = k === knots.length - 1 ? sub(b, a) : mul(sub(knots[k + 1]!, a), ab / (ab + length(sub(knots[k + 1]!, b))));
            const span = sub(b, a), count = Math.max(2, Math.ceil(length(span) / (0.022 * P.heightM)));
            const side = unit(cross(span, UP));
            const phase = 1.7 * k + 2.4 * limbs.length + (guide.wanderPhase ?? 0);
            for (let j = 1; j <= count; j++) {
                const t = j / count, t2 = t * t, t3 = t2 * t;
                let p = add(mix3(a, b, 3 * t2 - 2 * t3), add(mul(da, t3 - 2 * t2 + t), mul(db, t3 - t2)));
                if (P.guideWanderM) {
                    const amount = Math.min(P.guideWanderM, length(span) * 0.12) * Math.sin(Math.PI * t) ** 2;
                    p = add(p, add(mul(side, amount * Math.sin(phase + 4 * t)), mul(UP, amount * 0.58 * Math.cos(phase + 3 * t))));
                }
                len += length(sub(p, pts[pts.length - 1]!));
                pts.push(p); distance.push(len);
            }
        }
        const radii = distance.map(d => mix(0.007 * P.heightM / 16, radius, Math.pow(1 - d / len, 0.75)));
        if (P.boughWeld > 0) {
            // at the fork just inside the parent's girth, its own girth a few parent radii out; a leader off the stem's
            // top starts just outside it, so the stem's end ring stays inside the wood
            const foot = (guide.parent === -1 && guide.at >= 0.98 ? 1.03 : 0.92) * parentR, reach = P.boughWeld * parentR;
            distance.forEach((d, j) => { if (foot > radii[j]!) radii[j] = mix(radii[j]!, foot, Math.exp(-((d / reach) ** 2))); });
        }
        const r = new TreeRng(rng.seed());
        // Main boughs off the stem stay still; each bough off a bough sways a little more than its parent.
        const main = guide.parent === -1;
        const branch: Branch = {
            pts, radii, len, v0,
            support: !main && P.grown.attractors > 0 ? [parent.pts[i]!, parent.pts[i + 1]!] : undefined,
            stemFoot: main && P.boughWeld > 0 ? radii[0]! / parentR : undefined,
            sway: swayAlong(pts.length, main ? 0 : swayAt(parent, u), main ? 0 : 0.3),
            phase: main ? hash01(limbs.length + 0.5) : phaseNear(parent.phase ?? 0, limbs.length + 0.25),
        };
        limbs.push(branch);
        if (!guide.bare) {
            dress(r, branch, guide.foliageFrom);
        } else {
            for (let i = 2; i < pts.length - 1; i += 3) {
                const dir = fork(r, unit(sub(pts[i + 1]!, pts[i - 1]!)), r.uniform(28, 68), i * 2.4, 1);
                const twigLength = len * r.uniform(0.12, 0.31);
                const twig = grow(r, pts[i]!, dir, twigLength, 4, 0.65, 0.12, 1.3);
                const radius = Math.min(radii[i]! * 0.45, twigLength * 0.024);
                bareTwigs.push({ pts: twig, radii: twig.map((_, j) => mix(radius, 0.002, j / 4)), len: twigLength,
                    sway: swayAlong(twig.length, branch.sway![i]!, 0.35), phase: branch.phase });
            }
        }
    }
}

interface GrownLeaf { p: V3; prev: V3; d: V3; r: number; tip: boolean; sway: number; phase: number; round: V3;
    /** Metres of wood beyond the bud, to its farthest tip (0 at a tip). */
    beyond: number }

/** A crown grown by space colonisation from the guided boughs (`limbs`, all of them guides) towards points spread
 *  through an egg-shaped envelope: each shoot steps towards the points nearest to it until none is left, so the wood
 *  forks again and again where the points part ways. The pipe model gives the girth (thin at the tips, the girth of
 *  all its shoots where they join); then every branch bows under the weight of what it carries, so the thin shoots
 *  with leaves fall at the crown's edge while the thick wood still rises. */
function grownCrown(P: TreeParams, rng: TreeRng, limbs: Branch[]): { limbs: Branch[]; sides: Branch[]; twigs: Branch[]; leaves: GrownLeaf[] } {
    const G = P.grown, H = P.heightM, R = P.crownRadiusM;
    const zb = G.base * H, zm = G.middle * H;
    const l1 = rng.uniform(0, 2 * Math.PI), l2 = rng.uniform(0, 2 * Math.PI);
    const depth = (p: V3): number => {   // 0 at the middle, 1 on the surface (a little lobed round)
        const az = Math.atan2(p[1], p[0]);
        const rr = R * (1 + 0.1 * Math.sin(3 * az + l1) + 0.06 * Math.sin(5 * az + l2));
        const v = p[2] < zm ? (p[2] - zm) / (zm - zb) : (p[2] - zm) / (H - zm);
        return Math.hypot(Math.hypot(p[0], p[1]) / rr, v);
    };
    // the points: through the envelope, few in its hollow middle; with clumps, gathered into balls of leaves with
    // air between them (a crown of clusters lit on top and shaded underneath, not an even spray)
    const centres: V3[] = [];
    for (let tries = 0; centres.length < G.clumps && tries < G.clumps * 200; tries++) {
        const p: V3 = [rng.uniform(-1.1, 1.1) * R, rng.uniform(-1.1, 1.1) * R, rng.uniform(zb, H)];
        const k = depth(p);
        if (k < G.hollow + 0.15 || k > 1) continue;
        if (centres.some(c => length(sub(c, p)) < G.clumpM * 1.1)) continue;
        centres.push(p);
    }
    const att: V3[] = [];
    for (let tries = 0; att.length < G.attractors && tries < G.attractors * 40; tries++) {
        let p: V3 = [rng.uniform(-1.2, 1.2) * R, rng.uniform(-1.2, 1.2) * R, rng.uniform(zb, H)];
        if (centres.length) {
            const c = centres[Math.floor(rng.next() * centres.length)]!;
            p = add(c, rng.normal3(G.clumpM * 0.5));
            if (depth(p) > 1.15 || p[2] > H) continue;   // a clump may stand out of the envelope: a lumpy outline
            // Lower sprays belong at the ends of the spreading boughs. Lift the shaded
            // inner skirt towards the upper crown, leaving a view of the lower forks.
            const inner = Math.max(0, 1 - Math.hypot(p[0], p[1]) / (R * 0.88));
            p[2] += Math.max(0, zm - p[2]) * inner * inner;
            att.push(p);
            continue;
        }
        const k = depth(p);
        if (k > 1) continue;
        const t = Math.max(0, Math.min(1, (k - G.hollow) / 0.3));
        if (rng.next() < 0.08 + 0.92 * t * t * (3 - 2 * t)) att.push(p);
    }
    // nodes: the guides' points (fixed), then the shoots
    const pos: V3[] = [], parent: number[] = [], fixedR: number[] = [], fixedSway: number[] = [], fixedPhase: number[] = [];
    const bud: boolean[] = [];   // a guide sprouts at buds a metre or so apart, and along its last metre
    const fixedWay: V3[] = [];   // the way a guide goes on at each of its points
    limbs.forEach(b => {
        let since = Infinity, along = 0;
        b.pts.forEach((p, i) => {
            fixedWay.push(unit(sub(b.pts[Math.min(i + 1, b.pts.length - 1)]!, b.pts[Math.max(i - 1, 0)]!)));
            if (i) along += length(sub(p, b.pts[i - 1]!));
            const isBud = i > 0 && (along - since >= G.budM || b.len - along < G.budM);
            if (isBud || since === Infinity) since = i ? along : -Infinity;
            pos.push(p); parent.push(-1); fixedR.push(b.radii[i]!); fixedSway.push(b.sway?.[i] ?? 0); fixedPhase.push(b.phase ?? 0);
            bud.push(isBud);
        });
    });
    const fixedCount = pos.length;
    const cell = G.reachM, key = (p: V3): string => `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)},${Math.floor(p[2] / cell)}`;
    const grid = new Map<string, number[]>();
    att.forEach((p, a) => { const k = key(p); (grid.get(k) ?? grid.set(k, []).get(k)!).push(a); });
    const alive = att.map(() => true), near = att.map(() => -1), nearD = att.map(() => Infinity);
    const offer = (n: number): void => {   // a new node: the points round it may now have it nearest
        const p = pos[n]!, cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
        for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
            for (const a of grid.get(`${x},${y},${z}`) ?? []) {
                if (!alive[a]) continue;
                const d = length(sub(att[a]!, p));
                if (d < nearD[a]!) { nearD[a] = d; near[a] = n; }
            }
        }
    };
    for (let n = 0; n < fixedCount; n++) offer(n);
    for (let iter = 0; iter < 400; iter++) {
        const pull = new Map<number, { v: V3; n: number }>();
        att.forEach((p, a) => {
            if (!alive[a]) return;
            if (near[a]! < fixedCount && !bud[near[a]!]) return;   // waits for a shoot
            if (nearD[a]! <= G.killM) { alive[a] = false; return; }
            if (nearD[a]! > G.reachM) return;
            const n = near[a]!, e = pull.get(n) ?? { v: [0, 0, 0] as V3, n: 0 };
            e.v = add(e.v, unit(sub(p, pos[n]!))); e.n++;
            pull.set(n, e);
        });
        let grew = 0;
        for (const [n, e] of pull) {
            if (length(e.v) < 0.15 * e.n) continue;   // pulled both ways at once: it would only step to and fro
            // a shoot keeps some of its own way: it bends towards the points, it does not turn on the spot
            const own = parent[n]! >= 0 ? unit(sub(pos[n]!, pos[parent[n]!]!)) : [0, 0, 0] as V3;
            const dir = unit(add(add(add(unit(e.v), mul(own, 0.7)), mul(UP, G.up)), rng.normal3(G.crooked)));
            pos.push(add(pos[n]!, mul(dir, G.stepM))); parent.push(n);
            offer(pos.length - 1); grew++;
        }
        if (!grew) break;
    }
    const N = pos.length, kids: number[][] = pos.map(() => []);
    for (let i = fixedCount; i < N; i++) kids[parent[i]!]!.push(i);
    // girth (pipe model) and load, from the tips in
    const r = new Array<number>(N).fill(0), tips = new Array<number>(N).fill(0), W = new Array<number>(N).fill(0);
    const S: V3[] = pos.map(() => [0, 0, 0]);
    const rPow = new Array<number>(N).fill(0), beyond = new Array<number>(N).fill(0);
    for (let i = N - 1; i >= fixedCount; i--) {
        if (!kids[i]!.length) { tips[i] = 1; rPow[i] = G.tipRadiusM ** G.pipe; }
        r[i] = Math.max(G.tipRadiusM + G.taperPerM * beyond[i]!, rPow[i]! ** (1 / G.pipe));
        const w = (kids[i]!.length ? 0 : 1) + 400 * r[i]! * r[i]! * G.stepM;
        W[i] = W[i]! + w; S[i] = add(S[i]!, mul(pos[i]!, w));
        const q = parent[i]!;
        if (q >= fixedCount) beyond[q] = Math.max(beyond[q]!, beyond[i]! + G.stepM);
        if (q >= fixedCount) { rPow[q] = rPow[q]! + rPow[i]!; tips[q] = tips[q]! + tips[i]!; W[q] = W[q]! + W[i]!; S[q] = add(S[q]!, S[i]!); }
    }
    // Classify shoots for foliage and LODs before adding supporting wood. A thicker
    // junction should not create more leaf twigs or promote an entire branch to a higher LOD.
    const woodR = G.loadSupport > 0 ? r.slice() : r;
    for (let i = fixedCount; i < N; i++) {   // a shoot is never thicker than what it leaves, nor than its parent
        const q = parent[i]!;
        r[i] = Math.min(r[i]!, q < fixedCount ? 0.7 * fixedR[q]! : r[q]!);
    }
    // A guide can end in several metres of shoots. Carry their required cross-section
    // back along the guide and into its shoots, keeping the original guide base.
    if (G.loadSupport > 0) {
        const strength = Math.min(1, G.loadSupport);
        let offset = 0;
        for (const b of limbs) {
            let pipes = 0, largest = 0;
            for (let j = b.pts.length - 1; j > 0; j--) {
                const i = offset + j;
                for (const c of kids[i]!) {
                    pipes += woodR[c]! ** G.pipe;
                    largest = Math.max(largest, woodR[c]!);
                }
                // A shoot may take at most 70% of the guide radius. Keep the existing
                // taper where it already supplies both that margin and the pipe sum.
                const need = Math.max(largest / 0.7, pipes ** (1 / G.pipe));
                if (need > fixedR[i]!) b.radii[j] = fixedR[i] = mix(fixedR[i]!, Math.min(need, b.radii[0]!), strength);
            }
            offset += b.pts.length;
        }
        for (let i = fixedCount; i < N; i++) {
            const q = parent[i]!;
            const limit = q < fixedCount ? 0.7 * fixedR[q]! : woodR[q]!;
            woodR[i] = Math.min(limit, mix(r[i]!, woodR[i]!, strength));
        }
    }
    // bow under the load: each joint turns down by the moment it bears over its stiffness, and so do all beyond it
    // Keep the guide samples by identity. Bending replaces positions only on the new shoots.
    const bent = pos.slice(), turn = new Array<number>(N).fill(0), sagMax = G.sagMaxDeg > 0 ? rad(G.sagMaxDeg) : Infinity;
    for (let i = fixedCount; i < N; i++) {
        const q = parent[i]!, base = pos[q]!;
        const arm = sub(mul(S[i]!, 1 / W[i]!), base), moment = W[i]! * Math.hypot(arm[0], arm[1]);
        turn[i] = Math.min(sagMax, (q < fixedCount ? 0 : turn[q]!) + Math.min(0.3, G.sag * moment * (0.01 / woodR[i]!) ** 4 * G.stepM));
        const d = sub(pos[i]!, base), h = Math.hypot(d[0], d[1]);
        const az = h > 1e-4 ? Math.atan2(d[1], d[0]) : Math.atan2(arm[1], arm[0]);
        const pitch = Math.atan2(d[2], h), down = pitch - turn[i]!;
        const to = down < -1.25 ? Math.min(pitch, -1.25) : down, l = length(d);
        bent[i] = add(bent[q]!, [Math.cos(to) * Math.cos(az) * l, Math.cos(to) * Math.sin(az) * l, Math.sin(to) * l]);
    }
    // each shoot's way on: through its heaviest child; then smoothing along those ways (no corner where a shoot turned)
    const main = new Array<number>(N).fill(-1), leave = G.leaveDeg;
    for (let i = fixedCount; i < N; i++) if (kids[i]!.length) main[i] = kids[i]!.reduce((a, b) => (tips[b]! > tips[a]! ? b : a));
    for (let pass = 0; pass < 5; pass++) {
        const prev = bent.map(p => [...p] as V3);
        for (let i = fixedCount; i < N; i++) {
            if (main[i]! < 0 || (parent[i]! < fixedCount && !leave)) continue;
            bent[i] = add(mul(prev[i]!, 0.5), mul(add(prev[parent[i]!]!, prev[main[i]!]!), 0.25));
        }
    }
    // Point averaging can collapse the short spans of a tight bend. Spread that turn
    // along the same shoot, then walk its directions at the original growth step.
    if (G.bendRadiusM > 0) {
        const angle = Math.min(Math.PI, G.stepM / G.bendRadiusM);
        const limit = Math.cos(angle), half = Math.tan(angle / 2);
        const dirs = bent.map((v, i) => {
            if (i < fixedCount) return v;
            const q = parent[i]!, span = sub(v, bent[q]!);
            return unit(length(span) > 1e-8 ? span : sub(pos[i]!, pos[q]!));
        });
        // Share the excess equally around the bisector. Repeat to carry it past
        // adjacent bends, never across a fork into a different shoot.
        for (let pass = 0; pass < 8; pass++) {
            for (let i = fixedCount; i < N; i++) {
                const c = main[i]!;
                if (c < 0 || (parent[i]! < fixedCount && !leave)) continue;
                const a = dirs[i]!, b = dirs[c]!;
                if (dot(a, b) >= limit) continue;
                const sum = add(a, b);
                if (length(sum) < 1e-8) { dirs[c] = a; continue; }  // an exact reversal has no bisector
                const mid = unit(sum), offset = mul(unit(sub(a, b)), half);
                dirs[i] = unit(add(mid, offset));
                dirs[c] = unit(sub(mid, offset));
            }
        }
        for (let i = fixedCount; i < N; i++) bent[i] = add(bent[parent[i]!]!, mul(dirs[i]!, G.stepM));
    }
    // how a shoot leaves: along its parent's way, then curving into its course. Branch by branch from the guides out
    // (a node's index is above its parent's, so a branch comes after the one it leaves): the spans inside the parent's
    // wood and the first one out of it turn by the whole of what the shoot stood too wide, the next ones by less and
    // less over `reach`, and everything beyond moves with them unturned.
    if (leave) {
        const cap = leave * Math.PI / 180, free = 0.45 * cap, was = bent.slice();
        const shift: V3[] = bent.map(() => [0, 0, 0]);
        for (let c = fixedCount; c < N; c++) {
            const q = parent[c]!;
            if (q >= fixedCount && main[q] === c) continue;   // not the start of a branch
            const way = q < fixedCount ? fixedWay[q]! : unit(sub(bent[main[q]!]!, bent[parent[q]!]!));
            const d = sub(was[c]!, was[q]!), axis = cross(d, way), sine = length(axis) / Math.max(1e-9, length(d));
            const a = Math.atan2(sine, dot(unit(d), way));
            const to = a <= free ? a : free + (Math.min(a, 1.9) - free) * (cap - free) / (Math.PI / 2 - free);   // one that grew backwards: as one 110 degrees off
            const by = sine > 1e-4 ? a - to : 0, n = unit(axis);
            const hidden = (q < fixedCount ? fixedR[q]! : r[q]!) / Math.max(0.3, Math.sin(to)), reach = Math.max(1.5, 25 * r[c]!);
            let carried = shift[q]!, along = 0;
            for (let i = c, p = q; i >= 0; p = i, i = main[i]!) {
                const e = sub(was[i]!, was[p]!);
                const w = by * Math.max(0, 1 - Math.max(0, along - hidden) / reach);
                if (w > 1e-4) {   // e turned about the axis by w (Rodrigues)
                    const cos = Math.cos(w), sin = Math.sin(w);
                    const turned = add(add(mul(e, cos), mul(cross(n, e), sin)), mul(n, dot(n, e) * (1 - cos)));
                    carried = add(carried, sub(turned, e));
                }
                shift[i] = carried; bent[i] = add(was[i]!, carried);
                along += length(e);
            }
        }
    }
    // Lift only the free end of each shoot. Keep the span leaving the last fork fixed,
    // so the fork retains both its position and its angle. Leaf sprays follow the wood below.
    if (G.tipLift > 0) for (let tip = fixedCount; tip < N; tip++) {
        if (kids[tip]!.length) continue;
        const height = Math.max(0, Math.min(1, (bent[tip]![2] - zb) / Math.max(0.01, H - zb)));
        const vigour = hash01(tip + 0.61);
        // Keep some hanging sprays, especially low in the crown. Use one vertical plane for
        // the whole curve, even where an almost vertical shoot changes azimuth abruptly.
        const strength = Math.min(1, G.tipLift) * Math.max(0, Math.min(1, 1.65 * vigour + 0.75 * height - 0.42));
        const last = sub(bent[tip]!, bent[parent[tip]!]!), h = Math.hypot(last[0], last[1]);
        const target = (10 + 22 * height + 10 * vigour) * Math.PI / 180;
        const rise = target - Math.atan2(last[2], h);
        if (!strength || rise <= 0 || h < 1e-8) continue;
        const axis: V3 = [last[1] / h, -last[0] / h, 0];
        let reach = 0, first = tip;
        while (reach < 1.4 && parent[first]! >= fixedCount && kids[parent[first]!]!.length === 1) {
            reach += length(sub(bent[first]!, bent[parent[first]!]!));
            first = parent[first]!;
        }
        if (!reach) continue;
        // Limit the extra turn per metre. Allow for the upward part of the existing bend,
        // since a distant mesh may draw several of these spans as one straight edge.
        const rate = strength * Math.min(0.9, rise / reach);
        let angle = 0, prev = bent[first]!, dir = unit(sub(prev, bent[parent[first]!]!));
        for (let i = first; i !== tip;) {
            const next = main[i]!, span = sub(bent[next]!, prev), way = unit(span);
            prev = bent[next]!;
            const bend = Math.max(0, dot(cross(dir, way), axis));
            angle += Math.min(rate * length(span), Math.max(0, 0.19 - bend));
            const cos = Math.cos(angle), sin = Math.sin(angle);
            const turned = add(add(mul(span, cos), mul(cross(axis, span), sin)), mul(axis, dot(axis, span) * (1 - cos)));
            bent[next] = add(bent[i]!, turned);
            dir = way;
            i = next;
        }
    }
    // the tips' middle of each cluster of leaves, after bowing
    const tipSum: V3[] = pos.map(() => [0, 0, 0]);
    for (let i = N - 1; i >= fixedCount; i--) {
        if (!kids[i]!.length) tipSum[i] = bent[i]!;
        const q = parent[i]!;
        if (q >= fixedCount) tipSum[q] = add(tipSum[q]!, tipSum[i]!);
    }
    // wind: the guides' own sway where a shoot leaves, rising to 1 on the thinnest wood
    const sway = new Array<number>(N).fill(0), phase = new Array<number>(N).fill(0), root = new Array<number>(N).fill(0);
    for (let i = 0; i < fixedCount; i++) { sway[i] = fixedSway[i]!; phase[i] = fixedPhase[i]!; }
    for (let i = fixedCount; i < N; i++) {
        const q = parent[i]!;
        root[i] = q < fixedCount ? sway[q]! : root[q]!;
        const thin = 1 - Math.max(0, Math.min(1, (r[i]! - G.tipRadiusM) / (0.08 - G.tipRadiusM)));
        sway[i] = Math.max(q < fixedCount ? sway[q]! : sway[q]!, root[i]! + (1 - root[i]!) * thin ** 1.5);
    }
    const out = { limbs: [] as Branch[], sides: [] as Branch[], twigs: [] as Branch[], leaves: [] as GrownLeaf[] };
    let chains = 0;
    for (let c = fixedCount; c < N; c++) {
        const q = parent[c]!;
        if (q >= fixedCount && main[q] === c) continue;   // not the start of a branch
        const ph = q < fixedCount ? hash01(chains + 0.5) : phaseNear(phase[q]!, chains + 0.3);
        chains++;
        const ids = [c];
        for (let i = c; main[i]! >= 0; i = main[i]!) ids.push(main[i]!);
        ids.forEach(i => { phase[i] = ph; });
        const pts = [bent[q]!, ...ids.map(i => bent[i]!)];
        let len = 0;
        for (let k = 1; k < pts.length; k++) len += length(sub(pts[k]!, pts[k - 1]!));
        const branch: Branch = { pts, support: [bent[q]!], radii: [woodR[c]!, ...ids.map(i => woodR[i]!)], len, sway: [sway[q]!, ...ids.map(i => sway[i]!)], phase: ph };
        (r[c]! >= G.sideRadiusM ? out.limbs : r[c]! >= G.twigRadiusM ? out.sides : out.twigs).push(branch);
    }
    for (let i = fixedCount; i < N; i++) {
        const tip = !kids[i]!.length;
        if (!tip && r[i]! > G.leafRadiusM) continue;
        let j = i;
        while (parent[j]! >= fixedCount && tips[j]! < G.clusterTips) j = parent[j]!;
        let round = mul(tipSum[j]!, 1 / tips[j]!);
        if (centres.length) {   // lit round the middle of the clump it hangs in (where the bowed shoot put it)
            let best = Infinity;
            for (const c of centres) { const d = length(sub(c, bent[i]!)); if (d < best) { best = d; round = c; } }
            round = sub(round, [0, 0, G.clumpM * 0.3]);
        }
        out.leaves.push({ p: bent[i]!, prev: bent[parent[i]!]!, d: sub(bent[i]!, bent[parent[i]!]!), r: r[i]!, tip, sway: sway[i]!, phase: phase[i]!, round, beyond: beyond[i]! });
    }
    return out;
}

/** The tree before it is meshed: its wood and leaf cards (exported for tests of where things grow). */
/** The stem's radius at height z, metres, before the foot (TreeParams.foot) and the flare. */
export function stemRadiusAt(P: TreeParams, z0: number): number {
    const z = Math.max(z0, 0), R = P.trunkRadiusM, H = P.heightM, T = P.stemTaper;
    return Math.max(R * (1 - T.amount * Math.pow(z / H, T.power)) + R * T.butt * Math.exp(-z / 0.35), P.stemTipRadiusM);
}

export function buildSkeleton(P: TreeParams, sprites: TreeSprite[], seed: number, lods?: TreeLodSpec[]): Skeleton {
    // a guided crown with a crown base other than the one it was drawn at: the stem ends, and every guide runs, where
    // the shift puts them, and so does the envelope a grown crown fills; the boughs' feet on the stem follow in
    // guidedCrown
    const shift = guideShift(P), drawnStemEnd = P.stemEndsAt;
    if (shift) P = {
        ...P, stemEndsAt: shift(P.stemEndsAt),
        boughGuides: P.boughGuides.map(g => ({ ...g, points: g.points.map(([x, y, z]): V3 => [x, y, shift(z)]) })),
        grown: { ...P.grown, base: shift(P.grown.base), middle: shift(P.grown.middle) },   // the grown crown's envelope with it
    };
    if (P.guideSpread > 0 || P.guideReachM > 0) P = { ...P, boughGuides: scaffoldGuides(P, seed) };
    // a simulated tree: the grown tree's stem and size, every crown form off
    const sim = P.simulated?.profile ? grownStem(P, seed) : undefined;
    if (sim) P = {
        ...P, heightM: sim.heightM, trunkRadiusM: sim.tree.dbhM / 2, crownBase: Math.min(0.95, (sim.tree.crownFromM ?? 0) / sim.heightM), crownRadiusM: sim.crownR,
        stemEndsAt: 1, stemPath: [], leanDeg: 0, wobbleM: 0, stemTipRadiusM: sim.tree.stem[sim.tree.stem.length - 1]!.radiusM, boughGuides: [], guideSpread: 0, guideReachM: 0,
        crownForm: 'tiered', whorled: { ...P.whorled, years: 0 }, grown: { ...P.grown, attractors: 0 },
    };
    const rng = new TreeRng(seed);
    const H = P.heightM, scale = H / 16;
    const segM = Math.max(0.4 * scale, 0.12);   // a branch's segment length; a bush does not get a tree's count of them
    const laidOut = P.layout.limbs.length > 0, drawnAz = rng.uniform(0, 2 * Math.PI);
    const lean = rad(P.leanDeg), leanAz = laidOut ? rad(P.layout.leanAzimuthDeg) : drawnAz;
    const leanDir: V3 = [Math.cos(leanAz), Math.sin(leanAz), 0];
    const ph = [0, 1, 2, 3].map(() => rng.uniform(0, 2 * Math.PI));
    const trunkPos = (z: number): V3 => {
        if (sim) return [...pointAt(sim.tree.stem, sim.alongAt(z)).slice(0, 2), z] as V3;
        if (P.stemPath.length >= 2) {
            const f = Math.min(1, z / (P.stemEndsAt * H));
            const next = P.stemPath.findIndex(p => p[2] >= f);
            const i = next < 0 ? P.stemPath.length - 1 : Math.max(1, next);
            const a = P.stemPath[i - 1]!, b = P.stemPath[i]!;
            const u = Math.max(0, Math.min(1, (f - a[2]) / (b[2] - a[2])));
            return [mix(a[0], b[0], u) * P.crownRadiusM, mix(a[1], b[1], u) * P.crownRadiusM, z];
        }
        const t = z / H;
        const l = Math.tan(lean) * z * (1 - 0.45 * t * t);
        const w = P.wobbleM * t;
        return [
            leanDir[0] * l + (Math.sin(t * 5.1 + ph[0]!) + 0.5 * Math.sin(t * 11.3 + ph[1]!)) * w,
            leanDir[1] * l + (Math.sin(t * 4.3 + ph[2]!) + 0.5 * Math.sin(t * 9.7 + ph[3]!)) * w,
            z,
        ];
    };
    const trunkR = (z0: number): number => sim ? radiusAt(sim.tree.stem, sim.alongAt(Math.max(z0, 0))) : stemRadiusAt(P, z0);
    const stemH = H * P.stemEndsAt;
    // a foot's height on this stem -> the same part of the stem as drawn -> where the shift puts that
    const footAt = shift ? (z: number) => shift(Math.max(0, z) / stemH * drawnStemEnd) * H : undefined;
    let nt = Math.floor(stemH / (P.stemPath.length ? 0.28 : 0.7)) + 1;
    let zs = Array.from({ length: nt + 1 }, (_, i) => stemH * i / nt);
    if (sim) { zs = sim.tree.stem.map(n => n.p[2]); zs[zs.length - 1] = stemH; nt = zs.length - 1; }
    let foot: Foot | undefined, footZs: number[] | undefined;
    if (P.foot.lobes > 0) {
        // the foot by rule: its own rings from under the ground to its top, the stem's from there up. Its own random
        // stream, so that no other part of the tree moves with it.
        const footRng = new TreeRng((seed ^ 0x6f6f7421) >>> 0);
        foot = growFoot(P.foot, 2 * trunkR(1.3), () => footRng.next(), P.flare.fluting, P.flare.rootExposure);
        const top = foot.topM;
        footZs = [...footRingsM(foot), ...zs.filter(z => z > top * 1.08)];
    }
    if (P.flare.amount > 0) {
        // rings close together where the foot widens, and a ring below the ground for the roots to go into
        const fh = P.flare.heightM, step = zs[1]!;
        const low = (P.flare.rough ? [0, 0.06, 0.14, 0.26, 0.42, 0.65, 0.95, 1.35, 1.9, 2.6, 3.5] : [0, 0.12, 0.3, 0.55, 0.9, 1.4, 2.1])
            .map(k => k * fh).filter(z => z < step * 0.9);
        zs = [...(P.flare.sinkM > 0 ? [-P.flare.sinkM] : []), ...low, ...zs.filter(z => z >= step * 0.9)];
        nt = zs.length - 1;
    }
    const stemOf = (heights: number[]): Branch => {
        const b: Branch = { pts: heights.map(z => trunkPos(Math.max(z, 0)).map((x, k) => k === 2 ? z : x) as V3), radii: heights.map(trunkR), len: stemH + Math.max(0, -heights[0]!), sway: heights.map(() => 0), phase: 0 };
        b.radii[heights.length - 1] = P.crownForm === 'spreading' || P.boughGuides.length ? trunkR(stemH) * 0.9 : P.stemTipRadiusM;
        return b;
    };
    // A bough finds its place on the stem by the stem's rings (guidedCrown), so the tree grows on the stem as it is
    // ringed without the foot by rule, and the foot moves nothing above it. The stem with the foot's rings is meshed.
    let relief: StemRelief | undefined;
    if (P.stemRelief.amountM > 0) {
        // its own random stream; its rings only in the meshed stem, from the foot's top (or the ground) to where it fades
        const rr = new TreeRng((seed ^ 0x5bd1e995) >>> 0), size = Math.max(0.02, P.stemRelief.sizeM), girth = 2 * Math.PI * trunkR(1.3);
        const waves = Array.from({ length: 6 }, () => {
            const around = size * rr.uniform(0.7, 1.4);
            return { n: Math.max(2, Math.round(girth / around)), m: (rr.next() < 0.5 ? -1 : 1) * 2 * Math.PI / (2 * around * rr.uniform(0.8, 1.3)), ph: rr.uniform(0, 2 * Math.PI), a: Math.sqrt(2 / 6) };
        });
        relief = { amountM: P.stemRelief.amountM, toM: P.stemRelief.toM, fadeM: 2 * size, waves, rings: [] };
        const base = footZs ?? zs, from = foot ? foot.topM * 1.08 : 0, to = Math.min(stemH * 0.9, relief.toM + relief.fadeM), step = size / 2;
        const extra: number[] = [];
        for (let z = from + step; z < to; z += step) extra.push(z);
        // a ring of the relief's own only where no ring of the stem is near, so the far levels keep the stem's rings
        const own = new Set(extra.filter(z => base.every(b => Math.abs(b - z) > 0.3 * step)));
        footZs = [...base, ...own].sort((a, b) => a - b);
        relief.rings = footZs.flatMap((z, i) => (own.has(z) ? [i] : []));
    }
    const trunk = stemOf(zs), meshedTrunk = footZs ? stemOf(footZs) : trunk;
    const ridgeRng = new TreeRng((seed ^ 0x2545f491) >>> 0);
    const rough = P.flare.rough ?? 0;
    const ridges = Array.from({ length: P.flare.count }, (_, i) => ({
        az: (i + ridgeRng.uniform(-0.3 - 0.15 * rough, 0.3 + 0.15 * rough)) * 2 * Math.PI / Math.max(1, P.flare.count),
        k: ridgeRng.uniform(0.55 - 0.3 * rough, 1),
    }));

    const cb = P.crownBase * H, top = Math.min(P.limbs.topAt, P.stemEndsAt) * H;
    const centre = trunkPos(mix(cb, H, 0.5));
    const limbs: Branch[] = [], sides: Branch[] = [], twigs: Branch[] = [], cards: Card[] = [];
    const living = sprites.flatMap((s, i) => s.dry ? [] : [i]), dried = sprites.flatMap((s, i) => s.dry ? [i] : []);
    const total = living.reduce((s, i) => s + sprites[i]!.weight, 0);
    const pickSprite = (r: TreeRng): number => {
        let x = r.next() * total;
        for (const i of living) { x -= sprites[i]!.weight; if (x <= 0) return i; }
        return living[living.length - 1]!;
    };
    const ballCentre = add(trunkPos(stemH), [0, 0, P.crownRadiusM * 0.25]);
    // The ball's small balls: a dozen spheres of their own sizes standing out of a smaller core, spread over the top
    // and sides (unit-ball space). Their own random stream, so that no other part of the tree moves with them.
    const bossRng = new TreeRng((seed ^ 0x5bd1e995) >>> 0);
    const bosses: { c: V3; r: number }[] = Array.from({ length: 13 }, (_, i) => {
        const z = 0.95 - 1.35 * (i + bossRng.next()) / 13, rr = Math.sqrt(Math.max(0, 1 - z * z)), az = i * 2.39996 + bossRng.uniform(-0.5, 0.5);
        const d = bossRng.uniform(0.5, 0.78);
        return { c: mul([rr * Math.cos(az), rr * Math.sin(az), z] as V3, d), r: bossRng.uniform(0.28, 0.5) };
    });
    let lobeCentre: V3 | null = null;
    let swayHere = 0, phaseHere = 0;   // the wood a clump sits on: its cards move with it
    let simulated: SimulatedSkeleton | undefined;
    let bossAt: V3 | null = null;   // the middle of the small ball the last clump sits on: its cards are lit round it
    let roundHere: V3 | null = null;   // the middle of the cluster of leaves the next clump belongs to
    const intoBall = (q0: V3): V3 => {
        let q = q0;
        if (lobeCentre && P.needles.lobe > 0) {
            const o = sub(q, lobeCentre), d = length(o), r = P.crownRadiusM * P.needles.lobe;
            if (d > r) q = add(lobeCentre, mul(o, r / d));
        }
        bossAt = null;
        if (P.needles.ball <= 0) return q;
        const rh = P.crownRadiusM * P.needles.ball, rv = rh * P.needles.ballHeight;
        const o = sub(q, ballCentre);
        let k = Math.sqrt((o[0] * o[0] + o[1] * o[1]) / (rh * rh) + o[2] * o[2] / (rv * rv));
        if (P.needles.ballBumps > 0 && k > 1e-6) {
            // how far out the surface is this way: the core, or the farthest boss the ray leaves
            const u = unit([o[0] / rh, o[1] / rh, o[2] / rv]);
            let limit = 1 - P.needles.ballBumps;
            for (const boss of bosses) {
                const along = dot(u, boss.c), disc = along * along - dot(boss.c, boss.c) + boss.r * boss.r;
                if (disc >= 0 && along + Math.sqrt(disc) > limit) {
                    limit = along + Math.sqrt(disc);
                    bossAt = add(ballCentre, [boss.c[0] * rh, boss.c[1] * rh, boss.c[2] * rv]);
                }
            }
            k /= limit;
        }
        return k <= 1 ? q : add(ballCentre, mul(o, 1 / k));
    };
    const clump = (r: TreeRng, at0: V3, d: V3, count: number, size: number, alongShoot = false, longest = Infinity): void => {
        let at = at0;
        if (P.needles.ball > 0 && P.needles.shell > 0) {
            const rh = P.crownRadiusM * P.needles.ball, rv = rh * P.needles.ballHeight, o = sub(at, ballCentre);
            const k = Math.sqrt((o[0] * o[0] + o[1] * o[1]) / (rh * rh) + o[2] * o[2] / (rv * rv));
            if (k < P.needles.shell && k > 0.05) at = add(ballCentre, mul(o, (P.needles.shell + (1.3 - P.needles.shell) * r.next()) / k));
        }
        const p0 = intoBall(at);
        const fold = (P.needles.foldDeg ?? 0) > 0 ? Math.tan(rad(P.needles.foldDeg! / 2)) : 0;
        if (P.needles.crossed > 0 && !alongShoot) {
            // sets of three on one axis: a tuft with a face to every side, its foot at the wood
            const way = unit(d), cardM = Math.min(size, longest) * scale;
            let axis: V3 = way, e1: V3 = way, e2: V3 = way, inSet = 0, middle: V3 = p0;
            for (let c = 0; c < count; c++) {
                const k = c % 3, set = (c - k) / 3;
                if (k === 0) {
                    inSet = Math.min(3, count - c);
                    axis = unit(add(add(way, mul(UP, P.needles.upward)), mul(unit(r.normal3()), 0.3 * P.needles.scatter * (1 + set))));
                    if (axis[2] < -0.15) axis = unit([axis[0], axis[1], axis[2] * -0.3]);   // needles do not hang
                    e1 = unit(cross(axis, unit(r.normal3())));
                    e2 = cross(axis, e1);
                    middle = add(sub(p0, mul(way, 0.4 * set * cardM)), mul(axis, 0.6 * cardM));
                }
                const turn = k * (inSet === 2 ? Math.PI / 2 : Math.PI / 3) + r.uniform(-0.17, 0.17);
                const card: Card = { p: sub(p0, mul(way, 0.4 * set * cardM)), a: axis, w: unit(add(mul(e1, Math.cos(turn)), mul(e2, Math.sin(turn)))),
                    len: cardM * r.uniform(0.85, 1.2) * (set ? 0.85 : 1), sprite: pickSprite(r), keep: r.next(), bend: r.uniform(0.02, 0.08), sway: swayHere, phase: phaseHere };
                if (P.needles.tuftRound > 0) { card.round = middle; card.roundK = Math.min(1, P.needles.tuftRound); }
                if (fold > 0) card.fold = fold;
            if ((P.needles.upLit ?? 0) > 0) card.upLit = P.needles.upLit;
            if (P.needles.innerShade > 0) card.shade = P.needles.innerShade;
                cards.push(card);
            }
            return;
        }
        const run = alongShoot ? Math.max(0, Math.min(1, P.needles.sprayRun)) : 0;
        for (let c = 0; c < count; c++) {
            let p = p0, back = 0;
            if (alongShoot) {
                // d is the actual internode, ending at p0. Give each spray a separate
                // attachment along its wood and leave the last one at the bud.
                const t = c === count - 1 ? 0 : (c + 0.3 + 0.4 * r.next()) / count;
                const span = Math.min(1, P.needles.spread * scale / P.grown.stepM);
                back = t;
                // sprayRun: further back along the wood, in among the sprays of the bud before (clamped to the internode)
                p = sub(p0, mul(d, Math.min(1, t * span * (1 + 0.8 * run))));
            } else if (P.needles.spread > 0) {
                // stray any way but little outwards: a leaf out beyond the crown's edge hangs in the air
                let off = r.normal3(P.needles.spread * 0.5 * scale);
                const out = unit(sub(p0, centre)), k = dot(off, out);
                if (k > 0) off = sub(off, mul(out, 0.7 * k));
                p = add(p0, off);
            }
            const nod = P.needles.nod;
            let a = unit(add(add(mul(unit(d), 0.45 + 1.2 * nod), mul(UP, P.needles.upward * (1 - 0.7 * nod))), mul(unit(r.normal3()), P.needles.scatter)));
            if (P.needles.outward > 0) a = unit(add(a, mul(unit(sub(p, centre)), P.needles.outward)));
            if (a[2] < -0.15 - 0.8 * nod) a = unit([a[0], a[1], a[2] * -0.3]);   // needles do not hang
            if (alongShoot) {
                // Lateral sprays open to either side of the shoot. Its terminal spray
                // continues along the twig. The pitch changes with the actual wood.
                const axis = unit(d), sd = P.needles.sprayDeg;
                a = c === count - 1 ? unit(add(axis, mul(a, 0.35))) :
                    fork(r, axis, sd > 0 ? r.uniform(sd - 12, sd + 12) : r.uniform(38, 62), (c % 2) * Math.PI + r.uniform(-0.65, 0.65), 1);
                if (P.needles.sprayDrop > 0 && c !== count - 1) a = unit(add(a, mul(UP, -P.needles.sprayDrop * r.uniform(0.6, 1.4))));
            }
            const turn = unit(r.normal3());
            let across = unit(cross(a, turn));
            if (run > 0) {
                // sprayRun: each card turned round its own axis until its plane stands across the plane of the card
                // before it on the shoot (65 to 90 degrees apart, either face up: a mirrored picture half the time)
                let e1 = cross(a, UP);
                e1 = length(e1) < 1e-4 ? unit(cross(a, [1, 0, 0])) : unit(e1);
                const e2 = cross(a, e1), now = Math.atan2(dot(across, e2), dot(across, e1));
                const prev = cards.length ? cards[cards.length - 1]! : null, key = cards.length + 0.77;
                let want = 2 * Math.PI * hash01(key);
                if (prev) {
                    const np = cross(prev.w, prev.a), A = dot(cross(e1, a), np), B = dot(cross(e2, a), np);
                    if (Math.hypot(A, B) > 1e-3) want = Math.atan2(-A, B) + (hash01(key + 0.5) < 0.5 ? Math.PI : 0) + (hash01(key + 0.25) - 0.5) * 0.8;
                }
                const diff = Math.atan2(Math.sin(want - now), Math.cos(want - now)), ang = now + run * diff;
                across = unit(add(mul(e1, Math.cos(ang)), mul(e2, Math.sin(ang))));
            }
            if (P.needles.ball > 0 && P.needles.shingle > 0) {
                const out = unit(sub(p, ballCentre));
                let rise = sub(UP, mul(out, dot(UP, out)));
                rise = length(rise) < 0.05 ? unit(cross(out, turn)) : unit(rise);
                const spin = (r.next() - 0.5) * 3.0;   // most rise, some lie across, a few nod
                const along = unit(add(mul(rise, Math.cos(spin)), mul(cross(out, rise), Math.sin(spin))));
                a = unit(add(mul(a, 1 - P.needles.shingle), mul(add(along, mul(out, 0.3 + 0.3 * r.next())), P.needles.shingle)));
                across = add(cross(a, out), mul(turn, 0.25));
                across = unit(sub(across, mul(a, dot(across, a))));
            }
            let spread = r.uniform(0.85, 1.2);
            if (run > 0) {
                // sprayRun: a wider spread of sizes, and smaller towards the bud (the terminal spray the smallest);
                // 0.94 keeps the clump's mean card area
                spread = 1.025 + (spread - 1.025) * (1 + 0.6 * run);
                spread *= mix(1, (c === count - 1 ? 0.78 : 0.9 + 0.3 * back) / 0.94, run);
            }
            const card: Card = { p, a, w: across, len: Math.min(size * spread, longest) * scale, sprite: pickSprite(r), keep: r.next(), bend: r.uniform(0.08, 0.22), sway: swayHere, phase: phaseHere };
            if (sprites[card.sprite]!.hang) {
                // the picture's up = straight up but for a little of the branch's own way and of the clump's spread
                const flat = unit([d[0] + turn[0] * P.needles.scatter, d[1] + turn[1] * P.needles.scatter, 0.001]);
                card.a = unit(sub(UP, mul(flat, 0.12 + 0.2 * P.needles.scatter * Math.abs(turn[2]))));
                const sp = sprites[card.sprite]!;
                if (sp.base[1] < (sp.rect[1] + sp.rect[3]) / 2) card.a = mul(card.a, -1);   // drawn stem down: the picture's up falls
                card.w = unit(cross(card.a, turn));
                card.bend *= 0.4;
                const hf = Math.min(1, Math.max(0, (p[2] - cb) / (H - cb)));
                card.len = Math.min(card.len * (1 - P.needles.hangTaper * hf * hf), Math.max(0.6, p[2] - 0.3));   // never into the ground
                if (P.needles.hangReach > 0) {
                    card.out = flat; card.reach = P.needles.hangReach * card.len * r.uniform(0.4, 1); card.drop = P.needles.hangDrop;
                    if (P.needles.outward > 0) {
                        // A shoot that stands out of the crown: away from its middle, each a good way off to one side
                        // and turned its own way round, so that from any side some lie across the view (a card
                        // straight out of the crown is seen edge-on from in front).
                        const middle = P.needles.ball > 0 ? ballCentre : centre;
                        card.out = unit(add(add(mul(unit(sub(p, middle)), P.needles.outward), mul(turn, 0.75)), mul(UP, P.needles.upward)));
                        card.w = unit(cross(card.out, unit(r.normal3())));
                    }
                }
            }
            if (fold > 0) card.fold = fold;
            if ((P.needles.upLit ?? 0) > 0) card.upLit = P.needles.upLit;
            if (P.needles.innerShade > 0) card.shade = P.needles.innerShade;
            const round = bossAt ?? roundHere;
            if (round) card.round = round;
            cards.push(card);
        }
    };
    const strandsAlong = (r: TreeRng, pts: V3[], from: number, size: number, sway?: number[]): void => {
        if (P.needles.alongPerM <= 0) return;
        const m = pts.length - 1;
        let len = 0;
        for (let i = 1; i <= m; i++) len += length(sub(pts[i]!, pts[i - 1]!));
        const count = Math.round(len * (1 - from) * P.needles.alongPerM * r.uniform(0.6, 1.3));
        for (let q = 0; q < count; q++) {
            const u = r.uniform(from, 0.98) * m, i = Math.min(Math.floor(u), m - 1);
            if (sway) swayHere = mix(sway[i]!, sway[i + 1]!, u - i);
            clump(r, mix3(pts[i]!, pts[i + 1]!, u - i), sub(pts[i + 1]!, pts[i]!), 1, size * r.uniform(0.6, 1.1));
        }
    };
    const fullSize = P.needles.sizeM;
    // limbs.thickness: the limbs by it, what grows on them by its square root
    const thin = P.limbs.thickness === 1 ? 1 : Math.sqrt(P.limbs.thickness);
    const sizeOn = (limbLength: number): number => fullSize * (1 - P.needles.shrinkTop * Math.max(0, 1 - limbLength / P.crownRadiusM));

    // In the spreading crown, a side branch grows into a fan along its parent bough's
    // inclined plane. Apply the same bend to the twig geometry before attaching the needles.
    const fanSlope = Math.tan(rad(P.crownSlopeDeg));
    const fanShoot = (pts: V3[]): V3[] => {
        if (P.crownForm !== 'spreading' && !P.boughGuides.length) return pts;
        const root = pts[0]!;
        return pts.map(p => {
            const rise = fanSlope * ((p[0] - root[0]) * leanDir[0] + (p[1] - root[1]) * leanDir[1]);
            return [p[0], p[1], mix(root[2] + rise, p[2], P.sides.upDown)];
        });
    };
    const dress = (r: TreeRng, branch: Branch, from = P.sides.startAt): void => {
        const { pts, len: L } = branch, n = pts.length - 1, size = sizeOn(L);
        branch.sway ??= swayAlong(pts.length, 0, 0.3);
        branch.phase ??= hash01(limbs.length + 0.75);
        const bSway = branch.sway, bPhase = branch.phase;
        lobeCentre = pts[Math.round(n * 0.8)]!;
        phaseHere = bPhase;
        strandsAlong(r, pts, 0.45, size, bSway);
        swayHere = bSway[n]!;
        clump(r, pts[n]!, sub(pts[n]!, pts[n - 1]!), P.needles.limbTip, size * 1.27);

        // Side branches leave at nodes, irregularly spaced: one to three from the same point, each at its own
        // angle to the limb and its own turn around it.
        for (let s = from + r.uniform(0, 0.1); s < 0.97; s += r.uniform(P.sides.spacingMinM, P.sides.spacingMaxM) * scale / L) {
            const i = Math.min(Math.floor(s * n), n - 1);
            const p = mix3(pts[i]!, pts[i + 1]!, s * n - i);
            const tan = unit(sub(pts[i + 1]!, pts[i]!));
            const first = r.uniform(0, 2 * Math.PI);
            const here = r.pick(P.sides.perNode);
            for (let b = 0; b < here; b++) {
                const sl = Math.min(Math.max(r.uniform(P.sides.lengthMin, P.sides.lengthMax) * L * (1 - 0.55 * s), Math.min(0.7 * scale, 0.6 * L)), 3.8 * scale);
                const sd = fork(r, tan, r.uniform(P.sides.angleMinDeg, P.sides.angleMaxDeg), first + b * 2.4, P.sides.upDown);
                const sn = Math.max(3, Math.floor(sl / segM));
                const spts = fanShoot(grow(r, p, sd, sl, sn, r.uniform(0, 0.3) + 0.5 * P.sides.droop, r.uniform(0.25, 0.8) - 2.2 * P.sides.droop, P.sides.crooked));
                const sr = (0.012 + 0.014 * sl) * thin;
                const sSway = swayAlong(spts.length, swayAt(branch, s * n), 0.35);
                const sPhase = phaseNear(bPhase, sides.length + 0.1);
                sides.push({ pts: spts, radii: spts.map((_, k) => sr * Math.pow(1 - k / sn, 0.8) + 0.008 * thin), len: sl, sway: sSway, phase: sPhase });
                phaseHere = sPhase;
                strandsAlong(r, spts, 0.25, size, sSway);
                swayHere = sSway[sn]!;
                clump(r, spts[sn]!, sub(spts[sn]!, spts[sn - 1]!), P.needles.sideTip, size * 1.14);
                // Twigs: anywhere along the outer two thirds, any way round; some branches carry few.
                const most = Math.max(2, Math.floor(sl * P.twigs.perM / scale));
                const twigCount = 1 + Math.floor(r.next() * (most - 1));
                for (let q = 0; q < twigCount; q++) {
                    const u = r.uniform(0.3, 0.98) * sn;
                    const k = Math.min(Math.floor(u), sn - 1);
                    const tp = mix3(spts[k]!, spts[k + 1]!, u - k);
                    const tl = r.uniform(P.twigs.lengthMinM, P.twigs.lengthMaxM) * scale;
                    const td = fork(r, unit(sub(spts[k + 1]!, spts[k]!)), r.uniform(P.twigs.angleMinDeg, P.twigs.angleMaxDeg), r.uniform(0, 2 * Math.PI), 1);
                    const tpts = fanShoot(grow(r, tp, td, tl, 2, 0, r.uniform(0.2, 0.8), 0.4));
                    const tSway = swayAlong(3, mix(sSway[k]!, sSway[k + 1]!, u - k), 0.25);
                    twigs.push({ pts: tpts, radii: thin === 1 ? [0.014, 0.01, 0.006] : [0.014 * thin, 0.01 * thin, 0.006 * thin], len: tl, sway: tSway, phase: sPhase });
                    swayHere = tSway[2]!;
                    clump(r, tpts[2]!, sub(tpts[2]!, tpts[1]!), P.needles.twigTip, size);
                    swayHere = tSway[1]!;
                    clump(r, tpts[1]!, sub(tpts[2]!, tpts[1]!), P.needles.twigMid, size * 0.86);
                }
            }
        }
    };

    let notes: LayoutNote[] | undefined;
    if (sim) {
        simulatedCrown(sim);
    } else if (laidOut || P.whorled.years > 0) {
        whorledCrown();
    } else if (P.grown.attractors > 0) {
        // the guides are the big wood only; the crown grows from them
        guidedCrown(P, rng, trunk, limbs, sides, () => {}, footAt);
        const g = grownCrown(P, new TreeRng(rng.seed()), limbs);
        limbs.push(...g.limbs); sides.push(...g.sides); twigs.push(...g.twigs);
        const r = new TreeRng(rng.seed());
        // sprayRun: sprays shrink towards a shoot's tip by the wood left beyond their bud, the mean card area kept
        const run = Math.max(0, Math.min(1, P.needles.sprayRun));
        const towardsTip = (b: number): number => 0.7 + 0.4 * Math.min(1, b / 0.9);
        let norm = 1;
        if (run > 0) {
            let sum = 0, n = 0;
            for (const t of g.leaves) {
                const k = t.tip ? P.needles.twigTip : P.needles.twigMid, s = towardsTip(t.beyond) * (t.tip ? 1 : 0.86);
                sum += k * s * s; n += k * (t.tip ? 1 : 0.86) ** 2;
            }
            norm = n > 0 ? Math.sqrt(sum / n) : 1;
        }
        for (const t of g.leaves) {
            swayHere = t.sway; phaseHere = t.phase; roundHere = t.round;
            const first = cards.length;
            const nominal = fullSize * (t.tip ? 1 : 0.86), shrink = run > 0 ? mix(1, towardsTip(t.beyond) / norm, run) : 1;
            // no spray larger than the largest before: the run tapers, it grows no new plates
            clump(r, t.p, t.d, t.tip ? P.needles.twigTip : P.needles.twigMid, nominal * shrink, true, run > 0 ? nominal * 1.2 : Infinity);
            if (run > 0) for (let k = first; k < cards.length; k++) cards[k]!.fromTip = t.beyond;
            if (P.grown.leafTwigM > 0 && t.r > P.grown.leafTwigFromM) {
                // each spray out on its own twig, bowing a little under it; the card starts where the twig ends
                for (let k = first; k < cards.length; k++) {
                    // sprayRun: a small spray on a short twig (no paddle on a long wire)
                    const own = run > 0 ? mix(1, Math.max(0.45, Math.min(1, cards[k]!.len / (nominal * scale))), run) : 1;
                    const c = cards[k]!, l = P.grown.leafTwigM * scale * (0.67 + 0.66 * hash01(k + 0.17)) * own;
                    const end = add(c.p, mul(c.a, l)), mid = add(add(c.p, mul(c.a, 0.5 * l)), [0, 0, -0.08 * l]);
                    twigs.push({ pts: [c.p, mid, end], radii: [0.003, 0.0025, 0.0018], len: l, sway: [c.sway, c.sway, c.sway], phase: c.phase, leafTwig: true, support: [t.prev, t.p] });
                    c.p = end;
                }
            }
        }
        roundHere = null;
        const lead = Math.max(0, P.needles.shootLeaves ?? 0);
        if (lead > 0) {
            // shootLeaves: foliage builds up along exposed bare wood and runs out beyond exposed tips; own stream
            const lr = new TreeRng(0x51ee7 + seed * 7919), field = skyField({ cards } as unknown as Skeleton);
            const lit = (p: V3): number => Math.max(0, Math.min(1, (field(p) - SHOOT_SKY) / (1 - SHOOT_SKY)));
            const L = P.grown.leafRadiusM, small = fullSize * scale;
            for (const b of [...g.sides, ...g.twigs]) {
                let run = 0;
                for (let i = 1; i < b.pts.length; i++) {
                    const rr = b.radii[i]!, seg = length(sub(b.pts[i]!, b.pts[i - 1]!));
                    if (rr <= L || rr > 2.2 * L) continue;
                    const near = 1 - (rr - L) / (1.2 * L);   // 1 next to the leafy wood, 0 at 2.2 x
                    run += seg * lead * near / 0.2;
                    while (run >= 1) {
                        run -= 1 + lr.uniform(-0.6, 0.6);   // irregular spacing
                        const u = lr.next(), p = mix3(b.pts[i - 1]!, b.pts[i]!, u), e = lit(p);
                        if (lr.next() > e) continue;
                        swayHere = mix(b.sway?.[i - 1] ?? 0, b.sway?.[i] ?? 0, u); phaseHere = b.phase ?? 0;
                        clump(lr, p, sub(b.pts[i]!, b.pts[i - 1]!), 1, (fullSize * 0.86) * mix(0.3, 0.6, near) * lr.uniform(0.8, 1.15));
                    }
                }
            }
            for (const t of g.leaves) {
                if (!t.tip) continue;
                const e = lit(t.p);
                if (lr.next() > e) continue;
                const n = 1 + Math.floor(lr.next() * Math.min(3, 1 + 2 * lead)), dir = unit(t.d);
                let s = 0.35 * small;
                swayHere = t.sway; phaseHere = t.phase; roundHere = t.round;
                for (let q = 0; q < n; q++) {
                    s += lr.uniform(0.12, 0.3) * small;
                    const side = mul(unit(lr.normal3()), 0.12 * small);
                    clump(lr, add(add(t.p, mul(dir, s)), side), t.d, 1, fullSize * lr.uniform(0.25, 0.42) * (1 - 0.15 * q));
                }
                roundHere = null;
            }
        }
    } else if (P.boughGuides.length) {
        guidedCrown(P, rng, trunk, limbs, sides, dress, footAt);
    } else if (P.crownForm === 'spreading') {
        spreadingCrown(P, rng, leanAz, trunkPos, trunkR, limbs, dress);
    } else {
        // Limb nodes bottom to top, each with its own random stream: skipWhorls leaves the rest of the tree as it was.
        const nodes: { z: number; t: number; count: number; az: number; seed: number }[] = [];
        for (let z = cb, az = rng.uniform(0, 2 * Math.PI); z < top;) {
            const t = (z - cb) / (top - cb);
            const count = rng.pick(P.limbs.perNode);
            nodes.push({ z, t, count, az, seed: rng.seed() });
            z += mix(P.limbs.spacingBottomM, P.limbs.spacingTopM, t) * scale * rng.uniform(1 - P.limbs.spacingJitter, 1 + P.limbs.spacingJitter);
            az += 2.4 * count + rng.normal(0.3);
        }
        const rise = P.limbs.bottomLength === 0.82 ? 0.18 : 1 - P.limbs.bottomLength;   // 0.18 as written: the trees before this parameter, to the last bit
        nodes.forEach((node, index) => {
            if (index < P.skipWhorls) return;
            const r = new TreeRng(node.seed);
            const t = node.t;
            for (let j = 0; j < node.count; j++) {
                const az = node.az + j * 2.4 + r.normal(0.4);   // golden-angle turns: never opposite pairs
                const profile = (1 - (1 - P.limbs.topLength) * Math.pow(t, P.limbs.taper)) * (P.limbs.bottomLength + rise * Math.min(1, t / P.limbs.bottomOver));
                const exposure = 1 + P.limbs.windBias * Math.cos(az - leanAz);
                const L = Math.max(P.crownRadiusM * profile * exposure * r.uniform(0.85, 1.2), P.limbs.minLengthM * scale);
                const elev = rad(mix(P.limbs.elevBottomDeg, P.limbs.elevTopDeg, Math.pow(t, 1.1)) + r.normal(P.limbs.elevJitterDeg));
                const d0: V3 = [Math.cos(elev) * Math.cos(az), Math.cos(elev) * Math.sin(az), Math.sin(elev)];
                const n = Math.max(6, Math.floor(L / segM));
                const pts = grow(r, trunkPos(node.z), d0, L, n, mix(P.limbs.sagBottom, P.limbs.sagTop, t), mix(P.limbs.upturnBottom, P.limbs.upturnTop, t), P.limbs.crooked);
                const r0 = Math.min((0.03 + 0.027 * L) * P.limbs.thickness, trunkR(node.z) * 0.62);
                // thicker where it leaves the stem (a collar)
                const radii = pts.map((_, i) => r0 * Math.pow(1 - i / n, 0.8) * (1 + 0.45 * Math.exp(-(i / n) * L / 0.25)) + 0.012 * thin);
                const branch: Branch = { pts, radii, len: L, sway: swayAlong(pts.length, 0, 0.3), phase: hash01(limbs.length + 0.5) };
                limbs.push(branch);
                dress(r, branch);
            }
        });
        lobeCentre = null;
        swayHere = 0.3;
        // the leader: a tuft of seven cards on the stem's tip, or with crossed sets two sets around the last of the
        // stem itself (a young tree's leader is a needled shoot, its tip just inside the upper set)
        if (P.needles.crossed > 0) {
            const cardM = sizeOn(0) * scale;
            for (const down of [0.8, 1.7]) clump(rng, trunkPos(stemH - down * cardM), UP, 3, sizeOn(0));
        } else clump(rng, trunk.pts[nt]!, UP, 7, sizeOn(0) * 1.27);
    }

    function whorledCrown(): void {
        const stem = { heightM: stemH, crownBaseM: cb, crownRadiusM: P.crownRadiusM, at: trunkPos, radius: trunkR };
        let crown: WhorledCrown;
        if (laidOut) {
            const laid = growLayout(P.layout, P.whorled, stem, rng.seed());
            crown = laid; notes = laid.notes;
        } else crown = growWhorled(P.whorled, stem, new TreeRng(rng.seed()));
        // a ring of the stem at each whorl, one point that the stem and the whorl's limbs share
        const rings = new Map<number, V3>();
        const ringAt = (z: number): V3 => {
            let at = rings.get(z);
            if (at) return at;
            rings.set(z, at = trunkPos(z));
            for (const b of meshedTrunk === trunk ? [trunk] : [trunk, meshedTrunk]) {
                const i = b.pts.findIndex(p => p[2] > z);
                b.pts.splice(i, 0, at); b.radii.splice(i, 0, trunkR(z)); b.sway!.splice(i, 0, 0);
                if (b === meshedTrunk && relief) relief.rings = relief.rings.map(k => k >= i ? k + 1 : k);
            }
            return at;
        };
        const made: Branch[] = [];
        // skipWhorls: the lowest whorls and all they carry are left out, the rest is as it was
        const whorls = [...new Set(crown.branches.flatMap(b => b.stemZ !== undefined && !b.dead ? [b.stemZ] : []))].sort((a, b) => a - b);
        const from = P.skipWhorls > 0 ? whorls[P.skipWhorls] ?? Infinity : 0, left = new Set<Branch>();
        for (const b of crown.branches) {
            const parent = b.on && made[b.on.branch]!, foot = parent ? parent.pts[b.on!.point]! : ringAt(b.stemZ!);
            const pts = [foot, ...b.pts.slice(1)], len = pts.reduce((s, q, i) => i ? s + length(sub(q, pts[i - 1]!)) : 0, 0);
            const branch: Branch = { pts, radii: b.radii, len, support: [foot], phase: parent ? phaseNear(parent.phase!, made.length + 0.3) : hash01(made.length + 0.5),
                sway: swayAlong(pts.length, parent ? parent.sway![b.on!.point]! : 0, 0.12 * len) };
            made.push(branch);
            if (parent ? left.has(parent) : !b.dead && b.stemZ! < from) { left.add(branch); continue; }
            if (parent) {
                branch.barkAt = { from: 0.5 + 0.45 * hash01(made.length + 0.7), perM: Math.min(0.8, trunkR(foot[2]) / (2 * b.radii[0]! * stemH)) };
                (b.radii[0]! >= 0.011 ? sides : twigs).push(branch);
            }
            else {
                branch.onStem = true;
                // the bark it has where it leaves the stem, as dense along as round (the picture goes twice round the stem, once round a branch)
                branch.barkAt = { from: Math.max(0.5, b.stemZ! / stemH), perM: Math.min(0.4, trunkR(b.stemZ!) / (2 * b.radii[0]! * stemH)) };
                limbs.push(branch);
            }
        }
        const r = new TreeRng(rng.seed());
        if ((P.needles.shootM ?? 0) > 0) { needlesOnShoots(crown, made, left, r); return; }
        for (const t of crown.tufts) {
            const b = made[t.branch]!;
            swayHere = b.sway![b.sway!.length - 1]!; phaseHere = b.phase!;
            const before = cards.length;
            clump(r, t.p, t.d, t.tip ? P.needles.twigTip : P.needles.twigMid, fullSize * (t.tip ? 1 : 0.86));
            if (left.has(b)) cards.length = before;
        }
        swayHere = 0.3; phaseHere = 0;
        clump(r, trunkPos(stemH), UP, P.needles.twigTip + 2, fullSize);
    }

    /** A simulated tree's wood: the grown branches its finest level draws, each foot one of its parent's points. */
    function simulatedCrown(sim: GrownStem): void {
        const finest = lods?.[0];
        if (!finest?.budget || !finest.cardM) throw Error("A simulated tree's first level needs a budget and a card size (TreeLodSpec.budget, cardM).");
        const levels = (lods ?? []).map((l): ReduceLevel | null => l.budget && l.cardM ? { budget: l.budget, cardM: l.cardM, limb: l.limb, side: l.side, twig: l.twig, segStep: l.segStep,
            smooth: l.smooth ?? 0, cardTriangles: 2 * l.cardRows * (l.cardCols ?? 1), collarMinM: l.collarMinM ?? 0 } : null);
        const tree = sim.tree, red = reductionOf(tree), l0 = levels[0]!;
        const shown = sprites.map(s => ({ sizeM: s.sizeM ?? 0, leafAreaM2: s.dry ? 0 : s.leafAreaM2 ?? 0, weight: s.weight }));
        // the finest level's wood, the stem and cards not counted out: the level itself chooses again, from this wood,
        // when it is meshed
        const reach = red.reachFor(l0, l0.budget - red.cardTriangles(l0, shown)), drawn = red.drawn(l0, reach);
        const rings = new Map<number, V3>();
        const ringAt = (z: number): V3 => {
            let at = rings.get(z);
            if (at) return at;
            rings.set(z, at = trunkPos(z));
            for (const b of meshedTrunk === trunk ? [trunk] : [trunk, meshedTrunk]) {
                const i = b.pts.findIndex(p => p[2] > z);
                b.pts.splice(i, 0, at); b.radii.splice(i, 0, trunkR(z)); b.sway!.splice(i, 0, 0);
                if (b === meshedTrunk && relief) relief.rings = relief.rings.map(k => k >= i ? k + 1 : k);
            }
            return at;
        };
        // a point of the parent's centre line at `along`, put in where it has none
        const alongs = new Map<Branch, number[]>();
        const footOn = (parent: Branch, along: number): V3 => {
            const al = alongs.get(parent)!, i = al.findIndex(a => a >= along - 1e-4);
            if (i < 0) return parent.pts[parent.pts.length - 1]!;
            if (i === 0 || Math.abs(al[i]! - along) < 1e-4) return parent.pts[i]!;
            const t = Math.max(0, (along - al[i - 1]!) / (al[i]! - al[i - 1]!));
            const p = mix3(parent.pts[i - 1]!, parent.pts[i]!, t), r = mix(parent.radii[i - 1]!, parent.radii[i]!, t), sw = mix(parent.sway![i - 1]!, parent.sway![i]!, t);
            parent.pts.splice(i, 0, p); parent.radii.splice(i, 0, r); parent.sway!.splice(i, 0, sw); al.splice(i, 0, along);
            return p;
        };
        const wood: (Branch | undefined)[] = new Array(tree.branches.length).fill(undefined);
        tree.branches.forEach((g, i) => {
            if (!drawn[i]) return;
            const parent = g.parent < 0 ? undefined : wood[g.parent]!;
            const foot = parent ? footOn(parent, g.along) : ringAt(pointAt(tree.stem, g.along)[2]);
            // the first span stands out of the parent's wood far enough to hold a collar (collarOf's neck): the points
            // nearer the foot are left out
            const on = parent ?? trunk, at = on.pts.indexOf(foot), R = on.radii[at]!, rf = g.nodes[0]!.radiusM;
            const way = unit(sub(on.pts[Math.min(at + 1, on.pts.length - 1)]!, on.pts[Math.max(at - 1, 0)]!));
            const nodes = red.kept[i]!.map(k => g.nodes[k]!);
            while (nodes.length > 2) {
                const d = sub(nodes[1]!.p, foot), span = length(d), cos = Math.abs(dot(d, way)) / Math.max(1e-9, span);
                if (span >= ((R + cos * rf) / Math.max(0.4, Math.sqrt(1 - cos * cos)) + 2.1 * rf) / 0.9) break;
                nodes.splice(1, 1);
            }
            const pts: V3[] = [foot, ...nodes.slice(1).map(n => [...n.p] as V3)], len = g.nodes[g.nodes.length - 1]!.along;
            const branch: Branch = { pts, radii: nodes.map(n => n.radiusM), len, support: [foot], phase: parent ? phaseNear(parent.phase!, i + 0.3) : hash01(i + 0.5),
                sway: swayAlong(pts.length, parent ? parent.sway![parent.pts.indexOf(foot)]! : 0, 0.12 * len) };
            alongs.set(branch, nodes.map(n => n.along));
            wood[i] = branch;
            const r0 = branch.radii[0]!;
            if (parent) {
                branch.barkAt = { from: 0.5 + 0.45 * hash01(i + 0.7), perM: Math.min(0.8, trunkR(foot[2]) / (2 * r0 * stemH)) };
                (red.kind[i] === 'side' ? sides : twigs).push(branch);
            } else {
                branch.onStem = true;
                branch.barkAt = { from: Math.max(0.5, foot[2] / stemH), perM: Math.min(0.4, trunkR(foot[2]) / (2 * r0 * stemH)) };
                limbs.push(branch);
            }
        });
        const N = P.needles, fold = Math.tan(rad((N.foldDeg ?? 0) / 2));
        simulated = {
            tree, reduction: red, wood, levels, reach, sprites: shown,
            cardsOf: (level, drawn) => red.cards(levels[level]!, drawn, shown, (seed ^ Math.imul(0x9e3779b1, level + 1)) >>> 0).map((pc, n): Card => {
                const on = pc.support < 0 ? trunk : wood[pc.support]!;
                const pts = on.pts, px = pc.p[0], py = pc.p[1], pz = pc.p[2];
                let k = 0, best = Infinity;
                for (let j = 0; j < pts.length; j++) {
                    const q = pts[j]!, dx = q[0] - px, dy = q[1] - py, dz = q[2] - pz;
                    const d = dx * dx + dy * dy + dz * dz;
                    if (d < best) { best = d; k = j; }
                }
                // Centre the foliage on the shoot direction even when the sprite's stem starts in a corner.
                const turn = sprites[pc.sprite]!.aimRad ?? 0, co = Math.cos(turn), si = Math.sin(turn);
                const a = sub(mul(pc.a, co), mul(pc.w, si)), w = add(mul(pc.w, co), mul(pc.a, si));
                const card: Card = { p: pc.p, a, w, len: pc.len, sprite: pc.sprite, keep: 0, bend: 0.04 + 0.1 * hash01(n + 0.37 * level),
                    fold, upLit: N.upLit ?? 0, sway: on.sway?.[k] ?? 0, phase: on.phase ?? 0, on: pc.support < 0 ? meshedTrunk : on };
                if (N.innerShade > 0) card.shade = N.innerShade;
                return card;
            }),
        };
    }

    /** needles.shootM: cards along the outer shoots of every living branch, and round the stem's leader. */
    function needlesOnShoots(crown: WhorledCrown, made: Branch[], left: Set<Branch>, r: TreeRng): void {
        const N = P.needles, fold = Math.tan(rad((N.foldDeg ?? 0) / 2));
        const rules = { cardM: fullSize * scale, needledM: N.shootM! * scale, stepM: N.shootStepM! * scale, part: N.shootPart ?? 0.6, upward: N.upward, scatter: N.scatter, dry: dried.length ? N.dry ?? 0 : 0 };
        const forks = new Map<number, number[]>();
        for (const b of crown.branches) if (b.on) forks.set(b.on.branch, [...forks.get(b.on.branch) ?? [], b.on.point]);
        const onto = (b: Branch, shoot: Shoot): void => {
            for (const m of mountNeedles(shoot, rules, r)) {
                const sprite = m.dry ? dried[Math.floor(r.next() * dried.length)]! : pickSprite(r);
                const card: Card = { p: m.p, a: m.axis, w: m.across, len: m.len, sprite, keep: r.next(), bend: (m.dry ? -1 : 1) * r.uniform(0.04, 0.14), fold, upLit: N.upLit ?? 0,
                    sway: swayAt(b, m.point + 0.5), phase: b.phase ?? 0 };
                if (N.innerShade > 0) card.shade = N.innerShade;
                if (!left.has(b)) cards.push(card);
            }
        };
        for (const t of crown.tufts) onto(made[t.branch]!, { pts: made[t.branch]!.pts, forks: forks.get(t.branch), sky: t.sky });
        const top = [1.5, 1, 0.5, 0].map(down => trunkPos(stemH - down * rules.cardM));
        onto({ pts: top, radii: [], len: 1.5 * rules.cardM, sway: [0.1, 0.15, 0.2, 0.3] }, { pts: top, sky: 1, round: true });
    }

    // sway: 1 at the outermost tips, whatever the depth of the tree's branching
    let most = 0;
    for (const b of [...limbs, ...sides, ...twigs]) for (const x of b.sway ?? []) most = Math.max(most, x);
    for (const c of cards) most = Math.max(most, c.sway);
    if (most > 0) {
        for (const b of [...limbs, ...sides, ...twigs]) if (b.sway) b.sway = b.sway.map(x => x / most);
        for (const c of cards) c.sway /= most;
    }
    if (meshedTrunk !== trunk) {
        // the bark runs on from the stem into its boughs: their start along it moves with the stem's length under the ground
        const along = (b: Branch): number => b.pts.reduce((s, q, i) => i ? s + length(sub(q, b.pts[i - 1]!)) : 0, 0);
        const d = along(meshedTrunk) - along(trunk);
        for (const b of [...limbs, ...sides, ...twigs]) if (b.v0 !== undefined) b.v0 += d;
    }
    return { trunk: meshedTrunk, limbs, sides, twigs, cards, centre, stemHeight: stemH, crownR: P.crownRadiusM, ridges, foot, relief, ...(notes ? { notes } : {}), ...simulated ? { simulated } : {} };
}

/** A simulated tree's stem (TreeParams.simulated): the grown tree, its height, its crown's widest reach from the stem,
 *  and the metres along the stem at a height. */
interface GrownStem { tree: GrownTree; heightM: number; crownR: number; alongAt(z: number): number }

const GROWN_CACHE_MAX = 12;
const grownTreeCache = new Map<string, GrownTree>();
const liveSimCache = new Map<string, { age: number; run: TreeGrowth }>();
const cutTreeCache = new WeakMap<GrownTree, Map<number, GrownTree>>();
const grownStemCache = new WeakMap<GrownTree, GrownStem>();
const reductionCache = new WeakMap<GrownTree, Reduction>();

function reductionOf(tree: GrownTree): Reduction {
    let r = reductionCache.get(tree);
    if (!r) reductionCache.set(tree, r = new Reduction(tree));
    return r;
}

function cachedGrow(P: TreeParams, seed: number): GrownTree {
    const S = P.simulated;
    const inputs = S.inputs ? Object.fromEntries(Object.entries(S.inputs).filter((e): e is [string, number] => e[1] !== undefined).sort(([a], [b]) => a.localeCompare(b))) : undefined;
    const hasInputs = !!inputs && Object.keys(inputs).length > 0;
    const baseKey = JSON.stringify([S.profile, seed, S.curve, S.index, S.regeneration, S.light ?? [], S.neighbours ?? [], S.damage ?? [], hasInputs ? inputs : null]);
    const fullKey = `${baseKey}@${S.age}`;
    const hit = grownTreeCache.get(fullKey);
    if (hit) {
        grownTreeCache.delete(fullKey);
        grownTreeCache.set(fullKey, hit);
        return hit;
    }
    const growth = growthProfile(S.profile).growth;
    const settings = {
        seed,
        site: { curve: S.curve, index: S.index, regeneration: S.regeneration },
        ...(S.light?.length ? { light: S.light } : {}),
        ...(S.neighbours?.length ? { neighbours: S.neighbours } : {}),
        ...(S.damage?.length ? { damage: S.damage } : {}),
        ...(hasInputs ? { inputs } : {}),
    };
    let tree: GrownTree;
    const live = liveSimCache.get(baseKey);
    if (live && S.age >= live.age) {
        while (live.age < S.age) { live.run.year(); live.age++; }
        tree = live.run.now();
        liveSimCache.delete(baseKey);
        liveSimCache.set(baseKey, live);
    } else if (Number.isInteger(S.age) && S.age >= 0) {
        const run = startTree(growth, settings);
        for (let y = 0; y < S.age; y++) run.year();
        tree = run.now();
        if (liveSimCache.size >= 2) liveSimCache.delete(liveSimCache.keys().next().value!);
        liveSimCache.set(baseKey, { age: S.age, run });
    } else {
        tree = growTree(growth, { ...settings, age: S.age });
    }
    if (grownTreeCache.size >= GROWN_CACHE_MAX) grownTreeCache.delete(grownTreeCache.keys().next().value!);
    grownTreeCache.set(fullKey, tree);
    return tree;
}

function grownStem(P: TreeParams, seed: number): GrownStem {
    const raw = cachedGrow(P, seed);
    const skip = Math.max(0, Math.floor(P.skipWhorls));
    let tree: GrownTree;
    if (skip < 1) {
        tree = raw;
    } else {
        let bySkip = cutTreeCache.get(raw);
        if (!bySkip) cutTreeCache.set(raw, bySkip = new Map());
        let cut = bySkip.get(skip);
        if (!cut) bySkip.set(skip, cut = withoutLowWhorls(raw, skip));
        tree = cut;
    }
    const cached = grownStemCache.get(tree);
    if (cached) return cached;
    const st = tree.stem, heightM = st[st.length - 1]!.p[2];
    const alongAt = (z: number): number => {
        const i = st.findIndex(n => n.p[2] >= z);
        if (i <= 0) return i < 0 ? st[st.length - 1]!.along : 0;
        const a = st[i - 1]!, b = st[i]!;
        return mix(a.along, b.along, (z - a.p[2]) / Math.max(1e-9, b.p[2] - a.p[2]));
    };
    let crownR = 0.5;
    for (const b of tree.branches) for (const n of b.nodes) {
        const s = pointAt(st, alongAt(n.p[2]));
        crownR = Math.max(crownR, Math.hypot(n.p[0] - s[0], n.p[1] - s[1]));
    }
    const stem: GrownStem = { tree, heightM, crownR, alongAt };
    grownStemCache.set(tree, stem);
    return stem;
}

// ---- meshes ----------------------------------------------------------------------------------------

class MeshBuilder {
    readonly mesh: TreeMesh = { positions: [], normals: [], uv: [], uv3: [], alpha: [], wind: [], bark: [], leaves: [] };
    /** TreeMesh.lead as it is gathered (vertex -> u, v, weight); unset = not asked for. */
    lead?: Map<number, [number, number, number]>;
    /** TreeMesh.missedCollars as it is counted. */
    missedCollars = 0;
    private count = 0;
    vert(p: V3, n: V3, u: number, v: number, alpha: number, u3 = 0, v3 = 0, wind: V3 = [0, 0, 0]): number {
        const m = this.mesh;
        m.positions.push(p[0], p[1], p[2]); m.normals.push(n[0], n[1], n[2]); m.uv.push(u, v); m.uv3.push(u3, v3); m.alpha.push(alpha);
        m.wind.push(wind[0], wind[1], wind[2]);
        return this.count++;
    }
    quad(a: number, b: number, c: number, d: number, into: number[]): void { into.push(a, b, c, a, c, d); }
}

/** A piece of wood as it is drawn, for the seams between welded boughs (lod.seam): its centre line and radii, its
 *  vertices, and whether its far end is open (the stem's top, where its side stops). */
interface SeamTube {
    pts: V3[]; radii: number[]; from: number; to: number; openEnd: boolean;
    /** For the bark carried over a seam (TreeMesh.lead): its triangles in the bark list, how many times its bark goes
     *  round it, and the vertices in one of its rings (0: its rings are not all alike, it takes no bark). */
    barkFrom: number; barkTo: number; wraps: number; ring: number;
}

/** The seams of a group of tubes that run into each other (TreeLodSpec.seam): each vertex within `reach` of another
 *  tube's side (in parts of that tube's radius there) leans its normal to that side's, half at the seam itself, and
 *  loses sky by how sharp the fold between the two is. */
function weldSeams(mesh: TreeMesh, shade: number[], group: SeamTube[], reach: number, lead?: Map<number, [number, number, number]>): void {
    const normals = mesh.normals.slice();
    const at = (v: number): V3 => [mesh.positions[3 * v]!, mesh.positions[3 * v + 1]!, mesh.positions[3 * v + 2]!];
    // a ball round each triangle of a tube (centre, radius), to pass over the far ones when the nearest is sought
    const balled = new Map<SeamTube, Float64Array>();
    const ballsOf = (y: SeamTube): Float64Array => {
        let balls = balled.get(y);
        if (balls) return balls;
        balled.set(y, balls = new Float64Array(4 * (y.barkTo - y.barkFrom) / 3));
        for (let k = y.barkFrom, b = 0; k < y.barkTo; k += 3, b += 4) {
            const a = at(mesh.bark[k]!), c = at(mesh.bark[k + 1]!), d = at(mesh.bark[k + 2]!), mid = mul(add(add(a, c), d), 1 / 3);
            balls.set([mid[0], mid[1], mid[2], Math.max(length(sub(a, mid)), length(sub(c, mid)), length(sub(d, mid)))], b);
        }
        return balls;
    };
    const spans = new Map<SeamTube, number>();
    const spanOf = (x: SeamTube): number => {
        let longest = spans.get(x);
        if (longest === undefined) {
            longest = 0;
            for (let j = 0; j + 1 < x.pts.length; j++) longest = Math.max(longest, length(sub(x.pts[j + 1]!, x.pts[j]!)));
            spans.set(x, longest);
        }
        return longest;
    };
    // where each vertex of a bough met its parent's bark: the parent's nearest triangle, and whether it is in its wood
    const met = new Map<number, { inside: boolean; over: number; w: number }>();
    for (const x of group) for (let v = x.from; v < x.to; v++) {
        const p = at(v);
        const own: V3 = [normals[3 * v]!, normals[3 * v + 1]!, normals[3 * v + 2]!];
        let lean: V3 = [0, 0, 0], most = 0, sky = 1, shown = -1;
        for (const y of group) {
            if (y === x) continue;
            let best = Infinity, out: V3 = [0, 0, 0], r = 0;
            for (let j = 0; j + 1 < y.pts.length; j++) {
                const a = y.pts[j]!, ab = sub(y.pts[j + 1]!, a), raw = dot(sub(p, a), ab) / Math.max(1e-12, dot(ab, ab));
                if ((j === 0 && raw < 0) || (j + 2 === y.pts.length && raw > 1 && y.openEnd)) continue;   // past its end: not its side
                const t = Math.max(0, Math.min(1, raw)), off = sub(p, add(a, mul(ab, t))), rr = mix(y.radii[j]!, y.radii[j + 1]!, t), d = length(off) - rr;
                if (d < best) { best = d; out = off; r = rr; }
            }
            // The bark of the wood this one grows from (the group's first: the stem, the parent) carried on over it: all
            // of it where this one is in or at its side, none `reach` of its radius out. Past the stem's open top it
            // goes on as the stem would, thinning out over two of its radii, on the faces that look out from the
            // stem's line only: the faces the boughs turn to each other there are the crotch's, and the stem's round
            // would be drawn out across them. From that one alone: two boughs' barks on neighbouring points would be
            // drawn through each other between them.
            if (lead && x.ring && y === group[0]) {
                let d = best, rr = r, fade = 1, wood = true;
                if (y.openEnd) {
                    const n = y.pts.length, a = y.pts[n - 2]!, ab = sub(y.pts[n - 1]!, a), raw = dot(sub(p, a), ab) / Math.max(1e-12, dot(ab, ab));
                    if (raw > 1) {
                        const past = length(sub(p, add(a, mul(ab, raw)))) - y.radii[n - 1]!;
                        if (past < d) {
                            const outward = sub(p, add(a, mul(ab, raw))), faces = length(outward) > 1e-6 ? dot(own, unit(outward)) : 0;
                            d = past; rr = y.radii[n - 1]!; wood = false;   // within the stem's line carried on, but in no wood
                            fade = Math.max(0, 1 - (raw - 1) * length(ab) / (2 * rr)) * Math.max(0, Math.min(1, (faces - 0.2) / 0.5));
                        }
                    }
                }
                // (a vertex with no weight still takes that bark's place if a neighbour has some, see below: sought
                // as far out as a neighbour of one with weight can be, two of the bough's longest spans on)
                const near = Math.max(0, Math.min(1, 1 - d / (reach * rr))), w = fade * near * near * (3 - 2 * near);
                if (w > shown && d < reach * rr + 2 * spanOf(x)) {
                    let nearest = Infinity, over = 0;
                    const balls = ballsOf(y);
                    for (let k = y.barkFrom, b = 0; k < y.barkTo; k += 3, b += 4) {
                        if (Math.hypot(balls[b]! - p[0], balls[b + 1]! - p[1], balls[b + 2]! - p[2]) - balls[b + 3]! >= nearest) continue;
                        const q = nearestOnTriangle(p, at(mesh.bark[k]!), at(mesh.bark[k + 1]!), at(mesh.bark[k + 2]!)), far = length(sub(q, p));
                        if (far < nearest) { nearest = far; over = k; }
                    }
                    met.set(v, { inside: wood && d < 0, over, w });
                    shown = w;
                }
            }
            const band = reach * r;
            if (!(best < band) || length(out) < 1e-6) continue;
            // a sharp fold (the bottom of a crotch) stays a fold: lit as one face it would catch light it never gets
            const side = unit(out), soft = Math.max(0, Math.min(1, (dot(own, side) + 0.3) / 0.9));
            const w = soft * Math.max(0, Math.min(1, 0.5 - 0.5 * best / band));
            if (w > most) { most = w; lean = side; }
            // a fold of two sides at an angle hides that part of the sky from its bottom
            const fold = Math.acos(Math.max(-1, Math.min(1, dot(own, side)))) / Math.PI, near = best <= 0 ? 1 : (1 - best / band) ** 2;
            sky = Math.min(sky, 1 - Math.min(0.85, 1.6 * fold * near));
        }
        if (most > 0) {
            const n = unit(mix3(own, lean, most));
            mesh.normals[3 * v] = n[0]; mesh.normals[3 * v + 1] = n[1]; mesh.normals[3 * v + 2] = n[2];
        }
        if (sky < 1) shade[v] = shade[v]! * sky;
    }
    // The parent's bark at each of those vertices: its nearest triangle's, carried on in that triangle's plane. A
    // vertex in the parent's wood (a bough's first rings start at the parent's middle) takes the triangle of the
    // vertex out of the wood that is fewest steps from it over the bough's rings (along the bough first, then round
    // it): the bough comes out through that part of the parent's side, and the bark from the sunk vertex to the one
    // outside is then one piece of the parent's bark around where it comes out. With its own nearest, which may be
    // the parent's far side, half the parent's round was drawn across that span.
    if (lead) for (const x of group) {
        if (!x.ring || x === group[0]) continue;
        const sides = x.ring - 1, rows = (x.to - x.from) / x.ring, id = (j: number, c: number): number => x.from + j * x.ring + c;
        const from = new Map<number, number>();   // vertex -> the parent's triangle its bark is carried on from
        let edge: number[] = [];
        for (let j = 0; j < rows; j++) for (let c = 0; c < sides; c++) {
            const mine = met.get(id(j, c));
            if (mine && !mine.inside) { from.set(id(j, c), mine.over); edge.push(j, c); }
        }
        while (edge.length) {
            const next: number[] = [];
            for (let e = 0; e < edge.length; e += 2) {
                const j = edge[e]!, c = edge[e + 1]!, over = from.get(id(j, c))!;
                for (const [dj, dc] of [[-1, 0], [0, 1], [0, -1], [1, 0]] as const) {   // a sunk one first hears from the one along the bough from it
                    const nj = j + dj, nc = (c + dc + sides) % sides, v = id(nj, nc);
                    if (nj < 0 || nj >= rows || from.has(v) || !met.get(v)) continue;
                    from.set(v, over); next.push(nj, nc);
                }
            }
            edge = next;
        }
        // The bark's place at each vertex, and which of the parent's rounds it is on: the same round as a neighbour
        // on the bough's rings, the vertices out of the wood agreeing among themselves first. (Where the rings go
        // from lying in the parent's side to standing round its whole top, two neighbours must be a round apart
        // somewhere, and a round between two vertices is drawn as stripes: so it falls between sunk ones if it can.
        // A ring's last vertex is its first again, a round on: no neighbours across that.)
        const place = new Map<number, [number, number]>(), wraps = group[0]!.wraps;
        for (let v = x.from; v < x.to; v++) {
            const mine = met.get(v), k = (v - x.from) % x.ring;
            if (mine) place.set(v, barkOver(mesh, from.get(k === sides ? v - sides : v) ?? mine.over)(at(v)));
        }
        const settled = new Set<number>(), out = (v: number): boolean => !met.get(v)!.inside;
        const seeds = [...place.keys()].sort((a, b) => Number(out(b)) - Number(out(a)) || a - b);
        for (const seed of seeds) {
            if (settled.has(seed)) continue;
            settled.add(seed);
            const near: number[] = [seed], far: number[] = [];   // those reached over vertices out of the wood go first
            while (near.length || far.length) {
                const v = near.length ? near.shift()! : far.shift()!, k = (v - x.from) % x.ring, u = place.get(v)![0];
                for (const n of [v + x.ring, v - x.ring, k < sides ? v + 1 : -1, k > 0 ? v - 1 : -1]) {
                    const to = n >= x.from && n < x.to ? place.get(n) : undefined;
                    if (!to || settled.has(n)) continue;
                    settled.add(n);
                    to[0] += wraps * Math.round((u - to[0]) / wraps);
                    (out(v) && out(n) ? near : far).push(n);
                }
            }
        }
        // a triangle with one corner in the seam needs the bark's place at its other corners too
        const weighted = (j: number, c: number): boolean => j >= 0 && j < rows && (met.get(id(j, (c + sides) % sides))?.w ?? 0) > 0;
        for (const [v, [pu, pv]] of place) {
            const k = (v - x.from) % x.ring, j = (v - x.from - k) / x.ring;
            if ([-1, 0, 1].some(dj => [-1, 0, 1].some(dc => weighted(j + dj, k + dc)))) lead.set(v, [pu, pv, met.get(v)!.w]);
        }
    }
}

/** Locally round sharp interior bends (> 13 deg) without subdividing straight spans or detaching child anchors.
 *  Non-anchor sharp corners get a smooth quadratic Bezier arc (3 points on thicker wood, 2 on thin twigs); anchor
 *  corners stay fixed so child branches never detach. `collarKeepM` preserves the exact neck length on span 0->1. */
function roundSharpCorners(
    pts: V3[],
    radii: number[],
    sway: number[],
    anchors: Set<V3>,
    collarKeepM: number,
): { pts: V3[]; radii: number[]; sway: number[] } {
    const n = pts.length;
    if (n < 3) return { pts, radii, sway };
    const MIN_COS = Math.cos(15 * Math.PI / 180);
    const out: V3[] = [pts[0]!], r: number[] = [radii[0]!], w: number[] = [sway[0]!];
    for (let i = 1; i < n - 1; i++) {
        const pPrev = pts[i - 1]!, pCur = pts[i]!, pNext = pts[i + 1]!;
        const v0 = sub(pCur, pPrev), v1 = sub(pNext, pCur);
        const l0 = length(v0), l1 = length(v1);
        if (l0 < 1e-4 || l1 < 1e-4) {
            out.push(pCur); r.push(radii[i]!); w.push(sway[i]!);
            continue;
        }
        const cos = dot(v0, v1) / (l0 * l1);
        if (cos >= MIN_COS) {
            out.push(pCur); r.push(radii[i]!); w.push(sway[i]!);
            continue;
        }
        const isAnchor = anchors.has(pCur);
        const sharp = Math.min(1, (MIN_COS - cos) / 0.35);
        const fNext = 0.24 + 0.14 * sharp;
        // On span 0->1 with a collar, leave collarKeepM untouched from pts[0] so the collar always fits cleanly.
        const maxPrevFrac = i === 1 && collarKeepM > 0 ? Math.max(0, (l0 - collarKeepM) / l0) : 0.42;
        const fPrev = Math.min(fNext, maxPrevFrac);
        if (!isAnchor) {
            const pA = fPrev > 0.04 ? mix3(pCur, pPrev, fPrev) : pCur;
            const rA = fPrev > 0.04 ? mix(radii[i]!, radii[i - 1]!, fPrev) : radii[i]!;
            const wA = fPrev > 0.04 ? mix(sway[i]!, sway[i - 1]!, fPrev) : sway[i]!;
            const pB = mix3(pCur, pNext, fNext);
            const rB = mix(radii[i]!, radii[i + 1]!, fNext);
            const wB = mix(sway[i]!, sway[i + 1]!, fNext);
            out.push(pA); r.push(rA); w.push(wA);
            // Smooth quadratic Bezier midpoint on thick limbs or sharp (>25 deg) bends
            if (fPrev > 0.04 && (radii[i]! >= 0.025 || cos < 0.90)) {
                out.push(add(add(mul(pA, 0.25), mul(pCur, 0.5)), mul(pB, 0.25)));
                r.push(0.25 * rA + 0.5 * radii[i]! + 0.25 * rB);
                w.push(0.25 * wA + 0.5 * sway[i]! + 0.25 * wB);
            }
            out.push(pB); r.push(rB); w.push(wB);
        } else {
            out.push(pCur); r.push(radii[i]!); w.push(sway[i]!);
            if (cos < 0.92 && l1 > 0.10) {
                const fa = 0.26;
                const midPt = mix3(pCur, pNext, fa);
                const pull = mul(sub(mul(v0, 1 / l0), mul(v1, 1 / l1)), 0.05 * Math.min(l0, l1));
                out.push(add(midPt, pull));
                r.push(mix(radii[i]!, radii[i + 1]!, fa));
                w.push(mix(sway[i]!, sway[i + 1]!, fa));
            }
        }
    }
    out.push(pts[n - 1]!); r.push(radii[n - 1]!); w.push(sway[n - 1]!);
    return { pts: out, radii: r, sway: w };
}

/** A tube along pts; uvAt(pointIndex, lengthSoFar, partRound) gives its uv. detailM = how wide the bark detail tiles. */
/** A centre line with `extra` points in each span on a Catmull-Rom curve through it (centripetal: no loops or
 *  overshoot where a short span meets a long one); radii and sway in between are linear. */
function smoothLine(pts: V3[], radii: number[], sway: number[], extra: number): { pts: V3[]; radii: number[]; sway: number[] } {
    if (extra <= 0 || pts.length < 3) return { pts, radii, sway };
    const out: V3[] = [], r: number[] = [], w: number[] = [], n = pts.length;
    for (let i = 0; i < n - 1; i++) {
        const p0 = pts[Math.max(i - 1, 0)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(i + 2, n - 1)]!;
        const k = (a: V3, b: V3): number => Math.max(Math.sqrt(length(sub(b, a))), 1e-4);
        const t1 = i === 0 ? k(p1, p2) : k(p0, p1), t2 = t1 + k(p1, p2), t3 = t2 + (i + 2 > n - 1 ? k(p1, p2) : k(p2, p3));
        const q0 = i === 0 ? sub(mul(p1, 2), p2) : p0, q3 = i + 2 > n - 1 ? sub(mul(p2, 2), p1) : p3;
        out.push(p1); r.push(radii[i]!); w.push(sway[i]!);
        for (let j = 1; j <= extra; j++) {
            const f = j / (extra + 1), t = t1 + (t2 - t1) * f;
            const lerp = (a: V3, b: V3, ta: number, tb: number): V3 => add(mul(a, (tb - t) / (tb - ta)), mul(b, (t - ta) / (tb - ta)));
            const a1 = lerp(q0, p1, 0, t1), a2 = lerp(p1, p2, t1, t2), a3 = lerp(p2, q3, t2, t3);
            out.push(lerp(lerp(a1, a2, 0, t2), lerp(a2, a3, t1, t3), t1, t2));
            r.push(mix(radii[i]!, radii[i + 1]!, f)); w.push(mix(sway[i]!, sway[i + 1]!, f));
        }
    }
    out.push(pts[n - 1]!); r.push(radii[n - 1]!); w.push(sway[n - 1]!);
    return { pts: out, radii: r, sway: w };
}

/** Relax the tiling bark over the foot after shaping it. Each triangle wants the same
 *  scale along both axes. Minimise area * (|J|^2 / 2 - log det J) for the surface-to-UV
 *  map J, one vertex at a time. The upper rim stays fixed. The two copies of the wrapping
 *  seam always move together, so its original whole number of tiles is preserved. */
function relaxBark(m: TreeMesh, rings: number[][], start: number, tile: number, groundRing: number): void {
    const uv = m.uv, end = rings[Math.min(8, rings.length - 1)]![0]!;
    type Corner = { a: number; b: number; c: number; wb: number; wc: number; area: number };
    const vertices = new Map<number, { ids: number[]; corners: Corner[] }>();
    for (const ring of rings) {
        if (ring[0]! >= end) break;
        for (let k = 0; k < ring.length - 1; k++) {
            const ids = k ? [ring[k]!] : [ring[0]!, ring[ring.length - 1]!];
            const node = { ids, corners: [] };
            for (const id of ids) vertices.set(id, node);
        }
    }
    const p = (i: number): V3 => [m.positions[3*i]!, m.positions[3*i+1]!, m.positions[3*i+2]!];
    for (let j = start; j < m.bark.length && m.bark[j]! < end; j += 3) {
        for (let k = 0; k < 3; k++) {
            const i = m.bark[j + k]!, node = vertices.get(i);
            if (!node) continue;
            const b = m.bark[j + (k + 1) % 3]!, c = m.bark[j + (k + 2) % 3]!;
            const x = sub(p(b), p(i)), y = sub(p(c), p(i)), area = length(cross(x, y));
            if (area < 1e-10) return;
            // Give the buried skirt freedom to follow the visible surface.
            const weight = m.bark[j]! < rings[groundRing]![0]! ? 0.001 : 1;
            node.corners.push({ a: 2*i, b: 2*b, c: 2*c, wb: weight * (dot(y,y) - dot(x,y)) / area,
                wc: weight * (dot(x,x) - dot(x,y)) / area, area: weight * area / (tile * tile) });
        }
    }
    const nodes = [...new Set(vertices.values())];
    for (let pass = 0; pass < 128; pass++) for (const { ids, corners } of nodes) {
        let gu = 0, gv = 0, uu = 0, uvh = 0, vv = 0;
        for (const { a, b, c, wb, wc, area } of corners) {
            const x = uv[b]! - uv[a]!, y = uv[b+1]! - uv[a+1]!;
            const s = uv[c]! - uv[a]!, t = uv[c+1]! - uv[a+1]!;
            const det = x * t - y * s;
            if (det <= 0) return;
            const u = (y - t) / det, v = (s - x) / det;
            gu += wb*x + wc*s + area*u;
            gv += wb*y + wc*t + area*v;
            uu += wb + wc + area*u*u;
            vv += wb + wc + area*v*v;
            uvh += area*u*v;
        }
        const detH = uu*vv - uvh*uvh;
        if (detH <= 0) continue;
        const du = (vv*gu - uvh*gv) / detH, dv = (uu*gv - uvh*gu) / detH;
        // Bound the Newton step so that no incident triangle can turn inside out.
        let step = 0.9;
        for (const { a, b, c } of corners) {
            const delta = (uv[b+1]! - uv[c+1]!) * du + (uv[c]! - uv[b]!) * dv;
            if (delta >= 0) continue;
            const det = (uv[b]! - uv[a]!) * (uv[c+1]! - uv[a+1]!) - (uv[c]! - uv[a]!) * (uv[b+1]! - uv[a+1]!);
            step = Math.min(step, -0.65 * det / delta);
        }
        for (const i of ids) {
            uv[2*i] = uv[2*i]! + step*du;
            uv[2*i+1] = uv[2*i+1]! + step*dv;
        }
    }
}

interface CollarParent {
    /** A simulated fork can have its next attachment inside a full collar. */
    compact?: boolean;
    terminal?: boolean;
    axis: V3; radius: number; from: number; to: number;
    /** How many times the parent's tiling bark goes round it (unset: its bark does not tile), and whether the bark is
     *  led over the collar (TreeLodSpec.collarBark). */
    wraps?: number;
    led?: boolean;
    /** TreeLodSpec.collarWide. */
    wide?: number;
}
/** Where a ray met the parent's bark: the triangle (its first index in the bark list) and the weights of its corners. */
interface CollarAt { k: number; w: [number, number, number] }

/** Collect parent triangle indices whose AABB overlaps `[base - boxR, base + boxR]` (zero allocations per triangle). */
function collarNearTris(m: TreeMesh, from: number, to: number, bx: number, by: number, bz: number, boxR: number): number[] {
    const bark = m.bark, pos = m.positions;
    const minBx = bx - boxR, maxBx = bx + boxR;
    const minBy = by - boxR, maxBy = by + boxR;
    const minBz = bz - boxR, maxBz = bz + boxR;
    const near: number[] = [];
    for (let k = from; k < to; k += 3) {
        const i0 = 3 * bark[k]!, i1 = 3 * bark[k + 1]!, i2 = 3 * bark[k + 2]!;
        const z0 = pos[i0 + 2]!, z1 = pos[i1 + 2]!, z2 = pos[i2 + 2]!;
        if (z0 < minBz && z1 < minBz && z2 < minBz) continue;
        if (z0 > maxBz && z1 > maxBz && z2 > maxBz) continue;
        const x0 = pos[i0]!, x1 = pos[i1]!, x2 = pos[i2]!;
        if (x0 < minBx && x1 < minBx && x2 < minBx) continue;
        if (x0 > maxBx && x1 > maxBx && x2 > maxBx) continue;
        const y0 = pos[i0 + 1]!, y1 = pos[i1 + 1]!, y2 = pos[i2 + 1]!;
        if (y0 < minBy && y1 < minBy && y2 < minBy) continue;
        if (y0 > maxBy && y1 > maxBy && y2 > maxBy) continue;
        near.push(k);
    }
    return near;
}

/** Trace from the fork centre to the bark of the already drawn parent (scalar zero-allocation Möller–Trumbore). */
function collarHit(m: TreeMesh, near: readonly number[], bx: number, by: number, bz: number, rx: number, ry: number, rz: number, at?: CollarAt): number {
    const bark = m.bark, pos = m.positions;
    let hit = Infinity;
    for (let idx = 0; idx < near.length; idx++) {
        const k = near[idx]!;
        const i0 = 3 * bark[k]!, i1 = 3 * bark[k + 1]!, i2 = 3 * bark[k + 2]!;
        const ax = pos[i0]!, ay = pos[i0 + 1]!, az = pos[i0 + 2]!;
        const abx = pos[i1]! - ax, aby = pos[i1 + 1]! - ay, abz = pos[i1 + 2]! - az;
        const acx = pos[i2]! - ax, acy = pos[i2 + 1]! - ay, acz = pos[i2 + 2]! - az;
        const hx = ry * acz - rz * acy, hy = rz * acx - rx * acz, hz = rx * acy - ry * acx;
        const det = abx * hx + aby * hy + abz * hz;
        if (det > -1e-14 && det < 1e-14) continue;
        const invDet = 1 / det;
        const sx = bx - ax, sy = by - ay, sz = bz - az;
        const u = (sx * hx + sy * hy + sz * hz) * invDet;
        if (u < -1e-8 || u > 1 + 1e-8) continue;
        const qx = sy * abz - sz * aby, qy = sz * abx - sx * abz, qz = sx * aby - sy * abx;
        const v = (rx * qx + ry * qy + rz * qz) * invDet;
        if (v < -1e-8 || u + v > 1 + 1e-8) continue;
        const t = (acx * qx + acy * qy + acz * qz) * invDet;
        if (t > 0 && t < hit) {
            hit = t;
            if (at) { at.k = k; at.w = [1 - u - v, u, v]; }
        }
    }
    return hit;
}

/** The bark of a triangle (its first index in the bark list) carried on in its plane: its texture coordinates at any
 *  point, as if the triangle went on. */
function barkOver(m: TreeMesh, k: number): (p: V3) => [number, number] {
    const i = [m.bark[k]!, m.bark[k + 1]!, m.bark[k + 2]!];
    const [p0, p1, p2] = i.map((v): V3 => [m.positions[3 * v]!, m.positions[3 * v + 1]!, m.positions[3 * v + 2]!]) as [V3, V3, V3];
    const e1 = sub(p1, p0), e2 = sub(p2, p0), a = dot(e1, e1), b = dot(e1, e2), c = dot(e2, e2), det = a * c - b * b || 1e-30;
    const grad = (o: number): V3 => {
        const d1 = m.uv[2 * i[1]! + o]! - m.uv[2 * i[0]! + o]!, d2 = m.uv[2 * i[2]! + o]! - m.uv[2 * i[0]! + o]!;
        return add(mul(e1, (d1 * c - d2 * b) / det), mul(e2, (d2 * a - d1 * b) / det));
    };
    const gu = grad(0), gv = grad(1), u0 = m.uv[2 * i[0]!]!, v0 = m.uv[2 * i[0]! + 1]!;
    return p => { const d = sub(p, p0); return [u0 + dot(gu, d), v0 + dot(gv, d)]; };
}

/** The point of triangle a b c nearest p (Ericson, Real-Time Collision Detection 5.1.5). */
export function nearestOnTriangle(p: V3, a: V3, b: V3, c: V3): V3 {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)));
    const sum = va + vb + vc;
    return sum > 0 ? add(a, add(mul(ab, vb / sum), mul(ac, vc / sum))) : a;
}

/** Shape the first span around the parent cylinder. The lower lip spreads back towards the
 *  root. The inner ring sinks into the bark, the outer one returns to the ordinary shoot.
 *  Keep the centre line from the next ring on, including every later fork. */
function branchCollar(mb: MeshBuilder, parent: CollarParent, base: V3, next: V3, r: number, tipR: number,
    sides: number, seam: V3, wraps: number, detailM: number,
    uvAt: (i: number, l: number, k: number) => [number, number], windAt: (i: number) => V3, shift?: [number, number]): number[][] {
    // as wide as asked where there is room, else half as much, else the plain collar (nothing is drawn before it fits)
    const wide = Math.max(1, parent.wide ?? 1);
    if (!parent.terminal) for (const w of wide > 1 ? [wide, (1 + wide) / 2, 1] : [1]) {
        const rings = collarOf(mb, parent, base, next, r, tipR, sides, seam, wraps, detailM, uvAt, windAt, shift, w);
        if (rings.length) return rings;
    }
    if (!parent.compact) return [];

    // Where the parent tapers away at a fork, projecting a wide rim onto its
    // last triangles can leave a hole. Round the child's heel into the fork.
    // Keep a full section through the joint and end the swell before the next bud.
    const delta = sub(next, base), span = length(delta);
    if (span < 1e-8) return [];
    const axis = unit(delta), side = cross(axis, seam), neck = Math.min(2.4 * r, 0.78 * span);
    const heel = Math.min(r, parent.radius), rings: number[][] = [];
    const bands = [
        { l: -0.75 * heel, radius: 0.52 * heel, slope: -1.6 },
        { l: 0, radius: r + 0.12 * heel, slope: 0 },
        { l: neck, radius: mix(r, tipR, neck / span), slope: (r - tipR) / span },
    ];
    const wind0 = windAt(0), wind1 = windAt(1);
    for (const { l, radius, slope } of bands) {
        const ring: number[] = [];
        for (let k = 0; k <= sides; k++) {
            const u = k / sides, angle = 2 * Math.PI * u;
            const radial = add(mul(seam, Math.cos(angle)), mul(side, Math.sin(angle)));
            const p = add(add(base, mul(axis, l)), mul(radial, radius));
            const n = unit(add(radial, mul(axis, slope)));
            const [a, b] = uvAt(0, l, u);
            ring.push(mb.vert(p, n, a, b, 0, wraps * u, l / (12 * detailM), mix3(wind0, wind1, Math.max(0, l / span))));
        }
        rings.push(ring);
    }
    // Close the heel where the parent is narrower than its nominal radius.
    const rim = rings[0]!;
    for (let k = 1; k < sides - 1; k++) mb.mesh.bark.push(rim[0]!, rim[k + 1]!, rim[k]!);
    return rings;
}

function collarOf(mb: MeshBuilder, parent: CollarParent, base: V3, next: V3, r: number, tipR: number,
    sides: number, seam: V3, wraps: number, detailM: number,
    uvAt: (i: number, l: number, k: number) => [number, number], windAt: (i: number) => V3, shift: [number, number] | undefined, wide: number): number[][] {
    const R = parent.radius, axis = unit(sub(next, base)), span = length(sub(next, base));
    const cosine = dot(axis, parent.axis), sine = length(cross(axis, parent.axis));
    // a wide collar also holds a fork of near equals and a steeper one
    if (sine < ((parent.wide ?? 1) > 1 ? 0.4 : 0.55) || r > R * ((parent.wide ?? 1) > 1 ? 1.02 : 0.9)) return [];
    // a wide collar is also longer: it runs out over as much more of the branch, at most to two thirds of the span
    const least = (R + Math.abs(cosine) * r) / sine + 2.1 * r, neck = Math.max(least, Math.min(least + 3.4 * (wide - 1) * r, 0.66 * span));
    if (neck > 0.93 * span) return [];
    const up = unit(sub(parent.axis, mul(axis, cosine))), across = cross(axis, up);
    const side = cross(axis, seam), count = sides < 5 ? sides * 2 : sides;
    // a wide collar's curve takes more rings on a limb, and fewer on a twig no thicker than a finger
    const bands = sides < 5 ? 3 : (parent.wide ?? 1) <= 1 ? 4 : r < 0.015 ? 3 : r < 0.035 || wide <= 1 ? 4 : 5;
    const rings: number[][] = Array.from({ length: bands }, () => []);
    const rays: { radial: V3; rim: V3; uv?: [number, number]; n?: V3; over?: (p: V3) => [number, number]; turned?: number; flat?: V3 }[] = [];
    const lead = shift && parent.led && parent.wraps ? parent.wraps : 0, m = mb.mesh;
    const blend = mb.lead && parent.wraps ? parent.wraps : 0;   // the parent's bark carried on over the collar (TreeMesh.lead)
    const raySpecs: { radial: V3; along: number; ray: V3 }[] = [];
    let boxR = 0;
    for (let k = 0; k < count; k++) {
        const u = k / count, angle = 2 * Math.PI * u;
        const radial = add(mul(seam, Math.cos(angle)), mul(side, Math.sin(angle)));
        const y = dot(radial, up), x = dot(radial, across);
        // Wrap the spread around the parent. Allow more wood below the fork than in the crotch.
        const lateral = R * Math.sin(Math.min(1.15 * Math.abs(x), 1.24 * wide * Math.abs(x) * r / R)) * Math.sign(x);
        const rise = y * r * (1.76 - 0.36 * y) * wide;
        const along = Math.max(0.38 * R, (Math.sqrt(R * R - lateral * lateral) + rise * cosine) / sine);
        const ray = add(add(mul(axis, along), mul(across, lateral)), mul(up, rise));
        const maxDist = (neck / along) * Math.hypot(ray[0], ray[1], ray[2]);
        if (maxDist > boxR) boxR = maxDist;
        raySpecs.push({ radial, along, ray });
    }
    const near = collarNearTris(mb.mesh, parent.from, parent.to, base[0], base[1], base[2], boxR + 1e-4);
    if (!near.length) return [];
    for (let k = 0; k < count; k++) {
        const { radial, along, ray } = raySpecs[k]!;
        const at: CollarAt = { k: -1, w: [0, 0, 0] };
        const hit = collarHit(mb.mesh, near, base[0], base[1], base[2], ray[0], ray[1], ray[2], at);
        if (!Number.isFinite(hit) || hit * along >= neck) return [];
        rays.push({ radial, rim: mul(ray, wide > 1 ? hit - Math.min(0.04 * hit, 0.2 * r / along) : 0.96 * hit) });
        if (lead || blend) {
            // the parent's own bark and light where the rim meets it: from the corners of the triangle the ray met;
            // its bark's round taken the way that is nearest the last point's (the rim does not go round the parent)
            const c = [0, 1, 2].map(q => m.bark[at.k + q]!), mixed = (a: number[], stride: number, o: number): number =>
                at.w[0] * a[stride * c[0]! + o]! + at.w[1] * a[stride * c[1]! + o]! + at.w[2] * a[stride * c[2]! + o]!;
            const met = mixed(m.uv, 2, 0), last = rays[k - 1]?.uv;
            const pu = last ? met + (lead || blend) * Math.round((last[0] - met) / (lead || blend)) : met;
            rays[k]!.uv = [pu, mixed(m.uv, 2, 1)];
            if (lead) rays[k]!.n = unit([mixed(m.normals, 3, 0), mixed(m.normals, 3, 1), mixed(m.normals, 3, 2)]);
            if (blend) {
                const corner = (q: number): V3 => [m.positions[3 * c[q]!]!, m.positions[3 * c[q]! + 1]!, m.positions[3 * c[q]! + 2]!];
                rays[k]!.over = barkOver(m, at.k); rays[k]!.turned = pu - met;
                rays[k]!.flat = unit(cross(sub(corner(1), corner(0)), sub(corner(2), corner(0))));
            }
        }
    }
    // The bark led from the parent into the branch: the branch's own bark is slid so that it is the parent's at the
    // middle of the lower lip (straight under the branch, away from the parent's way on), where the two run the same
    // way round; the rim points near it take the parent's bark, and the rings above go over to the branch's own.
    const lipAt = ((Math.atan2(-dot(up, side), -dot(up, seam)) / (2 * Math.PI)) % 1 + 1) % 1;
    const round = lead ? uvAt(0, 0, 1)[0] - uvAt(0, 0, 0)[0] : 0;   // how far the branch's bark goes in one turn
    if (lead) {
        const k0 = Math.floor(lipAt * count) % count, f = lipAt * count - Math.floor(lipAt * count);
        const a = rays[k0]!, b = rays[(k0 + 1) % count]!, own = uvAt(0, mix(dot(a.rim, axis), dot(b.rim, axis), f), lipAt);
        shift![0] = mix(a.uv![0], b.uv![0], f) - own[0]; shift![1] = mix(a.uv![1], b.uv![1], f) - own[1];
    }
    // Emit complete rings in order so the same foot is used for the mesh and joint measurements.
    const wind0 = windAt(0), wind1 = windAt(1);
    for (let j = 0; j < rings.length; j++) {
        const t = j / (rings.length - 1);
        for (let k = 0; k <= count; k++) {
            const { radial, rim } = rays[k % count]!, u = k / count;
            const end = add(mul(axis, neck), mul(radial, mix(r, tipR, neck / span)));
            const control = add(mul(axis, mix(dot(rim, axis), neck, 0.17)), mul(radial, r * 1.05));
            const startNormal = unit(sub(rim, mul(parent.axis, dot(rim, parent.axis))));
            const v = mix3(mix3(rim, control, t), mix3(control, end, t), t);
            const from = rays[k % count]!;
            const l = dot(v, axis), normal = unit(mix3(from.n ?? startNormal, radial, Math.min(1, (lead ? 0 : 0.30) + t * (lead ? 1.5 : 1.32))));
            let [a, b] = uvAt(0, l, u);
            if (lead) {
                // only under the branch: towards the crotch the two barks run against each other round the branch, and
                // led there they shear into chevrons; the crotch keeps the branch's own bark down to the rim
                // (the branch's own bark counted round from the lip, so that both sides of the lip go the short way)
                const turn = Math.round(u - lipAt), lip = ((1 + Math.cos(2 * Math.PI * (u - lipAt))) / 2) ** 2, s = lip * (1 - t * t * (3 - 2 * t));
                a += shift![0]; b += shift![1];
                a += s * (from.uv![0] - (a - round * turn)); b += s * (from.uv![1] - b);
            }
            const made = mb.vert(add(base, v), normal, a, b, 0, wraps * u, l / (12 * detailM), mix3(wind0, wind1, l / span));
            rings[j]!.push(made);
            if (blend) {
                // The parent's bark goes on in the plane it had at the rim. Where the collar stands up from that
                // plane (the crotch) it would be drawn out into streaks, so there the branch keeps its own bark down
                // to the rim; where the collar leaves along the parent (under the branch, its sides) all of it shows.
                const first = mix3(mix3(rim, control, 1 / (rings.length - 1)), mix3(control, end, 1 / (rings.length - 1)), 1 / (rings.length - 1));
                const rise = sub(first, rim), along = length(sub(rise, mul(from.flat!, dot(rise, from.flat!)))) / Math.max(1e-9, length(rise));
                const lies = Math.max(0, Math.min(1, (along - 0.45) / 0.4));
                const [pu, pv] = from.over!(add(base, v));
                mb.lead!.set(made, [pu + from.turned!, pv, lies * lies * (3 - 2 * lies) * (1 - t * t * (3 - 2 * t))]);
            }
        }
    }
    return rings;
}

/** A branch leaving its parent: its first span's way, and its girth at the foot. */
interface Shoulder { dir: V3; r: number }

/** The parent's wood round the branches that leave it at its ring points (`at`: ring index -> branches): the factor
 *  on a ring's radius in each direction round it, and the rings it touches.
 *  Three things, each from the branch's girth over the parent's (rho):
 *  - towards the branch the wood rises into its collar; the rise runs further back towards the parent's foot (the
 *    shoulder under the branch, where the branch's wood goes down into the parent) than on into the crotch;
 *  - below the fork the parent is as thick all round as the pipe model makes a stem that carries both (the area of
 *    the branch added to its own), where its own radii do not already step down at the fork;
 *  - a parent ring with too few sides to show a mound the width of a thin branch gets none (the branch's own collar
 *    carries it). */
function shoulderSwell(pts: V3[], radii: number[], at: Map<number, Shoulder[]>, strength: number, pipe = 2.3): { scale: (i: number, out: V3) => number; rings: Set<number> } {
    const n = pts.length, along = [0];
    for (let i = 1; i < n; i++) along.push(along[i - 1]! + length(sub(pts[i]!, pts[i - 1]!)));
    const terms: { e: V3; round: number; toward: number; s0: number; back: number; on: number; roundBack: number; roundOn: number }[][] = pts.map(() => []);
    const rings = new Set<number>();
    for (const [j, list] of at) {
        if (j <= 0 || j >= n - 1) continue;
        const R = radii[j]!, t = unit(sub(pts[j + 1]!, pts[j - 1]!));
        for (const { dir, r } of list) {
            const c = dot(dir, t), flat = sub(dir, mul(t, c));
            if (length(flat) < 0.2) continue;   // runs on along the parent: a fork of its own kind
            const rho = Math.min(1, r / R), e = unit(flat);
            // a parent ring cannot show a mound as narrow as a thin branch (seen); a fork of near equals has most of
            // its swell in the pipe girth below it; a branch that leans along the parent joins it in a long low
            // union, not on a mound
            const seen = Math.max(0, Math.min(1, (rho - 0.18) / 0.24));
            const toward = strength * 0.74 * rho * (1 - rho * rho * rho) * (1 - c * c) * seen * seen * (3 - 2 * seen);
            // what the pipe model asks for below the fork, less what the parent's own radii already give
            let next = j + 1;
            while (next < n - 1 && along[next]! - along[j]! < 2 * r) next++;
            // (only a part of it, and never much: the girth it adds ends a little way down, where a stem's would go on
            // to the ground, and more than a tenth reads as a knot)
            const round = strength * Math.min(0.1, 0.6 * Math.max(0, (1 + rho ** pipe) ** (1 / pipe) - radii[j]! / radii[next]!));
            const s0 = along[j]! + 0.4 * R * c, back = 3 * r + 0.7 * R, on = 1.7 * r + 0.3 * R, roundBack = 6 * r + R, roundOn = 1.4 * r;
            for (let i = 1; i < n; i++) {
                const s = along[i]! - s0;
                if (s <= -Math.max(back, roundBack) || s >= Math.max(on, roundOn)) continue;
                terms[i]!.push({ e, round, toward, s0, back, on, roundBack, roundOn });
                rings.add(i);
            }
        }
    }
    const bell = (s: number, reach: number): number => Math.abs(s) >= reach ? 0 : Math.cos(Math.PI / 2 * s / reach) ** 2;
    const scale = (i: number, out: V3): number => {
        let k = 1;
        for (const q of terms[i]!) {
            const s = along[i]! - q.s0, face = (1 + dot(out, q.e)) / 2;
            // the added girth mostly on the branch's side: the far side of the parent runs on nearly straight
            k += q.round * bell(s, s < 0 ? q.roundBack : q.roundOn) * (0.3 + 0.7 * face) + q.toward * bell(s, s < 0 ? q.back : q.on) * face * face * face;
        }
        return k;
    };
    return { scale, rings };
}

/** x folded into lo..hi: it runs up to hi, back down to lo and up again, with no jump. */
function upAndDown(x: number, lo: number, hi: number): number {
    const w = hi - lo, t = (((x - lo) % (2 * w)) + 2 * w) % (2 * w);
    return lo + (t < w ? t : 2 * w - t);
}

/** v along a line of wood for bark that follows the girth (TreeParams.bark.byGirth), at any length l from its first
 *  point: u goes `round` times round it, and v grows by the metres passed over the metres one u covers there. */
function girthV(pts: V3[], radii: number[], round: number, maxTileM = Infinity): (l: number) => number {
    const at = [0], v = [0], per = radii.map(r => Math.max(1 / maxTileM, round / (2 * Math.PI * Math.max(1e-4, r))));
    for (let i = 1; i < pts.length; i++) {
        const d = length(sub(pts[i]!, pts[i - 1]!));
        at.push(at[i - 1]! + d); v.push(v[i - 1]! + d * (per[i - 1]! + per[i]!) / 2);
    }
    return l => {
        if (l <= 0 || at.length < 2) return l * per[0]!;
        let i = 1;
        while (i < at.length - 1 && at[i]! < l) i++;
        return mix(v[i - 1]!, v[i]!, (l - at[i - 1]!) / Math.max(1e-9, at[i]! - at[i - 1]!));
    };
}

/** Where a branch without a collar stands on its parent (TreeLodSpec.smallFoot): the parent's way there, the round its
 *  sides hold (a little inside it), and how much wider the foot is than the branch. */
interface Seat { way: V3; inR: number; widen: number }

function tube(mb: MeshBuilder, pts: V3[], radii: number[], sideCount: number, uvAt: (i: number, l: number, k: number) => [number, number], detailM: number, levelFoot = false,
    windAt: (i: number) => V3 = () => [0, 0, 0], shapeAt?: (i: number, ang: number) => [scale: number, angle: number, along: number],
    refineFoot = false, barkTile?: number, foot?: { fineRings: number; plainFrom?: number },
    collar?: CollarParent, swell?: { scale: (i: number, out: V3) => number; rings: Set<number> }, seat?: Seat): [number, number, number, number] {
    const firstIndex = mb.mesh.bark.length;
    const { fineRings = 0, plainFrom } = foot ?? {};
    const n = pts.length;
    const tang = pts.map((_, i) => unit(sub(pts[Math.min(i + 1, n - 1)]!, pts[Math.max(i - 1, 0)]!)));
    const firstNormal = (t: V3): V3 => unit(cross(t, Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    let nrm = firstNormal(tang[0]!);
    const wraps = Math.max(1, Math.round(2 * Math.PI * radii[0]! / detailM));
    const rings: number[][] = [];
    let len = 0, slid: [number, number] | undefined;   // the bark slid along and round a branch whose collar leads its parent's into it
    for (let i = 0; i < n; i++) {
        if (i > 0) {
            if (i === plainFrom) {
                // Resume the original stem frame and detail UVs as if no foot rings had been inserted.
                const ground = pts.find(p => p[2] === 0)!;
                const first = sub(pts[i]!, ground);
                nrm = firstNormal(unit(first));
                tang[i] = unit(sub(pts[Math.min(i + 1, n - 1)]!, ground));
                len = length(first);
            } else len += length(sub(pts[i]!, pts[i - 1]!));
            nrm = unit(sub(nrm, mul(tang[i]!, dot(nrm, tang[i]!))));
        }
        const bi = cross(tang[i]!, nrm);
        const ring: number[] = [];
        if (collar && i === 0) {
            if (collar.led && collar.wraps) slid = [0, 0];
            rings.push(...branchCollar(mb, collar, pts[0]!, pts[1]!, radii[0]!, radii[1]!, sideCount, nrm, wraps, detailM, uvAt, windAt, slid));
            if (rings.length) continue;
            mb.missedCollars++;
            slid = undefined;
        }
        // Halve the number of spans twice before the upper stem. On a plain stem
        // keep the finest spacing across the toes, not just at the soil.
        const dense = refineFoot ? 4 : fineRings;
        const finest = refineFoot ? 2 : plainFrom ? dense - 2 : 3;
        const sides = sideCount * (i >= dense ? 1 : i < finest ? 4 : 2);
        // a foot on its parent's wood (seat): the parent's way taken out of a vector leaves what points out of it
        const off = (v: V3): V3 => sub(v, mul(seat!.way, dot(v, seat!.way)));
        const lean = seat && i === 0 && n > 1 ? off(tang[0]!) : null, leans = lean ? dot(lean, lean) : 0;
        const wide = lean && leans > 0.04 ? Math.max(1, Math.min(seat!.widen, 0.95 * seat!.inR / radii[0]!)) : 0;
        for (let k = 0; k <= sides; k++) {
            const baseAngle = 2 * Math.PI * k / sides;
            const shape = shapeAt?.(i, baseAngle);
            const ang = shape?.[1] ?? baseAngle;
            let out = add(mul(nrm, Math.cos(ang)), mul(bi, Math.sin(ang)));
            if ((levelFoot && i === 0) || (plainFrom && i < plainFrom)) out = unit([out[0], out[1], 0]);
            if (wide) {
                // along the branch from the widened ring's point to where it comes out of the parent's round
                const q = mul(out, radii[0]! * wide), b = off(q), ab = dot(lean!, b), cc = dot(b, b) - seat!.inR * seat!.inR;
                if (cc < 0) {
                    const s = Math.min((-ab + Math.sqrt(ab * ab - leans * cc)) / leans, 0.8 * length(sub(pts[1]!, pts[0]!)));
                    const at = add(q, mul(tang[0]!, s)), [u, v] = uvAt(0, s, k / sides);
                    ring.push(mb.vert(add(pts[0]!, at), unit(add(unit(off(at)), out)), u, v, 0, wraps * k / sides, s / (12 * detailM), windAt(0)));   // lit half as the parent is there
                    continue;
                }
            }
            // The foot pins corners to root crests. Keep the bark at its physical angle as the columns turn.
            const across = plainFrom && i < fineRings ? ang / (2 * Math.PI) : k / sides;
            let [u, v] = uvAt(i, len - (shape?.[2] ?? 0), across);
            if (slid) { u += slid[0]; v += slid[1]; }
            const rr = radii[i]! * (shape?.[0] ?? 1) * (swell?.rings.has(i) ? swell.scale(i, out) : 1);
            ring.push(mb.vert(add(pts[i]!, mul(out, rr)), out, u, v, 0, wraps * k / sides, len / (12 * detailM), windAt(i)));
        }
        rings.push(ring);
    }
    if (refineFoot) {
        // A fork can recede faster than the ring rises. Keep V increasing even at the
        // midpoint of a join, where the edge above spans two of the finer intervals.
        const uv = mb.mesh.uv;
        for (let i = Math.min(3, n - 2); i >= 0; i--) {
            const lower = rings[i]!, upper = rings[i + 1]!;
            const stride = lower.length === upper.length ? 1 : 2;
            for (let k = 0; k < lower.length; k++) {
                const a = upper[Math.floor(k / stride)]!, b = upper[Math.ceil(k / stride)]!;
                const v = 2 * lower[k]! + 1;
                uv[v] = Math.min(uv[v]!, (uv[2 * a + 1]! + uv[2 * b + 1]!) / 2 - 0.004);
            }
        }
    }
    for (let i = 0; i < rings.length - 1; i++) {
        const lower = rings[i]!, upper = rings[i + 1]!;
        for (let k = 0; k < upper.length - 1; k++) {
            if (lower.length === upper.length) mb.quad(lower[k]!, lower[k + 1]!, upper[k + 1]!, upper[k]!, mb.mesh.bark);
            else {
                // Three triangles join two fine spans to one coarse span without a T-junction.
                const a = lower[2 * k]!, b = lower[2 * k + 1]!, c = lower[2 * k + 2]!;
                mb.mesh.bark.push(a, b, upper[k]!, b, upper[k + 1]!, upper[k]!, b, c, upper[k + 1]!);
            }
        }
    }
    if ((refineFoot || fineRings > 0) && barkTile) {
        const ground = Math.max(0, pts.findIndex(p => p[2] >= 0));
        relaxBark(mb.mesh, rings, firstIndex, barkTile, ground);
    }
    if (shapeAt || swell?.rings.size) {
        // the shaped rings' normals from the surface itself: a buttress ridge is lit on its flanks, a shoulder
        // under a branch on its slope (a swollen ring, and the ring on either side of it)
        const m = mb.mesh;
        const P = (j: number): V3 => [m.positions[3 * j]!, m.positions[3 * j + 1]!, m.positions[3 * j + 2]!];
        const shaped = (i: number): boolean => !!shapeAt || swell!.rings.has(i) || swell!.rings.has(i - 1) || swell!.rings.has(i + 1);
        // a collar's rings stand in for the first centre-line point: its last ring is that point's
        const ringOf = (i: number): number[] => rings[rings.length - n + i]!;
        for (let i = shapeAt ? 0 : 1; i < (plainFrom ?? n); i++) for (let k = 0; shaped(i) && k < ringOf(i).length; k++) {
            const sides = ringOf(i).length - 1, kk = k === sides ? 0 : k;
            const prev = ringOf(i)[(kk + sides - 1) % sides]!, next = ringOf(i)[(kk + 1) % sides]!;
            const down = ringOf(Math.max(0, i - 1)), up = ringOf(Math.min(n - 1, i + 1));
            const below = P(down[down.length === sides + 1 ? kk : 2 * kk]!);
            const above = up.length === sides + 1 ? P(up[kk]!) : mix3(P(up[kk >> 1]!), P(up[(kk + 1) >> 1]!), 0.5);
            let nn = unit(cross(sub(P(next), P(prev)), sub(above, below)));
            const self = ringOf(i)[k]!, here = P(self), axis = pts[i]!;
            if (dot(nn, sub(here, axis)) < 0) nn = mul(nn, -1);
            m.normals[3 * self] = nn[0]; m.normals[3 * self + 1] = nn[1]; m.normals[3 * self + 2] = nn[2];
        }
    }
    // the end rings (TreeSpans.rings): first vertex and count, the last vertex of a ring a copy of its first
    return [rings[0]![0]!, rings[0]!.length, rings[rings.length - 1]![0]!, rings[rings.length - 1]!.length];
}

const lineCache = new WeakMap<TreeSprite, Map<number, [number, number][]>>();
/** The u range of each row of a card's vertices (rows + 1 of them, base first). Without a profile: the whole rectangle.
 *  With one: each row starts at the leaves' own width there, then rows move out until the straight edges between
 *  them cover every band of leaves, so the card is as narrow as it can be and cuts no leaf. */
function cardLines(sp: TreeSprite, rows: number): [number, number][] {
    const [u0, , u1] = sp.rect, prof = sp.profile;
    if (!prof?.length) return Array.from({ length: rows + 1 }, () => [u0, u1] as [number, number]);
    let byRows = lineCache.get(sp);
    if (!byRows) lineCache.set(sp, byRows = new Map());
    const known = byRows.get(rows);
    if (known) return known;
    const P = prof.length;
    const lines = Array.from({ length: rows + 1 }, (_, r) => [...prof[Math.min(P - 1, Math.floor(r / rows * P))]!] as [number, number]);
    for (let pass = 0; pass < 6; pass++) {
        for (let r = 0; r < rows; r++) {
            for (let i = 0; i < P; i++) {
                for (const g of [i / P, (i + 1) / P]) {
                    const t = (g - r / rows) * rows;
                    if (t < -1e-9 || t > 1 + 1e-9) continue;
                    const lo = mix(lines[r]![0], lines[r + 1]![0], t), hi = mix(lines[r]![1], lines[r + 1]![1], t);
                    const [pa, pb] = prof[i]!;
                    if (pa < lo) { lines[r]![0] -= lo - pa; lines[r + 1]![0] -= lo - pa; }
                    if (pb > hi) { lines[r]![1] += pb - hi; lines[r + 1]![1] += pb - hi; }
                }
            }
        }
    }
    const out = lines.map(([a, b]) => [Math.max(u0, a), Math.min(u1, b)] as [number, number]);
    byRows.set(rows, out);
    return out;
}

/** Flutes follow the seeded buttresses. Each rib fades at its own height. Put the deepest part of
 *  each hollow between adjacent ribs, using the full circular gap even across the UV seam. */
function stemFluting(ridges: Skeleton['ridges'], ang: number, h: number): number {
    let rib = 0, hollow = 0;
    const twist = 0.13 * h / (1 + 0.25 * h);
    for (let i = 0; i < ridges.length; i++) {
        const { az, k } = ridges[i]!;
        const next = ridges[(i + 1) % ridges.length]!;
        const gap = next.az - az + (i + 1 === ridges.length ? 2 * Math.PI : 0);
        const d = ang - az - twist;
        const fade = Math.exp(-h / (1.1 + 1.7 * k));
        rib = Math.max(rib, fade * k * Math.max(0, Math.cos(d)) ** 16);
        const offset = d - gap * (0.42 + 0.16 * hash01(az + 3));
        const width = Math.min(0.33, 0.22 * gap);
        const dip = Math.exp((Math.cos(offset) - 1) / (width * width));
        hollow = Math.max(hollow, fade * (0.5 + 0.5 * hash01(az + 1)) * dip);
    }
    return rib - hollow;
}

/** Narrow the existing stem rings towards each buttress as it runs out along the ground.
 *  The buttresses stay part of the stem at every LOD. The close-up fork profile extends the same rings. */
function buttressRoot(ridges: Skeleton['ridges'], ang: number, height: number, reach: number): [number, number] {
    let extension = 0, turn = 0;
    for (const { az, k } of ridges) {
        // Keep the buttress high on the stem, narrowing it to a rounded toe where it meets the soil.
        const h = height / (0.55 + 0.60 * k);
        const run = 0.65 * Math.exp(-6 * h * h) + 0.35 * Math.exp(-1.6 * h);
        const d = ang - az;
        const across = 2 * Math.sin(d / 2) / (0.27 + 0.08 * k);
        const profile = 1 / (1 + across ** 6);
        const offset = reach * k * run * profile * (0.74 + 0.44 * hash01(az + 5));
        if (offset <= extension) continue;
        extension = offset;
        // A roughly constant width as the root extends, with a slight sideways drift.
        const bend = (hash01(az) - 0.5) * 0.23 * run;
        turn = offset / (0.55 + offset) * (bend - Math.sin(d));
    }
    return [extension, ang + turn];
}

/** Draw the exposed roots as a continuation of the stem's own rings. The second crest
 *  separates from the first close to the soil. Both share the bark chart across the fork. */
function rootFingers(ridges: Skeleton['ridges'], ang: number, h: number, exposure: number, angle: number): [number, number] {
    const t = Math.max(0, 1 - h / (0.32 * exposure));
    if (!t) return [0, angle];
    const strength = exposure * exposure * t * t * (3 - 2 * t);
    let extra = 0, turn = 0, nearest = Infinity;
    for (let i = 0; i < ridges.length; i++) {
        const { az, k } = ridges[i]!;
        const drift = hash01(az + 9) - 0.5;
        const sign = drift < 0 ? 1 : -1;
        const d = Math.atan2(Math.sin(ang - az), Math.cos(ang - az));
        const main = (0.60 + 0.98 * hash01(az + 5)) / (1 + ((d - drift * t * 0.15) / 0.15) ** 4);
        // In a narrow gap, only the shorter of two facing buttresses sends out a fork.
        const other = ridges[(i + sign + ridges.length) % ridges.length]!;
        const span = sign * (other.az - az);
        const gap = span > 0 ? span : span + 2 * Math.PI;
        const facing = other.k >= 0.8 && sign * (hash01(other.az + 9) - 0.5) > 0;
        const room = gap > 0.78 && (gap > 1.28 || !facing || hash01(az + 5) < hash01(other.az + 5));
        const split = sign * d;
        const forked = k >= 0.8 && room;
        const fork = forked ? 2.08 / (1 + ((split - 0.41) / 0.079) ** 4)
            - 0.46 * Math.exp(-(((split - 0.245) / 0.088) ** 2)) : 0;
        if (Math.abs(d) < nearest) {
            nearest = Math.abs(d);
            extra = k * (main + fork);
            // Narrow the tip about its own axis as it leaves the main root.
            const offset = split + sign * (angle - ang) - 0.31;
            turn = forked ? -sign * 0.61 * t * Math.min(1, exposure / 0.8) * offset * Math.exp(-((offset / 0.16) ** 2)) : 0;
        }
    }
    return [extra * strength, angle + turn];
}

/** Surface roots run from inside each buttress into the soil. Their paths only depend on the
 *  seeded ridges. Exposure changes their burial depth, never the skeleton or the wind. */
function surfaceRoots(mb: MeshBuilder, sk: Skeleton, exposure: number, tile?: number): void {
    const r = sk.trunk.radii[0]!;
    const bark = (_i: number, l: number, u: number): [number, number] => [u, tile ? l / tile : 0.18 * l / r];
    for (const { az, k } of sk.ridges) {
        // The stem tube starts on the positive Y axis, with angles measured towards negative X.
        const axis: V3 = [-Math.sin(az), Math.cos(az), 0], side: V3 = [-axis[1], axis[0], 0];
        const bend = (hash01(az) - 0.5) * 0.23;
        const drift = hash01(az + 9) - 0.5;
        const run = 1.70 + 1.45 * hash01(az + 5);
        // Keep the bases inside the stem, the ends below ground and all bends stable as soil cover changes.
        const point = (t: number, fork = 0): V3 => {
            const x = 0.48 + run * t;
            const y = bend * t + drift * Math.sin(t * Math.PI * 2) * t + fork;
            const z = 0.14 * k * (1 - t) + 0.03 * Math.sin(9 * t + az) - 0.38 * t ** 7
                - (1 - exposure) * (0.12 + 0.45 * t);
            return mul(add(add(mul(axis, x), mul(side, y)), [0, 0, z]), r);
        };
        const steps = [0, 0.21, 0.41, 0.53, 0.65, 0.76, 0.86, 1];
        const pts = steps.map(t => point(t));
        const radii = steps.map(t => r * (0.055 + 0.28 * k * (1 - t) ** 1.16));
        const last = pts.findIndex((p, i) => p[2] + radii[i]! < 0);
        if (last < 2) continue;
        tube(mb, pts.slice(0, last + 1), radii, 7, bark, tile ?? 1);
        if (last <= 3 || k < 0.8) continue;
        const sign = drift < 0 ? 1 : -1;
        const start = pts[2]!;
        const tip = (t: number, offset: number, down: number): V3 => {
            const p = point(t, sign * offset);
            p[2] = start[2] - r * down;
            return p;
        };
        const branch = [start, tip(0.47, 0.20, 0.01), tip(0.58, 0.38, 0.03),
            tip(0.67, 0.60, 0.07), tip(0.76, 0.72, 0.28)];
        const sizes = [0.115, 0.105, 0.09, 0.072, 0.035].map(v => r * v);
        if (branch[1]![2] + sizes[1]! > 0) tube(mb, branch, sizes, 5, bark, tile ?? 1);
    }
}

/** A foot by rule's roots past the foot: each leaves the foot as a broad, low swelling, much of a stem's radius wide,
 *  with a rounded shoulder, and turns down into the ground while still thick, within one or two stem diameters of
 *  the stem: what shows is the top of a root whose axis is at or under the soil, so its end is blunt, never a tip.
 *  The strong roots run farther; the weak ones hardly show. `foot.roots` scales how far they run. */
function footRoots(mb: MeshBuilder, sk: Skeleton, foot: Foot, tile?: number): void {
    const r = sk.trunk.radii[0]!;
    const bark = (_i: number, l: number, u: number): [number, number] => [u, tile ? l / tile : 0.18 * l / r];
    const along = [0, 0.2, 0.4, 0.58, 0.74, 0.88, 1, 1.12, 1.25];
    for (const L of foot.lobes) {
        const h = (n: number): number => hash01(L.az * 7.31 + n);
        // the stem tube starts on the positive Y axis, with angles measured towards negative X
        const turn = (h(1) - 0.5) * 0.6, az = L.az + turn * 0.25;
        const axis: V3 = [-Math.sin(az), Math.cos(az), 0], side: V3 = [-axis[1], axis[0], 0];
        // how much of it shows: the strongest root fully, the weakest not at all
        const show = Math.max(0, Math.min(1, (L.k - 0.45) / 0.55));
        if (show < 0.05) continue;
        // thickness where it leaves the foot, the height of its top on the stem, and where that top has gone into the
        // ground (all as parts of the stem's radius)
        const rho0 = 1.25 * L.root * (0.6 + 0.4 * show) * (0.9 + 0.25 * h(2));
        const top0 = (0.5 + 0.7 * show) * (0.85 + 0.3 * h(4));
        const x0 = 0.35, reachTop = 1.3 + foot.roots * show * (0.5 + 1.1 * show) * (0.7 + 0.6 * h(3));
        const pts: V3[] = [], radii: number[] = [];
        for (const u of along) {
            const rho = rho0 * (1 - 0.25 * Math.min(1, u));
            // hollow where it leaves the stem, as the stem's own flare, then turning down into the soil
            const top = top0 * ((1 - Math.min(1, u)) ** 1.6 - 0.35 * u ** 4) + 0.02 * Math.sin(6 * u + L.az);
            const y = turn * u * u * (reachTop - x0) * 0.5;
            pts.push(mul(add(add(mul(axis, x0 + (reachTop - x0) * u), mul(side, y)), [0, 0, top - rho]), r));
            radii.push(rho * r);
        }
        const last = pts.findIndex((p, i) => p[2] + radii[i]! < 0);
        if (last < 1) continue;
        tube(mb, pts.slice(0, last + 1), radii, 11, bark, tile ?? 1);
    }
}

/** Stretch and compress the pattern locally, keeping each full wrap exactly one tile.
 *  Work one axis at a time so the signed texture area changes linearly with strength.
 *  Limit each shift on the stem where relaxed UV triangles can be very thin. */
function varyBark(m: TreeMesh, stemIndices: number, strength: number, phase: number): void {
    const uv = m.uv;
    const shift = new Float64Array(uv.length / 2);
    for (const axis of [0, 1]) {
        const frequency = axis === 0 ? 2 * Math.PI : 8;
        for (let i = 0; i < shift.length; i++) {
            shift[i] = Math.sin(frequency * uv[2 * i + axis]! + phase + axis) / frequency;
        }
        let amount = strength;
        for (let j = 0; j < stemIndices; j += 3) {
            const a = m.bark[j]!, b = m.bark[j + 1]!, c = m.bark[j + 2]!;
            const x = uv[2 * b]! - uv[2 * a]!, y = uv[2 * b + 1]! - uv[2 * a + 1]!;
            const s = uv[2 * c]! - uv[2 * a]!, t = uv[2 * c + 1]! - uv[2 * a + 1]!;
            const db = shift[b]! - shift[a]!, dc = shift[c]! - shift[a]!;
            const delta = axis === 0 ? db * t - dc * y : x * dc - s * db;
            if (delta < 0) amount = Math.min(amount, 0.8 * (x * t - y * s) / -delta);
        }
        for (let i = 0; i < shift.length; i++) {
            const j = 2 * i + axis;
            uv[j] = uv[j]! + Math.max(0, amount) * shift[i]!;
        }
    }
}

/** Spend a share of the free rings on the worst bends across branches with the same
 *  tube cost. Forks and both ends of a leaf support always get their original rings. */
function curveSamples(samples: Map<Branch, number[]>, branches: Branch[], anchors: Set<V3>, step: number, share: number): void {
    const candidates: { idx: number[]; point: number; error: number }[] = [];
    let budget = 0;
    for (const b of branches) {
        const { pts, radii } = b, last = pts.length - 1;
        const idx = [0];
        // Rank recursive splits by the deviation of the wood from a straight taper.
        // Cap a split's priority at its parent's so it can never precede that split.
        const rank = (lo: number, hi: number, cap: number): void => {
            if (hi <= lo + 1) return;
            let worst = -1, point = lo + 1;
            const span = sub(pts[hi]!, pts[lo]!), den = dot(span, span);
            for (let k = lo + 1; k < hi; k++) {
                const v = sub(pts[k]!, pts[lo]!);
                const t = den > 0 ? Math.max(0, Math.min(1, dot(v, span) / den)) : 0;
                const dev = length(sub(v, mul(span, t)));
                const spanLen = Math.sqrt(den);
                // Combine absolute deviation with relative angular kink so short curved twigs aren't starved by long gentle boughs.
                const error = dev + 0.08 * (dev / Math.max(0.15, spanLen)) + Math.abs(radii[k]! - mix(radii[lo]!, radii[hi]!, t));
                if (error > worst) { worst = error; point = k; }
            }
            const error = Math.min(cap, worst);
            candidates.push({ idx, point, error });
            rank(lo, point, error);
            rank(point, hi, error);
        };
        for (let i = 1; i <= last; i++) {
            if (i !== last && !anchors.has(pts[i]!)) continue;
            rank(idx[idx.length - 1]!, i, Infinity);
            idx.push(i);
        }
        budget += Math.max(0, Math.ceil(last / step) + 1 - idx.length);
        samples.set(b, idx);
    }
    candidates.sort((a, b) => b.error - a.error);
    for (const { idx, point } of candidates.slice(0, Math.floor(budget * Math.min(1, share)))) idx.push(point);
    for (const idx of samples.values()) idx.sort((a, b) => a - b);
}

/** Subdivide between forks. Reuse the usual sample count where possible and keep the original
 *  stride on a branch with no intermediate attachments. */
function branchSamples(pts: V3[], step: number, anchors: Set<V3>): number[] {
    const last = pts.length - 1, idx = [0];
    if (anchors.size && step > 1) for (let i = 1; i < last; i++) if (anchors.has(pts[i]!)) idx.push(i);
    if (idx.length === 1) {
        for (let i = step; i < last; i += step) idx.push(i);
        idx.push(last);
        return idx;
    }
    idx.push(last);
    // Split the longest free span first. No point supporting a child can be skipped.
    const target = Math.ceil(last / step) + 1;
    while (idx.length < target) {
        let widest = 1;
        for (let j = 2; j < idx.length; j++)
            if (idx[j]! - idx[j - 1]! > idx[widest]! - idx[widest - 1]!) widest = j;
        idx.splice(widest, 0, Math.floor((idx[widest - 1]! + idx[widest]!) / 2));
    }
    return idx;
}

function buildLod(sk: Skeleton, materials: TreeMaterials, lod: TreeLodSpec, barkTopV: number, levelFoot: boolean, flare: TreeParams['flare'], cup: number, closeUp: boolean, bark: TreeParams['bark'], skyShade = 0, woodShade = 0, shadeFloor = 0, spans?: TreeSpans): TreeMesh {
    const sprites = materials.sprites, tileOf = bark.tileM || materials.barkTileM, tile = tileOf && tileOf * bark.size;
    const mb = new MeshBuilder();
    if ((lod.barkBlend ?? 0) > 0 && tile) mb.lead = new Map();
    // spans: each branch by its points (lods[n].twigKeep draws copies of twigs that share them)
    const spanOf = spans ? new Map(skeletonBranches(sk).map((b, i) => [b.pts, i])) : null;
    if (spans) { spans.wood = new Array(2 * spanOf!.size).fill(0); spans.cards = new Array(2 * sk.cards.length).fill(0); spans.rings = new Array(4 * spanOf!.size).fill(0); }
    const noteWood = (b: Branch, from: number, ends: number[]): void => {
        const i = spanOf?.get(b.pts);
        if (i === undefined) return;
        spans!.wood[2 * i] = from; spans!.wood[2 * i + 1] = mb.mesh.bark.length;
        for (let k = 0; k < 4; k++) spans!.rings[4 * i + k] = ends[k]!;
    };
    if (materials.cti) mb.mesh.cardPivots = [];
    // the relief's own rings are for the nearest level alone
    const fewer = !closeUp && sk.relief?.rings.length ? new Set(sk.relief.rings) : null;
    const keep = <T,>(xs: T[]): T[] => xs.filter((_, i) => !fewer!.has(i));
    const tr: Branch = fewer ? { ...sk.trunk, pts: keep(sk.trunk.pts), radii: keep(sk.trunk.radii), sway: sk.trunk.sway && keep(sk.trunk.sway) } : sk.trunk;
    const wrapsOf = (radius: number): number => Math.max(1, Math.round(2 * Math.PI * radius / (tile ?? 1)));
    // With boughs welded to it, the stem's bark is wrapped by its girth above the foot's swell, as the boughs' is:
    // by the foot it would come out denser than theirs, a ring where they meet.
    const foot = sk.foot;
    // the first ring at the top of the foot by rule: the stem's own radius starts there
    const footTop = foot ? tr.pts.findIndex(p => p[2] >= foot.topM - 1e-9) : -1;
    const stemWraps = wrapsOf(tr.radii[foot ? footTop : sk.limbs.some(b => b.stemFoot) ? Math.floor((tr.radii.length - 1) / 6) : 0]!);
    const F = flare;
    const Fr = F.rough ?? 0, Fi = F.irregular ?? 0;
    const ph = sk.ridges.length > 1 ? [sk.ridges[0]!.az, sk.ridges[1]!.az] : [0.7, 2.1];
    const reach = F.rootReach ?? 0, exposure = Math.max(0, Math.min(1, F.rootExposure ?? 0));
    const fluting = F.fluting ?? 0;
    const joined = !foot && closeUp && exposure > 0 && reach > 0 && F.amount > 0 && Fr > 0 && F.sinkM > 0 && sk.ridges.length > 0;
    const light: number[] = [];
    const flareShape = F.amount > 0 || fluting > 0 ? (i: number, ang: number): [number, number, number] => {
        const z = Math.max(0, tr.pts[i]![2]), fade = Math.exp(-z / F.heightM);
        // irregular: an oval and a three-lobed swell, each turning and waxing slowly up the stem, nothing at the
        // boughs (their feet are welded to a round stem)
        const hz = z / Math.max(1e-3, sk.stemHeight), toBoughs = Math.max(0, Math.min(1, (0.85 - hz) / 0.3));
        const relief = fluting > 0 && toBoughs > 0 ? fluting * toBoughs * stemFluting(sk.ridges, ang, z / F.heightM) : 0;
        // The stem is meshed first, ring by ring. Only the inward part of a flute loses sky light.
        // A hollow a third of the local radius deep reaches the material's full occlusion.
        light.push(1 - Math.min(1, Math.max(0, -3 * relief)));
        const lumps = relief + Fi * toBoughs * ((0.75 + 0.25 * Math.sin(1.3 * z + ph[0]!)) * Math.cos(2 * (ang - ph[0]! - 0.3 * z))
            + 0.5 * (0.6 + 0.4 * Math.sin(0.9 * z + ph[1]!)) * Math.cos(3 * (ang - ph[1]! + 0.25 * z)));
        let ridge = 0, root = 0;
        for (const rg of sk.ridges) {
            const c = Math.max(0, Math.cos(ang - rg.az));
            ridge = Math.max(ridge, rg.k * Math.pow(c, 6 + 6 * Fr));
            root = Math.max(root, rg.k * Math.pow(c, 4));   // a root on the ground is broader than its ridge up the stem
        }
        if (reach > 0 && sk.ridges.length) {
            const [extra, angle] = buttressRoot(sk.ridges, ang, z / F.heightM + (1 - exposure) * 0.45, 2 * F.amount * reach * Math.sqrt(exposure));
            const scale = 1 + lumps + F.amount * (0.37 * exposure * ridge * fade - (0.18 + 0.49 * exposure) * fade * fade);
            // Follow the root's length with the tiling bark as the surface turns towards the ground.
            const [tip, dir] = joined ? rootFingers(sk.ridges, ang, z / F.heightM, exposure, angle) : [0, angle];
            const extension = extra + tip;
            return [scale + extension, dir, extension * tr.radii[i]! * 0.82];
        }
        // The original rough foot has broader roots and faint ribs running up the stem.
        return [1 + lumps + F.amount * fade * (0.3 - 0.15 * Fr + ridge) + 0.25 * F.amount * Math.exp(-z / (2.5 * F.heightM)) * ridge
            + Fr * (1.1 * F.amount * Math.exp(-z / (0.45 * F.heightM)) * root ** 1.5 + 0.12 * Math.exp(-z / (3.5 * F.heightM)) * ridge), ang, 0];
    } : undefined;
    // The foot by rule: under its top it owns the stem's swell (the radius there is the stem's just above the foot
    // times the foot's), above it only its faint ribs are left, gone where the boughs grow. Its rings go round in
    // twice the sides close up; a ring with too few sides for the lobes is round and as wide.
    const lobesDrawn = foot ? Math.max(0, Math.min(1, (lod.trunk * (closeUp ? 2 : 1) / foot.lobes.length - 2.5) / 2)) : 0;
    const footShape = foot ? (i: number, even: number): [number, number, number] => {
        const z = tr.pts[i]![2], up = Math.max(0, z);
        // Keep every crest and cleft in the same column. The lowest rings add half steps.
        const ringSides = lod.trunk * 2;
        const ang = lobesDrawn >= 1 && closeUp && i <= footTop ? footCorner(foot, Math.round(even / Math.PI * ringSides) / 2, ringSides, z) : even;
        const toBoughs = Math.max(0, Math.min(1, (0.85 - up / Math.max(1e-3, sk.stemHeight)) / 0.3));
        const lumps = Fi * toBoughs * ((0.75 + 0.25 * Math.sin(1.3 * up + ph[0]!)) * Math.cos(2 * (ang - ph[0]! - 0.3 * up))
            + 0.5 * (0.6 + 0.4 * Math.sin(0.9 * up + ph[1]!)) * Math.cos(3 * (ang - ph[1]! + 0.25 * up)));
        const [rel, fLight] = footSample(foot, ang, z, lobesDrawn);
        light.push(1 - lobesDrawn * (1 - fLight));
        const scale = i < footTop ? rel * tr.radii[footTop]! / tr.radii[i]! : i === footTop ? rel : 1 + (rel - 1) * toBoughs;
        return [scale + lumps, ang, 0];
    } : undefined;
    // the rough foot goes round in more sides, so that its ridges and hollows show
    const trunkSides = foot ? lod.trunk : Fr > 0 ? Math.round(lod.trunk * (1 + 0.8 * Fr)) : lod.trunk;
    // the stem's relief, close up only: crossing waves on the radius, fading out above relief.toM
    const rel = closeUp ? sk.relief : undefined, shape0 = footShape ?? flareShape;
    const stemShape = rel ? (i: number, ang: number): [number, number, number] => {
        const s = shape0 ? shape0(i, ang) : (light.push(1), [1, ang, 0] as [number, number, number]);
        const z = tr.pts[i]![2], fade = z <= rel.toM ? 1 : Math.max(0, 1 - (z - rel.toM) / rel.fadeM);
        if (fade > 0) {
            let w = 0;
            for (const v of rel.waves) w += v.a * Math.cos(v.n * s[1] + v.m * z + v.ph);
            s[0] += fade * fade * (3 - 2 * fade) * rel.amountM * w / tr.radii[i]!;
        }
        return s;
    } : shape0;
    const plainFrom = foot && !tile && !foot.ribs && !Fi && !rel ? footTop + 1 : undefined;
    // Reserve the mid-height parallax offset at the soil without moving the first old ring.
    // Larger margins visibly stretch the lower bark on short feet.
    const rim = plainFrom ? tr.pts[plainFrom]?.[2] : undefined;
    const margin = rim ? Math.min(bark.parallax * 0.5, barkTopV * rim / (3 * sk.stemHeight)) : 0;
    const byGirth = !tile && !!bark.byGirth;
    const stemV = byGirth ? (() => {
        const v = girthV(tr.pts, tr.radii, 2);
        let l = 0;
        const at = tr.pts.map((p, i) => v(l += i ? length(sub(p, tr.pts[i - 1]!)) : 0)), ground = Math.max(0, tr.pts.findIndex(p => p[2] >= 0));
        return at.map(x => x - at[ground]!);
    })() : null;
    const stemUV = (i: number, l: number, k: number): [number, number] => {
        if (tile) return [k * stemWraps, l / tile];
        if (stemV) return [k * 2, stemV[i]!];
        const z = tr.pts[i]![2], v = barkTopV * z / sk.stemHeight;
        return [k * 2, rim && z < rim ? v + margin * (1 - z / rim) : v];
    };
    const stemEnds = tube(mb, tr.pts, tr.radii, trunkSides, stemUV, tile ?? 1, levelFoot,
        () => [0, 0, 0], stemShape, joined, tile, foot && { fineRings: closeUp ? footTop + 1 : 0, plainFrom });
    const stemIndices = mb.mesh.bark.length;
    // what is welded together (lod.seam): the stem with the boughs off it, and each bough off a bough with its parent
    const seamTubes = new Map<Branch, SeamTube>(), seamGroups: SeamTube[][] = [];
    if ((lod.seam ?? 0) > 0) {
        const stem: SeamTube = { pts: tr.pts, radii: tr.radii, from: 0, to: mb.mesh.positions.length / 3, openEnd: true, barkFrom: 0, barkTo: stemIndices, wraps: stemWraps, ring: 0 };
        seamTubes.set(sk.trunk, stem); seamGroups.push([stem]);
    }
    if (!foot && !joined && closeUp && exposure > 0) surfaceRoots(mb, sk, exposure, tile);
    // the foot by rule's roots running on out along the ground, from its lobes
    if (foot && closeUp && foot.roots > 0) footRoots(mb, sk, foot, tile);
    noteWood(sk.trunk, 0, stemEnds);
    const drawnLines = new Map<Branch, V3[]>([[sk.trunk, tr.pts]]);
    // only the limbs are rounded between their points: on thin wood a bend shows little and costs as much
    const groups: [Branch[], number, boolean, number][] = [[sk.limbs, lod.limb, false, lod.smooth ?? 0], [sk.sides, lod.side, true, 0], [sk.twigs, lod.twig, false, 0]];
    let kept = lod.twig === 0 && (lod.twigKeep ?? 0) > 0 ? keptTwigs(sk, lod.twigKeep!) : null;
    if (kept && kept.length) {
        // Close kept twigs over their parent twigs so no drawn twig floats without a drawn parent,
        // and preserve skeleton order (parent before child).
        const byPts = new Map(kept.map(b => [b.pts, b] as const));
        const twigAnchors = new Set<V3>();
        for (const b of kept) if (b.support) for (const p of b.support) twigAnchors.add(p);
        for (let i = sk.twigs.length - 1; i >= 0; i--) {
            const b = sk.twigs[i]!;
            if (b.leafTwig || byPts.has(b.pts)) continue;
            if (b.pts.some((p, k) => k > 0 && twigAnchors.has(p))) {
                byPts.set(b.pts, { ...b, radii: b.radii.map(r => Math.max(r, TWIG_KEEP_MIN_R)) });
                if (b.support) for (const p of b.support) twigAnchors.add(p);
            }
        }
        kept = sk.twigs.flatMap(b => { const k = byPts.get(b.pts); return k ? [k] : []; });
    }
    if (kept) groups.push([kept, 3, false, 0]);
    // Walk from tips to trunk. A short side branch survives the length cut if it carries
    // a visible child. Ignore its first point, which may be shared by several siblings.
    const anchors = new Set<V3>(), retained = new Set<Branch>(), shoulders = new Map<V3, Shoulder[]>();
    for (let g = groups.length - 1; g >= 0; g--) {
        const [group, sides, isSide] = groups[g]!;
        if (!sides) continue;
        for (let i = group.length - 1; i >= 0; i--) {
            const b = group[i]!;
            if (isSide && b.len < lod.sideMinM) {
                if (!b.pts.some((p, k) => k > 0 && anchors.has(p))) continue;
                retained.add(b);
            }
            if (b.support) for (const p of b.support) anchors.add(p);
            // a grown branch of a collar's girth: its parent's wood swells towards it (lod.shoulder)
            if (lod.collarMinM && (lod.shoulder ?? 0) > 0 && b.support?.length === 1 && b.radii[0]! >= lod.collarMinM) {
                const foot = b.pts[0]!, list = shoulders.get(foot) ?? [];
                list.push({ dir: unit(sub(b.pts[1]!, foot)), r: b.radii[0]! });
                shoulders.set(foot, list);
            }
        }
    }
    // A shoot emerging inside the collar still needs the old centre of the first span.
    const nearestBud = new Map<V3, number>();
    if (lod.collarMinM && lod.twig) for (const twig of sk.twigs) {
        if (!twig.leafTwig || !twig.support) continue;
        const root = twig.support[0]!, d = length(sub(twig.pts[0]!, root));
        nearestBud.set(root, Math.min(d, nearestBud.get(root) ?? Infinity));
    }
    // where a branch without a collar may stand (lod.smallFoot): the points of the drawn wood that carry one
    const seats = new Map<V3, Seat>();
    if ((lod.smallFoot ?? 0) > 0) for (const [group, sideCount, isSide] of groups) {
        if (sideCount === 0) continue;
        for (const b of group) {
            if ((isSide && b.len < lod.sideMinM && !retained.has(b)) || b.leafTwig) continue;
            for (let j = 1; j < b.pts.length - 1; j++) {
                if (anchors.has(b.pts[j]!)) seats.set(b.pts[j]!, { way: unit(sub(b.pts[j + 1]!, b.pts[j - 1]!)), inR: 0.9 * Math.min(b.radii[j]!, b.radii[j + 1]!) * Math.cos(Math.PI / sideCount), widen: lod.smallFoot! });
            }
        }
    }
    // Only redistribute rings between tubes with the same number of sides. Main boughs with smooth === 0
    // and no weld (like pine/grown) also benefit from curve-adaptive ring placement at elbows.
    const samples = new Map<Branch, number[]>();
    if (lod.curveShare && lod.curveShare > 0 && lod.segStep > 1) {
        const bySides = new Map<number, Branch[]>();
        for (const [group, sides, isSide, smooth] of groups) {
            const allowLimbs = group === sk.limbs && smooth === 0 && !(lod.seam ?? 0);
            if (!sides || (!allowLimbs && group !== sk.sides && group !== sk.twigs && group !== kept)) continue;
            const pool = bySides.get(sides) ?? [];
            for (const b of group) {
                if (b.leafTwig || b.pts.length < 3 || (isSide && b.len < lod.sideMinM && !retained.has(b))) continue;
                pool.push(b);
            }
            bySides.set(sides, pool);
        }
        for (const pool of bySides.values()) curveSamples(samples, pool, anchors, lod.segStep, lod.curveShare);
    }
    const mounts = new Map<V3, CollarParent>();
    if (lod.collarMinM && lod.trunk >= 6) {
        // the stem takes the collars of a whorled crown's limbs
        for (const b of sk.limbs) {
            const i = b.onStem ? tr.pts.indexOf(b.pts[0]!) : -1;
            if (i > 0 && i < tr.pts.length - 1) mounts.set(b.pts[0]!, { axis: unit(sub(tr.pts[i + 1]!, tr.pts[i - 1]!)), radius: tr.radii[i]!, from: 0, to: stemIndices, wraps: tile ? stemWraps : byGirth ? 2 : undefined, led: (lod.collarBark ?? 0) > 0, wide: lod.collarWide });
        }
    }
    for (const [group, sideCount, isSide, smooth] of groups) {
        if (sideCount === 0) continue;
        for (const b of group) {
            if (isSide && b.len < lod.sideMinM && !retained.has(b)) continue;
            const idx = samples.get(b) ?? branchSamples(b.pts, lod.segStep, anchors);
            const rawLine = smoothLine(idx.map(i => b.pts[i]!), idx.map(i => b.radii[i]!), idx.map(i => b.sway?.[i] ?? 0), smooth);
            const mountPre = lod.collarMinM && b.radii[0]! >= lod.collarMinM && b.support?.length === 1 ? mounts.get(b.pts[0]!) : undefined;
            const collarKeepM = mountPre ? mountPre.radius + 4.5 * b.radii[0]! : b.onStem ? 0.55 : 0;
            const line = closeUp && sk.simulated && smooth === 0
                ? roundSharpCorners(rawLine.pts, rawLine.radii, rawLine.sway, anchors, collarKeepM)
                : rawLine;
            // a limb on the stem keeps its first span whole: its collar stands there
            if (b.onStem && lod.collarMinM && smooth) while (line.pts.length > 2 && line.pts[1] !== b.pts[idx[1]!]) { line.pts.splice(1, 1); line.radii.splice(1, 1); line.sway.splice(1, 1); }
            // The bough that carries on from the stem's top (lod.seam): it starts a ring lower, inside the stem. Its
            // own first ring has fewer sides than the stem's last and leans with the bough, so light showed between.
            let sunk = 0;
            if (seamGroups.length && b.stemFoot && length(sub(b.pts[0]!, tr.pts[tr.pts.length - 1]!)) < 1e-6) {
                const top = tr.pts.length - 1, r = tr.radii[top]!;
                sunk = Math.min(0.6 * r, 0.8 * length(sub(tr.pts[top]!, tr.pts[top - 1]!)));
                line.pts.unshift(add(tr.pts[top]!, mul(unit(sub(tr.pts[top - 1]!, tr.pts[top]!)), sunk)));
                line.radii.unshift(0.9 * r); line.sway.unshift(line.sway[0]!);
            }
            // past a welded foot's swell; a bough off the stem at least near the stem's density where they meet
            const own = wrapsOf(b.radii[Math.floor((b.radii.length - 1) / 6)]!), v0 = (b.v0 ?? 0) - sunk;
            drawnLines.set(b, line.pts);
            const wraps = b.stemFoot ? Math.max(own, Math.min(2, stemWraps)) : own;
            const mount = lod.collarMinM && b.radii[0]! >= lod.collarMinM && b.support?.length === 1 ? mounts.get(b.pts[0]!) : undefined;
            const collar = mount && (nearestBud.get(b.pts[0]!) ?? Infinity) > 2 * mount.radius ? mount : undefined;
            if (collar && sk.simulated) collar.compact = true;
            let swell: ReturnType<typeof shoulderSwell> | undefined;
            if (shoulders.size && sideCount >= 6) {
                const at = new Map<number, Shoulder[]>();
                line.pts.forEach((p, j) => { const list = shoulders.get(p); if (list) at.set(j, list); });
                if (at.size) swell = shoulderSwell(line.pts, line.radii, at, lod.shoulder!);
            }
            const woodFrom = mb.mesh.bark.length, vertexFrom = mb.mesh.positions.length / 3;
            // On a thin simulated branch one whole repeat already fills the circumference.
            // Shorten the repeat along the wood by the same factor as the branch tapers.
            const tiledV = tile && sk.simulated ? girthV(line.pts, line.radii, wraps, tile) : null;
            const along = byGirth ? girthV(line.pts, line.radii, 1) : null, start = b.phase ?? 0;
            const ends = tube(mb, line.pts, line.radii, sideCount, tile ? (_i, l, k) => [k * wraps, tiledV ? v0 / tile + tiledV(l) : (v0 + l) / tile] : along ? (_i, l, k) => [k, start + along(l)] : (_i, l, k) => [k, barkTopV * (b.barkAt ? upAndDown(b.barkAt.from + l * b.barkAt.perM, 0.5, 0.95) : Math.min(0.8 + l * 0.02, 0.97))], tile ?? 0.5,
                false, (j) => [0, line.sway[j]!, b.phase ?? 0], undefined, false, undefined, undefined, collar, swell,
                b.support?.length === 1 && !b.leafTwig ? seats.get(b.pts[0]!) : undefined);
            // The ring itself supplies the parent's tangent and thickness. A triangular
            // parent is too coarse to seat the plain collar; the wide one's rim lies on whatever faces it has.
            // Leave guide welds and leaf twigs alone.
            if (lod.collarMinM && sideCount >= ((lod.collarWide ?? 1) > 1 ? 3 : 6)) {
                // A child at the very end has no cylinder beyond it for a projected collar.
                const last = line.pts.length - 1;
                if (sk.simulated && anchors.has(line.pts[last]!)) {
                    mounts.set(line.pts[last]!, { axis: unit(sub(line.pts[last]!, line.pts[last - 1]!)), radius: line.radii[last]!,
                        from: woodFrom, to: mb.mesh.bark.length, compact: true, terminal: true });
                }
                for (let i = 1; i < last; i++) {
                    const point = line.pts[i]!;
                    if (anchors.has(point)) mounts.set(point, { axis: unit(sub(line.pts[i + 1]!, line.pts[i - 1]!)), radius: line.radii[i]!, from: woodFrom, to: mb.mesh.bark.length, wraps: tile ? wraps : byGirth ? 1 : undefined, led: (lod.collarBark ?? 0) > 0, wide: lod.collarWide });
                }
            }
            noteWood(b, woodFrom, ends);
            if (seamGroups.length && group === sk.limbs && (b.stemFoot || b.support?.length === 2)) {
                const made = mb.mesh.positions.length / 3 - vertexFrom;
                const mine: SeamTube = { pts: line.pts, radii: line.radii, from: vertexFrom, to: vertexFrom + made, openEnd: false, barkFrom: woodFrom, barkTo: mb.mesh.bark.length,
                    wraps, ring: made === line.pts.length * (sideCount + 1) ? sideCount + 1 : 0 };
                seamTubes.set(b, mine);
                if (b.stemFoot) seamGroups[0]!.push(mine);
                else {
                    const on = sk.limbs.find(l => l.pts.includes(b.support![0]!)), parent = on && seamTubes.get(on);
                    if (parent) seamGroups.push([parent, mine]);
                }
            }
        }
    }
    if (tile && bark.variation > 0) varyBark(mb.mesh, stemIndices, bark.variation, ph[0]! * 2 * Math.PI);
    const firstLeaf = mb.mesh.positions.length / 3;
    const sky = skyShade > 0 ? skyExposure(sk) : null, skyAt: number[] = [];
    const shoot = lod.leafCount && materials.leafShoot ? materials.leafShoot : null;
    const budget = !sk.simulated && !shoot ? lod.budget : undefined;
    let share = lod.cards;
    if (budget && sk.cards.length) {
        const available = Math.max(0, budget - mb.mesh.bark.length / 3);
        const perCard = 2 * lod.cardRows * (lod.cardCols ?? 1);
        share = Math.min(share, Math.floor(available / perCard) / sk.cards.length);
    }
    const evenKept = share < 1 && (budget || (lod.thinEven ?? 0) > 0)
        ? thinEvenly(sk, share, lod.thinEven ?? 1) : null;
    // lit like one rounded crown, never from below
    const softNormal = (c: Card, n: V3, p: V3): V3 => {
        let soft = c.roundK !== undefined
            ? unit(add(add(add(mul(n, 0.3), mul(unit(sub(p, sk.centre)), 0.55 * (1 - c.roundK))), mul(unit(sub(p, c.round!)), 0.9 * c.roundK)), mul(UP, mix(0.45, 0.25, c.roundK))))
            : unit(add(add(mul(n, 0.3), mul(unit(sub(p, c.round ?? sk.centre)), c.round ? 0.9 : 0.55)), mul(UP, c.round ? 0.25 : 0.45)));
        if (c.upLit) soft = unit(add(mul(soft, 1 - c.upLit), mul(UP, c.upLit)));
        if (c.shade) {   // inside the crown the leaves face the ground: lit by little
            const k = c.shade * Math.max(0, 1 - Math.hypot(p[0] - sk.centre[0], p[1] - sk.centre[1]) / sk.crownR);
            soft = unit(add(mul(soft, 1 - k), mul(UP, -k)));
        }
        return soft;
    };
    const leafPicks = sprites.map((sp, i) => ({ i, w: sp.dry ? 0 : sp.weight })).filter(x => x.w > 0);
    const leafWeight = leafPicks.reduce((t, x) => t + x.w, 0);
    const dim: number[] = [];   // with shoot: each leaf vertex's brightness, from firstLeaf on
    /** One card as a leaf shoot (materials.leafShoot): its leaves round the card's axis, each turned by the golden
     *  angle from the one below, and at leafStem a thin stem in the bark. The card's own numbers seed it, so every
     *  level draws the same leaves on the cards it keeps. */
    function emitShoot(c: Card, ci: number, sh: TreeLeafShoot): void {
        const rng = new TreeRng(((ci + 1) * 2654435761) ^ Math.floor(c.keep * 4294967296));
        const a = unit(c.a), e1 = unit(cross(a, Math.abs(a[2]) < 0.9 ? UP : [1, 0, 0])), e2 = cross(e1, a);
        const roll = rng.uniform(0, 2 * Math.PI), cr = Math.cos(roll), sr = Math.sin(roll);
        const x = add(mul(e1, cr), mul(e2, -sr)), z = add(mul(e1, sr), mul(e2, cr));   // x, a, z: right-handed
        const s = c.len * lod.cardScale / sh.lengthM;
        const world = (q: V3): V3 => add(c.p, mul(add(add(mul(x, q[0]), mul(a, q[1])), mul(z, q[2])), s));
        const skyOf = (y: number): number => mix(sky![2 * ci]!, sky![2 * ci + 1]!, Math.max(0, Math.min(1, y / sh.lengthM)));
        const g = Math.max(2, Math.min(3, Math.round(lod.leafGrid ?? 3))), drawn = Math.min(sh.leaves, Math.max(1, Math.round(lod.leafCount!)));
        for (let k = 0; k < drawn; k++) {
            const li = drawn === sh.leaves ? k : Math.round(drawn === 1 ? (sh.leaves - 1) / 2 : k * (sh.leaves - 1) / (drawn - 1));
            const ang = li * sh.turn + rng.uniform(-sh.turnJitter, sh.turnJitter);
            const len = rng.uniform(sh.leafM[0], sh.leafM[1]);
            const along = mul(unit([Math.cos(ang), rng.uniform(sh.rise[0], sh.rise[1]), Math.sin(ang)]), len);
            const side = mul(unit([-Math.sin(ang), rng.uniform(-sh.tilt, sh.tilt), Math.cos(ang)]), len * sh.width);
            let pick = rng.next() * leafWeight, si = leafPicks[leafPicks.length - 1]!.i;
            for (const lp of leafPicks) { if ((pick -= lp.w) < 0) { si = lp.i; break; } }
            const sp = sprites[si]!, [u0, v0, u1, v1] = sp.rect;
            // within the cell: u from its left, v from its top (the leaf's tip at the top, its stem low down)
            const stemU = (sp.base[0] - u0) / (u1 - u0), stemV = (v1 - sp.base[1]) / (v1 - v0);
            const bright = mix(sh.shadeMin, 1, rng.next());
            const base: V3 = [0, sh.firstM + li * sh.stepM, 0];
            const pts: V3[][] = [], uvs: [number, number][][] = [];
            for (let r = 0; r < g; r++) {
                const rr = r * 2 / (g - 1), row: V3[] = [], rowUv: [number, number][] = [];
                for (let q = 0; q < g; q++) {
                    const cc = -1 + q * 2 / (g - 1), u = 0.5 + cc * 0.48, v = 0.98 - rr * 0.48;
                    const pt = add(add(base, mul(along, stemV - v)), mul(side, 2 * (u - stemU)));
                    pt[1] += len * ((rr === 1 ? sh.arch : 0) - (0.98 - stemV) * sh.arch / 0.48 + (Math.abs(cc) - Math.abs(stemU - 0.5) / 0.48) * sh.edge);
                    row.push(pt); rowUv.push([u0 + u * (u1 - u0), v1 - v * (v1 - v0)]);
                }
                pts.push(row); uvs.push(rowUv);
            }
            // the leaf's own normal at each point: the sum of its quads' normals
            const own: V3[][] = pts.map(row => row.map((): V3 => [0, 0, 0]));
            for (let r = 0; r < g - 1; r++) for (let q = 0; q < g - 1; q++) {
                const f = cross(sub(pts[r]![q + 1]!, pts[r]![q]!), sub(pts[r + 1]![q]!, pts[r]![q]!));
                for (const [dr, dq] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) own[r + dr]![q + dq] = add(own[r + dr]![q + dq]!, f);
            }
            const ids = pts.map((row, r) => row.map((pt, q) => {
                const p = world(pt), t = Math.max(0, Math.min(1, pt[1] / sh.lengthM));
                let n = unit(add(add(mul(x, own[r]![q]![0]), mul(a, own[r]![q]![1])), mul(z, own[r]![q]![2])));
                const soft = softNormal(c, n, p);
                if (dot(n, soft) < 0) n = mul(n, -1);
                if (sky) skyAt.push(skyOf(pt[1]));
                dim.push(bright);
                return mb.vert(p, unit(mix3(soft, n, sh.ownNormal)), uvs[r]![q]![0], uvs[r]![q]![1], 0.28 * t, 0, 0, [t, c.sway, c.phase]);
            }));
            for (let r = 0; r < g - 1; r++) for (let q = 0; q < g - 1; q++) mb.quad(ids[r]![q]!, ids[r]![q + 1]!, ids[r + 1]![q + 1]!, ids[r + 1]![q]!, mb.mesh.leaves);
        }
        const sides = Math.round(lod.leafStem ?? 0);
        if (sides < 3) return;
        const rings: number[][] = [];
        for (const y of [0, sh.lengthM]) {
            const r0 = y === 0 ? sh.stemR[1] : sh.stemR[0], t = y / sh.lengthM;
            rings.push(Array.from({ length: sides + 1 }, (_, q) => {
                const th = 2 * Math.PI * q / sides, out: V3 = [Math.cos(th), 0, Math.sin(th)];
                const n = unit(add(mul(x, out[0]), mul(z, out[2])));
                if (sky) skyAt.push(skyOf(y));
                dim.push(1);
                return mb.vert(world([out[0] * r0, y, out[2] * r0]), n, q / sides * 0.1, t * sh.lengthM * s, 0.28 * t, 0, 0, [t, c.sway, c.phase]);
            }));
        }
        for (let q = 0; q < sides; q++) mb.quad(rings[0]![q]!, rings[0]![q + 1]!, rings[1]![q + 1]!, rings[1]![q]!, mb.mesh.bark);
    }
    for (let ci = 0; ci < sk.cards.length; ci++) {
        const c = sk.cards[ci]!;
        if (evenKept ? !evenKept[ci] : c.keep >= lod.cards) continue;
        const leavesFrom = mb.mesh.leaves.length;
        // Snap simulated cards onto their exact drawn branch polyline (after simplification & segStep decimation)
        // so zero card feet float off the 3D wood at 0 extra triangles.
        let footP = c.p;
        if (c.on) {
            const pts = drawnLines.get(c.on);
            if (pts && pts.length >= 2) {
                let bestD2 = Infinity, bestQ = footP, bestSeg = 1, bestT = 0;
                for (let si = 1; si < pts.length; si++) {
                    const pa = pts[si - 1]!, pb = pts[si]!, ab = sub(pb, pa), L2 = dot(ab, ab);
                    const t = L2 > 1e-12 ? Math.max(0, Math.min(1, dot(sub(footP, pa), ab) / L2)) : 0;
                    const q = add(pa, mul(ab, t)), dq = sub(footP, q), d2 = dot(dq, dq);
                    if (d2 < bestD2) { bestD2 = d2; bestQ = q; bestSeg = si; bestT = t; }
                }
                footP = bestQ;
                const seg = sub(pts[bestSeg]!, pts[bestSeg - 1]!), segLen = length(seg);
                if (bestSeg === pts.length - 1 && bestT > 0.6 && segLen > 1e-4) {
                    const back = Math.min(0.035, 0.06 * c.len, bestT * segLen * 0.5);
                    footP = add(footP, mul(seg, -back / segLen));
                }
            }
        }
        mb.mesh.cardPivots?.push(footP);
        if (shoot) {
            emitShoot(c, ci, shoot);
            if (spans) { spans.cards[2 * ci] = leavesFrom; spans.cards[2 * ci + 1] = mb.mesh.leaves.length; }
            continue;
        }
        const sp = sprites[c.sprite]!;
        const [u0, v0, u1, v1] = sp.rect, [ub, vb] = sp.base;
        const size = c.len * lod.cardScale / (v1 - v0) * (sp.along ? -1 : 1);
        let n = unit(cross(c.w, c.a));
        if (n[2] < 0) n = mul(n, -1);
        const grid: number[][] = [];
        const cols = lod.cardCols ?? 1, rows = lod.cardRows;
        const lines = cardLines(sp, rows);
        const halfW = (u1 - u0) / 2;
        const twistSeed = c.keep > 0 ? c.keep : ((ci * 0.6180339887) % 1);
        for (let r = 0; r <= rows; r++) {
            const v = mix(v0, v1, r / rows), t = Math.abs(v - vb) / (v1 - v0);   // 0 at the twig's base, 1 at its far end
            const [ua, ub2] = lines[r]!;
            grid.push(Array.from({ length: cols + 1 }, (_, q) => mix(ua, ub2, q / cols)).map((u) => {
                const across = (u - ub) / halfW;
                let p = add(add(add(footP, mul(c.w, (u - ub) * Math.abs(size) * (materials.atlasAspect ?? 1) * (sp.width ?? 1))), mul(c.a, (v - vb) * size)),
                    mul(n, t * t * c.bend * c.len + cup * c.len * across * across * Math.min(1, 0.3 + t)));
                if (c.fold) {
                    const twist = (((twistSeed * 13.7) % 1) - 0.5) * 0.42;
                    const twistOff = twist * t * ((u - ub) * Math.abs(size));
                    if (cols % 2 === 0) {
                        // Tapered organic cup + subtle propeller twist across the 2 columns (same 4 triangles, foot stays on the wood):
                        // breaks straight origami creases and avoids cards turning completely edge-on from any angle.
                        const middle = (u0 + u1) / 2;
                        const foldProfile = 0.32 + 0.68 * t;
                        const foldOff = c.fold * foldProfile * (Math.abs(u - middle) - Math.abs(ub - middle)) * Math.abs(size);
                        p = add(p, mul(n, foldOff + twistOff));
                    } else {
                        // On 2-triangle cards (cols === 1), twist the tip corners in opposite directions along n by c.fold
                        // so the two triangles form a non-planar 3D saddle (~20-26 deg warp) at 0 extra triangles, foot anchored.
                        const sign = twist >= 0 ? 1 : -1;
                        const mag = (0.55 + 0.4 * Math.abs(twist) / 0.21) * c.fold;
                        p = add(p, mul(n, sign * mag * t * ((u - ub) * Math.abs(size))));
                    }
                }
                if (c.out) {
                    // A hanging strand: out with its branch in a round bow, then down; each leans its own way and
                    // sways sideways, so no two hang alike. Its own numbers come from `keep`: no further random draw.
                    const drop = (c.drop ?? 1) * Math.pow(t, 1.5) - t;   // slow at first: the bow is round, not a corner
                    const leanAz = c.keep * 81.7, phase = c.keep * 43.9;
                    const lean = 0.07 + 0.11 * ((c.keep * 7.3) % 1);
                    p = add(p, mul(c.a, -drop * c.len * Math.sign(size)));
                    p = add(p, mul(c.out, c.reach! * (1 - Math.pow(1 - t, 2.5))));
                    p = add(p, mul([Math.cos(leanAz), Math.sin(leanAz), 0], lean * c.len * t * t));
                    p = add(p, mul(c.w, 0.05 * c.len * Math.sin(phase + t * 5) * t));
                }
                const soft = softNormal(c, n, p);
                if (sky) skyAt.push(mix(sky[2 * ci]!, sky[2 * ci + 1]!, Math.min(1, t)));
                return mb.vert(p, soft, u, v, 0.28 * t, 0, 0, [t, c.sway, c.phase]);
            }));
        }
        for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) mb.quad(grid[r]![q]!, grid[r]![q + 1]!, grid[r + 1]![q + 1]!, grid[r + 1]![q]!, mb.mesh.leaves);
        if (spans) { spans.cards[2 * ci] = leavesFrom; spans.cards[2 * ci + 1] = mb.mesh.leaves.length; }
    }
    const stemVertices = light.length;
    light.length = mb.mesh.positions.length / 3;
    light.fill(1, stemVertices, firstLeaf);
    crownShade(sk, mb.mesh, light, firstLeaf);
    if (sky) for (let i = 0; i < skyAt.length; i++) light[firstLeaf + i] = mix(light[firstLeaf + i]!, skyAt[i]!, skyShade);
    if (shadeFloor > 0) for (let i = firstLeaf; i < light.length; i++) light[i] = liftShade(light[i]!, shadeFloor);
    if (woodShade > 0 && sk.cards.length) woodSkyShade(sk, mb.mesh, light, firstLeaf, woodShade);
    for (let i = 0; i < dim.length; i++) light[firstLeaf + i] = light[firstLeaf + i]! * dim[i]!;
    for (const group of seamGroups) if (group.length > 1) weldSeams(mb.mesh, light, group, lod.seam!, mb.lead);
    mb.mesh.shade = light;
    if (mb.lead) {
        const lead = mb.mesh.lead = new Array<number>(mb.mesh.positions.length).fill(0);
        for (const [v, [pu, pv, w]] of mb.lead) { lead[3 * v] = pu; lead[3 * v + 1] = pv; lead[3 * v + 2] = w; }
    }
    if (mb.missedCollars) mb.mesh.missedCollars = mb.missedCollars;
    return mb.mesh;
}

/** The crown's envelope as the farthest card from its centre in each of 24 x 12 directions (widened to the
 *  neighbours, so that a gap between two boughs is not taken for the surface), the same for every LOD. */
const envelopes = new WeakMap<Skeleton, { rmax: Float32Array; low: number }>();
const AZ = 24, EL = 12;
function envelope(sk: Skeleton): { rmax: Float32Array; low: number } {
    let e = envelopes.get(sk);
    if (e) return e;
    const raw = new Float32Array(AZ * EL);
    let low = Infinity;
    for (const c of sk.cards) {
        const [b, r] = bin(sk.centre, c.p);
        raw[b] = Math.max(raw[b]!, r + 0.6 * c.len);   // a card reaches out beyond its stem
        low = Math.min(low, c.p[2]);
    }
    const rmax = new Float32Array(AZ * EL);
    for (let el = 0; el < EL; el++) for (let az = 0; az < AZ; az++) {
        let m = 0;
        for (let de = -1; de <= 1; de++) for (let da = -2; da <= 2; da++) {
            const e2 = el + de;
            if (e2 < 0 || e2 >= EL) continue;
            m = Math.max(m, raw[e2 * AZ + ((az + da + AZ) % AZ)]!);
        }
        rmax[el * AZ + az] = m;
    }
    e = { rmax, low };
    envelopes.set(sk, e);
    return e;
}
function bin(centre: V3, p: V3): [number, number] {
    const d = sub(p, centre), r = length(d);
    const az = Math.floor(((Math.atan2(d[1], d[0]) / (2 * Math.PI)) + 1) % 1 * AZ) % AZ;
    const el = Math.min(EL - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, d[2] / (r || 1)))) / Math.PI + 0.5) * EL));
    return [el * AZ + az, r];
}
/** needles.skyShade: how much open sky each card sees at its base and its far end (2 per card, 0..1). The leaf area of
 *  every card is spread over a grid of SKY_CELL metres (a card's area at three points along it, trilinear); from each
 *  point SKY_RAYS rays over the upper hemisphere (cosine-weighted: the sky overhead counts most) gather the leaf area
 *  they pass, from a little beyond the card itself out of the grid. Exposure = the rays' mean transmittance
 *  exp(-SKY_G x leaf area density x path), over SKY_FULL counted as fully lit (the crown's top: 1). Computed once per skeleton from all of its cards: every LOD reads the same
 *  values at the same cards. */
const skyCache = new WeakMap<Skeleton, Float32Array>();
const SHOOT_SKY = 0.25;   // needles.shootLeaves: open sky (skyField) from which a shoot counts as exposed, fully at 1
type SkyField = (o: V3) => number;
const skyHandles = new WeakMap<Skeleton, WasmSky>();
const skyFields = new WeakMap<Skeleton, SkyField>();
function wasmSky(sk: Skeleton): WasmSky {
    let s = skyHandles.get(sk);
    if (s) return s;
    const cards = sk.cards, n = cards.length, packed = new Float64Array(n * 7);
    for (let i = 0; i < n; i++) {
        const c = cards[i]!, o = i * 7;
        packed[o] = c.p[0]; packed[o + 1] = c.p[1]; packed[o + 2] = c.p[2];
        packed[o + 3] = c.a[0]; packed[o + 4] = c.a[1]; packed[o + 5] = c.a[2];
        packed[o + 6] = c.len;
    }
    s = createSkyField(packed, n, sk);
    skyHandles.set(sk, s);
    return s;
}
/** The open sky seen from a point (0..1), through the density grid of every card of the skeleton. */
function skyField(sk: Skeleton): SkyField {
    const known = skyFields.get(sk);
    if (known) return known;
    const s = wasmSky(sk);
    const field: SkyField = (o) => querySkyOne(s, o[0], o[1], o[2]);
    skyFields.set(sk, field);
    return field;
}
function skyExposure(sk: Skeleton): Float32Array {
    const known = skyCache.get(sk);
    if (known) return known;
    const out = evalSkyExposure(wasmSky(sk));
    skyCache.set(sk, out);
    return out;
}

/** needles.woodShade: each wood vertex from the lowest card up takes mix(its shade, the sky it sees, k), faded in over
 *  the first metre above the lowest card; the field is read once per WOOD_CELL cell (wood vertices round one ring
 *  share it), so the LODs agree. */
function woodSkyShade(sk: Skeleton, m: TreeMesh, out: number[], firstLeaf: number, k: number): void {
    const { low } = envelope(sk);
    evalWoodSkyShade(wasmSky(sk), m.positions, firstLeaf, low, k, out);
}

/** How much sky each card sees (needles.skyShade's measure), base and far end per card; for tests and tools. */
export function cardSkyExposure(sk: Skeleton): Float32Array { return skyExposure(sk); }

/** lods[n].twigKeep: the grown shoots thinner than a side branch (not the leaf sprays' own small twigs) that carry the
 *  most exposed sprays, `share` of them, no thinner than TWIG_KEEP_MIN_R. A shoot's score is the mean sky exposure of
 *  the cards within 0.35 m of its points (0 with none). */
const TWIG_KEEP_MIN_R = 0.0009;
export function keptTwigs(sk: Skeleton, share: number): Branch[] {
    const shoots = sk.twigs.filter(b => !b.leafTwig);
    const n = Math.round(Math.min(1, share) * shoots.length);
    if (!n) return [];
    const sky = skyExposure(sk), cell = 0.35, hash = new Map<string, number[]>();
    const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
    sk.cards.forEach((c, i) => {
        const k = key(Math.floor(c.p[0] / cell), Math.floor(c.p[1] / cell), Math.floor(c.p[2] / cell));
        (hash.get(k) ?? hash.set(k, []).get(k)!).push(i);
    });
    const score = shoots.map(b => {
        const near = new Set<number>();
        for (const p of b.pts) {
            const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
            for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
                for (const i of hash.get(key(x, y, z)) ?? []) if (length(sub(sk.cards[i]!.p, p)) < cell) near.add(i);
            }
        }
        let sum = 0;
        for (const i of near) sum += sky[2 * i]!;
        return near.size ? sum / near.size : 0;
    });
    return shoots.map((b, i) => ({ b, s: score[i]!, i })).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, n)
        .map(({ b }) => ({ ...b, radii: b.radii.map(r => Math.max(r, TWIG_KEEP_MIN_R)) }));
}

/** needles.shadeFloor: x on a soft curve from f (at 0) to the line y = x (from 2f up), the same slope where they join. */
export function liftShade(x: number, f: number): number {
    const k = 2 * Math.min(0.5, f);
    return x >= k ? x : f + x * x / (2 * k);
}

/** lods[n].thinEven: which cards a level keeps (round(share x cards) of them), dropping first where kept cards are
 *  densest. A card's density = the kept cards whose middles lie within THIN_R of its middle; its priority to go =
 *  mix(the random order (1 - keep), density over the mean x (1.25 - its mean sky exposure) x a little noise, k).
 *  Greedy: the card of highest priority goes, its neighbours' densities fall, again until the share is left. */
const thinCache = new WeakMap<Skeleton, Map<string, Uint8Array>>();
const thinHandles = new WeakMap<Skeleton, WasmThin>();
export function thinEvenly(sk: Skeleton, share: number, k: number): Uint8Array {
    let bySk = thinCache.get(sk);
    if (!bySk) thinCache.set(sk, bySk = new Map());
    const id = `${share},${k}`, known = bySk.get(id);
    if (known) return known;
    let graph = thinHandles.get(sk);
    if (!graph) {
        const cards = sk.cards, n = cards.length;
        const mids = new Float64Array(n * 3), keeps = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            const c = cards[i]!, h = 0.5 * c.len;
            mids[3 * i] = c.p[0] + c.a[0] * h;
            mids[3 * i + 1] = c.p[1] + c.a[1] * h;
            mids[3 * i + 2] = c.p[2] + c.a[2] * h;
            keeps[i] = c.keep;
        }
        const sky = skyExposure(sk);
        graph = createThinGraph(mids, keeps, sky, n, sk);
        thinHandles.set(sk, graph);
    }
    const kept = runThin(graph, share, k);
    bySk.set(id, kept);
    return kept;
}

function crownShade(sk: Skeleton, m: TreeMesh, out: number[], firstLeaf: number): void {
    if (firstLeaf === out.length) return;
    const { rmax, low } = envelope(sk);
    for (let i = firstLeaf; i < out.length; i++) {
        const p: V3 = [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
        if (p[2] < low) { out[i] = 1; continue; }   // the stem below the crown: its own light
        const [b, r] = bin(sk.centre, p), outer = rmax[b]! || r;
        const depth = Math.max(0, Math.min(1, 1 - r / outer));
        const s = Math.min(1, Math.max(0, (depth - 0.05) / 0.55));
        const under = Math.max(0, Math.min(1, 0.5 + (p[2] - sk.centre[2]) / sk.crownR));   // the underside gets sky light only
        out[i] = (1 - 0.45 * s * s * (3 - 2 * s)) * (0.85 + 0.15 * under);
    }
}

export function generateTree(params: TreeParams, materials: TreeMaterials, seed: number, lods: TreeLodSpec[] = DEFAULT_LODS): TreeBuild {
    return generate(params, materials, seed, lods).tree;
}

/** generateTree's tree, and with it what parts.ts needs to cut one branch or leaf shoot out of it: the skeleton, where
 *  each of its branches and cards lies in every level's mesh, and how much the meshes were scaled from the skeleton
 *  (a tree with bough guides is scaled to its set height). The tree is the same as generateTree's. */
export function generateTreeParts(params: TreeParams, materials: TreeMaterials, seed: number, lods: TreeLodSpec[] = DEFAULT_LODS): { tree: TreeBuild; skeleton: Skeleton; spans: TreeSpans[]; scale: number } {
    const spans: TreeSpans[] = lods.map(() => ({ wood: [], cards: [], rings: [] }));
    return { ...generate(params, materials, seed, lods, spans), spans };
}

function generate(params: TreeParams, materials: TreeMaterials, seed: number, lods: TreeLodSpec[], spans?: TreeSpans[]): { tree: TreeBuild; skeleton: Skeleton; scale: number } {
    const sk = buildSkeleton(params, materials.sprites, seed, lods);
    const level = (view: Skeleton, lod: TreeLodSpec, index: number, sp?: TreeSpans): TreeMesh => buildLod(view, materials, lod, params.barkTopV, params.stemPath.length > 0, params.flare, params.needles.cup, index === 0, params.bark ?? DEFAULT_PARAMS.bark, params.needles.skyShade ?? 0, params.needles.woodShade ?? 0, params.needles.shadeFloor ?? 0, sp);
    const notes: string[] = [], reduced: NonNullable<TreeBuild['reduced']> = [];
    const meshes = sk.simulated ? meshSimulated(sk, materials.sprites, lods, level, spans, notes, reduced) : lods.map((lod, index) => level(sk, lod, index, spans?.[index]));
    meshes.forEach((m, i) => { if (m.missedCollars && sk.simulated) notes.push(`LOD${i}: ${m.missedCollars} branches of a collar's girth have none (no room on the parent).`); });
    let top = 0, scaled = 1;
    const z = meshes[0]!.positions;
    for (let i = 2; i < z.length; i += 3) top = Math.max(top, z[i]!);
    const stem: TreeBuild['stem'] = sk.trunk.pts.flatMap((point, i) =>
        i % 4 === 0 || i === sk.trunk.pts.length - 1 ? [{ point, radiusM: sk.trunk.radii[i]! }] : []);
    params.boughGuides.forEach((guide, index) => {
        if (!guide.colliderTo) return;
        const branch = sk.limbs[index]!;
        const end = Math.min(branch.pts.length - 1, Math.round(guide.colliderTo * (branch.pts.length - 1)));
        for (let i = 0; i <= end; i++) {
            if (i % 4 === 0 || i === end) stem.push({ point: branch.pts[i]!, radiusM: branch.radii[i]!, startsFork: i === 0 });
        }
    });
    // A guide traces the photographed silhouette, whose stated height includes the terminal needles.
    if (params.boughGuides.length && top > 0) {
        const scale = params.heightM / top;
        for (const mesh of meshes) {
            for (let i = 0; i < mesh.positions.length; i++) mesh.positions[i]! *= scale;
            if (mesh.cardPivots) mesh.cardPivots = mesh.cardPivots.map(p => mul(p, scale));
        }
        for (const sample of stem) {
            sample.point = mul(sample.point, scale);
            sample.radiusM *= scale;
        }
        top = params.heightM;
        scaled = scale;
    }
    return { tree: { heightM: top, stem, counts: { limbs: sk.limbs.length, sides: sk.sides.length, twigs: sk.twigs.length, cards: sk.cards.length }, lods: meshes,
        ...notes.length ? { notes } : {}, ...reduced.length ? { reduced } : {} }, skeleton: sk, scale: scaled };
}

/** One-sided needle area of a card of a sprite that stands `len` metres (TreeSprite.sizeM, leafAreaM2). */
export function cardLeafArea(s: TreeSprite, len: number): number {
    return s.dry || !s.sizeM ? 0 : (s.leafAreaM2 ?? 0) * (len / s.sizeM) ** 2;
}

/** A simulated tree's levels, finest first: each draws the wood whose needles reach furthest, as much as it has room
 *  for, from the wood of the level before (so a coarser level's branches are all in every finer one), and its cards on
 *  that wood. A level is meshed,
 *  counted and chosen again with less wood while it is over its budget; one still over it is reported in `notes`.
 *  sk.cards becomes every level's cards one after the other, and each level's spans refer to them and to sk's wood. */
function meshSimulated(sk: Skeleton, sprites: TreeSprite[], lods: TreeLodSpec[], mesh: (view: Skeleton, lod: TreeLodSpec, index: number, sp?: TreeSpans) => TreeMesh,
    spans: TreeSpans[] | undefined, notes: string[], reduced: NonNullable<TreeBuild['reduced']>): TreeMesh[] {
    const S = sk.simulated!, red = S.reduction, all: Card[] = [], out: TreeMesh[] = [];
    const grownWoodM = S.tree.branches.reduce((s, b) => s + b.nodes[b.nodes.length - 1]!.along, 0);
    const own: { view: Skeleton; sp?: TreeSpans; from: number }[] = [];
    const viewOf = (drawn: boolean[], cards: Card[]): Skeleton => {
        const keep = new Set(S.wood.filter((b, i) => b && drawn[i]));
        return { ...sk, limbs: sk.limbs.filter(b => keep.has(b)), sides: sk.sides.filter(b => keep.has(b)), twigs: sk.twigs.filter(b => keep.has(b)), cards };
    };
    let floor = S.reach, last: { drawn: boolean[]; cards: Card[]; from: number; reach: number } | undefined;
    lods.forEach((lod, l) => {
        const level = S.levels[l], flat: TreeLodSpec = { ...lod, cards: 1, cardScale: 1, sideMinM: 0, thinEven: 0, twigKeep: 0 };
        const fresh = (): TreeSpans | undefined => spans ? { wood: [], cards: [], rings: [] } : undefined;
        let sp = fresh(), drawn: boolean[], cards: Card[], from: number, reach: number, view: Skeleton, m: TreeMesh;
        if (!level) {
            // the level before's wood and cards, drawn with this level's numbers
            if (!last) throw Error(`LOD${l} of a simulated tree has no budget and no level before it.`);
            ({ drawn, cards, from, reach } = last);
            view = viewOf(drawn, cards); m = mesh(view, flat, l, sp);
        } else {
            const stem = triangles(mesh({ ...sk, limbs: [], sides: [], twigs: [], cards: [] }, flat, l));
            // the wood is chosen from an estimate, meshed and counted, and chosen again: with less wood while it is
            // over the budget, with more while it leaves more than 2 % unused. The fullest that fits is kept.
            let woodBudget = level.budget - stem - red.cardTriangles(level, S.sprites), best: typeof last & { view: Skeleton; m: TreeMesh; sp?: TreeSpans } | undefined;
            for (let tries = 0; tries < 7; tries++) {
                const r = Math.max(floor, red.reachFor(level, Math.max(0, woodBudget), floor));
                if (tries && best && r === best.reach) break;
                const d = red.drawn(level, r).map((x, i) => x && !!S.wood[i]), c = S.cardsOf(l, d), v = viewOf(d, c), s = fresh(), mm = mesh(v, flat, l, s);
                const left = level.budget - triangles(mm);
                if (left >= 0 && (!best || triangles(mm) > triangles(best.m))) best = { drawn: d, cards: c, from: 0, reach: r, view: v, m: mm, sp: s };
                if (!best && (tries === 6 || r === Infinity)) best = { drawn: d, cards: c, from: 0, reach: r, view: v, m: mm, sp: s };
                if (left >= 0 && (left < 0.02 * level.budget || r <= floor)) break;
                // from the estimate of the wood drawn now (the estimate and the mesh differ), by what was over or left
                woodBudget = red.woodTriangles(level, d) + (left < 0 ? 1.1 * left - 20 : 0.9 * left);
            }
            ({ drawn, cards, reach, view, m, sp } = best!);
            if (triangles(m) > level.budget) notes.push(`LOD${l}: ${triangles(m)} triangles, over its budget of ${level.budget}.`);
            from = all.length; all.push(...cards);
            floor = reach;
        }
        last = { drawn, cards, from, reach };
        const woodM = drawn.reduce((s, d, i) => d ? s + S.tree.branches[i]!.nodes[S.tree.branches[i]!.nodes.length - 1]!.along : s, 0);
        reduced.push({ reachM: reach, branches: drawn.filter(Boolean).length, woodM, omittedWoodM: grownWoodM - woodM, cards: cards.length,
            leafAreaM2: cards.reduce((s, c) => s + cardLeafArea(sprites[c.sprite]!, c.len), 0), grownLeafAreaM2: red.areaM2 });
        own.push({ view, sp, from });
        out.push(m);
    });
    sk.cards = all;
    if (spans) {
        const indexOf = new Map(skeletonBranches(sk).map((b, i) => [b, i])), n = indexOf.size;
        own.forEach(({ view, sp, from }, l) => {
            const full: TreeSpans = { wood: new Array(2 * n).fill(0), cards: new Array(2 * all.length).fill(0), rings: new Array(4 * n).fill(0) };
            skeletonBranches(view).forEach((b, vi) => {
                const fi = indexOf.get(b)!;
                for (let k = 0; k < 2; k++) full.wood[2 * fi + k] = sp!.wood[2 * vi + k]!;
                for (let k = 0; k < 4; k++) full.rings[4 * fi + k] = sp!.rings[4 * vi + k]!;
            });
            view.cards.forEach((_, ci) => { for (let k = 0; k < 2; k++) full.cards[2 * (from + ci) + k] = sp!.cards[2 * ci + k]!; });
            Object.assign(spans[l]!, full);
        });
    }
    return out;
}

export const triangles = (mesh: TreeMesh): number => (mesh.bark.length + mesh.leaves.length) / 3;
