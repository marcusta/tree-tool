// WASM FFI entry points for the tree simulator, skyField, and thinEvenly.
// Zero external dependencies; communicates via flat linear-memory buffers.
#![allow(clippy::missing_safety_doc)]

mod fast_math;
mod girth;
mod light;
mod rng;
mod sag;
mod sim;
mod site;
mod sky;
mod stem;
mod thin;
mod vigour;

use std::alloc::{alloc as std_alloc, dealloc as std_dealloc, Layout};
use std::cell::RefCell;

use girth::GirthNumbers;
use light::{LightNumbers, Neighbours};
use sag::{LeafNumbers, SagNumbers};
use sim::{BudNumbers, Damage, DamageKind, SheddingNumbers, ShootNumbers, SimConfig, Snapshot, TreeSim};
use site::SiteHeight;
use sky::SkyField;
use stem::{SideLight, StemNumbers};
use thin::ThinGraph;
use vigour::VigourNumbers;

struct State {
    sims: Vec<Option<TreeSim>>,
    skies: Vec<Option<SkyField>>,
    thins: Vec<Option<ThinGraph>>,
    snap: Snapshot,
    last_err: Vec<u8>,
}

impl State {
    fn new() -> Self {
        Self {
            sims: vec![None], // handle 0 reserved for invalid/error
            skies: vec![None],
            thins: vec![None],
            snap: Snapshot::new(),
            last_err: Vec::new(),
        }
    }
}

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::new());
}

fn set_err(msg: String) {
    STATE.with(|s| {
        s.borrow_mut().last_err = msg.into_bytes();
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let layout = Layout::from_size_align(len, 8).unwrap();
    unsafe { std_alloc(layout) }
}

#[unsafe(no_mangle)]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    let layout = Layout::from_size_align(len, 8).unwrap();
    unsafe { std_dealloc(ptr, layout) }
}

#[unsafe(no_mangle)]
pub extern "C" fn last_error_ptr() -> *const u8 {
    STATE.with(|s| s.borrow().last_err.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn last_error_len() -> usize {
    STATE.with(|s| s.borrow().last_err.len())
}

// ---- Simulator FFI ----

/// Fixed f64 layout for `cfg` (69 f64s):
/// 0: seed, 1: weather_seed, 2: has_branches (0/1), 3: has_sag (0/1),
/// 4: site_kind (0 = hagglund, 1 = points), 5: site_index, 6: site_planted (0/1),
/// 7..19: StemNumbers (12),
/// 19..28: ShootNumbers (9),
/// 28..47: BudNumbers (19: has_per_whorl, per_whorl, countBase, countPerM, countSpread, branchPart,
///         leastShootM, zoneM, leaveDeg, leaveDeg.sd, leaveAtM, leavePerM, leaveMostDeg, turnDeg,
///         turnDeg.sd, flankPart, endLossPart, whorlLow, whorlHigh),
/// 47..50: LeafNumbers (3),
/// 50..53: GirthNumbers (3),
/// 53..57: LightNumbers (4),
/// 57..63: VigourNumbers (6),
/// 63..68: SheddingNumbers (5),
/// 68..75: SagNumbers (7) => total 75 f64s.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn sim_new(
    cfg_ptr: *const f64,
    cfg_len: usize,
    pts_ptr: *const f64,
    pts_len: usize,
    light_ptr: *const f64,
    light_len: usize,
    neigh_ptr: *const f64,
    neigh_len: usize,
    dmg_ptr: *const f64,
    dmg_len: usize,
) -> u32 {
    if cfg_len < 75 {
        set_err("Invalid simulator config length".into());
        return 0;
    }
    let c = unsafe { std::slice::from_raw_parts(cfg_ptr, cfg_len) };
    let site = if c[4] == 0.0 {
        SiteHeight::hagglund(c[5], c[6] != 0.0)
    } else {
        let raw = unsafe { std::slice::from_raw_parts(pts_ptr, pts_len) };
        let mut pts = Vec::with_capacity(pts_len / 2);
        for i in 0..(pts_len / 2) {
            pts.push((raw[2 * i], raw[2 * i + 1]));
        }
        SiteHeight::points(&pts)
    };

    let side_lights = if light_len > 0 {
        let raw = unsafe { std::slice::from_raw_parts(light_ptr, light_len) };
        (0..(light_len / 3))
            .map(|i| SideLight {
                from_year: raw[3 * i] as i32,
                towards_deg: raw[3 * i + 1],
                asymmetry: raw[3 * i + 2],
            })
            .collect()
    } else {
        Vec::new()
    };

    let neighbours = if neigh_len > 0 {
        let raw = unsafe { std::slice::from_raw_parts(neigh_ptr, neigh_len) };
        (0..(neigh_len / 9))
            .map(|i| {
                let o = 9 * i;
                Neighbours {
                    from_year: raw[o] as i32,
                    to_year: if raw[o + 1].is_finite() { raw[o + 1] as i32 } else { i32::MAX },
                    has_towards: raw[o + 2] != 0.0,
                    towards_deg: raw[o + 3],
                    has_width: raw[o + 4] != 0.0,
                    width_deg: raw[o + 5],
                    shade: raw[o + 6],
                    apart: raw[o + 7],
                    height: raw[o + 8],
                }
            })
            .collect()
    } else {
        Vec::new()
    };

    let damages = if dmg_len > 0 {
        let raw = unsafe { std::slice::from_raw_parts(dmg_ptr, dmg_len) };
        (0..(dmg_len / 5))
            .map(|i| {
                let o = 5 * i;
                let year = raw[o + 1] as i32;
                let kind = if raw[o] == 0.0 {
                    DamageKind::LimbBreak {
                        count: raw[o + 2] as usize,
                        towards_deg: if raw[o + 3] != 0.0 { Some(raw[o + 4]) } else { None },
                    }
                } else {
                    DamageKind::TopBreak {
                        lost_m: raw[o + 2],
                        tops: raw[o + 3] as usize,
                    }
                };
                Damage { year, kind }
            })
            .collect()
    } else {
        Vec::new()
    };

    let cfg = SimConfig {
        seed: (c[0] as i64) as u32,
        weather_seed: (c[1] as i64) as u32,
        has_branches: c[2] != 0.0,
        has_sag: c[3] != 0.0,
        stem: StemNumbers {
            year_spread: c[7],
            year_memory: c[8],
            girth_part: c[9],
            taper_bend: c[10],
            taper_butt: c[11],
            taper_mid: c[12],
            taper_top: c[13],
            tip_m: c[14],
            lean_max_deg: c[15],
            lean_part: c[16],
            turn_part: c[17],
            wander_deg: c[18],
        },
        shoots: ShootNumbers {
            side_part: c[19],
            side_part_sd: c[20],
            year_spread: c[21],
            follow_part: c[22],
            least_m: c[23],
            set_deg: c[24],
            turn_part: c[25],
            lift_deg: c[26],
            wander_deg: c[27],
        },
        buds: BudNumbers {
            per_whorl: if c[28] != 0.0 { Some(c[29]) } else { None },
            count_base: c[30],
            count_per_m: c[31],
            count_spread: c[32],
            branch_part: c[33],
            least_shoot_m: c[34],
            zone_m: c[35],
            leave_deg: c[36],
            leave_deg_sd: c[37],
            leave_at_m: c[38],
            leave_per_m: c[39],
            leave_most_deg: c[40],
            turn_deg: c[41],
            turn_deg_sd: c[42],
            flank_part: c[43],
            end_loss_part: c[44],
            whorl_low: c[45],
            whorl_high: c[46],
        },
        leaves: LeafNumbers {
            years_kept: c[47],
            area_per_m: c[48],
            area_per_shoot: c[49],
        },
        girth: GirthNumbers {
            fork: c[50],
            tip_m: c[51],
            metre_m: c[52],
        },
        light: LightNumbers {
            min: c[53],
            min_of_best: c[54],
            extinction: c[55],
            cell_m: c[56],
        },
        vigour: VigourNumbers {
            lambda: c[57],
            power: c[58],
            wood_per_m: c[59],
            gather: c[60],
            rival_part: c[61],
            memory_years: c[62],
        },
        shedding: SheddingNumbers {
            years_to_death: c[63],
            dead_years: c[64],
            dead_spread: c[65],
            stub_m: c[66],
            stub_m_sd: c[67],
        },
        sag: SagNumbers {
            stiffness_gpa: c[68],
            wood_kg_m3: c[69],
            needle_kg_m2: c[70],
            creep: c[71],
            right_part: c[72],
            right_years: c[73],
            least_radius_m: c[74],
        },
        site,
        side_lights,
        neighbours,
        damages,
    };

    let sim = TreeSim::new(cfg);
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        for (i, slot) in st.sims.iter_mut().enumerate().skip(1) {
            if slot.is_none() {
                *slot = Some(sim);
                return i as u32;
            }
        }
        let id = st.sims.len() as u32;
        st.sims.push(Some(sim));
        id
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn sim_year(handle: u32) -> i32 {
    let res = STATE.with(|s| {
        let mut st = s.borrow_mut();
        let sim = st.sims.get_mut(handle as usize).and_then(|x| x.as_mut());
        match sim {
            Some(sim) => sim.year(),
            None => Err("Invalid simulator handle".into()),
        }
    });
    match res {
        Ok(()) => 0,
        Err(msg) => {
            set_err(msg);
            -1
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn sim_years(handle: u32, count: u32) -> i32 {
    let res = STATE.with(|s| {
        let mut st = s.borrow_mut();
        let sim = st.sims.get_mut(handle as usize).and_then(|x| x.as_mut());
        match sim {
            Some(sim) => {
                for _ in 0..count {
                    sim.year()?;
                }
                Ok(())
            }
            None => Err("Invalid simulator handle".into()),
        }
    });
    match res {
        Ok(()) => 0,
        Err(msg) => {
            set_err(msg);
            -1
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn sim_snapshot(handle: u32) -> i32 {
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        let State { sims, snap, .. } = &mut *st;
        match sims.get_mut(handle as usize).and_then(|x| x.as_mut()) {
            Some(sim) => {
                sim.snapshot(snap);
                0
            }
            None => -1,
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn sim_free(handle: u32) {
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        if let Some(slot) = st.sims.get_mut(handle as usize) {
            *slot = None;
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn snap_meta_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.meta.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_stem_f64_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.stem_f64.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_stem_year_ptr() -> *const i32 {
    STATE.with(|s| s.borrow().snap.stem_year.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_br_i32_ptr() -> *const i32 {
    STATE.with(|s| s.borrow().snap.br_i32.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_br_along_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.br_along.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_nodes_f64_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.nodes_f64.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_nodes_year_ptr() -> *const i32 {
    STATE.with(|s| s.borrow().snap.nodes_year.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_ids_u8_ptr() -> *const u8 {
    STATE.with(|s| s.borrow().snap.ids_u8.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_whorls_f64_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.whorls_f64.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn snap_stubs_f64_ptr() -> *const f64 {
    STATE.with(|s| s.borrow().snap.stubs_f64.as_ptr())
}

// ---- SkyField FFI ----

#[unsafe(no_mangle)]
pub unsafe extern "C" fn sky_new(cards_ptr: *const f64, card_count: usize) -> u32 {
    let cards = if card_count > 0 {
        unsafe { std::slice::from_raw_parts(cards_ptr, card_count * 7) }
    } else {
        &[]
    };
    let field = SkyField::new(cards);
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        for (i, slot) in st.skies.iter_mut().enumerate().skip(1) {
            if slot.is_none() {
                *slot = Some(field);
                return i as u32;
            }
        }
        let id = st.skies.len() as u32;
        st.skies.push(Some(field));
        id
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn sky_exposure_cards(handle: u32, cards_ptr: *const f64, card_count: usize, out_ptr: *mut f32) {
    if card_count == 0 {
        return;
    }
    let cards = unsafe { std::slice::from_raw_parts(cards_ptr, card_count * 7) };
    let out = unsafe { std::slice::from_raw_parts_mut(out_ptr, card_count * 2) };
    STATE.with(|s| {
        if let Some(Some(f)) = s.borrow().skies.get(handle as usize) {
            f.exposure_cards(cards, out);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn sky_query_one(handle: u32, x: f64, y: f64, z: f64) -> f64 {
    STATE.with(|s| {
        s.borrow()
            .skies
            .get(handle as usize)
            .and_then(|x| x.as_ref())
            .map_or(1.0, |f| f.query(x, y, z))
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn sky_wood_shade(
    handle: u32,
    pos_ptr: *const f64,
    first_leaf: usize,
    low: f64,
    k: f64,
    light_ptr: *mut f64,
) {
    if first_leaf == 0 {
        return;
    }
    let pos = unsafe { std::slice::from_raw_parts(pos_ptr, first_leaf * 3) };
    let light = unsafe { std::slice::from_raw_parts_mut(light_ptr, first_leaf) };
    STATE.with(|s| {
        if let Some(Some(f)) = s.borrow_mut().skies.get_mut(handle as usize) {
            f.wood_sky_shade(pos, first_leaf, low, k, light);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn sky_free(handle: u32) {
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        if let Some(slot) = st.skies.get_mut(handle as usize) {
            *slot = None;
        }
    });
}

// ---- ThinEvenly FFI ----

#[unsafe(no_mangle)]
pub unsafe extern "C" fn thin_new(
    mids_ptr: *const f64,
    keeps_ptr: *const f64,
    sky_ptr: *const f32,
    count: usize,
) -> u32 {
    let mids = if count > 0 { unsafe { std::slice::from_raw_parts(mids_ptr, count * 3) } } else { &[] };
    let keeps = if count > 0 { unsafe { std::slice::from_raw_parts(keeps_ptr, count) } } else { &[] };
    let sky = if count > 0 { unsafe { std::slice::from_raw_parts(sky_ptr, count * 2) } } else { &[] };
    let graph = ThinGraph::new(mids, keeps, sky);
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        for (i, slot) in st.thins.iter_mut().enumerate().skip(1) {
            if slot.is_none() {
                *slot = Some(graph);
                return i as u32;
            }
        }
        let id = st.thins.len() as u32;
        st.thins.push(Some(graph));
        id
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn thin_run(handle: u32, share: f64, k: f64, out_ptr: *mut u8, count: usize) {
    if count == 0 {
        return;
    }
    let out = unsafe { std::slice::from_raw_parts_mut(out_ptr, count) };
    STATE.with(|s| {
        if let Some(Some(g)) = s.borrow().thins.get(handle as usize) {
            g.thin(share, k, out);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn thin_free(handle: u32) {
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        if let Some(slot) = st.thins.get_mut(handle as usize) {
            *slot = None;
        }
    });
}
