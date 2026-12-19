// Exact port of packages/trees/simulator/sag.ts with zero inner-loop allocations.
use std::f64::consts::PI;

use crate::stem::StemNode;

const G: f64 = 9.81;
const DEG: f64 = PI / 180.0;
const STRIDE: usize = 12;
const IDENTITY: [f64; 12] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0];

#[derive(Clone, Copy)]
pub struct SagNumbers {
    pub stiffness_gpa: f64,
    pub wood_kg_m3: f64,
    pub needle_kg_m2: f64,
    pub creep: f64,
    pub right_part: f64,
    pub right_years: f64,
    pub least_radius_m: f64,
}

#[derive(Clone, Copy)]
pub struct LeafNumbers {
    pub years_kept: f64,
    pub area_per_m: f64,
    pub area_per_shoot: f64,
}

#[inline]
pub fn needle_part(shoot_age: i32, years_kept: f64) -> f64 {
    let a = shoot_age as f64;
    if a < years_kept - 1.0 {
        1.0
    } else if a < years_kept {
        0.5
    } else {
        0.0
    }
}

pub trait SagBud {
    fn node(&self) -> usize;
    fn transform(&mut self, m: &[f64]);
}

pub trait SagAxis {
    type Bud: SagBud;
    fn parent(&self) -> i32;
    fn from_node(&self) -> usize;
    fn died(&self) -> Option<i32>;
    fn growing(&self) -> bool;
    fn set_deg(&self) -> Option<f64>;
    fn nodes(&self) -> &[StemNode];
    fn nodes_mut(&mut self) -> &mut [StemNode];
    fn held_mut(&mut self) -> &mut Vec<f64>;
    fn dir(&self) -> [f64; 3];
    fn set_dir(&mut self, d: [f64; 3]);
    fn buds_mut(&mut self) -> &mut [Self::Bud];
}

#[inline]
fn rotation_cs(x: f64, y: f64, z: f64, c: f64, s: f64) -> [f64; 9] {
    let v = 1.0 - c;
    [
        c + x * x * v,     x * y * v - z * s, x * z * v + y * s,
        x * y * v + z * s, c + y * y * v,     y * z * v - x * s,
        x * z * v - y * s, y * z * v + x * s, c + z * z * v,
    ]
}

#[inline]
fn rotation(x: f64, y: f64, z: f64, angle: f64) -> [f64; 9] {
    let (s, c) = if angle.abs() <= 0.05 {
        let a2 = angle * angle;
        (
            angle * (1.0 - a2 * (1.0 / 6.0 - a2 * (1.0 / 120.0 - a2 / 5040.0))),
            1.0 - a2 * (0.5 - a2 * (1.0 / 24.0 - a2 / 720.0)),
        )
    } else {
        (angle.sin(), angle.cos())
    };
    rotation_cs(x, y, z, c, s)
}

#[inline]
fn then(m: &mut [f64], o: usize, r: &[f64; 9], ax: f64, ay: f64, az: f64) {
    let q0 = m[o];
    let q1 = m[o + 1];
    let q2 = m[o + 2];
    let q3 = m[o + 3];
    let q4 = m[o + 4];
    let q5 = m[o + 5];
    let q6 = m[o + 6];
    let q7 = m[o + 7];
    let q8 = m[o + 8];
    let tx = m[o + 9] - ax;
    let ty = m[o + 10] - ay;
    let tz = m[o + 11] - az;

    m[o]     = r[0] * q0 + r[1] * q3 + r[2] * q6;
    m[o + 1] = r[0] * q1 + r[1] * q4 + r[2] * q7;
    m[o + 2] = r[0] * q2 + r[1] * q5 + r[2] * q8;
    m[o + 9] = r[0] * tx + r[1] * ty + r[2] * tz + ax;

    m[o + 3]  = r[3] * q0 + r[4] * q3 + r[5] * q6;
    m[o + 4]  = r[3] * q1 + r[4] * q4 + r[5] * q7;
    m[o + 5]  = r[3] * q2 + r[4] * q5 + r[5] * q8;
    m[o + 10] = r[3] * tx + r[4] * ty + r[5] * tz + ay;

    m[o + 6]  = r[6] * q0 + r[7] * q3 + r[8] * q6;
    m[o + 7]  = r[6] * q1 + r[7] * q4 + r[8] * q7;
    m[o + 8]  = r[6] * q2 + r[7] * q5 + r[8] * q8;
    m[o + 11] = r[6] * tx + r[7] * ty + r[8] * tz + az;
}

#[inline]
pub fn place(m: &[f64], o: usize, p: [f64; 3]) -> [f64; 3] {
    [
        m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 9],
        m[o + 3] * p[0] + m[o + 4] * p[1] + m[o + 5] * p[2] + m[o + 10],
        m[o + 6] * p[0] + m[o + 7] * p[1] + m[o + 8] * p[2] + m[o + 11],
    ]
}

#[inline]
pub fn turn(m: &[f64], o: usize, d: [f64; 3]) -> [f64; 3] {
    [
        m[o] * d[0] + m[o + 1] * d[1] + m[o + 2] * d[2],
        m[o + 3] * d[0] + m[o + 4] * d[1] + m[o + 5] * d[2],
        m[o + 6] * d[0] + m[o + 7] * d[1] + m[o + 8] * d[2],
    ]
}

pub struct SagScratch {
    carried: Vec<f64>,
    m: Vec<f64>,
    bent: Vec<f64>,
    moves: Vec<f64>,
    moved: Vec<u8>,
}

impl SagScratch {
    pub fn new() -> Self {
        Self {
            carried: Vec::new(),
            m: Vec::new(),
            bent: Vec::new(),
            moves: Vec::new(),
            moved: Vec::new(),
        }
    }

    fn compute_moments<A: SagAxis>(
        carried: &mut Vec<f64>,
        out: &mut Vec<f64>,
        axes: &[A],
        firsts: &[usize],
        n: &SagNumbers,
        leaves: &LeafNumbers,
        radii: &[f64],
        year: i32,
    ) {
        let total = firsts[axes.len()];
        carried.clear();
        carried.resize(3 * total, 0.0);
        out.clear();
        out.resize(2 * total, 0.0);

        let wood_pi = n.wood_kg_m3 * PI;

        for i in (1..axes.len()).rev() {
            let a = &axes[i];
            let nodes = a.nodes();
            let base = firsts[i];
            let live = a.died().is_none();
            let mut w = 0.0f64;
            let mut sx = 0.0f64;
            let mut sy = 0.0f64;

            for k in (0..nodes.len()).rev() {
                let p = nodes[k].p;
                let at = base + k;
                let rk = radii[at];
                let grounded = p[2] <= rk + 1e-6;
                if grounded {
                    w = 0.0;
                    sx = 0.0;
                    sy = 0.0;
                }
                out[2 * at] = -G * (sy - w * p[1]);
                out[2 * at + 1] = G * (sx - w * p[0]);
                if k == 0 {
                    break;
                }
                let q = nodes[k - 1].p;
                let length_m = nodes[k].along - nodes[k - 1].along;
                let rm = (rk + radii[at - 1]) * 0.5;
                let needles = if live {
                    needle_part(year - nodes[k].year, leaves.years_kept)
                        * (leaves.area_per_shoot + leaves.area_per_m * length_m)
                } else {
                    0.0
                };
                let kg = wood_pi * rm * rm * length_m + n.needle_kg_m2 * needles;
                if grounded {
                    w += kg;
                    sx += kg * (p[0] + q[0]) * 0.5;
                    sy += kg * (p[1] + q[1]) * 0.5;
                } else {
                    let c3 = 3 * at;
                    w += kg + carried[c3];
                    sx += kg * (p[0] + q[0]) * 0.5 + carried[c3 + 1];
                    sy += kg * (p[1] + q[1]) * 0.5 + carried[c3 + 2];
                }
            }
            let parent = a.parent();
            if parent >= 0 {
                let to = 3 * (firsts[parent as usize] + a.from_node());
                carried[to] += w;
                carried[to + 1] += sx;
                carried[to + 2] += sy;
            }
        }
    }

    pub fn sag_year<A: SagAxis>(
        &mut self,
        axes: &mut [A],
        firsts: &[usize],
        n: &SagNumbers,
        leaves: &LeafNumbers,
        radii: &[f64],
        set_deg: f64,
        year: i32,
    ) {
        let n_axes = axes.len();
        let total = firsts[n_axes];
        Self::compute_moments(&mut self.carried, &mut self.m, axes, firsts, n, leaves, radii, year);

        let e_pi_4 = n.stiffness_gpa * 1e9 * PI * 0.25;
        let need_moves = STRIDE * total;
        if self.moves.len() < need_moves {
            self.moves.resize(need_moves, 0.0);
        }
        self.moved.resize(total, 0);
        self.moved[..total].fill(0);

        let mut any_moved = false;
        let has_right = n.right_part > 0.0;

        for i in 1..n_axes {
            let base = firsts[i];
            let a = &mut axes[i];
            let parent = a.parent();
            let from_node = a.from_node();
            let nodes_len = a.nodes().len();
            let last = nodes_len - 1;
            let bends = a.died().is_none();

            let mut going = if parent == 0 {
                false
            } else {
                let from = firsts[parent as usize] + from_node;
                if self.moved[from] == 1 {
                    let src = STRIDE * from;
                    let dst = STRIDE * base;
                    self.moves.copy_within(src..src + STRIDE, dst);
                    true
                } else {
                    false
                }
            };
            if !going && !bends {
                continue;
            }
            if bends {
                let held = a.held_mut();
                if held.len() < 2 * nodes_len {
                    held.resize(2 * nodes_len, 0.0);
                }
            }
            self.moved[base] = if going { 1 } else { 0 };

            let rights = bends && has_right && a.growing();
            let aim = a.set_deg().unwrap_or(set_deg) * DEG;

            let mut q = a.nodes()[0].p;
            if going {
                a.nodes_mut()[0].p = place(&self.moves, STRIDE * base, q);
            }

            for k in 1..=last {
                let o = STRIDE * (base + k);
                if going {
                    self.moves.copy_within(o - STRIDE..o, o);
                }
                let node = a.nodes()[k];
                let p = node.p;
                let prev_along = a.nodes()[k - 1].along;

                if bends {
                    let at = 2 * (base + k);
                    let held = a.held_mut();
                    let dx = (self.m[at - 2] + self.m[at]) * 0.5 - held[2 * k];
                    let dy = (self.m[at - 1] + self.m[at + 1]) * 0.5 - held[2 * k + 1];
                    let size2 = dx * dx + dy * dy;
                    if size2 > 0.0 {
                        let size = size2.sqrt();
                        let rm = n.least_radius_m.max((radii[base + k] + radii[base + k - 1]) * 0.5);
                        let length_m = node.along - prev_along;
                        let rm2 = rm * rm;
                        let bend = n.creep * size * length_m / (e_pi_4 * rm2 * rm2);
                        if bend > 1e-11 {
                            if !going {
                                self.moves[o..o + STRIDE].copy_from_slice(&IDENTITY);
                            }
                            let inv_size = 1.0 / size;
                            let [x, y, z] = if going {
                                turn(&self.moves, o, [dx * inv_size, dy * inv_size, 0.0])
                            } else {
                                [dx * inv_size, dy * inv_size, 0.0]
                            };
                            let [ax, ay, az] = if going {
                                turn(&self.moves, o, [p[0] - q[0], p[1] - q[1], p[2] - q[2]])
                            } else {
                                [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
                            };
                            let alen = (ax * ax + ay * ay + az * az).sqrt();
                            let u = (-az / alen).clamp(-1.0, 1.0);
                            let cos_limit = if x * ay - y * ax < 0.0 { u } else { -u };
                            let (c_rot, s_rot) = if bend < PI {
                                let (sb, cb) = if bend <= 0.05 {
                                    let b2 = bend * bend;
                                    (
                                        bend * (1.0 - b2 * (1.0 / 6.0 - b2 * (1.0 / 120.0 - b2 / 5040.0))),
                                        1.0 - b2 * (0.5 - b2 * (1.0 / 24.0 - b2 / 720.0)),
                                    )
                                } else {
                                    (bend.sin(), bend.cos())
                                };
                                if cb > cos_limit {
                                    (cb, sb)
                                } else {
                                    (cos_limit, (1.0 - cos_limit * cos_limit).max(0.0).sqrt())
                                }
                            } else {
                                (cos_limit, (1.0 - cos_limit * cos_limit).max(0.0).sqrt())
                            };
                            let [fx, fy, fz] = if going { place(&self.moves, o, q) } else { q };
                            let r = rotation_cs(x, y, z, c_rot, s_rot);
                            then(&mut self.moves, o, &r, fx, fy, fz);
                            going = true;
                        }
                    }
                }

                if rights && ((year - node.year) as f64) < n.right_years && n.right_part > 0.0 {
                    let [fx, fy, fz] = if going { place(&self.moves, o, q) } else { q };
                    let [tx, ty, tz] = if going { place(&self.moves, o, p) } else { p };
                    let dx = tx - fx;
                    let dy = ty - fy;
                    let flat = (dx * dx + dy * dy).sqrt();
                    if flat > 1e-9 {
                        let angle = n.right_part * (flat.atan2(tz - fz) - aim);
                        if angle.abs() > 1e-11 {
                            if !going {
                                self.moves[o..o + STRIDE].copy_from_slice(&IDENTITY);
                            }
                            let r = rotation(dy / flat, -dx / flat, 0.0, angle);
                            then(&mut self.moves, o, &r, fx, fy, fz);
                            going = true;
                        }
                    }
                }

                let floor = radii[base + k];
                let z_now = if going {
                    self.moves[o + 6] * p[0] + self.moves[o + 7] * p[1] + self.moves[o + 8] * p[2] + self.moves[o + 11]
                } else {
                    p[2]
                };
                if z_now < floor - 1e-9 {
                    if !going {
                        self.moves[o..o + STRIDE].copy_from_slice(&IDENTITY);
                    }
                    let [fx, fy, fz] = place(&self.moves, o, q);
                    let [tx, ty, tz] = place(&self.moves, o, p);
                    let dx = tx - fx;
                    let dy = ty - fy;
                    let dz = tz - fz;
                    let len = (dx * dx + dy * dy + dz * dz).sqrt();
                    let (mut hx, mut hy) = if (dx * dx + dy * dy).sqrt() > 0.01 * len {
                        (dx, dy)
                    } else {
                        (p[0] - q[0], p[1] - q[1])
                    };
                    let mut h = (hx * hx + hy * hy).sqrt();
                    if h == 0.0 { h = 1.0; }
                    hx /= h;
                    hy /= h;
                    let up = ((floor - fz) / len).clamp(-1.0, 1.0);
                    let across = (1.0 - up * up).sqrt();
                    let ex = hx * across * len;
                    let ey = hy * across * len;
                    let ez = up * len;
                    let mut x = dy * ez - dz * ey;
                    let mut y = dz * ex - dx * ez;
                    let mut z = dx * ey - dy * ex;
                    let size = (x * x + y * y + z * z).sqrt();
                    if size > 1e-12 {
                        x /= size;
                        y /= size;
                        z /= size;
                        let angle = ((dx * ex + dy * ey + dz * ez) / (len * len)).clamp(-1.0, 1.0).acos();
                        let r = rotation(x, y, z, angle);
                        then(&mut self.moves, o, &r, fx, fy, fz);
                        going = true;
                    }
                }

                q = p;
                if going {
                    self.moved[base + k] = 1;
                    any_moved = true;
                    a.nodes_mut()[k].p = place(&self.moves, o, p);
                }
            }

            if self.moved[base + last] == 1 {
                let d = a.dir();
                a.set_dir(turn(&self.moves, STRIDE * (base + last), d));
            }
            for b in a.buds_mut() {
                let bn = b.node();
                if self.moved[base + bn] == 1 {
                    let o = STRIDE * (base + bn);
                    b.transform(&self.moves[o..o + STRIDE]);
                }
            }
        }

        // Update held moments to the bent shape
        let src = if any_moved {
            Self::compute_moments(&mut self.carried, &mut self.bent, axes, firsts, n, leaves, radii, year);
            &self.bent
        } else {
            &self.m
        };
        for i in 1..n_axes {
            if axes[i].died().is_some() {
                continue;
            }
            let at = 2 * firsts[i];
            let held = axes[i].held_mut();
            let mut k = 1usize;
            while 2 * k < held.len() {
                held[2 * k] = (src[at + 2 * k - 2] + src[at + 2 * k]) * 0.5;
                held[2 * k + 1] = (src[at + 2 * k - 1] + src[at + 2 * k + 1]) * 0.5;
                k += 1;
            }
        }
    }
}
