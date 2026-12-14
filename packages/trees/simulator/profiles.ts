// The profiles in the repo, checked as they are loaded. A new one is added here.
import rauh1 from '../profiles/categories/rauh-1.json';
import pinusSylvestris from '../profiles/pinus-sylvestris.json';
import sources from '../profiles/sources.json';
import { loadProfile, type Profile } from './profile';

export const PROFILES: Record<string, Profile> = Object.fromEntries([
    loadProfile(pinusSylvestris, rauh1, sources),
].map(p => [p.id, p]));

export function profile(id: string): Profile {
    const found = Object.hasOwn(PROFILES, id) ? PROFILES[id] : undefined;
    if (!found) throw Error(`Unknown profile '${id}' (${Object.keys(PROFILES).join(', ')})`);
    return found;
}
