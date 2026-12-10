import { RootFocusBoundary } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { getAppInfo } from "@roku-sdk/runtime/app-info";
import { type AppMemoryMonitor, getAppMemoryMonitor } from "@roku-sdk/runtime/app-memory-monitor";
import { getDeviceInfo } from "@roku-sdk/runtime/device-info";
import { useLaunchConfig } from "@roku-sdk/runtime/launch-config";
import { createEffect, createSignal, For, onCleanup, onMount } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { sharedEffect } from "../../lib/effects";
import { useAlive } from "../../lib/lifecycle";
import { apiStats, errorMessage, pokeApi } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsAboutScreen");
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];

const checkId: object = {};
// Roku adds a dozen launch parameters of its own; these are the ones this app defines.
const APP_PARAMS = ["contentId", "mediaType", "lang", "screen"];

type Row = [string, string];

function deviceRows(memory: AppMemoryMonitor | undefined): Row[] {
    const device = getDeviceInfo();
    if (device === null) return [["Device", "unavailable"]];
    const os = device.osVersion;
    const limit = memory?.getChannelMemoryLimit().maxForegroundMemory ?? 0;
    return [
        ["Model", `${device.modelDisplayName} (${device.model})`],
        ["Roku OS", `${os.major}.${os.minor}.${os.revision} build ${os.build}`],
        ["Graphics", String(device.graphicsPlatform)],
        ["Video mode", device.videoMode],
        ["Country / locale", `${device.userCountryCode} / ${device.currentLocale}`],
        ["Memory limit", `${Math.floor(limit / 1024)} MB foreground`],
        ["Connection", "Reported to BrighterScript only"]
    ];
}

// getTSHeapInfo() follows Hermes' own heap statistics, and its byte counts are BigInts.
const asNumber = (value: unknown): number | undefined =>
    typeof value === "number" ? value : typeof value === "bigint" ? Number(value) : undefined;

function heapSummary(memory: AppMemoryMonitor | undefined): string {
    const info = memory?.getTSHeapInfo() as Record<string, unknown> | undefined;
    if (info === undefined) return "unavailable";
    const find = (pattern: RegExp) => info[Object.keys(info).find(key => pattern.test(key)) ?? ""];
    const used = asNumber(find(/^hermes_allocatedBytes$/) ?? find(/allocatedBytes$/i));
    const total = asNumber(find(/^hermes_heapSize$/) ?? find(/heapSize$/i));
    if (typeof used === "number" && typeof total === "number") {
        return `${(used / 1048576).toFixed(1)} MB used of ${(total / 1048576).toFixed(1)} MB`;
    }
    return Object.keys(info).slice(0, 3).join(", ");
}

function describeParams(params: Record<string, unknown>): string {
    const keys = Object.keys(params);
    const ours = APP_PARAMS.filter(key => params[key] !== undefined).map(key => `${key}=${String(params[key])}`);
    const fromOs = keys.length - ours.length;
    const head = ours.length === 0 ? "no deep link" : ours.join("  ·  ");
    return `${head}  ·  +${fromOs} from Roku OS`;
}

function InfoCard(props: { title: string; rows: Row[]; x: number }) {
    const rounded = sharedEffect("card-28", () => <effect borderRadius={28} />);
    return (
        <group translation={[props.x, 214]}>
            <rectangle width={840} height={660} color={colors.surface} effect={rounded} />
            <Text text={props.title} size={22} bold color={colors.pokeYellow} translation={[44, 36]} />
            <For each={props.rows}>
                {(row, index) => (
                    <group translation={[44, 92 + index() * 76]}>
                        <Text text={row[0]} size={24} color={colors.textMuted} width={230} />
                        <Text text={row[1]} size={26} translation={[240, 0]} width={520} wrap maxLines={2} />
                    </group>
                )}
            </For>
        </group>
    );
}

function AboutContent(props: { inputs: Inputs }) {
    const alive = useAlive();
    const { launchParams } = useLaunchConfig();
    const [memory, setMemory] = createSignal<AppMemoryMonitor | undefined>(undefined);
    const [tick, setTick] = createSignal(0);
    const [check, setCheck] = createSignal("Asking PokeAPI…");
    const [metrics, setMetrics] = createSignal("");

    const appRows = (): Row[] => {
        tick();
        const app = getAppInfo();
        const monitor = memory();
        return [
            [
                "Version",
                app ? `${app.title} ${app.version}  ·  ${app.isDev ? "Sideloaded" : "From the store"}` : "unavailable"
            ],
            ["This screen", "TypeScript on Hermes, off the render thread"],
            ["Memory used", monitor ? `${monitor.getMemoryLimitPercent()}% of the app's limit` : "…"],
            ["Launch params", describeParams(launchParams() as Record<string, unknown>)],
            [
                "API requests",
                `${apiStats.requests} asked  ·  ${apiStats.network} network  ·  ${apiStats.cacheHits} cached  ·  ${apiStats.joined} joined`
            ],
            ["API failures", String(apiStats.failures)],
            ["Script heap", heapSummary(monitor)]
        ];
    };

    const runCheck = async () => {
        setCheck("Asking PokeAPI…");
        try {
            // A fresh offset each time keeps this a real network round trip instead of a cache hit.
            const { data, timing } = await pokeApi.list(Math.floor(Math.random() * 900), 1);
            if (!alive()) return;
            setCheck(
                `PokeAPI answered in ${formatMs(timing.networkMs)}  ·  parse ${formatMs(timing.parseMs)}  ·  ${data.total} Pokémon`
            );
            setMetrics(`PokeAPI round trip ${formatMs(timing.networkMs)}`);
        } catch (error) {
            if (alive()) setCheck(`PokeAPI unreachable: ${errorMessage(error)}`);
        }
        setTick(tick() + 1);
    };

    onMount(() => {
        void getAppMemoryMonitor().then(monitor => {
            if (__DEV__)
                console.log(
                    `[about] TS heap info: ${JSON.stringify(monitor.getTSHeapInfo(), (_key, value: unknown) => asNumber(value) ?? value)}`
                );
            if (alive()) setMemory(monitor);
        });
        void runCheck();
    });

    createEffect(() => {
        if (!(props.inputs.isActive ?? false)) return;
        const timer = setInterval(() => setTick(tick() + 1), 2000);
        onCleanup(() => clearInterval(timer));
    });

    return (
        <group>
            <ScreenHeader
                title="Device & app"
                subtitle="getDeviceInfo, getAppInfo, getAppMemoryMonitor and the client's counters"
                metrics={metrics()}
            />
            <InfoCard title="THIS ROKU" rows={deviceRows(memory())} x={96} />
            <InfoCard title="THIS APP" rows={appRows()} x={984} />
            <PillButton
                focusId={checkId}
                text="Check PokeAPI"
                width={340}
                translation={[96, 924]}
                onSelect={() => void runCheck()}
            />
            <Text
                text={check()}
                size={28}
                color={colors.textMuted}
                translation={[470, 924]}
                width={1350}
                height={64}
                vertAlign="center"
            />
        </group>
    );
}

const TsAboutScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={checkId}
    >
        <AboutContent inputs={inputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsAboutScreen);
