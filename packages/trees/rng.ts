// The random numbers of every tree. Its own file, so that the simulator can draw without the mesher.

type V3 = [number, number, number];

/** Seeded (mulberry32): the same seed always gives the same tree. */
export class TreeRng {
    private state: number;
    constructor(seed: number) { this.state = (seed >>> 0) || 1; }
    next(): number {
        let t = (this.state += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    uniform(a: number, b: number): number { return a + (b - a) * this.next(); }
    normal(sd = 1): number {
        const u = Math.max(this.next(), 1e-12), v = this.next();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sd;
    }
    normal3(sd = 1): V3 { return [this.normal(sd), this.normal(sd), this.normal(sd)]; }
    pick<T>(list: T[]): T { return list[Math.min(list.length - 1, Math.floor(this.next() * list.length))]!; }
    seed(): number { return Math.floor(this.next() * 4294967296); }
}
