import { RootFocusBoundary, useFocusable, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createSignal, For, onMount } from "@roku-sdk/solid";

import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import { errorMessage, pokeApi, POKEDEX_SIZE, type PokemonSummary, urls } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsMixedGridScreen");
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

const PAGE_SIZE = 60;
const PREFETCH_DISTANCE = 18;
const gridId: object = {};
const retryId: object = {};

// TypeScript components cannot be the items of a native list: MarkupGrid instantiates its
// itemComponentName itself, on the render thread. So this TypeScript screen owns the grid,
// its data and its paging, and each cell is the BrighterScript PokemonCard compiled by bsc.
function MixedGrid(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    let sinceOpen = clock();
    const { isFocused } = useFocusable({ focusId: gridId });
    const [items, setItems] = createSignal<PokemonSummary[]>([]);
    const [status, setStatus] = createSignal<StatusState>("loading");
    const [errorText, setErrorText] = createSignal("");
    const [metrics, setMetrics] = createSignal("");
    let loading = false;
    let firstPaintMs = -1;

    const loadNextPage = async () => {
        const offset = items().length;
        if (loading || offset >= POKEDEX_SIZE) return;
        loading = true;
        try {
            const { data, timing } = await pokeApi.list(offset, Math.min(PAGE_SIZE, POKEDEX_SIZE - offset));
            if (!alive()) return;
            setItems([...items(), ...data.items]);
            if (firstPaintMs < 0) {
                firstPaintMs = sinceOpen();
                setStatus("hidden");
            }
            setMetrics(
                `${items().length} ContentNodes built in TypeScript  ·  first paint ${formatMs(firstPaintMs)}  ·  last page ${formatMs(timing.networkMs)}`
            );
        } catch (error) {
            if (!alive()) return;
            if (items().length === 0) {
                setErrorText(errorMessage(error));
                setStatus("error");
                focus.setFocus(retryId);
            } else {
                host.toast(`Could not load more Pokémon: ${errorMessage(error)}`);
            }
        } finally {
            loading = false;
        }
    };

    const retry = () => {
        sinceOpen = clock();
        setStatus("loading");
        focus.setFocus(gridId);
        void loadNextPage();
    };

    onMount(() => void loadNextPage());

    // <For> appends one child ContentNode per new item instead of rebuilding the whole tree,
    // so the grid keeps its focus and scroll position while pages arrive.
    const content = (
        <contentNode>
            <For each={items()}>
                {item => (
                    <contentNode
                        id={String(item.id)}
                        title={item.title}
                        shortDescriptionLine1={item.number}
                        hdPosterUrl={urls.artwork(item.id)}
                    />
                )}
            </For>
        </contentNode>
    );

    return (
        <group>
            <ScreenHeader
                lang="hybrid"
                title="Mixed grid"
                subtitle="A TypeScript screen driving a native MarkupGrid whose cells are BrighterScript"
                metrics={metrics()}
            />
            <markupGrid
                onItemFocused={(index: number) => {
                    // The empty grid reports item 0 focused too: paging from there would retry
                    // a failed first page behind the error panel. Retry owns the first page.
                    if (items().length === 0) return;
                    if (index >= items().length - PREFETCH_DISTANCE) void loadNextPage();
                }}
                onItemSelected={(index: number) => {
                    const item = items()[index];
                    if (item !== undefined) host.open("TsDetailScreen", { id: item.id });
                }}
                translation={[109, 214]}
                itemComponentName="PokemonCard"
                numColumns={6}
                numRows={3}
                itemSize={[262, 256]}
                itemSpacing={[26, 24]}
                drawFocusFeedback={false}
                vertFocusAnimationStyle="floatingFocus"
                itemClippingRect={[-16, -16, 1734, 848]}
                gainFocus={isFocused() && (props.inputs.isActive ?? false)}
                content={content}
            />
            <StatusPanel
                state={status()}
                message={status() === "error" ? "The Pokédex did not load" : "Catching Pokémon…"}
                detail={status() === "error" ? errorText() : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={retry}
            />
            <Text
                text="Cells: brighterscript/components/widgets/PokemonCard  ·  data, paging and navigation: TypeScript"
                size={22}
                color={colors.textFaint}
                translation={[109, 1046]}
            />
        </group>
    );
}

const TsMixedGridScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={gridId}
    >
        <MixedGrid inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsMixedGridScreen);
