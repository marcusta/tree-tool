// Exact port of packages/trees/simulator/girth.ts using flat reused buffers.
use crate::fast_math::pow_slice_inplace;
use crate::site::BREAST_M;
use crate::stem::{StemForm, StemNode};

#[derive(Clone, Copy)]
pub struct GirthNumbers {
    pub fork: f64,
    pub tip_m: f64,
    pub metre_m: f64,
}

pub trait GirthAxis {
    fn parent(&self) -> i32;
    fn from_node(&self) -> usize;
    fn nodes(&self) -> &[StemNode];
    fn scars(&self) -> &[(usize, f64)];
}

pub fn compute_firsts<A: GirthAxis>(axes: &[A], firsts: &mut Vec<usize>) {
    firsts.clear();
    firsts.reserve(axes.len() + 1);
    let mut sum = 0usize;
    firsts.push(0);
    for a in axes {
        sum += a.nodes().len();
        firsts.push(sum);
    }
}

/// Computes radii at every node of every axis into flat `loads` indexed by `firsts[i] + k`,
/// and records each axis's unpowered base load into `axis_loads` so fallen-branch scars stay bit-exact.
pub fn fork_radii<A: GirthAxis>(
    axes: &[A],
    firsts: &[usize],
    n: &GirthNumbers,
    leader_tip_m: f64,
    loads: &mut Vec<f64>,
    axis_loads: &mut Vec<f64>,
) {
    let total = firsts[axes.len()];
    loads.clear();
    loads.resize(total, 0.0);

    let metre = (n.metre_m * 0.5).powf(n.fork);
    let tip = (n.tip_m * 0.5).powf(n.fork);
    let leader_tip = (leader_tip_m * 0.5).powf(n.fork);

    for i in (0..axes.len()).rev() {
        let axis = &axes[i];
        let nodes = axis.nodes();
        let base = firsts[i];
        let mut need = if i == 0 { leader_tip } else { tip };
        for &(node, scar) in axis.scars() {
            loads[base + node] += scar;
        }
        for k in (0..nodes.len()).rev() {
            need += loads[base + k];
            loads[base + k] = need;
            if k > 0 {
                need += metre * (nodes[k].along - nodes[k - 1].along);
            }
        }
        let parent = axis.parent();
        if parent >= 0 {
            let p_idx = firsts[parent as usize] + axis.from_node();
            loads[p_idx] += loads[base];
        }
    }

    axis_loads.clear();
    axis_loads.reserve(axes.len());
    for i in 0..axes.len() {
        axis_loads.push(loads[firsts[i]]);
    }

    let inv_fork = 1.0 / n.fork;
    pow_slice_inplace(loads, inv_fork);
}

/// Computes stem radii into `out`, clamping above breast height by taper `form` and limb radii.
pub fn trunk_radii(
    nodes: &[StemNode],
    sums: &[f64],
    form: &StemForm,
    limbs: &[f64],
    out: &mut Vec<f64>,
) {
    out.clear();
    out.extend_from_slice(sums);
    let mut k_opt = None;
    for (idx, n) in nodes.iter().enumerate() {
        if n.along >= BREAST_M {
            k_opt = Some(idx);
            break;
        }
    }
    let k = match k_opt {
        Some(idx) if idx >= 1 => idx,
        _ => return,
    };
    let a = nodes[k - 1];
    let t = (BREAST_M - a.along) / (nodes[k].along - a.along);
    let breast = sums[k - 1] + (sums[k] - sums[k - 1]) * t;
    let scale = breast / form.at(BREAST_M);
    let mut least = 0.0f64;
    for i in (k..sums.len()).rev() {
        if limbs[i] > least {
            least = limbs[i];
        }
        out[i] = sums[i].min(least.max(scale * form.at(nodes[i].along)));
    }
}
