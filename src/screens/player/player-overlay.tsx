import { Tween, type VideoState } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { createSignal, For } from "@roku-sdk/solid";

import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { deviceDrawsEffects, roundedEffect } from "../../lib/effects";
import { formatTimecode } from "../../lib/format";
import { colors } from "../../lib/theme";
import { STREAM } from "./video";

const TRACK_X = 96;
const TRACK_WIDTH = 1728;

const HINTS = [
    { key: "OK", label: "Play or pause", x: 0, keyWidth: 64 },
    { key: "LEFT / RIGHT", label: "Seek 10 s", x: 272, keyWidth: 168 },
    { key: "REW / FWD", label: "Seek 30 s", x: 598, keyWidth: 136 },
    { key: "BACK", label: "Leave", x: 892, keyWidth: 88 }
];

export interface PlayerOverlayProps {
    shown: boolean;
    controlsShown: boolean;
    metrics: string;
    state: VideoState;
    // Seconds, or -1 while no seek is in flight.
    seekTarget: number;
    position: number;
    duration: number;
}

export function PlayerOverlay(props: PlayerOverlayProps) {
    const [overlay, setOverlay] = createSignal<DomNode | undefined>(undefined);
    const stateText = () => {
        if (props.seekTarget >= 0) return `Seeking to ${formatTimecode(props.seekTarget)}`;
        if (props.state === "playing") return "Playing";
        if (props.state === "paused") return "Paused";
        if (props.state === "buffering") return "Buffering";
        if (props.state === "finished") return "Finished  ·  OK plays it again";
        return "Starting";
    };
    const stateColor = () => {
        if (props.seekTarget >= 0 || props.state === "paused") return colors.pokeYellow;
        if (props.state === "playing") return colors.success;
        return colors.textMuted;
    };
    const fraction = () => (props.duration > 0 ? Math.min(props.position / props.duration, 1) : 0);

    // The gradient is drawn over the node's own colour, so the scrims are transparent where effects
    // draw; elsewhere they keep a flat translucent fill. Angle 180 runs top to bottom.
    const effectsDraw = deviceDrawsEffects();
    const topShade = (
        <effect gradientStyle="linear" gradientColors={["0x080A18F2", "0x080A1800"]} gradientAngle={180} />
    );
    const bottomShade = (
        <effect gradientStyle="linear" gradientColors={["0x080A1800", "0x080A18F2"]} gradientAngle={180} />
    );
    const bar = roundedEffect(5);
    const knob = roundedEffect(14);
    const dot = roundedEffect(8);
    const keyChip = roundedEffect(10);

    return (
        <>
            <group ref={node => setOverlay(node as DomNode)}>
                <rectangle
                    width={1920}
                    height={300}
                    color={effectsDraw ? "0x080A1800" : "0x080A1899"}
                    effect={topShade}
                />
                <ScreenHeader
                    title={STREAM.title}
                    subtitle="video intrinsic + VideoContentNode  ·  overlay driven by signals  ·  resume via getRegistry()"
                    metrics={props.metrics}
                />
                <group visible={props.controlsShown}>
                    <rectangle
                        translation={[0, 680]}
                        width={1920}
                        height={400}
                        color={effectsDraw ? "0x080A1800" : "0x080A18B3"}
                        effect={bottomShade}
                    />
                    <rectangle translation={[96, 828]} width={16} height={16} color={stateColor()} effect={dot} />
                    <Text text={stateText()} size={28} bold translation={[126, 816]} height={40} vertAlign="center" />
                    <rectangle
                        translation={[TRACK_X, 880]}
                        width={TRACK_WIDTH}
                        height={10}
                        color="0xFFFFFF33"
                        effect={bar}
                    />
                    <rectangle
                        translation={[TRACK_X, 880]}
                        width={TRACK_WIDTH * fraction()}
                        height={10}
                        color={colors.pokeYellow}
                        effect={bar}
                    />
                    <rectangle
                        translation={[TRACK_X + TRACK_WIDTH * fraction() - 14, 871]}
                        width={28}
                        height={28}
                        color={colors.surfaceFocus}
                        effect={knob}
                    />
                    <Text text={formatTimecode(props.position)} size={24} translation={[96, 910]} />
                    <Text
                        text={props.duration > 0 ? formatTimecode(props.duration) : "-:--"}
                        size={24}
                        color={colors.textMuted}
                        translation={[1524, 910]}
                        width={300}
                        horizAlign="right"
                    />
                    <group translation={[96, 984]}>
                        <For each={HINTS}>
                            {hint => (
                                <>
                                    <rectangle
                                        translation={[hint.x, 0]}
                                        width={hint.keyWidth}
                                        height={40}
                                        color="0xFFFFFF26"
                                        effect={keyChip}
                                    />
                                    <Text
                                        text={hint.key}
                                        size={20}
                                        bold
                                        translation={[hint.x, 0]}
                                        width={hint.keyWidth}
                                        height={40}
                                        horizAlign="center"
                                        vertAlign="center"
                                    />
                                    <Text
                                        text={hint.label}
                                        size={24}
                                        color={colors.textMuted}
                                        translation={[hint.x + hint.keyWidth + 12, 0]}
                                        height={40}
                                        vertAlign="center"
                                    />
                                </>
                            )}
                        </For>
                    </group>
                </group>
            </group>
            <Tween
                targetNode={overlay}
                field="opacity"
                targetValue={props.shown ? 1 : 0}
                duration={0.25}
                easeFunction="outQuad"
            />
        </>
    );
}
