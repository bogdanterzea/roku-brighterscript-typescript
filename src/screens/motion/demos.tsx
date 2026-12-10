import { Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { createSignal } from "@roku-sdk/solid";

import { roundedEffect } from "../../lib/effects";
import { colors } from "../../lib/theme";
import { type DemoProps, finishWatcher, type Point, useAnimationReplay, useTweenReplay } from "./replay";

const BALL_URI = "pkg:/images/pokeball.png";
const SLIDE_START: Point = [40, 77];
const SLIDE_END: Point = [272, 77];

export function FadeDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    return (
        <>
            <poster id="tsFadeBall" translation={[144, 65]} width={120} height={120} uri={BALL_URI} />
            <animation onState={finish} ref={useAnimationReplay(props.run)} duration={1.2} easeFunction="inOutQuad">
                <floatFieldInterpolator key={[0, 0.5, 1]} keyValue={[1, 0, 1]} fieldToInterp="tsFadeBall.opacity" />
            </animation>
        </>
    );
}

export function SlideDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [ball, setBall] = createSignal<DomNode | undefined>(undefined);
    const slide = useTweenReplay(props.run, SLIDE_START, SLIDE_END);
    const rail = roundedEffect(2);
    return (
        <>
            <rectangle translation={[40, 196]} width={328} height={4} color="0xFFFFFF1A" effect={rail} />
            <poster
                ref={node => setBall(node as DomNode)}
                translation={SLIDE_START}
                width={96}
                height={96}
                uri={BALL_URI}
            />
            <Tween
                onAnimationState={finish}
                targetNode={ball}
                field="translation"
                targetVector={slide.target()}
                duration={slide.duration(0.8)}
                easeFunction="outCubic"
            />
        </>
    );
}

export function PulseDemo(props: DemoProps) {
    return (
        <>
            <poster
                id="tsPulseBall"
                translation={[144, 65]}
                width={120}
                height={120}
                scaleRotateCenter={[60, 60]}
                uri={BALL_URI}
            />
            <animation ref={useAnimationReplay(props.run)} duration={0.9} easeFunction="inOutQuad" repeat>
                <vector2dFieldInterpolator
                    key={[0, 0.5, 1]}
                    keyValue={[
                        [1, 1],
                        [1.3, 1.3],
                        [1, 1]
                    ]}
                    fieldToInterp="tsPulseBall.scale"
                />
            </animation>
        </>
    );
}

export function SpinDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [ball, setBall] = createSignal<DomNode | undefined>(undefined);
    // Positive rotation turns counter-clockwise, so a clockwise turn ends at -2π.
    const spin = useTweenReplay(props.run, 0, -2 * Math.PI);
    return (
        <>
            <poster
                ref={node => setBall(node as DomNode)}
                translation={[144, 65]}
                width={120}
                height={120}
                scaleRotateCenter={[60, 60]}
                uri={BALL_URI}
            />
            <Tween
                onAnimationState={finish}
                targetNode={ball}
                field="rotation"
                targetValue={spin.target()}
                duration={spin.duration(1.2)}
                easeFunction="inOutCubic"
            />
        </>
    );
}

export function ColourDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const swatch = roundedEffect(28);
    return (
        <>
            <rectangle
                id="tsSwatch"
                translation={[94, 65]}
                width={220}
                height={120}
                color={colors.pokeRed}
                effect={swatch}
            />
            <animation onState={finish} ref={useAnimationReplay(props.run)} duration={2.4} easeFunction="linear">
                <colorFieldInterpolator
                    key={[0, 0.25, 0.5, 0.75, 1]}
                    keyValue={[colors.pokeRed, colors.pokeYellow, colors.hybrid, colors.typescript, colors.pokeRed]}
                    fieldToInterp="tsSwatch.color"
                />
            </animation>
        </>
    );
}

export function SequenceDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    return (
        <>
            <poster
                id="tsSequenceBall"
                translation={SLIDE_START}
                width={96}
                height={96}
                scaleRotateCenter={[48, 48]}
                uri={BALL_URI}
            />
            <sequentialAnimation onState={finish} ref={useAnimationReplay(props.run)}>
                <animation duration={0.6} easeFunction="outCubic">
                    <vector2dFieldInterpolator
                        key={[0, 1]}
                        keyValue={[SLIDE_START, SLIDE_END]}
                        fieldToInterp="tsSequenceBall.translation"
                    />
                </animation>
                <animation duration={0.6} easeFunction="inOutQuad">
                    <floatFieldInterpolator
                        key={[0, 0.5, 1]}
                        keyValue={[1, 0.15, 1]}
                        fieldToInterp="tsSequenceBall.opacity"
                    />
                </animation>
                <animation duration={0.6} easeFunction="inOutQuad">
                    <vector2dFieldInterpolator
                        key={[0, 0.5, 1]}
                        keyValue={[
                            [1, 1],
                            [1.5, 1.5],
                            [1, 1]
                        ]}
                        fieldToInterp="tsSequenceBall.scale"
                    />
                </animation>
            </sequentialAnimation>
        </>
    );
}

// Two Tweens reading one replay signal run together: there is no parallel container to declare.
export function ParallelDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [ball, setBall] = createSignal<DomNode | undefined>(undefined);
    const move = useTweenReplay(props.run, SLIDE_START, SLIDE_END);
    const grow = useTweenReplay<Point>(props.run, [0.5, 0.5], [1.25, 1.25]);
    return (
        <>
            <poster
                ref={node => setBall(node as DomNode)}
                translation={SLIDE_START}
                width={96}
                height={96}
                scale={[0.5, 0.5]}
                scaleRotateCenter={[48, 48]}
                uri={BALL_URI}
            />
            <Tween
                onAnimationState={finish}
                targetNode={ball}
                field="translation"
                targetVector={move.target()}
                duration={move.duration(1)}
                easeFunction="outCubic"
            />
            <Tween
                targetNode={ball}
                field="scale"
                targetVector={grow.target()}
                duration={grow.duration(1)}
                easeFunction="outCubic"
            />
        </>
    );
}
