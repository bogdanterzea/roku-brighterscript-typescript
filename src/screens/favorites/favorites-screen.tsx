import { StandardMessageDialog } from "@roku-sdk/components";
import {
    defineFlexGrid,
    type FlexGridHandle,
    floatingFocusStrategy,
    floatingFocusYStrategy
} from "@roku-sdk/flex-grid";
import { createFocusHighlightPlugin } from "@roku-sdk/flex-grid/focus-highlight";
import { RootFocusBoundary, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createMemo, createSignal, on, Show } from "@roku-sdk/solid";

import { PillButton } from "../../components/pill-button";
import { pokemonCell } from "../../components/pokemon-cell";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel } from "../../components/status-panel";
import { Text } from "../../components/text";
import { useAlive, useHost } from "../../lib/lifecycle";
import { numberLabel, POKEDEX_SIZE, type PokemonSummary, title } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { clearFavorites, readFavorites } from "../../lib/store";
import { colors, formatPreciseMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsFavoritesScreen");
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

const COLUMNS = 6;
const MAX_ROWS = Math.ceil(POKEDEX_SIZE / COLUMNS);

const clearId: object = {};
const gridId: object = {};
const navigationMap = new Map([[clearId, { down: gridId }]]);
const Grid = defineFlexGrid<PokemonSummary>();
const focusConfig = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: floatingFocusYStrategy, options: { focusOffset: 0 } }
};

const countLabel = (count: number) => `${count} ${count === 1 ? "favorite" : "favorites"}`;

function FavoritesContent(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    const [favorites, setFavorites] = createSignal<PokemonSummary[] | undefined>(undefined);
    const [readMs, setReadMs] = createSignal(0);
    const [confirming, setConfirming] = createSignal(false);
    let grid: FlexGridHandle<PokemonSummary> | null = null;
    let focusedIndex = 0;
    // A cell's focused() follows the grid's own position, so without this the card last focused
    // keeps its ring while the Clear all button has focus.
    const gridPlugins = [
        createFocusHighlightPlugin<PokemonSummary>({ visible: () => focus.focusedId() === gridId, renderNode: false })
    ];

    // The detail screens of both languages write the same registry key, so reading it again
    // whenever this screen comes back to the top picks up a change made on either of them.
    const reload = async () => {
        const started = performance.now();
        const saved = await readFavorites();
        const elapsed = performance.now() - started;
        if (!alive()) return;
        setReadMs(elapsed);
        setFavorites(
            saved.map(entry => ({
                id: entry.id,
                name: entry.name,
                title: title(entry.name),
                number: numberLabel(entry.id)
            }))
        );
        // Off the hidden Clear all button; the empty grid still claims the arrows, so Back keeps bubbling to the host.
        if (saved.length === 0) focus.setFocus(gridId);
        // The grid keeps its position when rows shrink, so a removed last card would leave no card focused.
        else if (focusedIndex >= saved.length)
            grid?.jumpTo(Math.floor((saved.length - 1) / COLUMNS), (saved.length - 1) % COLUMNS, false);
    };
    createEffect(
        on(
            () => props.inputs.isActive,
            active => {
                if (active) void reload();
            }
        )
    );

    const count = () => favorites()?.length ?? 0;
    // Every row exists from the start; a loaded-empty row collapses and focus skips it.
    const rows = createMemo(() => {
        const items = favorites() ?? [];
        return Array.from({ length: MAX_ROWS }, (_, row) => items.slice(row * COLUMNS, (row + 1) * COLUMNS));
    });
    const metrics = () =>
        favorites() === undefined
            ? ""
            : `${countLabel(count())}  ·  read from registry in ${formatPreciseMs(readMs())}`;

    const clearAll = async () => {
        await clearFavorites();
        if (!alive()) return;
        host.toast("All favorites cleared");
        await reload();
    };

    return (
        <group>
            <ScreenHeader
                title="Favorites"
                subtitle="getRegistry()  ·  FlexGrid  ·  StandardMessageDialog component"
                metrics={metrics()}
            />
            <group visible={count() > 0}>
                <PillButton
                    focusId={clearId}
                    text="Clear all"
                    width={240}
                    accent={colors.pokeRed}
                    translation={[96, 214]}
                    onSelect={() => setConfirming(true)}
                />
                <Text
                    text="Newest first  ·  the same list as the BrighterScript screens"
                    size={24}
                    color={colors.textMuted}
                    height={64}
                    vertAlign="center"
                    translation={[368, 214]}
                />
            </group>
            {/* The parent clips, not the grid, so a focused card can grow past its cell. */}
            <group translation={[93, 294]} clippingRect={[0, 0, 1734, 786]} visible={count() > 0}>
                <Grid
                    focusId={gridId}
                    translation={[16, 16]}
                    width={1702}
                    height={760}
                    numRows={MAX_ROWS}
                    numCols={COLUMNS}
                    cellSize={[262, 232]}
                    cellSpacing={[26, 24]}
                    focus={focusConfig}
                    getCellComponent={pokemonCell}
                    plugins={gridPlugins}
                    rows={rows}
                    gridHandleRef={handle => {
                        grid = handle;
                    }}
                    onFocusChanged={(row, col) => {
                        focusedIndex = row * COLUMNS + col;
                    }}
                    onEdgeReached={edge => {
                        if (edge === "top" && count() > 0) focus.setFocus(clearId);
                    }}
                    onItemSelected={(_row, _col, item) => {
                        if (item === undefined) return false;
                        host.open("TsDetailScreen", { id: item.id });
                        return true;
                    }}
                />
            </group>
            <StatusPanel
                state={favorites() !== undefined && count() === 0 ? "empty" : "hidden"}
                message="No favorites yet"
                detail="Open a Pokémon and choose Add to favorites. Favorites saved on BrighterScript and TypeScript screens are the same list."
                translation={[0, 420]}
            />
            <Show when={confirming()}>
                <StandardMessageDialog
                    title="Clear all favorites?"
                    message={[
                        `This removes ${countLabel(count())} from this Roku, on the BrighterScript and TypeScript screens alike.`
                    ]}
                    buttons={["Cancel", "Clear all"]}
                    onButtonSelected={index => {
                        setConfirming(false);
                        if (index === 1) void clearAll();
                    }}
                    onWasClosed={() => setConfirming(false)}
                />
            </Show>
        </group>
    );
}

const TsFavoritesScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={gridId}
        navigationMap={navigationMap}
    >
        <FavoritesContent inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsFavoritesScreen);
