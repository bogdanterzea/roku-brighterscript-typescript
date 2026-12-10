import { clock } from "../../lib/format";

// The CPU workloads, the same ones BsBenchScreen.bs runs, and the results both screens save.

const JSON_OBJECTS = 2000;
const JSON_ROUNDS = 5;
const SORT_NUMBERS = 10000;
const SORT_STRINGS = 5000;
const FIB_INPUT = 24;
const STRING_APPENDS = 20000;
const NAME_PARTS = ["pika", "chu", "bulba", "saur", "char", "mander", "squir", "tle", "eevee", "snorlax"];
const FIRST_FRESH_ID = 300;
const LAST_FRESH_ID = 1025;

export interface BenchResult {
    ms: number;
    detail: string;
    failed?: boolean;
}

export type Results = Record<string, BenchResult | undefined>;

// Reads what writeJson saved, from either screen, dropping anything that is not a result.
export function resultsOf(saved: unknown): Results {
    const results = (saved as { results?: unknown } | null | undefined)?.results;
    if (results === null || typeof results !== "object") return {};
    const parsed: Results = {};
    for (const [key, value] of Object.entries(results as Record<string, unknown>)) {
        const entry = value as { ms?: unknown; detail?: unknown } | null;
        if (typeof entry?.ms === "number")
            parsed[key] = { ms: entry.ms, detail: typeof entry.detail === "string" ? entry.detail : "" };
    }
    return parsed;
}

// A failure is shown on the screen that ran it but never saved, so the other screen does not
// read it as a time.
export function withoutFailures(results: Results): Results {
    const succeeded: Results = {};
    for (const [key, result] of Object.entries(results)) {
        if (result !== undefined && result.failed !== true) succeeded[key] = result;
    }
    return succeeded;
}

export function benchJson(): BenchResult {
    const elapsed = clock();
    const pokemon = [];
    for (let i = 0; i < JSON_OBJECTS; i++) {
        pokemon.push({
            id: i,
            name: `pokemon-${i}`,
            types: ["grass", "poison"],
            height: i % 20,
            weight: i * 3,
            legendary: i % 50 === 0,
            stats: [
                { name: "hp", value: i % 255 },
                { name: "attack", value: (i * 7) % 255 },
                { name: "defense", value: (i * 11) % 255 },
                { name: "special-attack", value: (i * 13) % 255 },
                { name: "special-defense", value: (i * 17) % 255 },
                { name: "speed", value: (i * 19) % 255 }
            ]
        });
    }
    let chars = 0;
    for (let round = 0; round < JSON_ROUNDS; round++) {
        const text = JSON.stringify(pokemon);
        const parsed: unknown = JSON.parse(text);
        if (Array.isArray(parsed)) chars = text.length;
    }
    return { ms: elapsed(), detail: `${chars} chars` };
}

export function benchSort(): BenchResult {
    const numbers = Array.from({ length: SORT_NUMBERS }, () => Math.random());
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const words: string[] = [];
    for (let i = 0; i < SORT_STRINGS; i++) {
        let word = "";
        for (let j = 0; j < 8; j++) word += letters.charAt(Math.floor(Math.random() * 26));
        words.push(word);
    }
    const elapsed = clock();
    numbers.sort((left, right) => left - right);
    words.sort();
    return { ms: elapsed(), detail: "" };
}

export function fibonacci(n: number): number {
    return n < 2 ? n : fibonacci(n - 1) + fibonacci(n - 2);
}

export function benchFib(): BenchResult {
    const elapsed = clock();
    const result = fibonacci(FIB_INPUT);
    return { ms: elapsed(), detail: `= ${result}` };
}

export function benchStrings(): BenchResult {
    const elapsed = clock();
    let text = "";
    for (let i = 0; i < STRING_APPENDS; i++) text += NAME_PARTS[i % NAME_PARTS.length];
    return { ms: elapsed(), detail: `${text.length} chars` };
}

// Ids from #300 up that this benchmark has not asked for before. Other screens seldom load those,
// so the cache rarely answers instead of the network, and the result says when it did.
const requestedIds = new Set<number>();

export function freshIds(count: number): number[] {
    if (requestedIds.size > 600) requestedIds.clear();
    const ids: number[] = [];
    while (ids.length < count) {
        const id = FIRST_FRESH_ID + Math.floor(Math.random() * (LAST_FRESH_ID - FIRST_FRESH_ID + 1));
        if (!requestedIds.has(id)) {
            requestedIds.add(id);
            ids.push(id);
        }
    }
    return ids;
}
