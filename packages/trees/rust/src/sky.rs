// Exact port of skyField, skyExposure, and woodSkyShade from packages/trees/generator.ts.
use std::collections::HashMap;

use crate::fast_math::fast_exp_neg_f32;
use crate::rng::js_round;

const SKY_CELL: f64 = 0.3;
const SKY_RAYS: usize = 24;
const SKY_G: f64 = 0.35;
const SKY_FILL: f64 = 0.45;
const SKY_START: f64 = 0.3;
const SKY_STEP: f64 = 0.15;
const SKY_FULL: f64 = 0.6;
const WOOD_CELL: f64 = 0.15;

pub struct SkyField {
    lo: [f64; 3],
    nx: usize,
    ny: usize,
    nz: usize,
    grid: Vec<f32>,
    start_g: [[f64; 3]; SKY_RAYS],
    step_g: [[f64; 3]; SKY_RAYS],
    wood_cache: HashMap<(i32, i32, i32), f64>,
    empty: bool,
}

impl SkyField {
    /// `cards` packs 7 f64s per card: [px, py, pz, ax, ay, az, len].
    pub fn new(cards: &[f64]) -> Self {
        let count = cards.len() / 7;
        let mut start_g = [[0.0f64; 3]; SKY_RAYS];
        let mut step_g = [[0.0f64; 3]; SKY_RAYS];
        let inv_cell = 1.0 / SKY_CELL;
        for i in 0..SKY_RAYS {
            let u = (i as f64 + 0.5) / (SKY_RAYS as f64);
            let z = (1.0 - u).sqrt();
            let rr = u.sqrt();
            let az = (i as f64) * 2.39996;
            let dx = rr * az.cos();
            let dy = rr * az.sin();
            start_g[i] = [dx * SKY_START * inv_cell, dy * SKY_START * inv_cell, z * SKY_START * inv_cell];
            step_g[i] = [dx * SKY_STEP * inv_cell, dy * SKY_STEP * inv_cell, z * SKY_STEP * inv_cell];
        }

        if count == 0 {
            return Self {
                lo: [0.0; 3],
                nx: 1,
                ny: 1,
                nz: 1,
                grid: vec![0.0],
                start_g,
                step_g,
                wood_cache: HashMap::new(),
                empty: true,
            };
        }

        let mut lo = [f64::INFINITY; 3];
        let mut hi = [f64::NEG_INFINITY; 3];
        for c in 0..count {
            let o = c * 7;
            let px = cards[o];
            let py = cards[o + 1];
            let pz = cards[o + 2];
            let ax = cards[o + 3];
            let ay = cards[o + 4];
            let az = cards[o + 5];
            let len = cards[o + 6];
            let qx = px + ax * len;
            let qy = py + ay * len;
            let qz = pz + az * len;
            lo[0] = lo[0].min(px).min(qx);
            lo[1] = lo[1].min(py).min(qy);
            lo[2] = lo[2].min(pz).min(qz);
            hi[0] = hi[0].max(px).max(qx);
            hi[1] = hi[1].max(py).max(qy);
            hi[2] = hi[2].max(pz).max(qz);
        }
        for k in 0..3 {
            lo[k] -= 2.0 * SKY_CELL;
            hi[k] += 2.0 * SKY_CELL;
        }
        let nx = ((hi[0] - lo[0]) * inv_cell).ceil() as usize + 1;
        let ny = ((hi[1] - lo[1]) * inv_cell).ceil() as usize + 1;
        let nz = ((hi[2] - lo[2]) * inv_cell).ceil() as usize + 1;
        let mut grid = vec![0.0f32; nx * ny * nz];
        let vol = SKY_CELL * SKY_CELL * SKY_CELL;
        let stride_z = ny * nx;

        for c in 0..count {
            let o = c * 7;
            let px = cards[o];
            let py = cards[o + 1];
            let pz = cards[o + 2];
            let ax = cards[o + 3];
            let ay = cards[o + 4];
            let az = cards[o + 5];
            let len = cards[o + 6];
            let area = len * len * SKY_FILL / 3.0 / vol;
            for f in [0.2f64, 0.5, 0.8] {
                let gx = (px + ax * len * f - lo[0]) * inv_cell;
                let gy = (py + ay * len * f - lo[1]) * inv_cell;
                let gz = (pz + az * len * f - lo[2]) * inv_cell;
                let x0 = gx.floor() as usize;
                let y0 = gy.floor() as usize;
                let z0 = gz.floor() as usize;
                let fx = gx - x0 as f64;
                let fy = gy - y0 as f64;
                let fz = gz - z0 as f64;
                let fx0 = 1.0 - fx;
                let fy0 = 1.0 - fy;
                let fz0 = 1.0 - fz;
                let base = z0 * stride_z + y0 * nx + x0;
                grid[base] += (area * fx0 * fy0 * fz0) as f32;
                grid[base + 1] += (area * fx * fy0 * fz0) as f32;
                grid[base + nx] += (area * fx0 * fy * fz0) as f32;
                grid[base + nx + 1] += (area * fx * fy * fz0) as f32;
                let b1 = base + stride_z;
                grid[b1] += (area * fx0 * fy0 * fz) as f32;
                grid[b1 + 1] += (area * fx * fy0 * fz) as f32;
                grid[b1 + nx] += (area * fx0 * fy * fz) as f32;
                grid[b1 + nx + 1] += (area * fx * fy * fz) as f32;
            }
        }

        Self {
            lo,
            nx,
            ny,
            nz,
            grid,
            start_g,
            step_g,
            wood_cache: HashMap::new(),
            empty: false,
        }
    }

    #[inline]
    pub fn query(&self, ox: f64, oy: f64, oz: f64) -> f64 {
        if self.empty {
            return 1.0;
        }
        let inv_cell = (1.0 / SKY_CELL) as f32;
        let ogx = ((ox - self.lo[0]) / SKY_CELL) as f32;
        let ogy = ((oy - self.lo[1]) / SKY_CELL) as f32;
        let ogz = ((oz - self.lo[2]) / SKY_CELL) as f32;
        let _ = inv_cell;
        let nx = self.nx;
        let ny = self.ny;
        let nz = self.nz;
        let max_x = (nx - 1) as f32;
        let max_y = (ny - 1) as f32;
        let max_z = (nz - 1) as f32;
        let stride_z = ny * nx;
        let grid = &self.grid;
        let step_f = SKY_STEP as f32;
        let neg_g_step = -(SKY_G * SKY_STEP) as f32;

        let mut lit = 0.0f32;
        for r in 0..SKY_RAYS {
            let st = self.start_g[r];
            let sp = self.step_g[r];
            let mut gx = ogx + st[0] as f32;
            let mut gy = ogy + st[1] as f32;
            let mut gz = ogz + st[2] as f32;
            let sp0 = sp[0] as f32;
            let sp1 = sp[1] as f32;
            let sp2 = sp[2] as f32;
            let mut tau_raw = 0.0f32;
            let _ = step_f;
            while gx >= 0.0 && gy >= 0.0 && gz >= 0.0 && gx < max_x && gy < max_y && gz < max_z {
                let x0 = gx as usize;
                let y0 = gy as usize;
                let z0 = gz as usize;
                let fx = gx - x0 as f32;
                let fy = gy - y0 as f32;
                let fz = gz - z0 as f32;
                let fx0 = 1.0 - fx;
                let fy0 = 1.0 - fy;
                let fz0 = 1.0 - fz;
                let b0 = z0 * stride_z + y0 * nx + x0;
                let b1 = b0 + stride_z;
                // SAFETY: 0 <= x0 < nx-1, 0 <= y0 < ny-1, 0 <= z0 < nz-1 guaranteed by while condition.
                let (c00, c10, c01, c11) = unsafe {
                    (
                        *grid.get_unchecked(b0) * fx0 + *grid.get_unchecked(b0 + 1) * fx,
                        *grid.get_unchecked(b0 + nx) * fx0 + *grid.get_unchecked(b0 + nx + 1) * fx,
                        *grid.get_unchecked(b1) * fx0 + *grid.get_unchecked(b1 + 1) * fx,
                        *grid.get_unchecked(b1 + nx) * fx0 + *grid.get_unchecked(b1 + nx + 1) * fx,
                    )
                };
                tau_raw += (c00 * fy0 + c10 * fy) * fz0 + (c01 * fy0 + c11 * fy) * fz;
                gx += sp0;
                gy += sp1;
                gz += sp2;
            }
            lit += fast_exp_neg_f32(neg_g_step * tau_raw);
        }
        ((lit as f64) / (SKY_RAYS as f64) / SKY_FULL).min(1.0)
    }

    pub fn exposure_cards(&self, cards: &[f64], out: &mut [f32]) {
        let count = cards.len() / 7;
        for c in 0..count {
            let o = c * 7;
            let px = cards[o];
            let py = cards[o + 1];
            let pz = cards[o + 2];
            let ax = cards[o + 3];
            let ay = cards[o + 4];
            let az = cards[o + 5];
            let len = cards[o + 6];
            out[2 * c] = self.query(px, py, pz) as f32;
            out[2 * c + 1] = self.query(px + ax * len, py + ay * len, pz + az * len) as f32;
        }
    }

    pub fn wood_sky_shade(&mut self, positions: &[f64], first_leaf: usize, low: f64, k: f64, light: &mut [f64]) {
        let inv_w = 1.0 / WOOD_CELL;
        for i in 0..first_leaf {
            let z = positions[3 * i + 2];
            let w = k * (z - low).clamp(0.0, 1.0);
            if w <= 0.0 {
                continue;
            }
            let cx = js_round(positions[3 * i] * inv_w) as i32;
            let cy = js_round(positions[3 * i + 1] * inv_w) as i32;
            let cz = js_round(z * inv_w) as i32;
            let key = (cx, cy, cz);
            let e = match self.wood_cache.get(&key) {
                Some(&v) => v,
                None => {
                    let v = self.query((cx as f64) * WOOD_CELL, (cy as f64) * WOOD_CELL, (cz as f64) * WOOD_CELL);
                    self.wood_cache.insert(key, v);
                    v
                }
            };
            light[i] = light[i] + (e - light[i]) * w;
        }
    }
}
