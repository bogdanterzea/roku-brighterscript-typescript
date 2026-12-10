import { onPress, RootFocusBoundary, useFocusable } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { getAppInfo } from "@roku-sdk/runtime/app-info";
import { getDeviceInfo } from "@roku-sdk/runtime/device-info";
import { createSignal, For, onMount } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsAboutScreen");
const retryId: object = {};

function deviceRows(): [string, string][] {
    const device = getDeviceInfo();
    const app = getAppInfo();
    if (!device) return [["Device", "unavailable"]];
    const os = device.osVersion;
    return [
        ["Model", `${device.modelDisplayName} (${device.model})`],
        ["Roku OS", `${os.major}.${os.minor}.${os.revision} build ${os.build}`],
        ["Graphics", String(device.graphicsPlatform)],
        ["Country / locale", `${device.userCountryCode} / ${device.currentLocale}`],
        ["App", app ? `${app.title} ${app.version}${app.isDev ? " (sideloaded)" : ""}` : "unavailable"]
    ];
}

const TsAboutScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => {
    const [network, setNetwork] = createSignal("Checking PokeAPI…");

    const check = async () => {
        setNetwork("Checking PokeAPI…");
        const started = performance.now();
        try {
            const response = await fetch("https://pokeapi.co/api/v2/pokemon?limit=1");
            const elapsed = performance.now() - started;
            if (!response.ok) {
                setNetwork(`PokeAPI answered HTTP ${response.status}`);
                return;
            }
            const body: unknown = JSON.parse(await response.text());
            const count = (body as { count?: unknown } | null)?.count;
            setNetwork(`PokeAPI reachable: ${String(count)} entries, ${formatMs(elapsed)}`);
        } catch (error) {
            setNetwork(`PokeAPI unreachable: ${(error as { message?: string } | null)?.message ?? "unknown error"}`);
        }
    };
    onMount(() => void check());

    return (
        <RootFocusBoundary
            keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
            focusActive={inputs.focusActive ?? false}
            setHandledKeys={outputs.handledKeys}
            initialFocus={retryId}
        >
            <group>
                <Text text="Device & app" size={56} bold translation={[96, 72]} />
                <Text text="TYPESCRIPT" size={22} bold color={colors.typescriptLight} translation={[100, 150]} />
                <For each={deviceRows()}>
                    {(row, index) => (
                        <group translation={[96, 230 + index() * 64]}>
                            <Text text={row[0]} size={28} color={colors.textMuted} width={360} />
                            <Text text={row[1]} size={28} translation={[380, 0]} width={1300} />
                        </group>
                    )}
                </For>
                <Text text={network()} size={28} color={colors.pokeYellow} translation={[96, 600]} width={1500} />
                <RetryButton onSelect={() => void check()} />
            </group>
        </RootFocusBoundary>
    );
};

function RetryButton(props: { onSelect: () => void }) {
    const { ref, isFocused } = useFocusable({ focusId: retryId, onKey: { OK: onPress(() => props.onSelect()) } });
    return (
        <group ref={ref} translation={[96, 680]}>
            <rectangle width={360} height={64} color={isFocused() ? colors.typescript : colors.chip} />
            <Text text="Check again" size={28} bold width={360} height={64} horizAlign="center" vertAlign="center" />
        </group>
    );
}

export default defineAnchorNode(descriptor, TsAboutScreen);
