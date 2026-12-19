// Exact port of packages/trees/simulator/vigour.ts with flat reused scratch buffers.
use crate::fast_math::fast_pow_f64;

#[derive(Clone, Copy)]
pub struct VigourNumbers {
    pub lambda: f64,
    pub power: f64,
    pub wood_per_m: f64,
    pub gather: f64,
    pub rival_part: f64,
    pub memory_years: f64,
}

pub trait VigourAxis {
    fn parent(&self) -> i32;
    fn from_node(&self) -> usize;
    fn from_along(&self) -> f64;
    fn nodes_len(&self) -> usize;
    fn lead(&self) -> f64;
    fn set_lead(&mut self, v: f64);
}

pub struct VigourScratch {
    pub above: Vec<f64>,
    pub side: Vec<f64>,
    pub per_side: Vec<f64>,
    pub gathered: Vec<f64>,
    pub ends: Vec<f64>,
    pub out_tips: Vec<f64>,
    pub out_buds: Vec<f64>,
    // For compete: linked list per parent
    head: Vec<i32>,
    next: Vec<i32>,
    list: Vec<usize>,
}

impl VigourScratch {
    pub fn new() -> Self {
        Self {
            above: Vec::new(),
            side: Vec::new(),
            per_side: Vec::new(),
            gathered: Vec::new(),
            ends: Vec::new(),
            out_tips: Vec::new(),
            out_buds: Vec::new(),
            head: Vec::new(),
            next: Vec::new(),
            list: Vec::new(),
        }
    }

    /// Flat version of vigour.ts::divide.
    /// `buds_flat` holds bud light values packed by axis using `bud_offsets[i]..bud_offsets[i+1]`.
    pub fn divide<A: VigourAxis>(
        &mut self,
        axes: &[A],
        firsts: &[usize],
        tips: &[f64],
        buds_flat: &[f64],
        bud_offsets: &[usize],
        lambda: f64,
    ) {
        let n_axes = axes.len();
        let total = firsts[n_axes];
        self.above.clear();
        self.above.resize(total, 0.0);
        self.side.clear();
        self.side.resize(total, 0.0);
        self.per_side.clear();
        self.per_side.resize(total, 0.0);
        self.gathered.clear();
        self.gathered.resize(n_axes, 0.0);
        self.ends.clear();
        self.ends.resize(n_axes, 0.0);

        for i in (0..n_axes).rev() {
            let a = &axes[i];
            let base = firsts[i];
            let last = a.nodes_len() - 1;
            let mut light = tips[i];
            let b0 = bud_offsets[i];
            let b1 = bud_offsets[i + 1];
            let mut bud_sum = 0.0;
            for b in b0..b1 {
                bud_sum += buds_flat[b];
            }
            self.side[base + last] += bud_sum;
            for k in (0..=last).rev() {
                self.above[base + k] = light;
                light += self.side[base + k];
            }
            self.gathered[i] = light;
            let parent = a.parent();
            if parent >= 0 {
                self.side[firsts[parent as usize] + a.from_node()] += light;
            }
        }

        let one_minus_lambda = 1.0 - lambda;
        for i in 0..n_axes {
            let a = &axes[i];
            let base = firsts[i];
            let len = a.nodes_len();
            let parent = a.parent();
            let mut v = if parent < 0 {
                1.0
            } else {
                self.per_side[firsts[parent as usize] + a.from_node()] * self.gathered[i] * a.lead()
            };
            for k in 0..len {
                let idx = base + k;
                let ab = self.above[idx];
                let sd = self.side[idx];
                let tot = lambda * ab + one_minus_lambda * sd;
                let per = if tot > 0.0 { v * lambda / tot } else { 0.0 };
                self.per_side[idx] = per;
                v = per * ab;
            }
            self.ends[i] = v;
        }

        let leader = self.ends[0];
        let inv_leader = if leader > 0.0 { 1.0 / leader } else { 0.0 };

        self.out_tips.clear();
        self.out_tips.reserve(n_axes);
        for &e in &self.ends {
            self.out_tips.push(e * inv_leader);
        }

        self.out_buds.clear();
        self.out_buds.reserve(buds_flat.len());
        for i in 0..n_axes {
            let ps = self.per_side[firsts[i] + axes[i].nodes_len() - 1];
            let scale = ps * inv_leader;
            for b in bud_offsets[i]..bud_offsets[i + 1] {
                self.out_buds.push(buds_flat[b] * scale);
            }
        }
    }

    /// Flat version of vigour.ts::compete.
    pub fn compete<A: VigourAxis>(
        &mut self,
        axes: &mut [A],
        reach_m: &[f64],
        n: &VigourNumbers,
    ) {
        let n_axes = axes.len();
        self.head.clear();
        self.head.resize(n_axes, -1);
        self.next.clear();
        self.next.resize(n_axes, -1);

        // Insert in reverse so traversing head -> next preserves ascending axis index order
        for i in (1..n_axes).rev() {
            if self.gathered[i] > 0.0 {
                let p = axes[i].parent() as usize;
                self.next[i] = self.head[p];
                self.head[p] = i as i32;
            }
        }

        let mem = n.memory_years.max(1.0);
        let rp = n.rival_part;
        let gather = n.gather;

        for p in 0..n_axes {
            let mut cur = self.head[p];
            if cur < 0 {
                continue;
            }
            self.list.clear();
            let mut max_reach = 0.0f64;
            while cur >= 0 {
                let idx = cur as usize;
                self.list.push(idx);
                if reach_m[idx] > max_reach {
                    max_reach = reach_m[idx];
                }
                cur = self.next[idx];
            }
            self.list.sort_by(|&i, &j| {
                axes[i]
                    .from_along()
                    .partial_cmp(&axes[j].from_along())
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            let farthest = rp * max_reach;
            let len = self.list.len();
            for k in 0..len {
                let i = self.list[k];
                let gi = self.gathered[i];
                let ai = axes[i].from_along();
                let ri = reach_m[i];
                let mut sum = gi;
                let mut count = 1.0f64;

                // Walk backward
                let mut l = k;
                while l > 0 {
                    l -= 1;
                    let j = self.list[l];
                    let apart = (axes[j].from_along() - ai).abs();
                    if apart > farthest {
                        break;
                    }
                    if apart <= rp * ri.max(reach_m[j]) {
                        sum += self.gathered[j];
                        count += 1.0;
                    }
                }
                // Walk forward
                for l in (k + 1)..len {
                    let j = self.list[l];
                    let apart = (axes[j].from_along() - ai).abs();
                    if apart > farthest {
                        break;
                    }
                    if apart <= rp * ri.max(reach_m[j]) {
                        sum += self.gathered[j];
                        count += 1.0;
                    }
                }
                let old = axes[i].lead();
                let target = fast_pow_f64(gi * count / sum, gather);
                axes[i].set_lead(old + (target - old) / mem);
            }
        }
    }
}
