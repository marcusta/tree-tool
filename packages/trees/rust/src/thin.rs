// Exact port of thinEvenly from packages/trees/generator.ts with cached CSR neighbor graph.
use std::collections::HashMap;

use crate::rng::js_round;

const THIN_R: f64 = 0.45;
const THIN_R2: f64 = THIN_R * THIN_R;

#[inline]
fn hash01(a: f64) -> f64 {
    let x = (a * 12.9898 + 78.233).sin() * 43758.5453;
    x - x.floor()
}

pub struct ThinGraph {
    n: usize,
    keeps: Vec<f64>,
    weight: Vec<f64>,
    near_off: Vec<u32>,
    near_idx: Vec<u32>,
}

impl ThinGraph {
    /// `mids`: 3*n f64s (card midpoints), `keeps`: n f64s, `sky`: 2*n f32s.
    pub fn new(mids: &[f64], keeps: &[f64], sky: &[f32]) -> Self {
        let n = keeps.len();
        if n == 0 {
            return Self {
                n: 0,
                keeps: Vec::new(),
                weight: Vec::new(),
                near_off: vec![0],
                near_idx: Vec::new(),
            };
        }

        let inv_r = 1.0 / THIN_R;
        let mut cells: Vec<(i32, i32, i32)> = Vec::with_capacity(n);
        let mut lo = [i32::MAX; 3];
        let mut hi = [i32::MIN; 3];
        for i in 0..n {
            let cx = (mids[3 * i] * inv_r).floor() as i32;
            let cy = (mids[3 * i + 1] * inv_r).floor() as i32;
            let cz = (mids[3 * i + 2] * inv_r).floor() as i32;
            cells.push((cx, cy, cz));
            if cx < lo[0] { lo[0] = cx; }
            if cx > hi[0] { hi[0] = cx; }
            if cy < lo[1] { lo[1] = cy; }
            if cy > hi[1] { hi[1] = cy; }
            if cz < lo[2] { lo[2] = cz; }
            if cz > hi[2] { hi[2] = cz; }
        }

        let nx = (hi[0] - lo[0] + 1) as usize;
        let ny = (hi[1] - lo[1] + 1) as usize;
        let nz = (hi[2] - lo[2] + 1) as usize;
        let grid_vol = nx.saturating_mul(ny).saturating_mul(nz);

        let mut near_off = Vec::with_capacity(n + 1);
        let mut near_idx: Vec<u32> = Vec::with_capacity(n * 16);
        near_off.push(0);

        if grid_vol <= 2_000_000 {
            // Fast flat 3D CSR cell index
            let mut head = vec![-1i32; grid_vol];
            let mut next = vec![-1i32; n];
            let stride_z = ny * nx;
            for i in (0..n).rev() {
                let (cx, cy, cz) = cells[i];
                let idx = (cz - lo[2]) as usize * stride_z + (cy - lo[1]) as usize * nx + (cx - lo[0]) as usize;
                next[i] = head[idx];
                head[idx] = i as i32;
            }
            for i in 0..n {
                let (cx, cy, cz) = cells[i];
                let px = mids[3 * i];
                let py = mids[3 * i + 1];
                let pz = mids[3 * i + 2];
                let x0 = (cx - 1).max(lo[0]) - lo[0];
                let x1 = (cx + 1).min(hi[0]) - lo[0];
                let y0 = (cy - 1).max(lo[1]) - lo[1];
                let y1 = (cy + 1).min(hi[1]) - lo[1];
                let z0 = (cz - 1).max(lo[2]) - lo[2];
                let z1 = (cz + 1).min(hi[2]) - lo[2];
                for z in z0..=z1 {
                    let zb = (z as usize) * stride_z;
                    for y in y0..=y1 {
                        let yb = zb + (y as usize) * nx;
                        for x in x0..=x1 {
                            let mut j = head[yb + x as usize];
                            while j >= 0 {
                                let ju = j as usize;
                                if ju != i {
                                    let dx = mids[3 * ju] - px;
                                    let dy = mids[3 * ju + 1] - py;
                                    let dz = mids[3 * ju + 2] - pz;
                                    if dx * dx + dy * dy + dz * dz < THIN_R2 {
                                        near_idx.push(ju as u32);
                                    }
                                }
                                j = next[ju];
                            }
                        }
                    }
                }
                near_off.push(near_idx.len() as u32);
            }
        } else {
            let mut map: HashMap<(i32, i32, i32), Vec<u32>> = HashMap::with_capacity(n);
            for (i, &cell) in cells.iter().enumerate() {
                map.entry(cell).or_default().push(i as u32);
            }
            for i in 0..n {
                let (cx, cy, cz) = cells[i];
                let px = mids[3 * i];
                let py = mids[3 * i + 1];
                let pz = mids[3 * i + 2];
                for x in (cx - 1)..=(cx + 1) {
                    for y in (cy - 1)..=(cy + 1) {
                        for z in (cz - 1)..=(cz + 1) {
                            if let Some(bucket) = map.get(&(x, y, z)) {
                                for &ju in bucket {
                                    let j = ju as usize;
                                    if j != i {
                                        let dx = mids[3 * j] - px;
                                        let dy = mids[3 * j + 1] - py;
                                        let dz = mids[3 * j + 2] - pz;
                                        if dx * dx + dy * dy + dz * dz < THIN_R2 {
                                            near_idx.push(ju);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                near_off.push(near_idx.len() as u32);
            }
        }

        let mean_d = ((near_idx.len() as f64) / (n as f64)).max(1.0);
        let mut weight = Vec::with_capacity(n);
        for i in 0..n {
            let s = 0.5 * (sky[2 * i] as f64 + sky[2 * i + 1] as f64);
            let w = (1.25 - s) * (0.85 + 0.3 * hash01(keeps[i] * 7919.0 + 0.31)) / mean_d;
            weight.push(w);
        }

        Self {
            n,
            keeps: keeps.to_vec(),
            weight,
            near_off,
            near_idx,
        }
    }

    pub fn thin(&self, share: f64, k: f64, out: &mut [u8]) {
        let n = self.n;
        for b in out.iter_mut().take(n) {
            *b = 1;
        }
        if n == 0 {
            return;
        }
        let mut dens: Vec<i32> = Vec::with_capacity(n);
        for i in 0..n {
            dens.push((self.near_off[i + 1] - self.near_off[i]) as i32);
        }
        let mut now: Vec<f64> = vec![0.0; n];
        let mut heap: Vec<(f64, u32)> = Vec::with_capacity(n * 2);

        #[inline]
        fn better(a: (f64, u32), b: (f64, u32)) -> bool {
            a.0 > b.0 || (a.0 == b.0 && a.1 < b.1)
        }

        let push = |heap: &mut Vec<(f64, u32)>, e: (f64, u32)| {
            heap.push(e);
            let mut i = heap.len() - 1;
            while i > 0 {
                let p = (i - 1) >> 1;
                if better(heap[p], e) {
                    break;
                }
                heap[i] = heap[p];
                i = p;
            }
            heap[i] = e;
        };

        let pop = |heap: &mut Vec<(f64, u32)>| -> (f64, u32) {
            let top = heap[0];
            let last = heap.pop().unwrap();
            if !heap.is_empty() {
                let mut i = 0usize;
                heap[0] = last;
                let len = heap.len();
                loop {
                    let l = 2 * i + 1;
                    let r = l + 1;
                    let mut m = i;
                    if l < len && better(heap[l], heap[m]) {
                        m = l;
                    }
                    if r < len && better(heap[r], heap[m]) {
                        m = r;
                    }
                    if m == i {
                        break;
                    }
                    heap.swap(i, m);
                    i = m;
                }
            }
            top
        };

        let one_minus_k = 1.0 - k;
        for i in 0..n {
            let p = (1.0 - self.keeps[i]) * one_minus_k + (dens[i] as f64) * self.weight[i] * k;
            now[i] = p;
            push(&mut heap, (p, i as u32));
        }

        let target_keep = js_round(share.clamp(0.0, 1.0) * (n as f64)) as usize;
        let mut drop = n.saturating_sub(target_keep);
        while drop > 0 && !heap.is_empty() {
            let (p, iu) = pop(&mut heap);
            let i = iu as usize;
            if out[i] == 0 || p != now[i] {
                continue;
            }
            out[i] = 0;
            drop -= 1;
            let start = self.near_off[i] as usize;
            let end = self.near_off[i + 1] as usize;
            for &ju in &self.near_idx[start..end] {
                let j = ju as usize;
                if out[j] != 0 {
                    dens[j] -= 1;
                    let pj = (1.0 - self.keeps[j]) * one_minus_k + (dens[j] as f64) * self.weight[j] * k;
                    now[j] = pj;
                    push(&mut heap, (pj, ju));
                }
            }
        }
    }
}
