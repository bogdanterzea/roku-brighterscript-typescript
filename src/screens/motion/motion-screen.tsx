import { FocusBoundary, type NavigationMap } from "@roku-sdk/navigation";
import { createSignal } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { clock, formatMs } from "../../lib/format";
import { defineScreen } from "../../lib/screen";
import { colors } from "../../lib/theme";
import { ColourDemo, FadeDemo, ParallelDemo, PulseDemo, SequenceDemo, SlideDemo, SpinDemo } from "./demos";
import { MotionTile, type MotionTileProps } from "./motion-tile";
import { RaceDemo } from "./race-demo";
import type { DemoProps } from "./replay";

const COLUMNS = 4;
const TILE_STEP_X = 440;
const TILE_STEP_Y = 372;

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

// What demos.tsx and race-demo.tsx declare, counted by hand: TypeScript cannot walk the node tree it renders.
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
    const tile = (index: number): Omit<MotionTileProps, "children"> => ({
        title: TILES[index].title,
        caption: TILES[index].caption,
        translation: [(index % COLUMNS) * TILE_STEP_X, Math.floor(index / COLUMNS) * TILE_STEP_Y],
        focusId: tileIds[index],
        onReplay: () => replay(index)
    });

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

export default defineScreen(
    "TsMotionScreen",
    { initialFocus: playAllId, navigationMap: rootNavigation },
    MotionContent
);
