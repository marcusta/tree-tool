// Exact port of packages/trees/simulator/stem.ts.
use std::f64::consts::PI;

use crate::rng::TreeRng;
use crate::site::BREAST_M;

const RAD: f64 = PI / 180.0;
const YOUNG_M: f64 = 6.0;
const TOP_LATE: f64 = 4.0;

#[derive(Clone, Copy)]
pub struct StemNumbers {
    pub year_spread: f64,
    pub year_memory: f64,
    pub girth_part: f64,
    pub taper_bend: f64,
    pub taper_butt: f64,
    pub taper_mid: f64,
    pub taper_top: f64,
    pub tip_m: f64,
    pub lean_max_deg: f64,
    pub lean_part: f64,
    pub turn_part: f64,
    pub wander_deg: f64,
}

#[derive(Clone, Copy)]
pub struct StemNode {
    pub year: i32,
    pub p: [f64; 3],
    pub along: f64,
}

#[derive(Clone, Copy)]
pub struct SideLight {
    pub from_year: i32,
    pub towards_deg: f64,
    pub asymmetry: f64,
}

pub struct StemState {
    pub tilt: [f64; 2],
    pub weather: f64,
}

impl StemState {
    pub fn new() -> Self {
        Self { tilt: [0.0, 0.0], weather: 0.0 }
    }
}

fn year_factor(state: &mut StemState, nodes_len: usize, n: &StemNumbers, weather: &mut TreeRng) -> f64 {
    let sd = (1.0 + n.year_spread * n.year_spread).ln().sqrt();
    state.weather = if nodes_len == 1 {
        weather.normal(sd)
    } else {
        n.year_memory * state.weather + (1.0 - n.year_memory * n.year_memory).sqrt() * weather.normal(sd)
    };
    (state.weather - sd * sd * 0.5).exp()
}

pub fn stem_year(
    nodes: &mut Vec<StemNode>,
    state: &mut StemState,
    n: &StemNumbers,
    site_m: f64,
    light: Option<(f64, f64)>, // (towards_deg, asymmetry)
    weather: &mut TreeRng,
    chance: &mut TreeRng,
) {
    let last = nodes[nodes.len() - 1];
    let shoot_m = site_m * year_factor(state, nodes.len(), n, weather);
    let (set, towards) = match light {
        Some((towards_deg, asymmetry)) => (n.lean_part * asymmetry * n.lean_max_deg * RAD, towards_deg * RAD),
        None => (0.0, 0.0),
    };
    let aim = [set * towards.cos(), set * towards.sin()];
    let wander = n.wander_deg * RAD;
    state.tilt[0] = state.tilt[0] + n.turn_part * (aim[0] - state.tilt[0]) + chance.normal(wander);
    state.tilt[1] = state.tilt[1] + n.turn_part * (aim[1] - state.tilt[1]) + chance.normal(wander);
    let angle = state.tilt[0].hypot(state.tilt[1]);
    let out = if angle > 0.0 { angle.sin() / angle } else { 0.0 };
    let dx = state.tilt[0] * out;
    let dy = state.tilt[1] * out;
    let dz = angle.cos();
    nodes.push(StemNode {
        year: last.year + 1,
        p: [last.p[0] + dx * shoot_m, last.p[1] + dy * shoot_m, last.p[2] + dz * shoot_m],
        along: last.along + shoot_m,
    });
}

#[inline]
fn open_girth_m(height_m: f64) -> f64 {
    ((height_m.ln() + 0.3449) / 0.9326).exp() / 100.0
}

#[derive(Clone, Copy)]
pub struct StemForm {
    pub tip_m: f64,
    pub length_m: f64,
    pub scale: f64,
    pub taper_bend: f64,
    pub taper_butt: f64,
    pub taper_mid: f64,
    pub taper_top: f64,
    pub denom_bend: f64,
}

impl StemForm {
    #[inline]
    fn curve(n: &StemNumbers, denom_bend: f64, along: f64, length: f64) -> f64 {
        let z = (along / length).clamp(0.0, 1.0);
        let x = (1.0 - z.sqrt()) / denom_bend;
        let power = if z < n.taper_bend {
            n.taper_mid + (n.taper_butt - n.taper_mid) * (1.0 - z / n.taper_bend)
        } else {
            n.taper_mid + (n.taper_top - n.taper_mid) * ((z - n.taper_bend) / (1.0 - n.taper_bend)).powf(TOP_LATE)
        };
        x.powf(power)
    }

    pub fn new(n: &StemNumbers, length_m: f64) -> Self {
        let denom_bend = 1.0 - n.taper_bend.sqrt();
        if length_m <= 0.0 {
            return Self {
                tip_m: n.tip_m,
                length_m: 0.0,
                scale: 0.0,
                taper_bend: n.taper_bend,
                taper_butt: n.taper_butt,
                taper_mid: n.taper_mid,
                taper_top: n.taper_top,
                denom_bend,
            };
        }
        let known = YOUNG_M.max(length_m);
        let scale = n.girth_part * open_girth_m(known) / Self::curve(n, denom_bend, BREAST_M, known) * (length_m / known);
        Self {
            tip_m: n.tip_m,
            length_m,
            scale,
            taper_bend: n.taper_bend,
            taper_butt: n.taper_butt,
            taper_mid: n.taper_mid,
            taper_top: n.taper_top,
            denom_bend,
        }
    }

    #[inline]
    pub fn at(&self, along_m: f64) -> f64 {
        if self.length_m <= 0.0 {
            return self.tip_m;
        }
        let z = (along_m / self.length_m).clamp(0.0, 1.0);
        let x = (1.0 - z.sqrt()) / self.denom_bend;
        let power = if z < self.taper_bend {
            self.taper_mid + (self.taper_butt - self.taper_mid) * (1.0 - z / self.taper_bend)
        } else {
            self.taper_mid
                + (self.taper_top - self.taper_mid) * ((z - self.taper_bend) / (1.0 - self.taper_bend)).powf(TOP_LATE)
        };
        self.tip_m.max(self.scale * x.powf(power))
    }
}
