// Exact port of packages/trees/simulator/light.ts with reused scratch buffers, active z-range, cell caching, and wasm32 SIMD.
use std::f64::consts::{FRAC_PI_2, PI, TAU};

use crate::fast_math::fast_exp_neg4_f64;

const NEAREST_M: f64 = 1.0;
const NEIGHBOUR_CROWN: f64 = 0.45;
const NEIGHBOUR_FILL: f64 = 1.5;

const AZIMUTHS: [f64; 2] = [PI / 8.0, 3.0 * PI / 8.0];
const SLOPES: [f64; 2] = [0.5, 0.87];

#[derive(Clone, Copy)]
pub struct LightNumbers {
    pub min: f64,
    pub min_of_best: f64,
    pub extinction: f64,
    pub cell_m: f64,
}

#[derive(Clone, Copy)]
pub struct Neighbours {
    pub from_year: i32,
    pub to_year: i32, // i32::MAX if unset
    pub has_towards: bool,
    pub towards_deg: f64,
    pub has_width: bool,
    pub width_deg: f64,
    pub shade: f64,
    pub apart: f64,
    pub height: f64,
}

#[derive(Clone, Copy)]
pub struct Canopy {
    pub top_m: f64,
    pub base_m: f64,
    pub from_m: f64,
    pub shade: f64,
    pub towards: f64,
    pub half: f64,
}

pub fn canopies(all: &[Neighbours], year: i32, site_m: f64, out: &mut Vec<Canopy>) {
    out.clear();
    for n in all {
        if n.from_year <= year && year <= n.to_year && n.shade > 0.0 {
            let top_m = site_m * n.height;
            let width_deg = if n.has_width {
                n.width_deg
            } else if !n.has_towards {
                360.0
            } else {
                180.0
            };
            out.push(Canopy {
                top_m,
                base_m: top_m * (1.0 - NEIGHBOUR_CROWN),
                from_m: NEAREST_M.max(top_m * n.apart * 0.5),
                shade: n.shade,
                towards: if n.has_towards { n.towards_deg * PI / 180.0 } else { 0.0 },
                half: width_deg * 0.5 * PI / 180.0,
            });
        }
    }
}

#[inline]
pub fn through_neighbours(list: &[Canopy], x: f64, y: f64, z: f64, quarter: usize) -> f64 {
    if list.is_empty() {
        return 1.0;
    }
    let mut sum = 0.0;
    let rr = x * x + y * y;
    let q_base = (quarter as f64) * FRAC_PI_2;
    for &az in &AZIMUTHS {
        let a = q_base + az;
        let ux = a.cos();
        let uy = a.sin();
        let along = x * ux + y * uy;
        for &slope in &SLOPES {
            let mut light = 1.0;
            for c in list {
                if z >= c.top_m {
                    continue;
                }
                if c.half < PI {
                    let off = ((((a - c.towards + PI) % TAU) + TAU) % TAU - PI).abs();
                    if off > c.half {
                        continue;
                    }
                }
                let fm2 = c.from_m * c.from_m;
                let out = if rr >= fm2 { 0.0 } else { -along + (along * along + fm2 - rr).sqrt() };
                let at = c.base_m.max(z + out / slope);
                if at < c.top_m {
                    light *= (1.0 - c.shade).powf(((c.top_m - at) / (c.top_m - c.base_m)).powf(NEIGHBOUR_FILL));
                }
            }
            sum += light;
        }
    }
    sum * 0.25
}

pub fn open_side(around: &[Canopy], height_m: f64) -> (f64, f64) {
    let l0 = through_neighbours(around, 0.0, 0.0, height_m * 0.5, 0);
    let l1 = through_neighbours(around, 0.0, 0.0, height_m * 0.5, 1);
    let l2 = through_neighbours(around, 0.0, 0.0, height_m * 0.5, 2);
    let l3 = through_neighbours(around, 0.0, 0.0, height_m * 0.5, 3);
    let sum = l0 + l1 + l2 + l3;
    let x = l0 - l1 - l2 + l3;
    let y = l0 + l1 - l2 - l3;
    let off = x.hypot(y) / sum;
    if off < 1e-9 {
        (0.0, 0.0)
    } else {
        (y.atan2(x) * 180.0 / PI, off.min(1.0))
    }
}

#[derive(Clone, Copy)]
pub struct LeafPiece {
    pub p: [f64; 3],
    pub area_m2: f64,
}

pub struct LightGrid {
    low: [i32; 3],
    size: [usize; 3],
    row: usize,
    layer: usize,
    z_first: usize,
    z_end: usize,
    cell_m: f64,
    inv_cell: f64,
    extinction: f64,
    has_around: bool,
    sums: Vec<f64>,
    inv_sq: Vec<f64>,
    depths: Vec<f32>,
    past: Vec<f32>,
}

impl LightGrid {
    pub fn new() -> Self {
        Self {
            low: [0; 3],
            size: [1; 3],
            row: 2,
            layer: 4,
            z_first: 0,
            z_end: 0,
            cell_m: 0.25,
            inv_cell: 4.0,
            extinction: 0.4,
            has_around: false,
            sums: Vec::new(),
            inv_sq: Vec::new(),
            depths: Vec::new(),
            past: Vec::new(),
        }
    }

    pub fn build(&mut self, leaves: &[LeafPiece], around: &[Canopy], n: &LightNumbers) {
        let c = n.cell_m;
        let inv_c = 1.0 / c;
        let mut low = [0i32; 3];
        let mut high = [0i32; 3];
        let mut min_lz = i32::MAX;
        let mut max_lz = i32::MIN;
        for l in leaves {
            let ix = (l.p[0] * inv_c).floor() as i32;
            let iy = (l.p[1] * inv_c).floor() as i32;
            let iz = (l.p[2] * inv_c).floor() as i32;
            if ix < low[0] { low[0] = ix; }
            if ix > high[0] { high[0] = ix; }
            if iy < low[1] { low[1] = iy; }
            if iy > high[1] { high[1] = iy; }
            if iz < low[2] { low[2] = iz; }
            if iz > high[2] { high[2] = iz; }
            if iz < min_lz { min_lz = iz; }
            if iz > max_lz { max_lz = iz; }
        }
        let nx = (high[0] - low[0] + 1) as usize;
        let ny = (high[1] - low[1] + 1) as usize;
        let nz = (high[2] - low[2] + 1) as usize;
        let row = nx + 1;
        let layer = row * (ny + 1);
        self.low = low;
        self.size = [nx, ny, nz];
        self.row = row;
        self.layer = layer;
        self.cell_m = c;
        self.inv_cell = inv_c;
        self.extinction = n.extinction;
        self.has_around = !around.is_empty();

        let (z_first, z_end) = if leaves.is_empty() {
            (0usize, 0usize)
        } else {
            ((min_lz - low[2]) as usize, (max_lz - low[2] + 1) as usize)
        };
        self.z_first = z_first;
        self.z_end = z_end;
        let active_nz = z_end - z_first;

        let sums_len = layer * active_nz;
        self.sums.clear();
        self.sums.resize(sums_len, 0.0f64);

        let ext_inv_c2 = n.extinction / (c * c);
        self.inv_sq.clear();
        self.inv_sq.reserve(nz + 2);
        self.inv_sq.push(0.0);
        for w in 1..=(nz + 1) {
            let wf = w as f64;
            self.inv_sq.push(ext_inv_c2 / (wf * wf));
        }

        for l in leaves {
            let i = ((l.p[0] * inv_c).floor() as i32 - low[0]) as usize;
            let j = ((l.p[1] * inv_c).floor() as i32 - low[1]) as usize;
            let k = ((l.p[2] * inv_c).floor() as i32 - low[2]) as usize - z_first;
            unsafe {
                *self.sums.get_unchecked_mut(k * layer + (j + 1) * row + i + 1) += l.area_m2;
            }
        }

        // 2D prefix sum per active z layer
        for k in 0..active_nz {
            let z_off = k * layer;
            for j in 1..=ny {
                let row_off = z_off + j * row;
                let prev_off = row_off - row;
                let mut line = 0.0f64;
                for i in 1..=nx {
                    let at = row_off + i;
                    unsafe {
                        line += *self.sums.get_unchecked(at);
                        *self.sums.get_unchecked_mut(at) = line + *self.sums.get_unchecked(prev_off + i);
                    }
                }
            }
        }

        let grid_pts = layer * (nz + 1) * 4;
        self.depths.clear();
        self.depths.resize(grid_pts, -1.0f32);
        if self.has_around {
            self.past.clear();
            self.past.resize(grid_pts, 0.0f32);
        }
    }

    #[inline]
    fn corner(&mut self, i: usize, j: usize, k: usize, around: &[Canopy]) -> usize {
        let row = self.row;
        let layer = self.layer;
        let at = (k * layer + j * row + i) * 4;
        if unsafe { *self.depths.get_unchecked(at) } >= 0.0 {
            return at;
        }
        let nx = self.size[0];
        let ny = self.size[1];
        let c = self.cell_m;
        let s = &self.sums;
        let inv_sq = &self.inv_sq;
        let z_first = self.z_first;
        let z_end = self.z_end;
        let start_l = k.max(z_first);

        let ii = i as isize;
        let jj = j as isize;
        let nxi = nx as isize;
        let nyi = ny as isize;

        #[cfg(target_arch = "wasm32")]
        let (s0, s1, s2, s3) = {
            use core::arch::wasm32::*;
            let mut acc01 = f64x2_splat(0.0);
            let mut acc23 = f64x2_splat(0.0);
            for l in start_l..z_end {
                let base = (l - z_first) * layer;
                if unsafe { *s.get_unchecked(base + layer - 1) } == 0.0 {
                    continue;
                }
                let wide = (l - k + 1) as isize;
                let west = (ii - wide).max(0) as usize;
                let east = (ii + wide).min(nxi) as usize;
                let south = base + (jj - wide).max(0) as usize * row;
                let mid = base + j * row;
                let north = base + (jj + wide).min(nyi) as usize * row;
                unsafe {
                    let per = f64x2_splat(*inv_sq.get_unchecked(wide as usize));
                    let ne = *s.get_unchecked(north + east);
                    let nm = *s.get_unchecked(north + i);
                    let nw = *s.get_unchecked(north + west);
                    let me = *s.get_unchecked(mid + east);
                    let mm = *s.get_unchecked(mid + i);
                    let mw = *s.get_unchecked(mid + west);
                    let se = *s.get_unchecked(south + east);
                    let sm = *s.get_unchecked(south + i);
                    let sw = *s.get_unchecked(south + west);
                    let q01 = f64x2(ne - nm - me + mm, nm - nw - mm + mw);
                    let q23 = f64x2(mm - mw - sm + sw, me - mm - se + sm);
                    acc01 = f64x2_add(acc01, f64x2_mul(per, q01));
                    acc23 = f64x2_add(acc23, f64x2_mul(per, q23));
                }
            }
            (
                f64x2_extract_lane::<0>(acc01),
                f64x2_extract_lane::<1>(acc01),
                f64x2_extract_lane::<0>(acc23),
                f64x2_extract_lane::<1>(acc23),
            )
        };

        #[cfg(not(target_arch = "wasm32"))]
        let (s0, s1, s2, s3) = {
            let mut s0 = 0.0f64;
            let mut s1 = 0.0f64;
            let mut s2 = 0.0f64;
            let mut s3 = 0.0f64;
            for l in start_l..z_end {
                let base = (l - z_first) * layer;
                if unsafe { *s.get_unchecked(base + layer - 1) } == 0.0 {
                    continue;
                }
                let wide = (l - k + 1) as isize;
                let west = (ii - wide).max(0) as usize;
                let east = (ii + wide).min(nxi) as usize;
                let south = base + (jj - wide).max(0) as usize * row;
                let mid = base + j * row;
                let north = base + (jj + wide).min(nyi) as usize * row;
                unsafe {
                    let per = *inv_sq.get_unchecked(wide as usize);
                    let ne = *s.get_unchecked(north + east);
                    let nm = *s.get_unchecked(north + i);
                    let nw = *s.get_unchecked(north + west);
                    let me = *s.get_unchecked(mid + east);
                    let mm = *s.get_unchecked(mid + i);
                    let mw = *s.get_unchecked(mid + west);
                    let se = *s.get_unchecked(south + east);
                    let sm = *s.get_unchecked(south + i);
                    let sw = *s.get_unchecked(south + west);
                    s0 += per * (ne - nm - me + mm);
                    s1 += per * (nm - nw - mm + mw);
                    s2 += per * (mm - mw - sm + sw);
                    s3 += per * (me - mm - se + sm);
                }
            }
            (s0, s1, s2, s3)
        };

        unsafe {
            *self.depths.get_unchecked_mut(at) = s0.max(0.0) as f32;
            *self.depths.get_unchecked_mut(at + 1) = s1.max(0.0) as f32;
            *self.depths.get_unchecked_mut(at + 2) = s2.max(0.0) as f32;
            *self.depths.get_unchecked_mut(at + 3) = s3.max(0.0) as f32;
        }

        if self.has_around {
            let x = ((i as i32) + self.low[0]) as f64 * c;
            let y = ((j as i32) + self.low[1]) as f64 * c;
            let z = ((k as i32) + self.low[2]) as f64 * c;
            for q in 0..4 {
                self.past[at + q] = through_neighbours(around, x, y, z, q) as f32;
            }
        }
        at
    }

    #[inline]
    pub fn at(&mut self, p: [f64; 3], own: &[LeafPiece], around: &[Canopy]) -> f64 {
        let inv_c = self.inv_cell;
        let c = self.cell_m;
        let x0 = (p[0] * inv_c - self.low[0] as f64).clamp(0.0, self.size[0] as f64);
        let x1 = (p[1] * inv_c - self.low[1] as f64).clamp(0.0, self.size[1] as f64);
        let x2 = (p[2] * inv_c - self.low[2] as f64).clamp(0.0, self.size[2] as f64);

        let c0 = (x0.floor() as usize).min(self.size[0] - 1);
        let c1 = (x1.floor() as usize).min(self.size[1] - 1);
        let c2 = (x2.floor() as usize).min(self.size[2] - 1);
        let p0 = x0 - c0 as f64;
        let p1 = x1 - c1 as f64;
        let p2 = x2 - c2 as f64;

        let mut d0 = 0.0f64;
        let mut d1 = 0.0f64;
        let mut d2 = 0.0f64;
        let mut d3 = 0.0f64;
        let mut pa0 = 0.0f64;
        let mut pa1 = 0.0f64;
        let mut pa2 = 0.0f64;
        let mut pa3 = 0.0f64;

        let has_around = self.has_around;
        let wx = [1.0 - p0, p0];
        let wy = [1.0 - p1, p1];
        let wz = [1.0 - p2, p2];

        // Precompute own cell indices once outside the 8-corner loop
        let own_len = own.len();
        let ext = self.extinction;
        let mut own_cells = [(0i32, 0i32, 0i32, 0.0f64); 8];
        let fast_own = own_len <= 8;
        if fast_own {
            for (idx, o) in own.iter().enumerate() {
                own_cells[idx] = (
                    (o.p[0] * inv_c).floor() as i32 - self.low[0],
                    (o.p[1] * inv_c).floor() as i32 - self.low[1],
                    (o.p[2] * inv_c).floor() as i32 - self.low[2],
                    ext * o.area_m2 / (c * c),
                );
            }
        }

        for dz in 0..2usize {
            let wzz = wz[dz];
            if wzz == 0.0 { continue; }
            let k = c2 + dz;
            for dy in 0..2usize {
                let wyz = wy[dy] * wzz;
                if wyz == 0.0 { continue; }
                let j = c1 + dy;
                for dx in 0..2usize {
                    let w = wx[dx] * wyz;
                    if w == 0.0 { continue; }
                    let i = c0 + dx;
                    let at = self.corner(i, j, k, around);
                    unsafe {
                        d0 += w * (*self.depths.get_unchecked(at) as f64);
                        d1 += w * (*self.depths.get_unchecked(at + 1) as f64);
                        d2 += w * (*self.depths.get_unchecked(at + 2) as f64);
                        d3 += w * (*self.depths.get_unchecked(at + 3) as f64);
                        if has_around {
                            pa0 += w * (*self.past.get_unchecked(at) as f64);
                            pa1 += w * (*self.past.get_unchecked(at + 1) as f64);
                            pa2 += w * (*self.past.get_unchecked(at + 2) as f64);
                            pa3 += w * (*self.past.get_unchecked(at + 3) as f64);
                        }
                    }
                    if own_len > 0 {
                        let ii = i as i32;
                        let jj = j as i32;
                        let kk = k as i32;
                        if fast_own {
                            for &(cx, cy, cz, coeff) in &own_cells[..own_len] {
                                let ok = cz - kk;
                                if ok < 0 { continue; }
                                let oi = cx - ii;
                                let oj = cy - jj;
                                if oi > ok || oj > ok || oi < -ok - 1 || oj < -ok - 1 { continue; }
                                let sub = if ok == 0 {
                                    w * coeff
                                } else {
                                    let k1 = (ok + 1) as f64;
                                    w * coeff / (k1 * k1)
                                };
                                if oi >= 0 {
                                    if oj >= 0 { d0 -= sub; } else { d3 -= sub; }
                                } else if oj >= 0 {
                                    d1 -= sub;
                                } else {
                                    d2 -= sub;
                                }
                            }
                        } else {
                            for o in own {
                                let oi = (o.p[0] * inv_c).floor() as i32 - self.low[0] - ii;
                                let oj = (o.p[1] * inv_c).floor() as i32 - self.low[1] - jj;
                                let ok = (o.p[2] * inv_c).floor() as i32 - self.low[2] - kk;
                                if ok < 0 || oi > ok || oj > ok || oi < -ok - 1 || oj < -ok - 1 {
                                    continue;
                                }
                                let span = ((ok + 1) as f64) * c;
                                let sub = w * ext * o.area_m2 / (span * span);
                                if oi >= 0 {
                                    if oj >= 0 { d0 -= sub; } else { d3 -= sub; }
                                } else if oj >= 0 {
                                    d1 -= sub;
                                } else {
                                    d2 -= sub;
                                }
                            }
                        }
                    }
                }
            }
        }

        let e = fast_exp_neg4_f64(d0, d1, d2, d3);
        if has_around {
            (e[0] * pa0 + e[1] * pa1 + e[2] * pa2 + e[3] * pa3) * 0.25
        } else {
            (e[0] + e[1] + e[2] + e[3]) * 0.25
        }
    }
}
