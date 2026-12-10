import { RootFocusBoundary, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { getAppInfo } from "@roku-sdk/runtime/app-info";
import { createSignal, For, onMount } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { sharedEffect } from "../../lib/effects";
import { useAlive, useHost } from "../../lib/lifecycle";
import { errorMessage, pokeApi } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { readJson, writeJson } from "../../lib/store";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsBenchScreen");
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

const NODE_COUNT = 500;
const JSON_OBJECTS = 2000;
const JSON_ROUNDS = 5;
const SORT_NUMBERS = 10000;
const SORT_STRINGS = 5000;
const FIB_INPUT = 24;
const STRING_APPENDS = 20000;
const FIELD_WRITES = 2000;
const NETWORK_REQUESTS = 10;
const ROW_HEIGHT = 80;
const FRAME_MS = 50;
const PROBE_TIMEOUT_MS = 10000;
// A sideloaded build is JavaScript. `rk dev` adds __DEV__ and the development wrappers;
// --optimize-on-device asks the device to run the Hermes optimizer at launch; only a store
// install runs the bytecode Roku compiles at publishing. Timings depend on which one this is.
const DEV_BUILD = typeof __DEV__ !== "undefined" && __DEV__;

function buildFlavor(): string {
    if (DEV_BUILD) return "rk dev build: unoptimised JavaScript, so timings are pessimistic";
    const app = getAppInfo();
    if (app !== null && !app.isDev) return "store build: Hermes bytecode compiled at publishing";
    if (app?.getManifestValue("enable_hermes_optimization") === "1")
        return "sideloaded release build, Hermes optimizer on";
    return "sideloaded release build: minified JavaScript, optimizer off";
}

interface Benchmark {
    key: string;
    title: string;
    workload: string;
    caption: string;
}

const BENCHMARKS: Benchmark[] = [
    {
        key: "nodes",
        title: "500 nodes",
        workload: "500 created + removed",
        caption: "Signal-driven <For>, until the render thread applied it"
    },
    {
        key: "json",
        title: "JSON round trip",
        workload: "2,000 objects × 5 rounds",
        caption: "JSON.stringify and JSON.parse"
    },
    { key: "sort", title: "Sort", workload: "10k numbers + 5k strings", caption: "Array.prototype.sort" },
    { key: "fib", title: "fib(24)", workload: "150,049 calls", caption: "Plain recursion, no memo" },
    { key: "strings", title: "String building", workload: "20,000 appends", caption: "text += part" },
    {
        key: "fields",
        title: "Field writes",
        workload: "2,000 writes",
        caption: "Rectangle.width via a signal, sent as one batch"
    },
    {
        key: "network",
        title: "Network",
        workload: "10 requests at once",
        caption: "pokeApi.pokemon × 10 under Promise.all"
    }
];

const ALL_KEYS = BENCHMARKS.map(benchmark => benchmark.key);
const runAllId: object = {};
const buttonIds: object[] = [runAllId, ...BENCHMARKS.map(() => ({}))];
const NODE_INDICES = Array.from({ length: NODE_COUNT }, (_, index) => index);
const NAME_PARTS = ["pika", "chu", "bulba", "saur", "char", "mander", "squir", "tle", "eevee", "snorlax"];
// Ids nobody has requested since the app started, so neither the cache nor a request already
// in flight can answer for the network.
const requestedIds = new Set<number>();

interface BenchResult {
    ms: number;
    detail: string;
    failed?: boolean;
}

type Results = Record<string, BenchResult | undefined>;

function resultsOf(saved: unknown): Results {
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

// ---- the CPU workloads (BsBenchScreen.bs runs the same ones) ----

function benchJson(): BenchResult {
    const started = performance.now();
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
    return { ms: performance.now() - started, detail: `${chars} chars` };
}

function benchSort(): BenchResult {
    const numbers = Array.from({ length: SORT_NUMBERS }, () => Math.random());
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const words: string[] = [];
    for (let i = 0; i < SORT_STRINGS; i++) {
        let word = "";
        for (let j = 0; j < 8; j++) word += letters.charAt(Math.floor(Math.random() * 26));
        words.push(word);
    }
    const started = performance.now();
    numbers.sort((left, right) => left - right);
    words.sort();
    return { ms: performance.now() - started, detail: "" };
}

function fibonacci(n: number): number {
    return n < 2 ? n : fibonacci(n - 1) + fibonacci(n - 2);
}

function benchFib(): BenchResult {
    const started = performance.now();
    const result = fibonacci(FIB_INPUT);
    return { ms: performance.now() - started, detail: `= ${result}` };
}

function benchStrings(): BenchResult {
    const started = performance.now();
    let text = "";
    for (let i = 0; i < STRING_APPENDS; i++) text += NAME_PARTS[i % 10];
    return { ms: performance.now() - started, detail: `${text.length} chars` };
}

function freshIds(count: number): number[] {
    if (requestedIds.size > 600) requestedIds.clear();
    const ids: number[] = [];
    while (ids.length < count) {
        const id = 300 + Math.floor(Math.random() * 726);
        if (!requestedIds.has(id)) {
            requestedIds.add(id);
            ids.push(id);
        }
    }
    return ids;
}

function ResultCell(props: {
    result: BenchResult | undefined;
    state: "idle" | "queued" | "running";
    x: number;
    y: number;
    mine: boolean;
}) {
    const text = () => {
        if (props.state === "running") return "Running…";
        if (props.state === "queued") return "Queued";
        if (props.result === undefined) return "—";
        return props.result.failed === true ? "failed" : `${props.result.ms} ms`;
    };
    const color = () => {
        if (props.state === "running") return colors.pokeYellow;
        if (props.state === "queued") return colors.textFaint;
        return props.mine ? colors.text : colors.textMuted;
    };
    return (
        <group>
            <Text
                text={text()}
                size={28}
                bold
                color={color()}
                width={180}
                horizAlign="right"
                translation={[props.x, props.y + 6]}
            />
            <Text
                text={props.state === "idle" ? (props.result?.detail ?? "") : ""}
                size={20}
                color={colors.textFaint}
                width={180}
                horizAlign="right"
                translation={[props.x, props.y + 46]}
            />
        </group>
    );
}

function BenchContent(props: { outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    const [results, setResults] = createSignal<Results>({});
    const [otherResults, setOtherResults] = createSignal<Results>({});
    const [total, setTotal] = createSignal(0);
    const [current, setCurrent] = createSignal("");
    const [queued, setQueued] = createSignal<string[]>([]);
    const [rects, setRects] = createSignal<number[]>([]);
    const [fieldWidth, setFieldWidth] = createSignal(0);
    const [probeControl, setProbeControl] = createSignal<"none" | "start" | "stop">("none");
    let running = false;

    // A round trip to the render thread. Node and field changes made from JavaScript are queued in
    // one transaction that commits after the current task; toggling the probe animation in the same
    // transaction makes the render thread report back only after it has applied everything before it.
    let probeRunning = false;
    let probeWaiter: (() => void) | undefined;
    const renderThreadApplied = () =>
        new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => {
                probeWaiter = undefined;
                reject(new Error("The render thread did not answer"));
            }, PROBE_TIMEOUT_MS);
            probeWaiter = () => {
                clearTimeout(timeout);
                resolve();
            };
            probeRunning = !probeRunning;
            setProbeControl(probeRunning ? "start" : "stop");
        });
    const onProbeState = () => {
        const resolve = probeWaiter;
        probeWaiter = undefined;
        resolve?.();
    };

    const benchNodes = async (): Promise<BenchResult> => {
        const started = performance.now();
        setRects(NODE_INDICES);
        let jsMs = performance.now() - started;
        await renderThreadApplied();
        const clearing = performance.now();
        setRects([]);
        jsMs += performance.now() - clearing;
        await renderThreadApplied();
        return { ms: performance.now() - started, detail: `JS ${Math.round(jsMs)} ms` };
    };

    const benchFields = async (): Promise<BenchResult> => {
        const started = performance.now();
        for (let i = 1; i <= FIELD_WRITES; i++) setFieldWidth(i);
        const jsMs = performance.now() - started;
        await renderThreadApplied();
        return { ms: performance.now() - started, detail: `JS ${Math.round(jsMs)} ms` };
    };

    const benchNetwork = async (): Promise<BenchResult> => {
        const started = performance.now();
        const outcomes = await Promise.all(
            freshIds(NETWORK_REQUESTS).map(id =>
                pokeApi.pokemon(id).then(
                    loaded => (loaded.timing.fromCache ? "cached" : "ok"),
                    () => "failed"
                )
            )
        );
        const failed = outcomes.filter(outcome => outcome === "failed").length;
        const cached = outcomes.filter(outcome => outcome === "cached").length;
        const detail = failed > 0 ? `${failed} failed` : cached > 0 ? `${cached} from cache` : "";
        return { ms: performance.now() - started, detail };
    };

    const workloads: Record<string, () => BenchResult | Promise<BenchResult>> = {
        nodes: benchNodes,
        json: benchJson,
        sort: benchSort,
        fib: benchFib,
        strings: benchStrings,
        fields: benchFields,
        network: benchNetwork
    };

    // Keys stay lowercase so the BrighterScript screen, whose FormatJson lowercases literal keys,
    // writes the same JSON this one reads. A failure is shown here but not saved, so the other
    // screen never reads it as a time.
    const save = () => {
        const succeeded: Results = {};
        for (const [key, result] of Object.entries(results())) {
            if (result !== undefined && result.failed !== true) succeeded[key] = result;
        }
        return writeJson("bench:ts", { results: succeeded, total: total() });
    };

    const run = async (keys: string[]) => {
        if (running) {
            host.toast("A benchmark is still running");
            return;
        }
        running = true;
        const started = performance.now();
        setQueued(keys);
        try {
            for (const key of keys) {
                setCurrent(key);
                setQueued(previous => previous.filter(queuedKey => queuedKey !== key));
                // Lets the "Running…" label reach the screen before the work occupies this thread.
                await new Promise(resolve => setTimeout(resolve, FRAME_MS));
                if (!alive()) return;
                let result: BenchResult;
                try {
                    const outcome = await workloads[key]();
                    result = { ms: Math.round(outcome.ms), detail: outcome.detail };
                } catch (error) {
                    result = { ms: 0, detail: errorMessage(error), failed: true };
                }
                if (probeRunning) await renderThreadApplied().catch(() => undefined);
                if (!alive()) return;
                setResults(previous => ({ ...previous, [key]: result }));
                await save();
            }
            if (keys.length > 1) setTotal(Math.round(performance.now() - started));
            await save();
        } catch (error) {
            if (alive()) host.toast(`The results were not saved: ${errorMessage(error)}`);
        } finally {
            running = false;
            if (alive()) {
                setCurrent("");
                setQueued([]);
            }
        }
    };

    onMount(() => {
        void readJson("bench:ts").then(saved => {
            if (!alive()) return;
            setResults(resultsOf(saved));
            const savedTotal = (saved as { total?: unknown } | null | undefined)?.total;
            setTotal(typeof savedTotal === "number" ? savedTotal : 0);
        });
        void readJson("bench:bs").then(saved => {
            if (alive()) setOtherResults(resultsOf(saved));
        });
    });

    const focusedIndex = () => buttonIds.indexOf(focus.focusedId() ?? {});
    const stateOf = (key: string) => (current() === key ? "running" : queued().includes(key) ? "queued" : "idle");
    const highlight = sharedEffect("radius-16", () => <effect borderRadius={16} />);
    const headings: [string, number, number, "left" | "right"][] = [
        ["BENCHMARK", 0, 600, "left"],
        ["WORKLOAD", 620, 280, "left"],
        ["TYPESCRIPT", 920, 180, "right"],
        ["BRIGHTERSCRIPT", 1120, 180, "right"]
    ];

    return (
        <group>
            <ScreenHeader
                title="Benchmarks"
                subtitle={`performance.now()  ·  ${buildFlavor()}`}
                metrics={total() > 0 ? `last Run all ${formatMs(total())}` : "Run all has not run yet"}
            />
            <For each={["Run all", ...BENCHMARKS.map(benchmark => benchmark.title)]}>
                {(label, index) => (
                    <PillButton
                        focusId={buttonIds[index()]}
                        text={label}
                        width={400}
                        translation={[96, 214 + ROW_HEIGHT * index() + 8]}
                        onSelect={() => void run(index() === 0 ? ALL_KEYS : [BENCHMARKS[index() - 1].key])}
                    />
                )}
            </For>
            <group translation={[520, 214]}>
                <rectangle
                    translation={[-16, ROW_HEIGHT * Math.max(focusedIndex(), 0)]}
                    width={1316}
                    height={80}
                    color="0xFFFFFF0D"
                    visible={focusedIndex() > 0}
                    effect={highlight}
                />
                <For each={headings}>
                    {heading => (
                        <Text
                            text={heading[0]}
                            size={22}
                            bold
                            color={colors.pokeYellow}
                            width={heading[2]}
                            horizAlign={heading[3]}
                            translation={[heading[1], 26]}
                        />
                    )}
                </For>
                <For each={BENCHMARKS}>
                    {(benchmark, index) => (
                        <group translation={[0, ROW_HEIGHT * (index() + 1)]}>
                            <rectangle width={1300} height={1} color={colors.stroke} />
                            <Text text={benchmark.title} size={28} bold width={600} translation={[0, 6]} />
                            <Text
                                text={benchmark.caption}
                                size={22}
                                color={colors.textFaint}
                                width={600}
                                translation={[0, 44]}
                            />
                            <Text
                                text={benchmark.workload}
                                size={24}
                                color={colors.textMuted}
                                width={280}
                                translation={[620, 25]}
                            />
                            <ResultCell
                                result={results()[benchmark.key]}
                                state={stateOf(benchmark.key)}
                                x={920}
                                y={0}
                                mine
                            />
                            <ResultCell
                                result={otherResults()[benchmark.key]}
                                state="idle"
                                x={1120}
                                y={0}
                                mine={false}
                            />
                        </group>
                    )}
                </For>
                <rectangle
                    translation={[0, ROW_HEIGHT * (BENCHMARKS.length + 1)]}
                    width={1300}
                    height={1}
                    color={colors.stroke}
                />
            </group>
            <Text
                text="Node and field changes made here reach the render thread as one transaction after the current task, so those rows time the round trip until it is applied; JS is the synchronous part. Results are saved as bench:ts, and the BrighterScript column is what BsBenchScreen last saved as bench:bs."
                size={24}
                color={colors.textMuted}
                width={1300}
                wrap
                translation={[520, 878]}
            />
            <group visible={false}>
                <For each={rects()}>
                    {index => (
                        <rectangle
                            width={40}
                            height={40}
                            color="0x3BBEBEFF"
                            translation={[(index % 25) * 44, Math.floor(index / 25) * 44]}
                        />
                    )}
                </For>
                <rectangle width={fieldWidth()} height={1} />
                <rectangle id="benchProbe" width={1} height={1} />
                <animation onState={onProbeState} duration={3600} control={probeControl()}>
                    <floatFieldInterpolator key={[0, 1]} keyValue={[0, 1]} fieldToInterp="benchProbe.opacity" />
                </animation>
            </group>
        </group>
    );
}

const TsBenchScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={runAllId}
        // Documented as the default, but an omitted axis turns directional navigation off.
        navigation="vertical"
    >
        <BenchContent outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsBenchScreen);
