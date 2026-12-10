import { type AnimationRef, type AnimationState, Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { FocusBoundary, type NavigationMap, onPress, RootFocusBoundary, useFocusable } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { type Accessor, createEffect, createSignal, type JSX, on, onCleanup } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { sharedEffect } from "../../lib/effects";
import { clock } from "../../lib/lifecycle";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsMotionScreen");

type Point = [number, number];

const COLUMNS = 4;
const TILE_STEP_X = 440;
const TILE_STEP_Y = 372;
const BALL_URI = "pkg:/images/pokeball.png";
const SLIDE_START: Point = [40, 77];
const SLIDE_END: Point = [272, 77];
const RACE_START_X = 150;
const RACE_END_X = 348;
const BOUNCE_LANE_Y = 176;
const BOUNCE_SAMPLES = 32;

const TILES = [
    { title: "Fade", caption: "opacity 1, 0, 1  ·  1.2 s", repeats: false },
    { title: "Slide", caption: "translation  ·  0.8 s outCubic", repeats: false },
    { title: "Scale pulse", caption: "scale 1 to 1.3  ·  repeats", repeats: true },
    { title: "Spin", caption: "rotation to -2 pi  ·  clockwise", repeats: false },
    { title: "Colour cycle", caption: "color  ·  4 stops in 2.4 s", repeats: false },
    { title: "Sequence", caption: "slide, then fade, then scale", repeats: false },
    { title: "Parallel", caption: "move and scale together", repeats: false },
    { title: "Easing race", caption: "linear  ·  outCubic  ·  outBounce", repeats: false }
];

// What the demos below declare, counted by hand: TypeScript cannot walk the node tree it renders.
const CENSUS = { animations: 8, tweens: 6, interpolators: 7 };

const playAllId: object = {};
const gridRegion: object = {};
const tileIds: object[] = TILES.map(() => ({}));
const rootNavigation: NavigationMap = new Map([
    [playAllId, { down: gridRegion }],
    [gridRegion, { up: playAllId }]
]);
// Row 0 has no "up": the key bubbles to the root, whose map sends it to Play all.
const gridNavigation: NavigationMap = new Map(
    tileIds.map((id, index) => {
        const column = index % COLUMNS;
        const neighbours: Partial<Record<"up" | "down" | "left" | "right", object>> = {};
        if (column > 0) neighbours.left = tileIds[index - 1];
        if (column < COLUMNS - 1) neighbours.right = tileIds[index + 1];
        if (index >= COLUMNS) neighbours.up = tileIds[index - COLUMNS];
        if (index + COLUMNS < tileIds.length) neighbours.down = tileIds[index + COLUMNS];
        return [id, neighbours];
    })
);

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

interface DemoProps {
    run: Accessor<number>;
    onFinished: () => void;
}

// Reports the end of a run, not the idle "stopped" a node may announce before it ever ran. Create
// it once per demo: a handler written inline as a component prop is a getter, so the Tween wrapper
// would build a fresh watcher on every read and lose the "running" it saw.
function finishWatcher(props: DemoProps) {
    let running = false;
    return (state: AnimationState) => {
        if (state === "running") {
            running = true;
        } else if (state === "stopped" && running) {
            running = false;
            props.onFinished();
        }
    };
}

function useAnimationReplay(run: Accessor<number>) {
    let animation: AnimationRef | undefined;
    createEffect(on(run, () => animation?.start(), { defer: true }));
    return (node: unknown) => {
        animation = node as AnimationRef;
    };
}

// A Tween animates from wherever its field is now, so a replay first snaps back to the start with
// a zero-length tween, then writes the real target on the next turn as a separate update.
function useTweenReplay<T>(run: Accessor<number>, from: T, to: T, onStart?: () => void) {
    const [target, setTarget] = createSignal<T>(from);
    const [snapping, setSnapping] = createSignal(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    createEffect(
        on(
            run,
            () => {
                setSnapping(true);
                setTarget(() => from);
                clearTimeout(timer);
                timer = setTimeout(() => {
                    setSnapping(false);
                    setTarget(() => to);
                    onStart?.();
                }, 0);
            },
            { defer: true }
        )
    );
    onCleanup(() => clearTimeout(timer));
    return { target, duration: (seconds: number) => (snapping() ? 0 : seconds) };
}

function MotionTile(props: { index: number; focusId: object; onReplay: () => void; children: JSX.Element }) {
    const { ref, isFocused } = useFocusable({ focusId: props.focusId, onKey: { OK: onPress(() => props.onReplay()) } });
    const resting = sharedEffect("tile-24", () => <effect borderRadius={24} />);
    const ring = sharedEffect("tile-24-ring", () => (
        <effect borderRadius={24} borderWidth={4} borderColor={colors.pokeYellow} />
    ));
    const stage = sharedEffect("stage-18", () => <effect borderRadius={18} />);
    const tile = () => TILES[props.index];
    return (
        <group
            ref={ref}
            translation={[(props.index % COLUMNS) * TILE_STEP_X, Math.floor(props.index / COLUMNS) * TILE_STEP_Y]}
        >
            <rectangle
                width={408}
                height={340}
                color={isFocused() ? colors.surfaceRaised : colors.surface}
                effect={isFocused() ? ring : resting}
            />
            <rectangle translation={[16, 16]} width={376} height={218} color="0x080A1880" effect={stage} />
            <Text
                text={tile().title}
                size={28}
                bold
                color={isFocused() ? colors.pokeYellow : colors.text}
                translation={[24, 250]}
            />
            <Text text={tile().caption} size={24} color={colors.textMuted} width={360} translation={[24, 292]} />
            {props.children}
        </group>
    );
}

function FadeDemo(props: DemoProps) {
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

function SlideDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [ball, setBall] = createSignal<DomNode | undefined>(undefined);
    const slide = useTweenReplay(props.run, SLIDE_START, SLIDE_END);
    const rail = sharedEffect("rail-2", () => <effect borderRadius={2} />);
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

function PulseDemo(props: DemoProps) {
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

function SpinDemo(props: DemoProps) {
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

function ColourDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const swatch = sharedEffect("swatch-28", () => <effect borderRadius={28} />);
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

function SequenceDemo(props: DemoProps) {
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
function ParallelDemo(props: DemoProps) {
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

function RaceDemo(props: DemoProps) {
    const finish = finishWatcher(props);
    const [linearDot, setLinearDot] = createSignal<DomNode | undefined>(undefined);
    const [cubicDot, setCubicDot] = createSignal<DomNode | undefined>(undefined);
    let bounce: AnimationRef | undefined;
    // The bounce runner starts on the same turn as the two Tweens, after their snap back.
    const linear = useTweenReplay<Point>(props.run, [RACE_START_X, 46], [RACE_END_X, 46], () => bounce?.start());
    const cubic = useTweenReplay<Point>(props.run, [RACE_START_X, 111], [RACE_END_X, 111]);
    const dot = sharedEffect("circle-14", () => <effect borderRadius={14} />);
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

function MotionContent() {
    const runs = TILES.map(() => createSignal(0));
    const [playingAll, setPlayingAll] = createSignal(false);
    const [playAllMs, setPlayAllMs] = createSignal<number | undefined>(undefined);
    let pending = new Set<number>();
    let elapsed = clock();

    const replay = (index: number) => {
        const [run, setRun] = runs[index];
        setRun(run() + 1);
    };

    // Every tile restarts at once; the chip reports when the last one that ends has stopped.
    const playAll = () => {
        pending = new Set(TILES.flatMap((tile, index) => (tile.repeats ? [] : [index])));
        elapsed = clock();
        setPlayingAll(true);
        for (let index = 0; index < TILES.length; index++) replay(index);
    };

    const finished = (index: number) => {
        if (!pending.delete(index) || pending.size > 0) return;
        setPlayAllMs(elapsed());
        setPlayingAll(false);
    };

    const demo = (index: number): DemoProps => ({ run: runs[index][0], onFinished: () => finished(index) });
    const tile = (index: number) => ({ index, focusId: tileIds[index], onReplay: () => replay(index) });

    const metrics = () => {
        const census = `${CENSUS.animations} animation nodes + ${CENSUS.tweens} Tweens  ·  ${CENSUS.interpolators} interpolators`;
        if (playingAll()) return `${census}  ·  playing all…`;
        const ran = playAllMs();
        return ran === undefined ? census : `${census}  ·  play all ran ${formatMs(ran)}`;
    };

    return (
        <group>
            <ScreenHeader
                title="Motion"
                subtitle="Tween for go-to motion  ·  animation, sequentialAnimation and interpolator intrinsics  ·  replays driven by signals"
                metrics={metrics()}
            />
            <PillButton focusId={playAllId} text="Play all" width={220} translation={[96, 214]} onSelect={playAll} />
            <Text
                text="OK on a tile replays its animation"
                size={24}
                color={colors.textMuted}
                translation={[348, 214]}
                height={64}
                vertAlign="center"
            />
            <group translation={[96, 310]}>
                <FocusBoundary focusId={gridRegion} navigationMap={gridNavigation} initialFocus={tileIds[0]}>
                    <MotionTile {...tile(0)}>
                        <FadeDemo {...demo(0)} />
                    </MotionTile>
                    <MotionTile {...tile(1)}>
                        <SlideDemo {...demo(1)} />
                    </MotionTile>
                    <MotionTile {...tile(2)}>
                        <PulseDemo {...demo(2)} />
                    </MotionTile>
                    <MotionTile {...tile(3)}>
                        <SpinDemo {...demo(3)} />
                    </MotionTile>
                    <MotionTile {...tile(4)}>
                        <ColourDemo {...demo(4)} />
                    </MotionTile>
                    <MotionTile {...tile(5)}>
                        <SequenceDemo {...demo(5)} />
                    </MotionTile>
                    <MotionTile {...tile(6)}>
                        <ParallelDemo {...demo(6)} />
                    </MotionTile>
                    <MotionTile {...tile(7)}>
                        <RaceDemo {...demo(7)} />
                    </MotionTile>
                </FocusBoundary>
            </group>
        </group>
    );
}

const TsMotionScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={playAllId}
        navigationMap={rootNavigation}
    >
        <MotionContent />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsMotionScreen);
