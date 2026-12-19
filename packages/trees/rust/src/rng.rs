// Exact port of packages/trees/rng.ts and packages/trees/simulator/settings.ts::stream.
use crate::fast_math::{fast_cos_tau_f64, fast_ln_f64};

#[derive(Clone, Copy)]
pub struct TreeRng {
    state: u32,
}

impl TreeRng {
    #[inline]
    pub fn new(seed: u32) -> Self {
        Self { state: if seed == 0 { 1 } else { seed } }
    }

    #[inline]
    pub fn next(&mut self) -> f64 {
        self.state = self.state.wrapping_add(0x6d2b79f5);
        let mut t = self.state;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) as f64) / 4294967296.0
    }

    #[inline]
    pub fn uniform(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.next()
    }

    #[inline]
    pub fn normal(&mut self, sd: f64) -> f64 {
        let u = self.next().max(1e-12);
        let v = self.next();
        (-2.0 * fast_ln_f64(u)).sqrt() * fast_cos_tau_f64(v) * sd
    }

    #[inline]
    pub fn normal3(&mut self, sd: f64) -> [f64; 3] {
        [self.normal(sd), self.normal(sd), self.normal(sd)]
    }
}

/// FNV-1a seed init matching settings.ts::stream.
#[inline]
pub fn fnv_init(seed: u32) -> u32 {
    0x811c9dc5 ^ seed
}

#[inline]
pub fn fnv_byte(h: u32, b: u8) -> u32 {
    (h ^ (b as u32)).wrapping_mul(0x01000193)
}

#[inline]
pub fn fnv_bytes(mut h: u32, bytes: &[u8]) -> u32 {
    for &b in bytes {
        h = fnv_byte(h, b);
    }
    h
}

/// Hash a non-negative integer's decimal ASCII representation into an FNV-1a state without allocation.
#[inline]
pub fn fnv_u32_dec(mut h: u32, mut n: u32) -> u32 {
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
        h = fnv_byte(h, buf[len]);
    }
    h
}

#[inline]
pub fn fnv_finish(mut h: u32) -> TreeRng {
    h = (h ^ (h >> 16)).wrapping_mul(0x85ebca6b);
    TreeRng::new(h ^ (h >> 13))
}

#[inline]
pub fn stream(seed: u32, purpose: &str) -> TreeRng {
    fnv_finish(fnv_bytes(fnv_init(seed), purpose.as_bytes()))
}

/// Matches JavaScript `Math.round(x)` (ties towards +infinity).
#[inline]
pub fn js_round(x: f64) -> f64 {
    (x + 0.5).floor()
}
