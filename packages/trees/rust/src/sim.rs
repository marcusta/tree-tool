// Full tree simulator (exact port of grow.ts, branches.ts, shedding.ts) using flat SoA scratch buffers.
use std::f64::consts::{PI, TAU};

use crate::fast_math::{fast_exp_f64, fast_pow_f64};
use crate::girth::{compute_firsts, fork_radii, trunk_radii, GirthAxis, GirthNumbers};
use crate::light::{canopies, open_side, Canopy, LeafPiece, LightGrid, LightNumbers, Neighbours};
use crate::rng::{fnv_byte, fnv_bytes, fnv_finish, fnv_init, fnv_u32_dec, js_round, stream, TreeRng};
use crate::sag::{needle_part, place, turn, LeafNumbers, SagAxis, SagBud, SagNumbers, SagScratch};
use crate::site::{SiteHeight, BREAST_M};
use crate::stem::{stem_year, SideLight, StemForm, StemNode, StemNumbers, StemState};
use crate::vigour::{VigourAxis, VigourNumbers, VigourScratch};

const RAD: f64 = PI / 180.0;
pub const MOST_SHOOTS: i32 = 400_000;
const FULL_M: f64 = 0.02;
const SHORTEST: f64 = 0.25;
const LONGEST: f64 = 2.0;
const STUB_RADIUS_M: f64 = 0.003;
const RISEN: f64 = 0.3;
const BELOW_CROWN: f64 = 0.05;
const RISING_SET_DEG: f64 = 8.0;
const RISING_TURN_PART: f64 = 0.5;

#[inline]
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

#[inline]
fn unit(a: [f64; 3]) -> [f64; 3] {
    let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
    [a[0] / l, a[1] / l, a[2] / l]
}

#[inline]
fn blend(a: [f64; 3], s: f64, b: [f64; 3], t: f64) -> [f64; 3] {
    [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t]
}

#[inline]
fn between(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
}

#[derive(Clone, Copy)]
pub struct ShootNumbers {
    pub side_part: f64,
    pub side_part_sd: f64,
    pub year_spread: f64,
    pub follow_part: f64,
    pub least_m: f64,
    pub set_deg: f64,
    pub turn_part: f64,
    pub lift_deg: f64,
    pub wander_deg: f64,
}

#[derive(Clone, Copy)]
pub struct BudNumbers {
    pub per_whorl: Option<f64>,
    pub count_base: f64,
    pub count_per_m: f64,
    pub count_spread: f64,
    pub branch_part: f64,
    pub least_shoot_m: f64,
    pub zone_m: f64,
    pub leave_deg: f64,
    pub leave_deg_sd: f64,
    pub leave_at_m: f64,
    pub leave_per_m: f64,
    pub leave_most_deg: f64,
    pub turn_deg: f64,
    pub turn_deg_sd: f64,
    pub flank_part: f64,
    pub end_loss_part: f64,
    pub whorl_low: f64,
    pub whorl_high: f64,
}

#[derive(Clone, Copy)]
pub struct SheddingNumbers {
    pub years_to_death: f64,
    pub dead_years: f64,
    pub dead_spread: f64,
    pub stub_m: f64,
    pub stub_m_sd: f64,
}

#[derive(Clone, Copy)]
pub enum DamageKind {
    LimbBreak { count: usize, towards_deg: Option<f64> },
    TopBreak { lost_m: f64, tops: usize },
}

#[derive(Clone, Copy)]
pub struct Damage {
    pub year: i32,
    pub kind: DamageKind,
}

#[derive(Clone, Copy)]
pub struct Stub {
    pub along: f64,
    pub dir: [f64; 3],
    pub radius_m: f64,
    pub reach_m: f64,
    pub year: i32,
}

/// Immutable append-only ID segment so we never allocate Strings during simulation.
/// Slot 0 represents the stem ("").
#[derive(Clone, Copy)]
struct IdPart {
    prev: u32,
    year: i32,
    k: u16,
}

#[derive(Clone, Copy)]
pub struct Bud {
    id_hash: u32,
    id_prev: u32,
    id_year: i32,
    id_k: u16,
    node: usize,
    along: f64,
    p: [f64; 3],
    dir: [f64; 3],
    out: [f64; 3],
}

impl SagBud for Bud {
    #[inline]
    fn node(&self) -> usize {
        self.node
    }
    #[inline]
    fn transform(&mut self, m: &[f64]) {
        self.p = place(m, 0, self.p);
        self.dir = turn(m, 0, self.dir);
        self.out = turn(m, 0, self.out);
    }
}

pub struct Axis {
    id_slot: u32,
    id_hash: u32,
    parent: i32,
    from_node: usize,
    from_along: f64,
    order: i32,
    nodes: Vec<StemNode>,
    share: f64,
    growing: bool,
    idle: i32,
    short: i32,
    lead: f64,
    died: Option<i32>,
    falls: Option<i32>,
    rises: bool,
    set_deg: Option<f64>,
    held: Vec<f64>,
    /// Small flat vector of (node, scar_load) instead of HashMap.
    scars: Vec<(usize, f64)>,
    dir: [f64; 3],
    buds: Vec<Bud>,
    chance: TreeRng,
}

impl Axis {
    #[inline]
    fn length(&self) -> f64 {
        self.nodes[self.nodes.len() - 1].along
    }

    #[inline]
    fn add_scar(&mut self, node: usize, val: f64) {
        for entry in &mut self.scars {
            if entry.0 == node {
                entry.1 += val;
                return;
            }
        }
        self.scars.push((node, val));
    }
}

impl GirthAxis for Axis {
    #[inline] fn parent(&self) -> i32 { self.parent }
    #[inline] fn from_node(&self) -> usize { self.from_node }
    #[inline] fn nodes(&self) -> &[StemNode] { &self.nodes }
    #[inline] fn scars(&self) -> &[(usize, f64)] { &self.scars }
}

impl VigourAxis for Axis {
    #[inline] fn parent(&self) -> i32 { self.parent }
    #[inline] fn from_node(&self) -> usize { self.from_node }
    #[inline] fn from_along(&self) -> f64 { self.from_along }
    #[inline] fn nodes_len(&self) -> usize { self.nodes.len() }
    #[inline] fn lead(&self) -> f64 { self.lead }
    #[inline] fn set_lead(&mut self, v: f64) { self.lead = v; }
}

impl SagAxis for Axis {
    type Bud = Bud;
    #[inline] fn parent(&self) -> i32 { self.parent }
    #[inline] fn from_node(&self) -> usize { self.from_node }
    #[inline] fn died(&self) -> Option<i32> { self.died }
    #[inline] fn growing(&self) -> bool { self.growing }
    #[inline] fn set_deg(&self) -> Option<f64> { self.set_deg }
    #[inline] fn nodes(&self) -> &[StemNode] { &self.nodes }
    #[inline] fn nodes_mut(&mut self) -> &mut [StemNode] { &mut self.nodes }
    #[inline] fn held_mut(&mut self) -> &mut Vec<f64> { &mut self.held }
    #[inline] fn dir(&self) -> [f64; 3] { self.dir }
    #[inline] fn set_dir(&mut self, d: [f64; 3]) { self.dir = d; }
    #[inline] fn buds_mut(&mut self) -> &mut [Bud] { &mut self.buds }
}

pub struct SimConfig {
    pub seed: u32,
    pub weather_seed: u32,
    pub has_branches: bool,
    pub has_sag: bool,
    pub stem: StemNumbers,
    pub shoots: ShootNumbers,
    pub buds: BudNumbers,
    pub leaves: LeafNumbers,
    pub girth: GirthNumbers,
    pub light: LightNumbers,
    pub vigour: VigourNumbers,
    pub shedding: SheddingNumbers,
    pub sag: SagNumbers,
    pub site: SiteHeight,
    pub side_lights: Vec<SideLight>,
    pub neighbours: Vec<Neighbours>,
    pub damages: Vec<Damage>,
}

pub struct Snapshot {
    pub meta: [f64; 12],
    pub stem_f64: Vec<f64>,
    pub stem_year: Vec<i32>,
    pub br_i32: Vec<i32>,
    pub br_along: Vec<f64>,
    pub nodes_f64: Vec<f64>,
    pub nodes_year: Vec<i32>,
    pub ids_u8: Vec<u8>,
    pub whorls_f64: Vec<f64>,
    pub stubs_f64: Vec<f64>,
}

impl Snapshot {
    pub fn new() -> Self {
        Self {
            meta: [0.0; 12],
            stem_f64: Vec::new(),
            stem_year: Vec::new(),
            br_i32: Vec::new(),
            br_along: Vec::new(),
            nodes_f64: Vec::new(),
            nodes_year: Vec::new(),
            ids_u8: Vec::new(),
            whorls_f64: Vec::new(),
            stubs_f64: Vec::new(),
        }
    }
}

pub struct TreeSim {
    cfg: SimConfig,
    weather: TreeRng,
    leader_rng: TreeRng,
    stem_state: StemState,
    axes: Vec<Axis>,
    stubs: Vec<Stub>,
    born: Vec<(i32, i32)>, // (year, count)
    shoots: i32,
    turn: f64,
    age: i32,
    best_m: f64,
    trunk_m: Vec<f64>,
    id_arena: Vec<IdPart>,
    // Reused scratch buffers
    around: Vec<Canopy>,
    leaves_all: Vec<LeafPiece>,
    last_leaf_range: Vec<(usize, usize)>,
    light_grid: LightGrid,
    seen: Vec<f64>,
    lit: Vec<f64>,
    from_stem: Vec<f64>,
    reach_m: Vec<f64>,
    net: Vec<f64>,
    tips_in: Vec<f64>,
    buds_in: Vec<f64>,
    bud_offsets: Vec<usize>,
    firsts: Vec<usize>,
    radii: Vec<f64>,
    axis_loads: Vec<f64>,
    limbs_max: Vec<f64>,
    trunk_now: Vec<f64>,
    dying: Vec<u8>,
    left_net: Vec<f64>,
    alive: Vec<u8>,
    gone: Vec<u8>,
    place_idx: Vec<i32>,
    vigour_scratch: VigourScratch,
    sag_scratch: SagScratch,
    broken_buf: Vec<Bud>,
    id_stack: Vec<u32>,
}

#[inline]
fn factor_pre(rng: &mut TreeRng, sd: f64, half_sd2: f64) -> f64 {
    fast_exp_f64(rng.normal(sd) - half_sd2)
}

#[inline]
fn bud_count(n: &BudNumbers, shoot_m: f64, order: i32, u: f64) -> usize {
    if shoot_m < n.least_shoot_m {
        return 0;
    }
    if order == 0 {
        if let Some(pw) = n.per_whorl {
            return pw as usize;
        }
    }
    let v = u.clamp(1e-9, 1.0 - 1e-9);
    let count = n.count_base + n.count_per_m * shoot_m + n.count_spread * (v / (1.0 - v)).ln();
    if order == 0 {
        js_round(count).clamp(n.whorl_low, n.whorl_high) as usize
    } else {
        js_round(count * n.branch_part).clamp(0.0, n.whorl_high) as usize
    }
}

#[inline]
fn leave_angle(n: &BudNumbers, shoot_m: f64) -> f64 {
    n.leave_deg - (n.leave_per_m * (shoot_m - n.leave_at_m)).clamp(-n.leave_most_deg, n.leave_most_deg)
}

#[inline]
fn turned(dir: [f64; 3], set_deg: f64, turn_part: f64, wander_deg: f64, chance: &mut TreeRng) -> [f64; 3] {
    let slope = dir[2].clamp(-1.0, 1.0).acos();
    let flat = (dir[0] * dir[0] + dir[1] * dir[1]).sqrt();
    let next = slope + turn_part * (set_deg * RAD - slope);
    let aim = if flat < 1e-6 {
        dir
    } else {
        let sn = next.sin();
        [dir[0] / flat * sn, dir[1] / flat * sn, next.cos()]
    };
    let w = chance.normal3(wander_deg * RAD);
    unit([aim[0] + w[0], aim[1] + w[1], aim[2] + w[2]])
}

#[inline]
fn radius_at(nodes: &[StemNode], radii: &[f64], along_m: f64) -> f64 {
    let mut i_opt = None;
    for (idx, n) in nodes.iter().enumerate() {
        if n.along >= along_m {
            i_opt = Some(idx);
            break;
        }
    }
    match i_opt {
        None => radii[radii.len() - 1],
        Some(0) => radii[0],
        Some(i) => {
            let a = nodes[i - 1].along;
            let b = nodes[i].along;
            let t = if b > a { (along_m - a) / (b - a) } else { 1.0 };
            radii[i - 1] + (radii[i] - radii[i - 1]) * t
        }
    }
}

impl TreeSim {
    pub fn new(cfg: SimConfig) -> Self {
        let weather = stream(cfg.weather_seed, "weather");
        let leader_rng = stream(cfg.seed, "leader");
        let mut whorl_rng = stream(cfg.seed, "whorls");
        let turn = whorl_rng.uniform(0.0, TAU);
        let stem_axis = Axis {
            id_slot: 0,
            id_hash: fnv_init(cfg.seed),
            parent: -1,
            from_node: 0,
            from_along: 0.0,
            order: 0,
            nodes: vec![StemNode { year: 0, p: [0.0, 0.0, 0.0], along: 0.0 }],
            share: 1.0,
            growing: true,
            idle: 0,
            short: 0,
            lead: 1.0,
            died: None,
            falls: None,
            rises: false,
            set_deg: None,
            held: Vec::new(),
            scars: Vec::new(),
            dir: [0.0, 0.0, 1.0],
            buds: Vec::new(),
            chance: whorl_rng,
        };
        let mut id_arena = Vec::with_capacity(4096);
        id_arena.push(IdPart { prev: 0, year: 0, k: 0 }); // slot 0 = ""
        Self {
            cfg,
            weather,
            leader_rng,
            stem_state: StemState::new(),
            axes: vec![stem_axis],
            stubs: Vec::new(),
            born: Vec::new(),
            shoots: 0,
            turn,
            age: 0,
            best_m: 0.0,
            trunk_m: vec![0.0],
            id_arena,
            around: Vec::new(),
            leaves_all: Vec::new(),
            last_leaf_range: Vec::new(),
            light_grid: LightGrid::new(),
            seen: Vec::new(),
            lit: Vec::new(),
            from_stem: Vec::new(),
            reach_m: Vec::new(),
            net: Vec::new(),
            tips_in: Vec::new(),
            buds_in: Vec::new(),
            bud_offsets: Vec::new(),
            firsts: Vec::new(),
            radii: Vec::new(),
            axis_loads: Vec::new(),
            limbs_max: Vec::new(),
            trunk_now: Vec::new(),
            dying: Vec::new(),
            left_net: Vec::new(),
            alive: Vec::new(),
            gone: Vec::new(),
            place_idx: Vec::new(),
            vigour_scratch: VigourScratch::new(),
            sag_scratch: SagScratch::new(),
            broken_buf: Vec::new(),
            id_stack: Vec::new(),
        }
    }

    fn born_inc(&mut self, year: i32) {
        if let Some(last) = self.born.last_mut() {
            if last.0 == year {
                last.1 += 1;
                return;
            }
        }
        for entry in &mut self.born {
            if entry.0 == year {
                entry.1 += 1;
                return;
            }
        }
        self.born.push((year, 1));
    }

    fn born_get(&self, year: i32) -> i32 {
        for &(y, c) in &self.born {
            if y == year {
                return c;
            }
        }
        0
    }

    fn form_buds_for(axis: &Axis, buds_n: &BudNumbers, first_turn: f64, out: &mut Vec<Bud>) {
        out.clear();
        let node = axis.nodes.len() - 1;
        let end = axis.nodes[node];
        let start = axis.nodes[node - 1];
        let shoot_m = end.along - start.along;
        if shoot_m < buds_n.least_shoot_m {
            return;
        }
        let mut chance = fnv_finish(fnv_u32_dec(fnv_byte(axis.id_hash, b'@'), end.year as u32));
        let count = bud_count(buds_n, shoot_m, axis.order, chance.next());
        if count == 0 {
            return;
        }
        let zone = buds_n.zone_m.min(shoot_m / 3.0);
        let dir = axis.dir;
        let is_stem = axis.order == 0;
        let side = unit(if is_stem || dir[2].abs() > 0.999 {
            blend([1.0, 0.0, 0.0], 1.0, dir, -dir[0])
        } else {
            cross(dir, [0.0, 0.0, 1.0])
        });
        let top = cross(dir, side);
        let turn = if is_stem {
            first_turn - buds_n.turn_deg * RAD * (end.year as f64)
        } else {
            chance.uniform(0.0, TAU)
        };
        let flat = if is_stem { 1.0 } else { (1.0 - buds_n.flank_part).max(0.001) };
        let prefix_hash = {
            let h = if axis.id_slot == 0 {
                axis.id_hash
            } else {
                fnv_byte(axis.id_hash, b'/')
            };
            fnv_byte(fnv_u32_dec(h, end.year as u32), b'.')
        };
        let d_pos = between(start.p, end.p);
        let turn_sd = buds_n.turn_deg_sd * RAD;
        let count_f = count as f64;
        out.reserve(count);
        for k in 0..count {
            let at = turn + TAU * (k as f64) / count_f + chance.normal(turn_sd);
            let along = end.along - zone * chance.next();
            let frac = (along - start.along) / shoot_m;
            let p = blend(start.p, 1.0, d_pos, frac);
            let bud_out = unit(blend(side, at.cos(), top, at.sin() * flat));
            let id_hash = fnv_u32_dec(prefix_hash, k as u32);
            out.push(Bud {
                id_hash,
                id_prev: axis.id_slot,
                id_year: end.year,
                id_k: k as u16,
                node,
                along,
                p,
                dir,
                out: bud_out,
            });
        }
    }

    fn crown_vigour(&mut self, year: i32) {
        let n_axes = self.axes.len();
        let leaves_n = &self.cfg.leaves;
        let light_n = &self.cfg.light;
        let vigour_n = &self.cfg.vigour;

        // needlesOf
        self.leaves_all.clear();
        self.last_leaf_range.clear();
        self.last_leaf_range.reserve(n_axes);
        let inv_cell = 1.0 / light_n.cell_m;
        for a in &self.axes {
            let mut last_start = 0usize;
            let mut last_end = 0usize;
            if a.died.is_none() {
                let nodes = &a.nodes;
                let last_k = nodes.len() - 1;
                for k in (1..=last_k).rev() {
                    let pa = nodes[k - 1];
                    let pb = nodes[k];
                    let part = needle_part(year - pb.year, leaves_n.years_kept);
                    if part == 0.0 {
                        break;
                    }
                    let shoot_m = pb.along - pa.along;
                    let pieces = ((shoot_m * inv_cell).ceil() as usize).max(1);
                    let area_each = part * (leaves_n.area_per_shoot + leaves_n.area_per_m * shoot_m) / (pieces as f64);
                    let d = between(pa.p, pb.p);
                    if k == last_k {
                        last_start = self.leaves_all.len();
                    }
                    let inv_pieces = 1.0 / (pieces as f64);
                    for s in 0..pieces {
                        let frac = (s as f64 + 0.5) * inv_pieces;
                        self.leaves_all.push(LeafPiece {
                            p: [pa.p[0] + d[0] * frac, pa.p[1] + d[1] * frac, pa.p[2] + d[2] * frac],
                            area_m2: area_each,
                        });
                    }
                    if k == last_k {
                        last_end = self.leaves_all.len();
                    }
                }
            }
            self.last_leaf_range.push((last_start, last_end));
        }

        self.light_grid.build(&self.leaves_all, &self.around, light_n);

        // seen at tips
        self.seen.clear();
        self.seen.reserve(n_axes);
        self.lit.clear();
        for i in 0..n_axes {
            let a = &self.axes[i];
            if a.growing {
                let (ls, le) = self.last_leaf_range[i];
                let p = a.nodes[a.nodes.len() - 1].p;
                let v = self.light_grid.at(p, &self.leaves_all[ls..le], &self.around);
                self.seen.push(v);
                self.lit.push(v);
            } else {
                self.seen.push(0.0);
            }
        }

        let tenth_len = (self.lit.len() + 9) / 10; // ceil(len / 10)
        if tenth_len < self.lit.len() {
            self.lit.select_nth_unstable_by(tenth_len - 1, |a, b| {
                b.partial_cmp(a).unwrap_or(std::cmp::Ordering::Equal)
            });
        }
        let mut tenth_sum = 0.0;
        for &x in &self.lit[..tenth_len] {
            tenth_sum += x;
        }
        let best = tenth_sum / (tenth_len as f64);
        let least = light_n.min.max(light_n.min_of_best * best);

        // fromStem
        self.from_stem.clear();
        self.from_stem.resize(n_axes, 0.0);
        for i in 1..n_axes {
            let a = &self.axes[i];
            let base = if a.parent > 0 {
                let p = a.parent as usize;
                self.from_stem[p] - self.axes[p].length() + a.from_along
            } else {
                0.0
            };
            self.from_stem[i] = base + a.length();
        }

        // reachM
        self.reach_m.clear();
        self.reach_m.reserve(n_axes);
        for a in &self.axes {
            self.reach_m.push(a.length());
        }
        for i in (1..n_axes).rev() {
            let a = &self.axes[i];
            if a.growing || self.reach_m[i] > a.length() {
                let p = a.parent as usize;
                let candidate = a.from_along + self.reach_m[i];
                if candidate > self.reach_m[p] {
                    self.reach_m[p] = candidate;
                }
            }
        }

        // net & tips
        self.net.clear();
        self.net.reserve(n_axes);
        self.tips_in.clear();
        self.tips_in.reserve(n_axes);
        for i in 0..n_axes {
            let x = self.seen[i];
            if i == 0 {
                let n0 = x.max(best) - least;
                self.net.push(n0);
                self.tips_in.push(n0.max(0.0));
            } else if self.axes[i].growing {
                self.net.push(x - least - vigour_n.wood_per_m * self.from_stem[i]);
                self.tips_in.push((x - least).max(0.0));
            } else {
                self.net.push(0.0);
                self.tips_in.push(0.0);
            }
        }

        // buds light
        self.buds_in.clear();
        self.bud_offsets.clear();
        self.bud_offsets.reserve(n_axes + 1);
        self.bud_offsets.push(0);
        for i in 0..n_axes {
            let (ls, le) = self.last_leaf_range[i];
            let own = &self.leaves_all[ls..le];
            for b in &self.axes[i].buds {
                let v = (self.light_grid.at(b.p, own, &self.around) - least).max(0.0);
                self.buds_in.push(v);
            }
            self.bud_offsets.push(self.buds_in.len());
        }

        compute_firsts(&self.axes, &mut self.firsts);
        self.vigour_scratch.divide(
            &self.axes,
            &self.firsts,
            &self.tips_in,
            &self.buds_in,
            &self.bud_offsets,
            vigour_n.lambda,
        );
        self.vigour_scratch.compete(&mut self.axes, &self.reach_m, vigour_n);
    }

    fn branch_year(&mut self, slowed: f64) -> Result<(), String> {
        let shoots_n = self.cfg.shoots;
        let buds_n = self.cfg.buds;
        let power = self.cfg.vigour.power;
        let years_to_death = self.cfg.shedding.years_to_death as i32;

        let stem_len = self.axes[0].nodes.len();
        let tip = self.axes[0].nodes[stem_len - 1];
        let below = self.axes[0].nodes[stem_len - 2];
        let leader_m = tip.along - below.along;
        let year = tip.year;
        if leader_m < shoots_n.least_m {
            return Ok(());
        }

        let before = self.axes.len();
        let lift = shoots_n.lift_deg * (1.0 - 1.0 / slowed);
        let side_m = leader_m * slowed.powf(1.0 - shoots_n.follow_part);
        let pace = slowed.powf(shoots_n.follow_part);

        let shoot_sd = (1.0 + shoots_n.year_spread * shoots_n.year_spread).ln().sqrt();
        let shoot_half_sd2 = shoot_sd * shoot_sd * 0.5;
        let reach = |v: f64| -> f64 {
            if v > 0.0 { side_m * fast_pow_f64(v.min(1.0), power) } else { 0.0 }
        };
        let grows = |m: f64| -> f64 {
            if m * pace >= shoots_n.least_m && m > 0.0 { m.max(shoots_n.least_m) } else { 0.0 }
        };

        self.dying.clear();
        self.dying.resize(before, 0);
        self.left_net.clear();
        self.left_net.extend_from_slice(&self.net[..before]);

        for i in (1..before).rev() {
            let axis = &mut self.axes[i];
            if axis.died.is_some() {
                continue;
            }
            axis.short = if self.left_net[i] > 0.0 { 0 } else { axis.short + 1 };
            if axis.short >= years_to_death {
                self.dying[i] = 1;
            } else {
                let p = axis.parent as usize;
                self.left_net[p] += self.left_net[i];
            }
        }

        self.axes[0].dir = unit(between(below.p, tip.p));

        for i in 0..before {
            let mut end_lost = false;
            if i > 0 {
                let parent = self.axes[i].parent as usize;
                if self.dying[i] != 0 || self.dying[parent] != 0 {
                    self.dying[i] = 1;
                    self.axes[i].growing = false;
                    self.axes[i].buds.clear();
                    continue;
                }
            }

            std::mem::swap(&mut self.broken_buf, &mut self.axes[i].buds);
            self.axes[i].buds.clear();

            let axis_share = self.axes[i].share;
            let axis_order = self.axes[i].order;

            if i > 0 && self.axes[i].growing {
                let tip_v = self.vigour_scratch.out_tips[i];
                let axis = &mut self.axes[i];
                let shoot_m = if tip_v > 0.0 {
                    grows(reach(tip_v) * axis.share * factor_pre(&mut axis.chance, shoot_sd, shoot_half_sd2))
                } else {
                    // Preserve exact RNG stream state without computing log/cos/exp
                    axis.chance.next();
                    axis.chance.next();
                    0.0
                };
                end_lost = axis.chance.next() < buds_n.end_loss_part;
                if end_lost {
                    axis.growing = false;
                } else if shoot_m >= shoots_n.least_m && shoot_m > 0.0 {
                    axis.idle = 0;
                    let set_deg = if axis.rises {
                        RISING_SET_DEG
                    } else {
                        shoots_n.set_deg - lift * tip_v.min(1.0)
                    };
                    axis.set_deg = Some(set_deg);
                    let turn_part = if axis.rises { RISING_TURN_PART } else { shoots_n.turn_part };
                    axis.dir = turned(axis.dir, set_deg, turn_part, shoots_n.wander_deg, &mut axis.chance);
                    let last = axis.nodes[axis.nodes.len() - 1];
                    axis.nodes.push(StemNode {
                        year,
                        p: blend(last.p, 1.0, axis.dir, shoot_m),
                        along: last.along + shoot_m,
                    });
                    self.shoots += 1;
                } else {
                    axis.idle += 1;
                    axis.growing = axis.idle < years_to_death;
                }
            }

            let bud_base = self.bud_offsets[i];
            for k in 0..self.broken_buf.len() {
                let bud_v = self.vigour_scratch.out_buds[bud_base + k];
                if bud_v <= 0.0 {
                    continue;
                }
                let bud = self.broken_buf[k];
                let mut chance = fnv_finish(bud.id_hash);
                let part = (shoots_n.side_part + chance.normal(shoots_n.side_part_sd)).clamp(0.1, 1.0);
                let share = axis_share * if end_lost && k == 0 { 1.0 } else { part };
                let shoot_m = grows(reach(bud_v) * share * factor_pre(&mut chance, shoot_sd, shoot_half_sd2));
                if shoot_m < shoots_n.least_m || shoot_m <= 0.0 {
                    continue;
                }
                let angle = (leave_angle(&buds_n, shoot_m) + chance.normal(buds_n.leave_deg_sd)).clamp(5.0, 90.0) * RAD;
                let dir = blend(bud.dir, angle.cos(), bud.out, angle.sin());
                let id_slot = self.id_arena.len() as u32;
                self.id_arena.push(IdPart { prev: bud.id_prev, year: bud.id_year, k: bud.id_k });
                let mut nodes = Vec::with_capacity(4);
                nodes.push(StemNode { year: year - 1, p: bud.p, along: 0.0 });
                nodes.push(StemNode { year, p: blend(bud.p, 1.0, dir, shoot_m), along: shoot_m });
                self.shoots += 1;
                if i == 0 {
                    self.born_inc(year - 1);
                }
                self.axes.push(Axis {
                    id_slot,
                    id_hash: bud.id_hash,
                    parent: i as i32,
                    from_node: bud.node,
                    from_along: bud.along,
                    order: axis_order + 1,
                    nodes,
                    share,
                    growing: true,
                    idle: 0,
                    short: 0,
                    lead: 1.0,
                    died: None,
                    falls: None,
                    rises: false,
                    set_deg: None,
                    held: Vec::new(),
                    scars: Vec::new(),
                    dir,
                    buds: Vec::new(),
                    chance,
                });
            }
            self.broken_buf.clear();

            if self.shoots > MOST_SHOOTS {
                return Err(format!(
                    "More than {} shoots at {} years. These numbers let the branches multiply faster than shade takes them.",
                    MOST_SHOOTS, year
                ));
            }
        }

        let first_turn = self.turn;
        let mut temp_buds = Vec::new();
        for axis in &mut self.axes {
            if axis.growing && axis.nodes[axis.nodes.len() - 1].year == year {
                Self::form_buds_for(axis, &buds_n, first_turn, &mut temp_buds);
                std::mem::swap(&mut axis.buds, &mut temp_buds);
            }
        }
        Ok(())
    }

    fn compute_radii(&mut self) {
        compute_firsts(&self.axes, &mut self.firsts);
        fork_radii(&self.axes, &self.firsts, &self.cfg.girth, self.cfg.stem.tip_m, &mut self.radii, &mut self.axis_loads);
    }

    fn settle_dead(&mut self) {
        let n_axes = self.axes.len();
        self.alive.clear();
        self.alive.reserve(n_axes);
        for a in &self.axes {
            self.alive.push(if a.growing { 1 } else { 0 });
        }
        self.alive[0] = 1;
        for i in (1..n_axes).rev() {
            if self.alive[i] != 0 {
                let p = self.axes[i].parent as usize;
                self.alive[p] = 1;
            }
        }
        let sh = self.cfg.shedding;
        let age = self.age;
        for i in 0..n_axes {
            if self.alive[i] != 0 || self.axes[i].died.is_some() {
                continue;
            }
            let r0 = self.radii[self.firsts[i]];
            let thick = (2.0 * r0 / FULL_M).clamp(SHORTEST, LONGEST);
            let mut rng = fnv_finish(fnv_bytes(self.axes[i].id_hash, b"#falls"));
            let span = js_round(sh.dead_years * thick * (1.0 + rng.normal(sh.dead_spread)).max(0.2)).max(1.0) as i32;
            self.axes[i].died = Some(age);
            self.axes[i].falls = Some(age + span);
        }
    }

    fn thicken(&mut self) {
        let stem_len = self.axes[0].nodes.len();
        self.limbs_max.clear();
        self.limbs_max.resize(stem_len, 0.0);
        for i in 1..self.axes.len() {
            if self.axes[i].parent == 0 {
                let fn_idx = self.axes[i].from_node;
                let r0 = self.radii[self.firsts[i]];
                if r0 > self.limbs_max[fn_idx] {
                    self.limbs_max[fn_idx] = r0;
                }
            }
        }
        let stem_along = self.axes[0].nodes[stem_len - 1].along;
        let form = StemForm::new(&self.cfg.stem, stem_along);
        trunk_radii(&self.axes[0].nodes, &self.radii[0..stem_len], &form, &self.limbs_max, &mut self.trunk_now);
        let old_len = self.trunk_m.len();
        self.trunk_m.resize(stem_len, 0.0);
        for i in 0..stem_len {
            let old = if i < old_len { self.trunk_m[i] } else { 0.0 };
            self.trunk_m[i] = self.trunk_now[i].max(old);
        }
    }

    /// Drops marked axes (`self.gone[i] != 0`) and their descendants. Returns true if anything was dropped.
    fn drop_marked(&mut self) -> bool {
        let n_axes = self.axes.len();
        self.place_idx.clear();
        self.place_idx.resize(n_axes, 0);
        let sh = self.cfg.shedding;
        let age = self.age;

        let mut kept_count = 0i32;
        let mut any_dropped = false;

        for i in 0..n_axes {
            let parent = self.axes[i].parent;
            if i > 0 && (self.gone[i] != 0 || self.place_idx[parent as usize] == -1) {
                any_dropped = true;
                self.place_idx[i] = -1;
                self.shoots -= (self.axes[i].nodes.len() as i32) - 1;
                if self.place_idx[parent as usize] == -1 {
                    continue;
                }
                let radius_m = self.radii[self.firsts[i]];
                let node = self.axes[i].from_node;
                self.axes[parent as usize].add_scar(node, self.axis_loads[i]);
                if parent == 0 && radius_m >= STUB_RADIUS_M {
                    let a = self.axes[i].nodes[0].p;
                    let b = self.axes[i].nodes[1].p;
                    let l = self.axes[i].nodes[1].along;
                    let mut rng = fnv_finish(fnv_bytes(self.axes[i].id_hash, b"#stub"));
                    let out = ((2.0 * radius_m / FULL_M).min(1.0) * (sh.stub_m + rng.normal(sh.stub_m_sd))).max(0.005);
                    self.stubs.push(Stub {
                        along: self.axes[i].from_along,
                        dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l],
                        radius_m,
                        reach_m: self.trunk_m[node] + out,
                        year: age,
                    });
                }
            } else {
                self.place_idx[i] = kept_count;
                kept_count += 1;
            }
        }

        if !any_dropped {
            return false;
        }

        // Compact axes, radii, and firsts in place so surviving axes keep their exact radii without recomputing fork_radii
        let mut write = 0usize;
        let mut r_write = 0usize;
        for read in 0..n_axes {
            if self.place_idx[read] != -1 {
                let r_start = self.firsts[read];
                let r_end = self.firsts[read + 1];
                let r_len = r_end - r_start;
                if r_write != r_start {
                    self.radii.copy_within(r_start..r_end, r_write);
                }
                self.firsts[write] = r_write;
                r_write += r_len;

                if write != read {
                    self.axes.swap(write, read);
                    self.axis_loads[write] = self.axis_loads[read];
                }
                let p = self.axes[write].parent;
                if p >= 0 {
                    self.axes[write].parent = self.place_idx[p as usize];
                }
                write += 1;
            }
        }
        self.firsts[write] = r_write;
        self.firsts.truncate(write + 1);
        self.radii.truncate(r_write);
        self.axes.truncate(write);
        self.axis_loads.truncate(write);
        true
    }

    fn fall_dead(&mut self) -> bool {
        let n_axes = self.axes.len();
        self.gone.clear();
        self.gone.resize(n_axes, 0);
        let mut any = false;
        let age = self.age;
        for i in 1..n_axes {
            if let Some(f) = self.axes[i].falls {
                if f <= age {
                    self.gone[i] = 1;
                    any = true;
                }
            }
        }
        if any {
            self.drop_marked()
        } else {
            false
        }
    }

    fn break_wood(&mut self, d: Damage) -> Option<usize> {
        let n_axes = self.axes.len();
        match d.kind {
            DamageKind::LimbBreak { count, towards_deg } => {
                let side = towards_deg.map(|deg| deg * RAD);
                let mut limbs: Vec<usize> = Vec::new();
                for i in 1..n_axes {
                    let a = &self.axes[i];
                    if a.parent != 0 || a.died.is_some() {
                        continue;
                    }
                    if let Some(s) = side {
                        let p = a.nodes[0].p;
                        let q = a.nodes[1].p;
                        if (q[0] - p[0]) * s.cos() + (q[1] - p[1]) * s.sin() <= 0.0 {
                            continue;
                        }
                    }
                    limbs.push(i);
                }
                limbs.sort_by(|&i, &j| {
                    self.radii[self.firsts[j]]
                        .partial_cmp(&self.radii[self.firsts[i]])
                        .unwrap_or(std::cmp::Ordering::Equal)
                });
                limbs.truncate(count);
                if !limbs.is_empty() {
                    self.gone.clear();
                    self.gone.resize(n_axes, 0);
                    for idx in limbs {
                        self.gone[idx] = 1;
                    }
                    self.drop_marked();
                }
                None
            }
            DamageKind::TopBreak { lost_m, tops } => {
                let stem_nodes = &self.axes[0].nodes;
                let tip_along = stem_nodes[stem_nodes.len() - 1].along;
                let mut max_node: Option<usize> = None;
                for a in &self.axes[1..] {
                    if a.parent == 0 && a.growing && stem_nodes[a.from_node].along <= tip_along - lost_m {
                        max_node = Some(max_node.map_or(a.from_node, |m| m.max(a.from_node)));
                    }
                }
                let node = max_node?;
                let mut ring: Vec<usize> = Vec::new();
                for i in 1..n_axes {
                    let a = &self.axes[i];
                    if a.parent == 0 && a.growing && a.from_node == node {
                        ring.push(i);
                    }
                }
                ring.sort_by(|&a, &b| {
                    self.axes[b]
                        .from_along
                        .partial_cmp(&self.axes[a].from_along)
                        .unwrap_or(std::cmp::Ordering::Equal)
                });
                let next_orig_idx = ring[0];
                let next_id_slot = self.axes[next_orig_idx].id_slot;
                let rising_slots: Vec<u32> = ring
                    .iter()
                    .skip(1)
                    .take(tops.saturating_sub(1))
                    .map(|&idx| self.axes[idx].id_slot)
                    .collect();

                let lost = fast_pow_f64(self.trunk_m[node + 1], self.cfg.girth.fork);
                let cut = self.axes[next_orig_idx].from_along;

                self.gone.clear();
                self.gone.resize(n_axes, 0);
                for i in 1..n_axes {
                    let a = &self.axes[i];
                    if a.parent == 0 && (a.from_node > node || a.from_along > cut) {
                        self.gone[i] = 1;
                    }
                }
                self.drop_marked();

                let at = self.axes.iter().position(|a| a.id_slot == next_id_slot)?;
                self.stubs.retain(|s| s.along <= cut);

                let next_axis = self.axes.remove(at);
                // Re-index parents after removing `at`
                // First, children of `at` become children of 0 and have their order lowered
                let mut under = vec![false; self.axes.len()];
                for i in 1..self.axes.len() {
                    if self.axes[i].parent == at as i32 {
                        self.axes[i].parent = 0;
                        self.axes[i].from_node += node;
                        self.axes[i].from_along += cut;
                        self.axes[i].order -= 1;
                        under[i] = true;
                    } else {
                        if self.axes[i].parent > at as i32 {
                            self.axes[i].parent -= 1;
                        }
                        let p = self.axes[i].parent;
                        if p > 0 && under[p as usize] {
                            under[i] = true;
                            self.axes[i].order -= 1;
                        }
                    }
                }

                // Splice stem nodes
                let stem_node_year = self.axes[0].nodes[node].year;
                self.axes[0].nodes.truncate(node);
                self.axes[0].nodes.push(StemNode { year: stem_node_year, p: next_axis.nodes[0].p, along: cut });
                for x in &next_axis.nodes[1..] {
                    self.axes[0].nodes.push(StemNode { year: x.year, p: x.p, along: x.along + cut });
                }

                self.axes[0].scars.retain(|&(k, _)| k <= node);
                self.born.retain(|&(y, _)| y <= stem_node_year);
                self.axes[0].add_scar(node, lost);
                for &(k, scar) in &next_axis.scars {
                    self.axes[0].add_scar(k + node, scar);
                }
                self.axes[0].buds = next_axis
                    .buds
                    .into_iter()
                    .map(|mut b| {
                        b.node += node;
                        b.along += cut;
                        b
                    })
                    .collect();

                let slope = next_axis.dir[2].clamp(-1.0, 1.0).acos() * RISEN;
                let mut flat = next_axis.dir[0].hypot(next_axis.dir[1]);
                if flat == 0.0 { flat = 1.0; }
                self.stem_state.tilt = [next_axis.dir[0] / flat * slope, next_axis.dir[1] / flat * slope];

                for slot in rising_slots {
                    if let Some(a) = self.axes.iter_mut().find(|a| a.id_slot == slot) {
                        a.rises = true;
                        a.share = 1.0;
                    }
                }
                Some(node)
            }
        }
    }

    pub fn year(&mut self) -> Result<(), String> {
        let before_m = self.cfg.site.at(self.age as f64);
        self.age += 1;
        let age = self.age;

        canopies(&self.cfg.neighbours, age, before_m, &mut self.around);
        let mut told: Option<(f64, f64)> = None;
        for l in &self.cfg.side_lights {
            if l.from_year <= age {
                told = Some((l.towards_deg, l.asymmetry));
            }
        }
        let stem_light = match told {
            Some(t) => Some(t),
            None if !self.around.is_empty() => Some(open_side(&self.around, before_m)),
            None => None,
        };

        if self.cfg.has_branches {
            self.crown_vigour(age - 1);
        }

        let after_m = self.cfg.site.at(age as f64);
        let rose_m = after_m - before_m;
        stem_year(
            &mut self.axes[0].nodes,
            &mut self.stem_state,
            &self.cfg.stem,
            rose_m,
            stem_light,
            &mut self.weather,
            &mut self.leader_rng,
        );

        if !self.cfg.has_branches {
            return Ok(());
        }

        if rose_m > self.best_m {
            self.best_m = rose_m;
        }
        let slowed = if rose_m > 0.0 { self.best_m / rose_m } else { 1.0 };
        self.branch_year(slowed)?;

        self.compute_radii();
        self.settle_dead();
        self.thicken();

        self.fall_dead();

        let dmg_count = self.cfg.damages.len();
        for di in 0..dmg_count {
            let d = self.cfg.damages[di];
            if d.year == age {
                self.compute_radii();
                if let Some(broken) = self.break_wood(d) {
                    self.trunk_m.truncate(broken + 1);
                }
                self.compute_radii();
                self.settle_dead();
                self.thicken();
            }
        }

        // Filter overgrown stubs
        let stem_nodes = &self.axes[0].nodes;
        let trunk_m = &self.trunk_m;
        self.stubs.retain(|s| s.reach_m > radius_at(stem_nodes, trunk_m, s.along));

        if self.cfg.has_sag {
            self.sag_scratch.sag_year(
                &mut self.axes,
                &self.firsts,
                &self.cfg.sag,
                &self.cfg.leaves,
                &self.radii,
                self.cfg.shoots.set_deg,
                age,
            );
        }

        Ok(())
    }

    fn crown_node(&self) -> Option<usize> {
        if !self.cfg.has_branches {
            return None;
        }
        let n_axes = self.axes.len();
        let mut ends = vec![0i32; n_axes];
        for i in 1..n_axes {
            if self.axes[i].growing {
                ends[i] = 1;
            }
        }
        let stem_len = self.axes[0].nodes.len();
        let mut at = vec![0i32; stem_len];
        let mut all = 0i32;
        for i in (1..n_axes).rev() {
            let a = &self.axes[i];
            if a.parent > 0 {
                ends[a.parent as usize] += ends[i];
            } else if a.died.is_none() {
                at[a.from_node] += ends[i];
                all += ends[i];
            }
        }
        let limit = BELOW_CROWN * (all as f64);
        let mut below = 0i32;
        for (node, &n) in at.iter().enumerate() {
            if n == 0 {
                continue;
            }
            below += n;
            if (below as f64) > limit {
                return Some(node);
            }
        }
        None
    }

    fn write_id(&mut self, slot: u32, out: &mut Vec<u8>) {
        self.id_stack.clear();
        let mut cur = slot;
        while cur != 0 {
            self.id_stack.push(cur);
            cur = self.id_arena[cur as usize].prev;
        }
        for (idx, &s) in self.id_stack.iter().rev().enumerate() {
            if idx > 0 {
                out.push(b'/');
            }
            let part = self.id_arena[s as usize];
            write_dec(out, part.year as u32);
            out.push(b'.');
            write_dec(out, part.k as u32);
        }
    }

    pub fn snapshot(&mut self, snap: &mut Snapshot) {
        if self.cfg.has_branches {
            self.compute_radii();
        }
        let stem_len = self.axes[0].nodes.len();
        let tip = self.axes[0].nodes[stem_len - 1];
        let form = StemForm::new(&self.cfg.stem, tip.along);
        let years_kept = self.cfg.leaves.years_kept;
        let has_branches = self.cfg.has_branches;
        let age = self.age;

        // Stem nodes
        snap.stem_f64.clear();
        snap.stem_f64.reserve(stem_len * 6);
        snap.stem_year.clear();
        snap.stem_year.reserve(stem_len);
        let mut stem_radii_tmp = Vec::with_capacity(stem_len);
        for i in 0..stem_len {
            let n = self.axes[0].nodes[i];
            let r = if has_branches {
                if i < self.trunk_m.len() { self.trunk_m[i] } else { self.radii[i] }
            } else {
                form.at(n.along) * 0.5
            };
            stem_radii_tmp.push(r);
            let ndl = if i == 0 || !has_branches { 0.0 } else { needle_part(age - n.year, years_kept) };
            snap.stem_f64.push(n.p[0]);
            snap.stem_f64.push(n.p[1]);
            snap.stem_f64.push(n.p[2]);
            snap.stem_f64.push(n.along);
            snap.stem_f64.push(r);
            snap.stem_f64.push(ndl);
            snap.stem_year.push(n.year);
        }

        let dbh_m = if tip.along <= BREAST_M {
            0.0
        } else if has_branches {
            2.0 * radius_at(&self.axes[0].nodes, &stem_radii_tmp, BREAST_M)
        } else {
            form.at(BREAST_M)
        };

        let crown = self.crown_node();

        // Living counts per stem node
        let mut living = vec![0i32; stem_len];
        for a in &self.axes[1..] {
            if a.parent == 0 && a.died.is_none() {
                living[a.from_node] += 1;
            }
        }
        snap.whorls_f64.clear();
        for i in 0..stem_len {
            let n = self.axes[0].nodes[i];
            let b = self.born_get(n.year);
            if b > 0 {
                snap.whorls_f64.push(n.year as f64);
                snap.whorls_f64.push(n.along);
                snap.whorls_f64.push(b as f64);
                snap.whorls_f64.push(living[i] as f64);
            }
        }

        snap.stubs_f64.clear();
        snap.stubs_f64.reserve(self.stubs.len() * 7);
        for s in &self.stubs {
            snap.stubs_f64.push(s.along);
            snap.stubs_f64.push(s.dir[0]);
            snap.stubs_f64.push(s.dir[1]);
            snap.stubs_f64.push(s.dir[2]);
            snap.stubs_f64.push(s.radius_m);
            snap.stubs_f64.push(s.reach_m);
            snap.stubs_f64.push(s.year as f64);
        }

        // Branches
        let br_count = self.axes.len() - 1;
        let total_br_nodes: usize = self.axes[1..].iter().map(|a| a.nodes.len()).sum();
        snap.br_i32.clear();
        snap.br_i32.reserve(br_count * 8);
        snap.br_along.clear();
        snap.br_along.reserve(br_count);
        snap.nodes_f64.clear();
        snap.nodes_f64.reserve(total_br_nodes * 6);
        snap.nodes_year.clear();
        snap.nodes_year.reserve(total_br_nodes);
        snap.ids_u8.clear();

        let mut node_cursor = 0i32;
        for i in 1..self.axes.len() {
            let id_start = snap.ids_u8.len() as i32;
            let slot = self.axes[i].id_slot;
            self.write_id(slot, &mut snap.ids_u8);
            let id_len = (snap.ids_u8.len() as i32) - id_start;

            let a = &self.axes[i];
            let nlen = a.nodes.len();
            let base = self.firsts[i];
            snap.br_i32.push(a.parent - 1);
            snap.br_i32.push(a.order);
            snap.br_i32.push(if a.growing { 1 } else { 0 });
            snap.br_i32.push(a.died.unwrap_or(-1));
            snap.br_i32.push(node_cursor);
            snap.br_i32.push(nlen as i32);
            snap.br_i32.push(id_start);
            snap.br_i32.push(id_len);
            snap.br_along.push(a.from_along);

            let dead = a.died.is_some();
            for k in 0..nlen {
                let n = a.nodes[k];
                let ndl = if dead || k == 0 { 0.0 } else { needle_part(age - n.year, years_kept) };
                snap.nodes_f64.push(n.p[0]);
                snap.nodes_f64.push(n.p[1]);
                snap.nodes_f64.push(n.p[2]);
                snap.nodes_f64.push(n.along);
                snap.nodes_f64.push(self.radii[base + k]);
                snap.nodes_f64.push(ndl);
                snap.nodes_year.push(n.year);
            }
            node_cursor += nlen as i32;
        }

        snap.meta = [
            age as f64,
            tip.p[2],
            tip.along,
            dbh_m,
            if crown.is_some() { 1.0 } else { 0.0 },
            crown.map_or(0.0, |c| self.axes[0].nodes[c].along),
            stem_len as f64,
            br_count as f64,
            total_br_nodes as f64,
            (snap.whorls_f64.len() / 4) as f64,
            self.stubs.len() as f64,
            snap.ids_u8.len() as f64,
        ];
    }
}

#[inline]
fn write_dec(out: &mut Vec<u8>, mut n: u32) {
    let mut buf = [0u8; 10];
    let mut len = 0usize;
    loop {
        buf[len] = b'0' + (n % 10) as u8;
        len += 1;
        n /= 10;
        if n == 0 {
            break;
        }
    }
    while len > 0 {
        len -= 1;
        out.push(buf[len]);
    }
}
