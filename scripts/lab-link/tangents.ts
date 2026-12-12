// Tangents for a shown tree as Unity's model importer makes them for a built one (TreeToolBuilder: importTangents
// CalculateMikk): Morten Mikkelsen's tangent space (mikktspace.c, zlib licence) for a triangle mesh, written out here
// for the link's buffers. Unity's own Mesh.RecalculateTangents is another method: on a leaf card whose soft normal lies
// near the card's plane the two give different frames, and the leaf shader then lights the card differently (pale
// against green), so a shown tree would not be the tree that gets saved.
//
// The method, for triangles: each triangle has the direction its u grows in (vOs) and whether its uv keeps the
// winding (orientation). Round a vertex, triangles that meet along edges and have the same orientation form a group;
// the group's tangent is the sum of its triangles' vOs, each projected into the plane of the vertex normal, normalised
// and weighted by the triangle's angle at the vertex. A vertex with more than one group gets one tangent per group
// (the importer splits it; so does this, when the tangents differ). w is +1 where the uv keeps the winding, else -1.
// Vertices are taken as indexed (the importer welds equal ones first; the generator's are already shared where equal).

const NOT_ZERO = 1.1754943508222875e-38;   // FLT_MIN

export interface Tangents {
    /** x, y, z, w per vertex, the added vertices last. */
    tangents: Float32Array;
    /** For each added vertex, the vertex it is a copy of. The index list is rewritten to use them. */
    added: number[];
}

/** pos, nrm: 3 per vertex; uv: 2 per vertex; idx: 3 per triangle, rewritten where a vertex is split. */
export function mikkTangents(pos: Float32Array, nrm: Float32Array, uv: Float32Array, idx: Uint32Array): Tangents {
    const nVerts = pos.length / 3, nTris = idx.length / 3;
    // ---- per triangle: vOs, orientation, group-with-any, degenerate ----
    const os = new Float64Array(nTris * 3);
    const orient = new Uint8Array(nTris), any = new Uint8Array(nTris), degenerate = new Uint8Array(nTris);
    for (let f = 0; f < nTris; f++) {
        const a = idx[3 * f]!, b = idx[3 * f + 1]!, c = idx[3 * f + 2]!;
        const ax = pos[3 * a]!, ay = pos[3 * a + 1]!, az = pos[3 * a + 2]!;
        const bx = pos[3 * b]!, by = pos[3 * b + 1]!, bz = pos[3 * b + 2]!;
        const cx = pos[3 * c]!, cy = pos[3 * c + 1]!, cz = pos[3 * c + 2]!;
        if ((ax === bx && ay === by && az === bz) || (ax === cx && ay === cy && az === cz) || (bx === cx && by === cy && bz === cz)) { degenerate[f] = 1; any[f] = 1; continue; }
        const t21x = uv[2 * b]! - uv[2 * a]!, t21y = uv[2 * b + 1]! - uv[2 * a + 1]!, t31x = uv[2 * c]! - uv[2 * a]!, t31y = uv[2 * c + 1]! - uv[2 * a + 1]!;
        const d1x = bx - ax, d1y = by - ay, d1z = bz - az, d2x = cx - ax, d2y = cy - ay, d2z = cz - az;
        const area = t21x * t31y - t21y * t31x;
        orient[f] = area > 0 ? 1 : 0;
        any[f] = 1;
        if (Math.abs(area) > NOT_ZERO) {
            const sx = t31y * d1x - t21y * d2x, sy = t31y * d1y - t21y * d2y, sz = t31y * d1z - t21y * d2z;
            const tx = -t31x * d1x + t21x * d2x, ty = -t31x * d1y + t21x * d2y, tz = -t31x * d1z + t21x * d2z;
            const lenS = Math.hypot(sx, sy, sz), lenT = Math.hypot(tx, ty, tz), sign = orient[f] ? 1 : -1;
            if (lenS > NOT_ZERO) { os[3 * f] = sign / lenS * sx; os[3 * f + 1] = sign / lenS * sy; os[3 * f + 2] = sign / lenS * sz; }
            if (lenS / Math.abs(area) > NOT_ZERO && lenT / Math.abs(area) > NOT_ZERO) any[f] = 0;
        }
    }
    // ---- neighbours across edges: the next triangle (by number) that has the edge the other way round ----
    const neighbour = new Int32Array(nTris * 3).fill(-1);
    // Each edge is filed under its lower vertex, in triangle order (typed arrays: a Map of lists took five times as long).
    const start = new Int32Array(nVerts + 1);
    for (let f = 0; f < nTris; f++) {
        if (degenerate[f]) continue;
        for (let e = 0; e < 3; e++) { const a = idx[3 * f + e]!, b = idx[3 * f + (e + 1) % 3]!; start[(a < b ? a : b) + 1]!++; }
    }
    for (let v = 0; v < nVerts; v++) start[v + 1]! += start[v]!;
    const fill = start.slice(0, nVerts), slots = new Int32Array(start[nVerts]!), other = new Int32Array(start[nVerts]!);
    for (let f = 0; f < nTris; f++) {
        if (degenerate[f]) continue;
        for (let e = 0; e < 3; e++) {
            const a = idx[3 * f + e]!, b = idx[3 * f + (e + 1) % 3]!, low = a < b ? a : b, at = fill[low]!++;
            slots[at] = f * 4 + e; other[at] = a < b ? b : a;
        }
    }
    for (let v = 0; v < nVerts; v++) for (let i = start[v]!, end = start[v + 1]!; i < end; i++) {
        const f = slots[i]! >> 2, e = slots[i]! & 3;
        if (neighbour[3 * f + e] !== -1) continue;
        const from = idx[3 * f + e]!, high = other[i]!;
        for (let j = i + 1; j < end; j++) {
            if (other[j] !== high) continue;
            const g = slots[j]! >> 2, h = slots[j]! & 3;
            if (neighbour[3 * g + h] !== -1 || idx[3 * g + (h + 1) % 3] !== from) continue;
            neighbour[3 * f + e] = g; neighbour[3 * g + h] = f;
            break;
        }
    }
    // ---- groups round each vertex ----
    const group = new Int32Array(nTris * 3).fill(-1);
    const groupVertex: number[] = [], groupOrient: number[] = [], groupStart: number[] = [], members: number[] = [];
    const touched = new Uint8Array(nTris);   // a group-with-any triangle takes the orientation of the first group to reach it
    const stack: number[] = [];
    for (let f = 0; f < nTris; f++) for (let i = 0; i < 3; i++) {
        if (any[f] || group[3 * f + i] !== -1) continue;
        const g = groupVertex.length, v = idx[3 * f + i]!, keeps = orient[f]!;
        groupVertex.push(v); groupOrient.push(keeps); groupStart.push(members.length);
        group[3 * f + i] = g; members.push(f);
        stack.length = 0;
        const left = neighbour[3 * f + i]!, right = neighbour[3 * f + (i > 0 ? i - 1 : 2)]!;
        if (right >= 0) stack.push(right);
        if (left >= 0) stack.push(left);
        while (stack.length) {
            const t = stack.pop()!;
            const k = idx[3 * t] === v ? 0 : idx[3 * t + 1] === v ? 1 : idx[3 * t + 2] === v ? 2 : -1;
            if (k < 0 || group[3 * t + k] !== -1) continue;
            if (any[t] && !touched[t]) { orient[t] = keeps; touched[t] = 1; }
            if (orient[t] !== keeps) continue;
            group[3 * t + k] = g; members.push(t);
            const l = neighbour[3 * t + k]!, r = neighbour[3 * t + (k > 0 ? k - 1 : 2)]!;
            if (r >= 0) stack.push(r);
            if (l >= 0) stack.push(l);
        }
    }
    groupStart.push(members.length);
    // ---- a tangent per group ----
    const nGroups = groupVertex.length, groupT = new Float32Array(nGroups * 3);
    for (let g = 0; g < nGroups; g++) {
        const v = groupVertex[g]!, nx = nrm[3 * v]!, ny = nrm[3 * v + 1]!, nz = nrm[3 * v + 2]!;
        const px = pos[3 * v]!, py = pos[3 * v + 1]!, pz = pos[3 * v + 2]!;
        let rx = 0, ry = 0, rz = 0;
        for (let m = groupStart[g]!; m < groupStart[g + 1]!; m++) {
            const f = members[m]!;
            if (any[f]) continue;
            const i = idx[3 * f] === v ? 0 : idx[3 * f + 1] === v ? 1 : 2;
            let d = nx * os[3 * f]! + ny * os[3 * f + 1]! + nz * os[3 * f + 2]!;
            let sx = os[3 * f]! - d * nx, sy = os[3 * f + 1]! - d * ny, sz = os[3 * f + 2]! - d * nz;
            let l = Math.hypot(sx, sy, sz);
            if (l > NOT_ZERO) { sx /= l; sy /= l; sz /= l; }
            const i2 = idx[3 * f + (i < 2 ? i + 1 : 0)]!, i0 = idx[3 * f + (i > 0 ? i - 1 : 2)]!;
            let ux = pos[3 * i0]! - px, uy = pos[3 * i0 + 1]! - py, uz = pos[3 * i0 + 2]! - pz;
            d = nx * ux + ny * uy + nz * uz; ux -= d * nx; uy -= d * ny; uz -= d * nz;
            l = Math.hypot(ux, uy, uz); if (l > NOT_ZERO) { ux /= l; uy /= l; uz /= l; }
            let wx = pos[3 * i2]! - px, wy = pos[3 * i2 + 1]! - py, wz = pos[3 * i2 + 2]! - pz;
            d = nx * wx + ny * wy + nz * wz; wx -= d * nx; wy -= d * ny; wz -= d * nz;
            l = Math.hypot(wx, wy, wz); if (l > NOT_ZERO) { wx /= l; wy /= l; wz /= l; }
            const angle = Math.acos(Math.max(-1, Math.min(1, ux * wx + uy * wy + uz * wz)));
            rx += angle * sx; ry += angle * sy; rz += angle * sz;
        }
        const l = Math.hypot(rx, ry, rz);
        if (l > NOT_ZERO) { rx /= l; ry /= l; rz /= l; }
        groupT[3 * g] = rx; groupT[3 * g + 1] = ry; groupT[3 * g + 2] = rz;
    }
    // ---- per vertex: its first group's tangent; another group with another tangent gets a copy of the vertex ----
    const first = new Int32Array(nVerts).fill(-1);
    const out: number[] = new Array(nVerts * 4);
    for (let v = 0; v < nVerts; v++) { out[4 * v] = 1; out[4 * v + 1] = 0; out[4 * v + 2] = 0; out[4 * v + 3] = -1; }   // mikktspace's own, where no triangle gives one
    const added: number[] = [], copyOf = new Map<number, number>();   // group -> the vertex its corners use
    const same = (g: number, h: number) => groupOrient[g] === groupOrient[h]
        && Math.abs(groupT[3 * g]! - groupT[3 * h]!) + Math.abs(groupT[3 * g + 1]! - groupT[3 * h + 1]!) + Math.abs(groupT[3 * g + 2]! - groupT[3 * h + 2]!) < 1e-5;
    for (let g = 0; g < nGroups; g++) {
        const v = groupVertex[g]!;
        if (first[v] === -1) {
            first[v] = g;
            out[4 * v] = groupT[3 * g]!; out[4 * v + 1] = groupT[3 * g + 1]!; out[4 * v + 2] = groupT[3 * g + 2]!; out[4 * v + 3] = groupOrient[g] ? 1 : -1;
        } else if (!same(g, first[v]!)) {
            copyOf.set(g, nVerts + added.length);
            added.push(v);
            out.push(groupT[3 * g]!, groupT[3 * g + 1]!, groupT[3 * g + 2]!, groupOrient[g] ? 1 : -1);
        }
    }
    if (copyOf.size) for (let c = 0; c < group.length; c++) { const to = copyOf.get(group[c]!); if (to !== undefined) idx[c] = to; }
    return { tangents: Float32Array.from(out), added };
}
