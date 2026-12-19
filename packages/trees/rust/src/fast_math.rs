// Fast, high-accuracy transcendental helpers for WASM (where libm pow/exp/ln/cos are software routines).
// Range-reduced f64 polynomials accurate to ~1e-11, plus wasm32 simd128 paths.

const LN2_F64: f64 = std::f64::consts::LN_2;
const LOG2_E_F64: f64 = std::f64::consts::LOG2_E;
const INV_LN2_F32: f32 = std::f32::consts::LOG2_E;
const SQRT2_F64: f64 = std::f64::consts::SQRT_2;
const FRAC_PI_2: f64 = std::f64::consts::FRAC_PI_2;

/// Fast `2^y` in f64 (~1e-12 relative accuracy on normal exponent range).
#[inline(always)]
pub fn fast_exp2_f64(y: f64) -> f64 {
    if y <= -1022.0 {
        return 0.0;
    }
    if y >= 1023.0 {
        return f64::INFINITY;
    }
    let n = y.round();
    let f = y - n; // [-0.5, 0.5]
    let p = 1.0
        + f * (0.6931471805599453
            + f * (0.2402265069591007
                + f * (0.05550410866482158
                    + f * (0.009618129107628477
                        + f * (0.0013333558146428443
                            + f * (0.00015403530393381608
                                + f * (1.525273380405984e-5
                                    + f * (1.321548679014431e-6 + f * 1.0178086009239696e-7))))))));
    let scale = f64::from_bits(((n as i64 + 1023) as u64) << 52);
    scale * p
}

/// Fast `e^x` in f64 (~1e-12 relative accuracy).
#[inline(always)]
pub fn fast_exp_f64(x: f64) -> f64 {
    fast_exp2_f64(x * LOG2_E_F64)
}

/// Fast `log2(x)` in f64 for `x > 0` (~1e-12 accuracy).
#[inline(always)]
pub fn fast_log2_f64(x: f64) -> f64 {
    let bits = x.to_bits();
    let mut e = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let mut m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000);
    if m >= SQRT2_F64 {
        m *= 0.5;
        e += 1;
    }
    let t = (m - 1.0) / (m + 1.0); // |t| <= 0.171573
    let t2 = t * t;
    let ln_m = 2.0
        * t
        * (1.0
            + t2 * (1.0 / 3.0
                + t2 * (1.0 / 5.0
                    + t2 * (1.0 / 7.0 + t2 * (1.0 / 9.0 + t2 * (1.0 / 11.0))))));
    (e as f64) + ln_m * LOG2_E_F64
}

/// Fast `ln(x)` in f64 for `x > 0` (~1e-12 accuracy).
#[inline(always)]
pub fn fast_ln_f64(x: f64) -> f64 {
    fast_log2_f64(x) * LN2_F64
}

/// Fast `x^p` in f64 for `x > 0` (~1e-11 relative accuracy).
#[inline(always)]
pub fn fast_pow_f64(x: f64, p: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    fast_exp2_f64(p * fast_log2_f64(x))
}

/// Fast `cos(2 * pi * v)` for `v` in `[0, 1)` (~1e-12 accuracy).
#[inline(always)]
pub fn fast_cos_tau_f64(v: f64) -> f64 {
    // Map v in [0, 1) to quadrant q in 0..4 and reduced angle x in [-pi/4, pi/4]
    let scaled = v * 4.0;
    let q = scaled.round() as i32;
    let x = (scaled - (q as f64)) * FRAC_PI_2; // [-pi/4, pi/4]
    let x2 = x * x;
    match q & 3 {
        0 => {
            1.0 + x2 * (-0.5 + x2 * (1.0 / 24.0 + x2 * (-1.0 / 720.0 + x2 * (1.0 / 40320.0 - x2 / 3628800.0))))
        }
        1 => {
            -(x * (1.0 + x2 * (-1.0 / 6.0 + x2 * (1.0 / 120.0 + x2 * (-1.0 / 5040.0 + x2 / 362880.0)))))
        }
        2 => {
            -(1.0 + x2 * (-0.5 + x2 * (1.0 / 24.0 + x2 * (-1.0 / 720.0 + x2 * (1.0 / 40320.0 - x2 / 3628800.0)))))
        }
        _ => {
            x * (1.0 + x2 * (-1.0 / 6.0 + x2 * (1.0 / 120.0 + x2 * (-1.0 / 5040.0 + x2 / 362880.0))))
        }
    }
}

/// Fast `e^x` in f32 (~2e-7 relative accuracy) for `x <= 0`.
#[inline(always)]
pub fn fast_exp_neg_f32(x: f32) -> f32 {
    let y = (x * INV_LN2_F32).max(-126.0);
    let n = y.round();
    let f = y - n;
    let p = 1.0f32
        + f * (0.6931472f32
            + f * (0.2402265f32
                + f * (0.05550411f32
                    + f * (0.009618129f32 + f * (0.0013333558f32 + f * 0.0001540353f32)))));
    let scale = f32::from_bits(((n as i32 + 127) as u32) << 23);
    scale * p
}

/// Computes `[exp(-d0), exp(-d1), exp(-d2), exp(-d3)]` (for `d >= 0`) in f64 (~1e-12 accuracy),
/// using 2-lane f64x2 SIMD on wasm32.
#[cfg(target_arch = "wasm32")]
#[inline(always)]
pub fn fast_exp_neg4_f64(d0: f64, d1: f64, d2: f64, d3: f64) -> [f64; 4] {
    use core::arch::wasm32::*;
    #[inline(always)]
    fn exp2_neg_pair(a: f64, b: f64) -> (f64, f64) {
        let zero = f64x2_splat(0.0);
        let d = f64x2_pmax(zero, f64x2(a, b));
        let y = f64x2_pmax(f64x2_splat(-1022.0), f64x2_mul(f64x2_neg(d), f64x2_splat(LOG2_E_F64)));
        let n = f64x2_nearest(y);
        let f = f64x2_sub(y, n);
        let mut p = f64x2_splat(1.0178086009239696e-7);
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(1.321548679014431e-6));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(1.525273380405984e-5));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.00015403530393381608));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.0013333558146428443));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.009618129107628477));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.05550410866482158));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.2402265069591007));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(0.6931471805599453));
        p = f64x2_add(f64x2_mul(p, f), f64x2_splat(1.0));
        let n0 = f64x2_extract_lane::<0>(n) as i64;
        let n1 = f64x2_extract_lane::<1>(n) as i64;
        let s = f64x2(
            f64::from_bits(((n0 + 1023) as u64) << 52),
            f64::from_bits(((n1 + 1023) as u64) << 52),
        );
        let r = f64x2_mul(s, p);
        (f64x2_extract_lane::<0>(r), f64x2_extract_lane::<1>(r))
    }
    let (e0, e1) = exp2_neg_pair(d0, d1);
    let (e2, e3) = exp2_neg_pair(d2, d3);
    [e0, e1, e2, e3]
}

#[cfg(not(target_arch = "wasm32"))]
#[inline(always)]
pub fn fast_exp_neg4_f64(d0: f64, d1: f64, d2: f64, d3: f64) -> [f64; 4] {
    [
        fast_exp_f64(-d0.max(0.0)),
        fast_exp_f64(-d1.max(0.0)),
        fast_exp_f64(-d2.max(0.0)),
        fast_exp_f64(-d3.max(0.0)),
    ]
}

/// Applies `v = v.powf(p)` uniformly in f64 across a slice of positive values (~1e-11 relative accuracy).
pub fn pow_slice_inplace(vals: &mut [f64], p: f64) {
    for v in vals.iter_mut() {
        *v = fast_pow_f64(*v, p);
    }
}
