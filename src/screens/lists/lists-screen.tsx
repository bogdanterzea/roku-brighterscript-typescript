import { onPress, useFocusable } from "@roku-sdk/navigation";
import { createSignal, For, type JSX, onMount, Show } from "@roku-sdk/solid";

import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { TypeChips } from "../../components/type-chips";
import { ringEffect, roundedEffect } from "../../lib/effects";
import { clock, formatPreciseMs } from "../../lib/format";
import { useAlive } from "../../lib/lifecycle";
import { title, urls } from "../../lib/poke";
import { defineScreen, type ScreenProps } from "../../lib/screen";
import { readSettings, saveSettings, type Settings } from "../../lib/store";
import { colors, fonts } from "../../lib/theme";

const PREVIEW_ID = 25;
const SELECTED_MARK = "  ✓";
const SORT_OPTIONS = [
    { key: "number", label: "Number" },
    { key: "name-asc", label: "Name A–Z" },
    { key: "name-desc", label: "Name Z–A" }
];
const ARTWORK_OPTIONS = [
    { key: "official", label: "Official artwork" },
    { key: "home", label: "HOME render" },
    { key: "sprite", label: "Pixel sprite" }
];
const TYPE_NAMES = [
    "normal",
    "fire",
    "water",
    "electric",
    "grass",
    "ice",
    "fighting",
    "poison",
    "ground",
    "flying",
    "psychic",
    "bug",
    "rock",
    "ghost",
    "dragon",
    "dark",
    "steel",
    "fairy"
];
const COLUMN_COUNT = 3;

const columnStripId: object = {};

function artworkUrl(style: string): string {
    if (style === "home") return urls.homeArtwork(PREVIEW_ID);
    if (style === "sprite") return urls.sprite(PREVIEW_ID);
    return urls.artwork(PREVIEW_ID);
}

function typesSummary(types: string[]): string {
    const names = types.map(title);
    if (names.length === 0) return "None picked yet";
    if (names.length <= 2) return names.join(", ");
    return `${names[0]}, ${names[1]} +${names.length - 2} more`;
}

function Column(props: { x: number; heading: string; focused: boolean; children: JSX.Element }) {
    const plain = roundedEffect(28);
    const ringed = ringEffect(28, 3, colors.pokeYellow);
    return (
        <group translation={[props.x, 214]}>
            <rectangle width={400} height={800} color={colors.surface} effect={props.focused ? ringed : plain} />
            <Text
                text={props.heading}
                size={22}
                bold
                color={props.focused ? colors.pokeYellow : colors.textMuted}
                translation={[28, 28]}
            />
            {props.children}
        </group>
    );
}

function PreviewCard(props: { settings: Settings }) {
    const panel = roundedEffect(28);
    const artPanel = roundedEffect(24);
    const artworkLabel = () =>
        ARTWORK_OPTIONS.find(option => option.key === props.settings.artwork)?.label ?? ARTWORK_OPTIONS[0].label;
    const sortLabel = () =>
        SORT_OPTIONS.find(option => option.key === props.settings.sort)?.label ?? SORT_OPTIONS[0].label;
    return (
        <group translation={[1368, 214]}>
            <rectangle width={456} height={800} color={colors.surface} effect={panel} />
            <Text text="PREVIEW" size={22} bold color={colors.pokeYellow} translation={[28, 28]} />
            <rectangle translation={[28, 72]} width={400} height={320} color={colors.surfaceRaised} effect={artPanel} />
            <poster
                translation={[88, 92]}
                width={280}
                height={280}
                loadWidth={280}
                loadHeight={280}
                loadDisplayMode="scaleToFit"
                failedBitmapUri="pkg:/images/placeholder.png"
                uri={artworkUrl(props.settings.artwork)}
            />
            <Text text="#025" size={26} bold color={colors.pokeYellow} translation={[28, 416]} />
            <Text text="Pikachu" size={48} bold translation={[28, 448]} />
            <TypeChips types={["electric"]} translation={[28, 514]} />
            <Text text="ARTWORK" size={20} bold color={colors.textFaint} translation={[28, 580]} />
            <Text text={artworkLabel()} size={28} width={400} translation={[28, 606]} />
            <Text text="SORT" size={20} bold color={colors.textFaint} translation={[28, 654]} />
            <Text text={sortLabel()} size={28} width={400} translation={[28, 680]} />
            <Text text="FAVORITE TYPES" size={20} bold color={colors.textFaint} translation={[28, 728]} />
            <Text text={typesSummary(props.settings.types)} size={28} width={400} translation={[28, 754]} />
        </group>
    );
}

function ListsContent(props: ScreenProps) {
    const alive = useAlive();
    const [settings, setSettings] = createSignal<Settings | undefined>(undefined);
    const [column, setColumn] = createSignal(0);
    const [metrics, setMetrics] = createSignal("");

    // The native lists hold real SceneGraph focus and consume Up, Down and OK themselves. Keys
    // they leave bubble up to the anchor node, and this invisible focusable is what claims them.
    const moveColumn = (delta: number) =>
        setColumn(current => Math.max(0, Math.min(COLUMN_COUNT - 1, current + delta)));
    const { ref, isFocused } = useFocusable({
        focusId: columnStripId,
        onKey: {
            left: onPress(() => moveColumn(-1)),
            right: onPress(() => moveColumn(1)),
            up: onPress(() => undefined),
            down: onPress(() => undefined)
        }
    });

    const load = async () => {
        const elapsed = clock();
        const saved = await readSettings();
        if (!alive()) return;
        setMetrics(`Read from registry in ${formatPreciseMs(elapsed())}`);
        setSettings(saved);
    };
    onMount(() => void load());

    const update = async (change: Partial<Settings>) => {
        const current = settings();
        if (current === undefined) return;
        const next = { ...current, ...change };
        setSettings(next);
        const elapsed = clock();
        await saveSettings(next);
        if (alive()) setMetrics(`Saved to registry in ${formatPreciseMs(elapsed())}`);
    };

    const types = () => settings()?.types ?? [];
    const sort = () => settings()?.sort ?? SORT_OPTIONS[0].key;
    const artworkIndex = () =>
        Math.max(
            0,
            ARTWORK_OPTIONS.findIndex(option => option.key === settings()?.artwork)
        );

    const toggleType = (typeName: string) => {
        const chosen = new Set(types());
        if (chosen.has(typeName)) chosen.delete(typeName);
        else chosen.add(typeName);
        void update({ types: TYPE_NAMES.filter(name => chosen.has(name)) });
    };

    const listHasFocus = (index: number) => isFocused() && (props.inputs.isActive ?? false) && column() === index;
    const listFont = <font uri={fonts.regular} size={28} />;
    const listFocusedFont = <font uri={fonts.bold} size={28} />;

    return (
        <group>
            <ScreenHeader
                title="Lists & settings"
                subtitle="labelList, checkList, radioButtonList intrinsics given real focus with gainFocus  ·  getRegistry() shared with BrighterScript"
                metrics={metrics()}
            />
            <group ref={ref} />
            <Show when={settings()}>
                {loaded => (
                    <>
                        <Column x={96} heading="SORT POKÉDEX BY" focused={column() === 0}>
                            <labelList
                                onItemSelected={index => void update({ sort: SORT_OPTIONS[index].key })}
                                translation={[20, 76]}
                                itemSize={[360, 64]}
                                itemSpacing={[0, 4]}
                                numRows={3}
                                vertFocusAnimationStyle="floatingFocus"
                                color={colors.text}
                                focusedColor={colors.textOnFocus}
                                font={listFont}
                                focusedFont={listFocusedFont}
                                focusBitmapBlendColor={colors.pokeYellow}
                                focusFootprintBlendColor="0xFFFFFF33"
                                content={
                                    <contentNode>
                                        <For each={SORT_OPTIONS}>
                                            {/* A LabelList has no selected state of its own, so the chosen sort carries a check mark. */}
                                            {option => (
                                                <contentNode
                                                    title={
                                                        option.key === sort()
                                                            ? option.label + SELECTED_MARK
                                                            : option.label
                                                    }
                                                />
                                            )}
                                        </For>
                                    </contentNode>
                                }
                                gainFocus={listHasFocus(0)}
                            />
                        </Column>
                        <Column x={520} heading="FAVORITE TYPES" focused={column() === 1}>
                            <checkList
                                onItemSelected={index => toggleType(TYPE_NAMES[index])}
                                translation={[20, 76]}
                                itemSize={[360, 64]}
                                itemSpacing={[0, 4]}
                                numRows={10}
                                vertFocusAnimationStyle="floatingFocus"
                                checkOnSelect={false}
                                color={colors.text}
                                focusedColor={colors.textOnFocus}
                                font={listFont}
                                focusedFont={listFocusedFont}
                                focusBitmapBlendColor={colors.pokeYellow}
                                focusFootprintBlendColor="0xFFFFFF33"
                                content={
                                    <contentNode>
                                        <For each={TYPE_NAMES}>
                                            {typeName => <contentNode title={title(typeName)} />}
                                        </For>
                                    </contentNode>
                                }
                                checkedState={TYPE_NAMES.map(typeName => types().includes(typeName))}
                                gainFocus={listHasFocus(1)}
                            />
                        </Column>
                        <Column x={944} heading="ARTWORK STYLE" focused={column() === 2}>
                            <radioButtonList
                                onItemSelected={index => void update({ artwork: ARTWORK_OPTIONS[index].key })}
                                translation={[20, 76]}
                                itemSize={[360, 64]}
                                itemSpacing={[0, 4]}
                                numRows={3}
                                vertFocusAnimationStyle="floatingFocus"
                                checkOnSelect={false}
                                color={colors.text}
                                focusedColor={colors.textOnFocus}
                                font={listFont}
                                focusedFont={listFocusedFont}
                                focusBitmapBlendColor={colors.pokeYellow}
                                focusFootprintBlendColor="0xFFFFFF33"
                                content={
                                    <contentNode>
                                        <For each={ARTWORK_OPTIONS}>
                                            {option => <contentNode title={option.label} />}
                                        </For>
                                    </contentNode>
                                }
                                checkedItem={artworkIndex()}
                                gainFocus={listHasFocus(2)}
                            />
                        </Column>
                        <PreviewCard settings={loaded()} />
                    </>
                )}
            </Show>
            <Text
                text="Left and Right move between the columns  ·  OK changes a setting  ·  the BrighterScript and TypeScript screens share these settings"
                size={24}
                color={colors.textMuted}
                translation={[96, 1030]}
            />
        </group>
    );
}

export default defineScreen("TsListsScreen", { initialFocus: columnStripId }, ListsContent);
