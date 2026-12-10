import { type AnimationRef, Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { createSignal } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { roundedEffect } from "../../lib/effects";
import { colors } from "../../lib/theme";
import { type DemoProps, finishWatcher, type Point, useTweenReplay } from "./replay";

const RACE_START_X = 150;
const RACE_END_X = 348;
const BOUNCE_LANE_Y = 176;
const BOUNCE_SAMPLES = 32;

function outBounce(time: number): number {
    if (time < 1 / 2.75) return 7.5625 * time * time;
    if (time < 2 / 2.75) {
        const offset = time - 1.5 / 2.75;
        return 7.5625 * offset * offset + 0.75;
    }
    if (time < 2.5 / 2.75) {
        const offset = time - 2.25 / 2.75;
        return 7.5625 * offset * offset + 0.9375;
    }
    const offset = time - 2.625 / 2.75;
    return 7.5625 * offset * offset + 0.984375;
}

// Roku has no bounce easing, so the curve is sampled into keyframes that a linear animation
// plays back. The floor contacts are added exactly, or the runner would stop short of the line.
function bounceTrack(): { keys: number[]; positions: Point[] } {
    const keys: number[] = [];
    for (let sample = 0; sample <= BOUNCE_SAMPLES; sample++) keys.push(sample / BOUNCE_SAMPLES);
    keys.push(1 / 2.75, 2 / 2.75, 2.5 / 2.75);
    keys.sort((first, second) => first - second);
    const positions = keys.map((time): Point => [
        RACE_START_X + (RACE_END_X - RACE_START_X) * outBounce(time),
        BOUNCE_LANE_Y
    ]);
    return { keys, positions };
}

const BOUNCE = bounceTrack();

export function RaceDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [linearDot, setLinearDot] = createSignal<DomNode | undefined>(undefined);
    const [cubicDot, setCubicDot] = createSignal<DomNode | undefined>(undefined);
    let bounce: AnimationRef | undefined;
    // The bounce runner starts on the same turn as the two Tweens, after their snap back.
    const linear = useTweenReplay<Point>(props.run, [RACE_START_X, 46], [RACE_END_X, 46], () => bounce?.start());
    const cubic = useTweenReplay<Point>(props.run, [RACE_START_X, 111], [RACE_END_X, 111]);
    const dot = roundedEffect(14);
    return (
        <>
            <Text
                text="linear"
                size={22}
                color={colors.textMuted}
                translation={[32, 46]}
                height={28}
                vertAlign="center"
            />
            <Text
                text="outCubic"
                size={22}
                color={colors.textMuted}
                translation={[32, 111]}
                height={28}
                vertAlign="center"
            />
            <Text
                text="outBounce"
                size={22}
                color={colors.textMuted}
                translation={[32, 176]}
                height={28}
                vertAlign="center"
            />
            <rectangle translation={[376, 32]} width={3} height={186} color="0xFFFFFF40" />
            <rectangle
                ref={node => setLinearDot(node as DomNode)}
                translation={[RACE_START_X, 46]}
                width={28}
                height={28}
                color={colors.text}
                effect={dot}
            />
            <rectangle
                ref={node => setCubicDot(node as DomNode)}
                translation={[RACE_START_X, 111]}
                width={28}
                height={28}
                color={colors.pokeYellow}
                effect={dot}
            />
            <rectangle
                id="tsRaceBounce"
                translation={[RACE_START_X, BOUNCE_LANE_Y]}
                width={28}
                height={28}
                color={colors.pokeRed}
                effect={dot}
            />
            <Tween
                targetNode={linearDot}
                field="translation"
                targetVector={linear.target()}
                duration={linear.duration(1.6)}
                easeFunction="linear"
            />
            <Tween
                targetNode={cubicDot}
                field="translation"
                targetVector={cubic.target()}
                duration={cubic.duration(1.6)}
                easeFunction="outCubic"
            />
            <animation
                onState={finish}
                ref={node => (bounce = node as AnimationRef)}
                duration={1.6}
                easeFunction="linear"
            >
                <vector2dFieldInterpolator
                    key={BOUNCE.keys}
                    keyValue={BOUNCE.positions}
                    fieldToInterp="tsRaceBounce.translation"
                />
            </animation>
        </>
    );
}
