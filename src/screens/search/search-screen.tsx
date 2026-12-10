import { DynamicMiniKeyboard } from "@roku-sdk/components";
import {
    defineFlexGrid,
    type FlexGridHandle,
    floatingFocusStrategy,
    floatingFocusYStrategy
} from "@roku-sdk/flex-grid";
import { createFocusHighlightPlugin } from "@roku-sdk/flex-grid/focus-highlight";
import { onPress, RootFocusBoundary, useFocusable, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from "@roku-sdk/solid";

import { pokemonCell } from "../../components/pokemon-cell";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import { errorMessage, pokeApi, POKEDEX_SIZE, type PokemonSummary } from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { colors, formatMs, formatPreciseMs } from "../../lib/theme";

const descriptor = screenDescriptor("TsSearchScreen");
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];

const RESULT_LIMIT = 60;
const PREVIEW_COUNT = 24;
const COLUMNS = 4;
const RESULT_ROWS = RESULT_LIMIT / COLUMNS;
const DEBOUNCE_MS = 250;

const keyboardId: object = {};
const resultsId: object = {};
const retryId: object = {};
const navigationMap = new Map([[retryId, { left: keyboardId }]]);
const Results = defineFlexGrid<PokemonSummary>();
const focusConfig = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: floatingFocusYStrategy, options: { focusOffset: 0 } }
};

interface Filtered {
    typed: string;
    matches: PokemonSummary[];
    filterMs: number;
}

// A number finds that Pokédex entry first; names are matched as substrings, which also
// catches the few names that contain digits (porygon2).
function filterIndex(index: PokemonSummary[], query: string): PokemonSummary[] {
    if (query === "") return index.slice(0, PREVIEW_COUNT);
    const digits = query.startsWith("#") ? query.slice(1) : query;
    const wantedId = /^[0-9]+$/.test(digits) ? parseInt(digits, 10) : -1;
    let exact: PokemonSummary | undefined;
    const matches: PokemonSummary[] = [];
    for (const item of index) {
        if (item.id === wantedId) exact = item;
        else if (item.name.includes(query)) matches.push(item);
    }
    if (exact !== undefined) matches.unshift(exact);
    return matches;
}

// The keyboard is a native node: it only takes key presses while it holds SceneGraph focus,
// so real focus follows the virtual focus onto it and back off it. A key it leaves unused at
// its edge bubbles up to the screen's FocusBoundaryBase and arrives here as a virtual key.
function SearchKeyboard(props: { active: boolean; onText: (text: string) => void; onRight: () => void }) {
    const { ref, isFocused } = useFocusable({ focusId: keyboardId, onKey: { right: onPress(() => props.onRight()) } });
    return (
        <group ref={ref} translation={[96, 214]}>
            <DynamicMiniKeyboard gainFocus={isFocused() && props.active} onText={text => props.onText(text)} />
        </group>
    );
}

function SearchContent(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    const [index, setIndex] = createSignal<PokemonSummary[] | undefined>(undefined);
    const [indexNote, setIndexNote] = createSignal("");
    const [typed, setTyped] = createSignal("");
    const [loadState, setLoadState] = createSignal<"loading" | "error" | "ready">("loading");
    const [errorText, setErrorText] = createSignal("");
    let grid: FlexGridHandle<PokemonSummary> | null = null;
    let resultsChanged = true;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    // A cell's focused() follows the grid's own position, so without this the last card focused
    // keeps its ring while the keyboard has focus.
    const gridPlugins = [
        createFocusHighlightPlugin<PokemonSummary>({
            visible: () => focus.focusedId() === resultsId,
            renderNode: false
        })
    ];

    const loadIndex = async () => {
        setLoadState("loading");
        const elapsed = clock();
        try {
            const { data, timing } = await pokeApi.index();
            if (!alive()) return;
            setIndexNote(timing.fromCache ? "served from cache" : `loaded in ${formatMs(elapsed())}`);
            setIndex(data.items);
            setLoadState("ready");
            focus.setFocus(keyboardId);
        } catch (error) {
            if (!alive()) return;
            setErrorText(errorMessage(error));
            setLoadState("error");
            focus.setFocus(retryId);
        }
    };
    onMount(() => void loadIndex());

    const onText = (text: string) => {
        if (debounce !== undefined) clearTimeout(debounce);
        debounce = setTimeout(() => setTyped(text.trim()), DEBOUNCE_MS);
    };
    onCleanup(() => clearTimeout(debounce));

    const filtered = createMemo<Filtered | undefined>(() => {
        const items = index();
        if (items === undefined) return undefined;
        const text = typed();
        const started = performance.now();
        const matches = filterIndex(items, text.toLowerCase().replace(/ /g, "-"));
        return { typed: text, matches, filterMs: performance.now() - started };
    });
    createEffect(on(filtered, () => (resultsChanged = true)));

    const shown = createMemo(() => filtered()?.matches.slice(0, RESULT_LIMIT) ?? []);
    // Every row exists from the start; a loaded-empty row collapses and focus skips it.
    const rows = createMemo(() => {
        const items = shown();
        return Array.from({ length: RESULT_ROWS }, (_, row) => items.slice(row * COLUMNS, (row + 1) * COLUMNS));
    });

    const status = (): StatusState => {
        if (loadState() === "error") return "error";
        if (loadState() === "loading") return "loading";
        return shown().length === 0 ? "empty" : "hidden";
    };
    const statusMessage = () => {
        if (status() === "error") return "The search index did not load";
        if (status() === "empty") return `No Pokémon match “${filtered()?.typed ?? ""}”`;
        return "Loading the Pokédex index…";
    };
    const statusDetail = () => {
        if (status() === "error") return errorText();
        if (status() === "empty") return `Try part of a name, or a number from 1 to ${POKEDEX_SIZE}.`;
        return "";
    };

    const resultsLabel = () => {
        const result = filtered();
        if (result === undefined) return "";
        if (result.typed === "") return `THE FIRST ${PREVIEW_COUNT} POKÉMON`;
        return result.matches.length > RESULT_LIMIT
            ? `RESULTS FOR  ·  SHOWING THE FIRST ${RESULT_LIMIT}`
            : "RESULTS FOR";
    };
    const queryText = () => {
        const result = filtered();
        if (result === undefined) return "";
        return result.typed === "" ? "Type a name or a Pokédex number" : `“${result.typed}”`;
    };
    const metrics = () => {
        const result = filtered();
        const items = index();
        if (result === undefined || items === undefined) return "";
        if (result.typed === "") return `${items.length} names indexed  ·  ${indexNote()}`;
        const count = result.matches.length;
        return `${count} ${count === 1 ? "match" : "matches"}  ·  filtered in ${formatPreciseMs(result.filterMs)}`;
    };

    const enterResults = () => {
        if (status() === "error") {
            focus.setFocus(retryId);
            return;
        }
        if (shown().length === 0) return;
        // New results start at the first card, as a MarkupGrid does when its content is replaced.
        if (resultsChanged) grid?.jumpTo(0, 0, false);
        resultsChanged = false;
        focus.setFocus(resultsId);
    };

    return (
        <group>
            <ScreenHeader
                title="Search"
                subtitle="DynamicMiniKeyboard  ·  setTimeout debounce  ·  createMemo filter over the cached index"
                metrics={metrics()}
            />
            <SearchKeyboard active={props.inputs.isActive ?? false} onText={onText} onRight={enterResults} />
            <Text
                text="A name matches anywhere in it: chu finds Pikachu. A number matches the Pokédex: 25 or #025."
                size={24}
                color={colors.textMuted}
                width={574}
                wrap
                translation={[96, 966]}
            />
            <Text text={resultsLabel()} size={22} bold color={colors.pokeYellow} translation={[760, 214]} />
            <Text
                text={queryText()}
                size={40}
                bold
                color={filtered()?.typed === "" ? colors.textFaint : colors.text}
                width={1064}
                translation={[760, 246]}
            />
            {/* The parent clips, not the grid, so a focused card can grow past its cell. */}
            <group translation={[744, 300]} clippingRect={[0, 0, 1112, 740]} visible={status() === "hidden"}>
                <Results
                    focusId={resultsId}
                    translation={[16, 16]}
                    width={1064}
                    height={712}
                    numRows={RESULT_ROWS}
                    numCols={COLUMNS}
                    cellSize={[248, 220]}
                    cellSpacing={[24, 24]}
                    focus={focusConfig}
                    getCellComponent={pokemonCell}
                    plugins={gridPlugins}
                    rows={rows}
                    gridHandleRef={handle => {
                        grid = handle;
                    }}
                    onEdgeReached={edge => {
                        if (edge === "left") focus.setFocus(keyboardId);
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
                message={statusMessage()}
                detail={statusDetail()}
                areaWidth={1064}
                translation={[760, 514]}
                retryFocusId={retryId}
                onRetry={() => void loadIndex()}
            />
        </group>
    );
}

const TsSearchScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={keyboardId}
        navigationMap={navigationMap}
    >
        <SearchContent inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsSearchScreen);
