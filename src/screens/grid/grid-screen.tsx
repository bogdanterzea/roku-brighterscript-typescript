import { defineFlexGrid, floatingFocusStrategy, floatingFocusYStrategy } from "@roku-sdk/flex-grid";
import { RootFocusBoundary, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createSignal, onMount } from "@roku-sdk/solid";

import { CARD_SIZE, pokemonCell } from "../../components/pokemon-cell";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import { errorMessage, pokeApi, POKEDEX_SIZE, type PokemonSummary, type Timing } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { formatMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsGridScreen");

const COLUMNS = 6;
const PAGE_SIZE = 60;
const ROWS_PER_PAGE = PAGE_SIZE / COLUMNS;
const TOTAL_ROWS = Math.ceil(POKEDEX_SIZE / COLUMNS);
// Start the next page while the viewer is still three rows away from it.
const PREFETCH_ROWS = 3;

const gridId: object = {};
const retryId: object = {};
// Module scope: the grid remounts whenever a structural prop changes identity.
const Grid = defineFlexGrid<PokemonSummary>();
const focusConfig = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: floatingFocusYStrategy, options: { focusOffset: 0 } }
};

type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

function GridContent(props: { outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    let sinceOpen = clock();
    // Every row exists from the start: undefined is a row whose page has not arrived yet, so the
    // grid can be scrolled to any depth and that page is fetched on the way.
    const [rows, setRows] = createSignal<(PokemonSummary[] | undefined)[]>(Array.from({ length: TOTAL_ROWS }));
    const [status, setStatus] = createSignal<StatusState>("loading");
    const [errorText, setErrorText] = createSignal("");
    const [metrics, setMetrics] = createSignal("");
    const loaded = new Set<number>();
    const loading = new Set<number>();
    let position = 1;
    let firstPaintMs = -1;
    let lastTiming: Timing | undefined;

    const showMetrics = () => {
        if (lastTiming === undefined) return;
        const count = Math.min(loaded.size * PAGE_SIZE, POKEDEX_SIZE);
        setMetrics(
            `${position} / ${POKEDEX_SIZE}  ·  ${count} loaded  ·  first paint ${formatMs(firstPaintMs)}  ·  last page ${formatMs(lastTiming.networkMs)} + parse ${formatMs(lastTiming.parseMs)}`
        );
    };

    const loadPage = async (page: number) => {
        const offset = page * PAGE_SIZE;
        if (offset >= POKEDEX_SIZE || loaded.has(page) || loading.has(page)) return;
        loading.add(page);
        try {
            const { data, timing } = await pokeApi.list(offset, Math.min(PAGE_SIZE, POKEDEX_SIZE - offset));
            if (!alive()) return;
            setRows(previous => {
                const next = [...previous];
                for (let row = 0; row < ROWS_PER_PAGE; row++) {
                    const items = data.items.slice(row * COLUMNS, (row + 1) * COLUMNS);
                    if (items.length > 0) next[page * ROWS_PER_PAGE + row] = items;
                }
                return next;
            });
            loaded.add(page);
            lastTiming = timing;
            if (firstPaintMs < 0) {
                firstPaintMs = sinceOpen();
                setStatus("hidden");
            }
            showMetrics();
        } catch (error) {
            if (!alive()) return;
            if (loaded.size === 0) {
                setErrorText(errorMessage(error));
                setStatus("error");
                focus.setFocus(retryId);
            } else {
                host.toast(`Could not load more Pokémon: ${errorMessage(error)}`);
            }
        } finally {
            loading.delete(page);
        }
    };

    const retry = () => {
        sinceOpen = clock();
        setStatus("loading");
        focus.setFocus(gridId);
        void loadPage(0);
    };

    onMount(() => void loadPage(0));

    return (
        <group>
            <ScreenHeader
                title="Pokédex"
                subtitle="FlexGrid  ·  every row known up front, pages fetched near focus  ·  pooled cells"
                metrics={metrics()}
            />
            {/* The parent clips, not the grid, so a focused card can grow past its cell. */}
            <group translation={[93, 198]} clippingRect={[0, 0, 1734, 882]} visible={status() === "hidden"}>
                <Grid
                    focusId={gridId}
                    translation={[16, 16]}
                    width={1702}
                    height={850}
                    numRows={TOTAL_ROWS}
                    numCols={COLUMNS}
                    cellSize={CARD_SIZE}
                    cellSpacing={[26, 24]}
                    focus={focusConfig}
                    getCellComponent={pokemonCell}
                    rows={rows}
                    onFocusChanged={(row, col) => {
                        position = Math.min(row * COLUMNS + col + 1, POKEDEX_SIZE);
                        const page = Math.floor(row / ROWS_PER_PAGE);
                        void loadPage(page);
                        if (row % ROWS_PER_PAGE >= ROWS_PER_PAGE - PREFETCH_ROWS) void loadPage(page + 1);
                        showMetrics();
                    }}
                    onItemSelected={(_row, _col, item) => {
                        if (item === undefined) return false;
                        host.open("TsDetailScreen", { id: item.id });
                        return true;
                    }}
                />
            </group>
            <StatusPanel
                state={status()}
                message={status() === "error" ? "The Pokédex did not load" : "Catching Pokémon…"}
                detail={status() === "error" ? errorText() : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={retry}
            />
        </group>
    );
}

const TsGridScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={gridId}
    >
        <GridContent outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsGridScreen);
