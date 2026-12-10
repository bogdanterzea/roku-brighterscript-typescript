// PokeAPI (https://pokeapi.co/docs/v2) client and the shapers that cut its large responses
// down to what a screen draws. brighterscript/source/shared/Poke.bs is the BrighterScript twin;
// the shapes match field for field so both halves render from the same data.

const API = "https://pokeapi.co/api/v2";
const SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
// National Pokédex size. The API also lists alternate forms with ids from 10001 up; they are skipped.
export const POKEDEX_SIZE = 1025;

export interface PokemonSummary {
    id: number;
    name: string;
    title: string;
    number: string;
}

export interface PokemonList {
    total: number;
    items: PokemonSummary[];
}

export interface Stat {
    key: string;
    label: string;
    value: number;
}

export interface Pokemon {
    id: number;
    name: string;
    title: string;
    number: string;
    types: string[];
    heightM: number;
    weightKg: number;
    baseExperience: number;
    abilities: { name: string; title: string; hidden: boolean }[];
    stats: Stat[];
    statTotal: number;
    speciesId: number;
}

export interface Species {
    genus: string;
    flavorText: string;
    color: string;
    habitat: string;
    generation: string;
    legendary: boolean;
    mythical: boolean;
    captureRate: number;
    evolutionChainId: number;
}

export interface EvolutionStage extends PokemonSummary {
    depth: number;
    detail: string;
}

export interface TypeRoster {
    name: string;
    title: string;
    items: PokemonSummary[];
}

export interface Timing {
    networkMs: number;
    parseMs: number;
    chars: number;
    fromCache: boolean;
}

export interface Loaded<T> {
    data: T;
    timing: Timing;
}

export const urls = {
    list: (offset: number, limit: number) => `${API}/pokemon?offset=${offset}&limit=${limit}`,
    index: () => `${API}/pokemon?offset=0&limit=${POKEDEX_SIZE}`,
    pokemon: (id: number) => `${API}/pokemon/${id}`,
    species: (id: number) => `${API}/pokemon-species/${id}`,
    evolution: (chainId: number) => `${API}/evolution-chain/${chainId}`,
    type: (typeName: string) => `${API}/type/${typeName}`,
    artwork: (id: number) => `${SPRITES}/other/official-artwork/${id}.png`,
    shinyArtwork: (id: number) => `${SPRITES}/other/official-artwork/shiny/${id}.png`,
    homeArtwork: (id: number) => `${SPRITES}/other/home/${id}.png`,
    sprite: (id: number) => `${SPRITES}/${id}.png`
};

// ---- small readers for parsed JSON: the API sends nulls and the shapes must not ----

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json => (value !== null && typeof value === "object" ? (value as Json) : {});
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string => (typeof value === "string" ? value : "");
const asWhole = (value: unknown): number => (typeof value === "number" ? Math.trunc(value) : 0);
const nameOf = (value: unknown): string => asText(asObject(value).name);
const urlOf = (value: unknown): string => asText(asObject(value).url);

export function idFromUrl(url: string): number {
    const parts = url.split("/").filter(part => part !== "");
    return parts.length === 0 ? 0 : parseInt(parts[parts.length - 1], 10) || 0;
}

export function title(name: string): string {
    return name
        .split("-")
        .filter(word => word !== "")
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

export function numberLabel(id: number): string {
    let digits = String(id);
    while (digits.length < 3) digits = `0${digits}`;
    return `#${digits}`;
}

const statLabels: Record<string, string> = {
    hp: "HP",
    attack: "Attack",
    defense: "Defense",
    "special-attack": "Sp. Atk",
    "special-defense": "Sp. Def",
    speed: "Speed"
};

function summary(name: string, url: string): PokemonSummary {
    const id = idFromUrl(url);
    return { id, name, title: title(name), number: numberLabel(id) };
}

const inPokedex = (item: PokemonSummary) => item.id > 0 && item.id <= POKEDEX_SIZE;

// ---- shapers ----

export function shapeList(json: unknown): PokemonList {
    const body = asObject(json);
    const items = asList(body.results)
        .map(entry => summary(nameOf(entry), urlOf(entry)))
        .filter(inPokedex);
    const count = asWhole(body.count);
    return { total: count > 0 && count < POKEDEX_SIZE ? count : POKEDEX_SIZE, items };
}

export function shapePokemon(json: unknown): Pokemon {
    const body = asObject(json);
    const id = asWhole(body.id);
    if (id === 0) throw new Error("The response had no Pokémon id");
    const stats = asList(body.stats).map(slot => {
        const key = nameOf(asObject(slot).stat);
        return { key, label: statLabels[key] ?? title(key), value: asWhole(asObject(slot).base_stat) };
    });
    return {
        id,
        name: asText(body.name),
        title: title(asText(body.name)),
        number: numberLabel(id),
        types: asList(body.types).map(slot => nameOf(asObject(slot).type)),
        heightM: asWhole(body.height) / 10,
        weightKg: asWhole(body.weight) / 10,
        baseExperience: asWhole(body.base_experience),
        abilities: asList(body.abilities).map(slot => {
            const name = nameOf(asObject(slot).ability);
            return { name, title: title(name), hidden: asObject(slot).is_hidden === true };
        }),
        stats,
        statTotal: stats.reduce((total, stat) => total + stat.value, 0),
        speciesId: idFromUrl(urlOf(body.species))
    };
}

export function shapeSpecies(json: unknown): Species {
    const body = asObject(json);
    const english = (entry: unknown) => nameOf(asObject(entry).language) === "en";
    const genera = asList(body.genera).filter(english);
    // The newest English entry is last; the oldest ones are full of line-break artefacts.
    const flavors = asList(body.flavor_text_entries).filter(english);
    const flavor = flavors.length > 0 ? asText(asObject(flavors[flavors.length - 1]).flavor_text) : "";
    return {
        genus: genera.length > 0 ? asText(asObject(genera[genera.length - 1]).genus) : "",
        flavorText: flavor.replace(/[\n\f\r]/g, " ").replace(/­/g, ""),
        color: nameOf(body.color),
        habitat: title(nameOf(body.habitat)),
        generation: nameOf(body.generation).replace("generation-", "").toUpperCase(),
        legendary: body.is_legendary === true,
        mythical: body.is_mythical === true,
        captureRate: asWhole(body.capture_rate),
        evolutionChainId: idFromUrl(urlOf(body.evolution_chain))
    };
}

function evolutionDetail(detail: unknown): string {
    if (detail === undefined) return "";
    const body = asObject(detail);
    if (typeof body.min_level === "number") return `Lv. ${body.min_level}`;
    const item = nameOf(body.item);
    if (item !== "") return title(item);
    if (typeof body.min_happiness === "number") return "Friendship";
    const trigger = nameOf(body.trigger);
    return trigger !== "" ? title(trigger) : "";
}

export function shapeEvolution(json: unknown): { stages: EvolutionStage[] } {
    const stages: EvolutionStage[] = [];
    const visit = (link: unknown, depth: number) => {
        const body = asObject(link);
        const item = summary(nameOf(body.species), urlOf(body.species));
        if (inPokedex(item)) {
            stages.push({ ...item, depth, detail: evolutionDetail(asList(body.evolution_details)[0]) });
        }
        for (const child of asList(body.evolves_to)) visit(child, depth + 1);
    };
    visit(asObject(json).chain, 0);
    return { stages };
}

export function shapeType(json: unknown): TypeRoster {
    const body = asObject(json);
    const items = asList(body.pokemon)
        .map(slot => {
            const pokemon = asObject(slot).pokemon;
            return summary(nameOf(pokemon), urlOf(pokemon));
        })
        .filter(inPokedex);
    return { name: asText(body.name), title: title(asText(body.name)), items };
}

// ---- transport: one cache and one in-flight table for the whole TypeScript half ----

const CACHE_LIMIT = 150;
const TIMEOUT_MS = 15000;
const cache = new Map<string, unknown>();
const inFlight = new Map<string, Promise<Loaded<unknown>>>();

// Testing aid set through TsRuntimeBridge: the next N network requests fail.
let simulatedFailures = 0;

export function simulateFailures(count: number): void {
    simulatedFailures = Math.max(0, Math.floor(count));
}

// The same counters the BrighterScript worker publishes on its `stats` field.
export const apiStats = { requests: 0, network: 0, cacheHits: 0, joined: 0, failures: 0, chars: 0 };

// A cancel rejects with a plain { name: "AbortError" } object, not an Error instance.
export const isAbort = (error: unknown): boolean => (error as { name?: unknown } | null)?.name === "AbortError";

export function errorMessage(error: unknown): string {
    const message = (error as { message?: unknown } | null)?.message;
    return typeof message === "string" && message !== "" ? message : "Unknown error";
}

function remember(key: string, value: unknown): void {
    if (cache.size >= CACHE_LIMIT) {
        const oldest = cache.keys().next();
        if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(key, value);
}

// Screens do not cancel: several of them can be waiting on one shared transfer, so a screen
// that goes away simply ignores the result (see useAlive in ./lifecycle).
async function load<T>(kind: string, url: string, shape: (json: unknown) => T): Promise<Loaded<T>> {
    const key = `${kind}|${url}`;
    apiStats.requests++;
    if (cache.has(key)) {
        apiStats.cacheHits++;
        const data = cache.get(key) as T;
        // Re-insert so the Map's insertion order doubles as the LRU order.
        cache.delete(key);
        cache.set(key, data);
        return { data, timing: { networkMs: 0, parseMs: 0, chars: 0, fromCache: true } };
    }
    const joined = inFlight.get(key) as Promise<Loaded<T>> | undefined;
    if (joined !== undefined) {
        apiStats.joined++;
        return joined;
    }
    apiStats.network++;
    if (simulatedFailures > 0) {
        simulatedFailures--;
        apiStats.failures++;
        throw new Error("Simulated network failure (failRequests)");
    }
    const pending = fetchAndShape(url, shape);
    inFlight.set(key, pending);
    try {
        const loaded = await pending;
        remember(key, loaded.data);
        apiStats.chars += loaded.timing.chars;
        return loaded;
    } catch (error) {
        apiStats.failures++;
        throw error;
    } finally {
        inFlight.delete(key);
    }
}

async function fetchAndShape<T>(url: string, shape: (json: unknown) => T): Promise<Loaded<T>> {
    const started = performance.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort("timeout"), TIMEOUT_MS);
    try {
        const response = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text();
        const networkMs = performance.now() - started;
        const parseStarted = performance.now();
        // Not response.json(): on a body that is not JSON the firmware throws outside the promise.
        const data = shape(JSON.parse(text) as unknown);
        return {
            data,
            timing: { networkMs, parseMs: performance.now() - parseStarted, chars: text.length, fromCache: false }
        };
    } catch (error) {
        if (isAbort(error)) throw new Error("The request timed out");
        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

// The first fetch after launch also sets up the TLS connection, about 0.6 s on a Roku Express
// 4K+; later requests reuse it. Opening it at startup takes that cost off the first screen.
// The firmware already negotiates gzip and decompresses, so no Accept-Encoding is needed.
export function warmUpConnection(): void {
    void fetch(urls.list(0, 1), { headers: { Accept: "application/json" } }).then(
        response => response.text(),
        () => undefined
    );
}

export const pokeApi = {
    list: (offset: number, limit: number) => load("list", urls.list(offset, limit), shapeList),
    index: () => load("list", urls.index(), shapeList),
    pokemon: (id: number) => load("pokemon", urls.pokemon(id), shapePokemon),
    species: (id: number) => load("species", urls.species(id), shapeSpecies),
    evolution: (chainId: number) => load("evolution", urls.evolution(chainId), shapeEvolution),
    type: (typeName: string) => load("type", urls.type(typeName), shapeType)
};
