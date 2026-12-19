// Exact port of packages/trees/simulator/site.ts.

pub const BREAST_M: f64 = 1.3;

#[derive(Clone, Copy)]
pub(crate) struct Curve {
    top: f64,
    rate: f64,
    power: f64,
}

fn curve_through(height_m: f64, breast_age: f64) -> Curve {
    let aim = height_m * 10.0 - 13.0;
    let mut low = 10.0f64;
    let mut high = 600.0f64;
    let mut c = Curve { top: 0.0, rate: 0.0, power: 1.0 };
    for _ in 0..60 {
        let a = (low + high) * 0.5;
        c = Curve {
            top: 1.0075 * a,
            rate: (1.0002e-4 + 9.5953 * a.powf(1.3755) / 1e6).max(1e-4),
            power: 1.0 / (1.0 - (0.066074 + 4.4189e5 / a.powf(2.9134)).min(0.95)),
        };
        if c.top * (1.0 - (-breast_age * c.rate).exp()).powf(c.power) < aim {
            low = a;
        } else {
            high = a;
        }
    }
    c
}

fn years_to_breast(c: Curve, planted: bool) -> f64 {
    let t = -(1.0 - (13.0 / c.top).powf(1.0 / c.power)).ln() / c.rate;
    let sub = if planted { 0.39276 * t } else { 0.0 };
    (7.4624 + 0.11672 * t * t - sub).min(50.0)
}

pub enum SiteHeight {
    Hagglund {
        years: f64,
        c: Curve,
        start: f64,
    },
    Points {
        all: Vec<(f64, f64)>,
    },
}

impl SiteHeight {
    pub fn hagglund(index: f64, planted: bool) -> Self {
        let mut years = 10.0;
        let mut c = curve_through(index, 100.0 - years);
        for _ in 0..60 {
            years = years_to_breast(c, planted);
            c = curve_through(index, 100.0 - years);
        }
        let above_next = BREAST_M + c.top / 10.0 * (1.0 - (-1.0 * c.rate).exp()).powf(c.power);
        let start = (years * (above_next - BREAST_M) / BREAST_M).clamp(1.0, 4.0);
        Self::Hagglund { years, c, start }
    }

    pub fn points(pts: &[(f64, f64)]) -> Self {
        let mut all = Vec::with_capacity(pts.len() + 1);
        all.push((0.0, 0.0));
        all.extend_from_slice(pts);
        Self::Points { all }
    }

    #[inline]
    pub fn at(&self, age: f64) -> f64 {
        match self {
            SiteHeight::Hagglund { years, c, start } => {
                if age <= 0.0 {
                    0.0
                } else if age < *years {
                    BREAST_M * (age / *years).powf(*start)
                } else {
                    BREAST_M + c.top / 10.0 * (1.0 - (-(age - *years) * c.rate).exp()).powf(c.power)
                }
            }
            SiteHeight::Points { all } => {
                let mut next = None;
                for (i, &(a, _)) in all.iter().enumerate() {
                    if a >= age {
                        next = Some(i);
                        break;
                    }
                }
                match next {
                    None => all[all.len() - 1].1,
                    Some(0) => 0.0,
                    Some(idx) => {
                        let (a, ha) = all[idx - 1];
                        let (b, hb) = all[idx];
                        ha + (hb - ha) * (age - a) / (b - a)
                    }
                }
            }
        }
    }
}
