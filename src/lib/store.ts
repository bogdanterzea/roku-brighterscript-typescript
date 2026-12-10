import { getRegistry } from "@roku-sdk/runtime/registry";

// Registry storage shared with the BrighterScript half (brighterscript/source/shared/Store.bs):
// the same section, the same keys and the same JSON shapes.
const SECTION = "pokelab";

export interface Favorite {
    id: number;
    name: string;
}

export interface Settings {
    artwork: string;
    sort: string;
    autoplayHero: boolean;
    showPerf: boolean;
    types: string[];
}

const defaultSettings: Settings = {
    artwork: "official",
    sort: "number",
    autoplayHero: true,
    showPerf: true,
    types: []
};

async function section() {
    const registry = await getRegistry();
    return { registry, section: registry.create(SECTION) };
}

export async function readJson(key: string): Promise<unknown> {
    const { section: store } = await section();
    const raw = store.read(key);
    if (raw === null) return undefined;
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return undefined;
    }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
    const { registry, section: store } = await section();
    store.write(key, JSON.stringify(value));
    await registry.flush();
}

const isFavorite = (value: unknown): value is Favorite =>
    typeof (value as Favorite | null)?.id === "number" && typeof (value as Favorite | null)?.name === "string";

export async function readFavorites(): Promise<Favorite[]> {
    const saved = await readJson("favorites");
    return Array.isArray(saved) ? saved.filter(isFavorite) : [];
}

// Returns true when the Pokémon is now a favorite.
export async function toggleFavorite(id: number, name: string): Promise<boolean> {
    const current = await readFavorites();
    const kept = current.filter(entry => entry.id !== id);
    const added = kept.length === current.length;
    await writeJson("favorites", added ? [{ id, name }, ...kept] : kept);
    return added;
}

export async function clearFavorites(): Promise<void> {
    await writeJson("favorites", []);
}

export async function readSettings(): Promise<Settings> {
    const saved = await readJson("settings");
    return { ...defaultSettings, ...(saved !== null && typeof saved === "object" ? (saved as Partial<Settings>) : {}) };
}

export async function saveSettings(settings: Settings): Promise<void> {
    await writeJson("settings", settings);
}

export async function readResumePosition(key: string): Promise<number> {
    const { section: store } = await section();
    const raw = store.read(`resume:${key}`);
    return raw === null ? 0 : parseInt(raw, 10) || 0;
}

export async function saveResumePosition(key: string, seconds: number): Promise<void> {
    const { registry, section: store } = await section();
    if (seconds <= 0) store.delete(`resume:${key}`);
    else store.write(`resume:${key}`, String(Math.floor(seconds)));
    await registry.flush();
}
