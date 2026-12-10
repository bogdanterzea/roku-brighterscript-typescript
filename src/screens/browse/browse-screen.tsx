import { defineFlexGrid, fixedFocusStrategy, floatingFocusStrategy } from "@roku-sdk/flex-grid";
import { createRowTitlePlugin } from "@roku-sdk/flex-grid/row-titles";
import { useFocusActions } from "@roku-sdk/navigation";
import { createSignal, onMount } from "@roku-sdk/solid";

import { pokemonCell } from "../../components/pokemon-cell";
import { focusHighlightWhile, openDetailOnSelect } from "../../components/pokemon-grid";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { clock, formatMs } from "../../lib/format";
import { useAlive, useHost } from "../../lib/lifecycle";
import { errorMessage, pokeApi, type PokemonSummary, type Timing, title } from "../../lib/poke";
import { defineScreen, type ScreenProps } from "../../lib/screen";
import { colors } from "../../lib/theme";
import { Hero, heroId } from "./hero";
import { useHeroCarousel } from "./hero-carousel";

const RAIL_TYPES = ["fire", "water", "grass", "electric", "psychic", "dragon", "ghost", "fairy"];
const RAIL_LIMIT = 20;
const EAGER_RAILS = 3;
// A rail starts loading while it is still two rows below the focused one.
const RAIL_LOOKAHEAD = 2;
const RAIL_CARD_SIZE: [number, number] = [220, 250];
const TITLE_HEIGHT = 44;

const railsId: object = {};
const retryId: object = {};
const navigationMap = new Map([[heroId, { down: railsId }]]);
// Module scope: the grid remounts whenever a structural prop changes identity.
const Rails = defineFlexGrid<PokemonSummary>();
const railFocus = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: fixedFocusStrategy, options: { focusOffset: 0 } }
};

type RailState = "idle" | "loading" | "loaded" | "failed";

const railTitle = (typeName: string, detail: string) => `${typeName.toUpperCase()} TYPE  ·  ${detail}`;

function BrowseContent(props: ScreenProps) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();

    const [pageShown, setPageShown] = createSignal(false);
    const [status, setStatus] = createSignal<StatusState>("loading");
    const [errorText, setErrorText] = createSignal("");
    const [metrics, setMetrics] = createSignal("");
    const [rows, setRows] = createSignal<(PokemonSummary[] | undefined)[]>(RAIL_TYPES.map(() => undefined));
    const [railTitles, setRailTitles] = createSignal(RAIL_TYPES.map(typeName => railTitle(typeName, "LOADING…")));

    const railStates: RailState[] = RAIL_TYPES.map(() => "idle");
    let railGeneration = 0;
    let loadedRails = 0;
    let firstRailMs = -1;
    let lastRail: Timing | undefined;
    let lastError = "";
    let openedAt = clock();

    const showPage = () => {
        if (pageShown()) return;
        setPageShown(true);
        setStatus("hidden");
        focus.setFocus(heroId);
    };

    // The first screenful failed outright: the hero and every eagerly loaded rail.
    const checkInitialFailure = () => {
        if (pageShown() || !hero.failed()) return;
        if (railStates.slice(0, EAGER_RAILS).some(state => state !== "failed")) return;
        setErrorText(lastError);
        setStatus("error");
        focus.setFocus(retryId);
    };

    const hero = useHeroCarousel({
        host,
        alive,
        isActive: () => props.inputs.isActive ?? false,
        onSlideShown: showPage,
        onUnavailable: message => {
            lastError = message;
            checkInitialFailure();
        }
    });

    const moveHero = (delta: number) => {
        if (pageShown()) hero.move(delta);
    };

    const activateHero = () => {
        if (!pageShown()) return;
        if (hero.shown()) host.open("TsDetailScreen", { id: hero.shownId() });
        else if (hero.failed()) hero.load();
    };

    const setRailTitle = (index: number, detail: string) => {
        setRailTitles(previous => {
            const next = [...previous];
            next[index] = railTitle(RAIL_TYPES[index], detail);
            return next;
        });
    };

    const showMetrics = () => {
        if (lastRail === undefined) return;
        const last = lastRail.fromCache
            ? "last rail from cache"
            : `last rail ${formatMs(lastRail.networkMs)} + parse ${formatMs(lastRail.parseMs)}`;
        setMetrics(
            `${loadedRails} / ${RAIL_TYPES.length} rails loaded  ·  first rail ${formatMs(firstRailMs)}  ·  ${last}`
        );
    };

    const loadRail = async (index: number) => {
        if (index < 0 || index >= RAIL_TYPES.length) return;
        if (railStates[index] === "loading" || railStates[index] === "loaded") return;
        const typeName = RAIL_TYPES[index];
        const generation = railGeneration;
        railStates[index] = "loading";
        setRailTitle(index, "LOADING…");
        try {
            const { data, timing } = await pokeApi.type(typeName);
            if (!alive() || generation !== railGeneration) return;
            const cards = data.items.slice(0, RAIL_LIMIT);
            setRows(previous => {
                const next = [...previous];
                next[index] = cards;
                return next;
            });
            setRailTitle(index, cards.length === 0 ? "NO POKÉMON" : `${cards.length} OF ${data.items.length}`);
            railStates[index] = "loaded";
            loadedRails++;
            if (firstRailMs < 0) firstRailMs = openedAt();
            lastRail = timing;
            showMetrics();
            showPage();
        } catch (error) {
            if (!alive() || generation !== railGeneration) return;
            railStates[index] = "failed";
            setRailTitle(index, "DID NOT LOAD");
            lastError = errorMessage(error);
            if (pageShown()) host.toast(`The ${title(typeName)} rail did not load: ${lastError}`);
            checkInitialFailure();
        }
    };

    const reload = () => {
        railGeneration++;
        loadedRails = 0;
        firstRailMs = -1;
        lastRail = undefined;
        lastError = "";
        openedAt = clock();
        setPageShown(false);
        setMetrics("");
        setStatus("loading");
        railStates.fill("idle");
        setRows(RAIL_TYPES.map(() => undefined));
        hero.load();
        for (let index = 0; index < EAGER_RAILS; index++) void loadRail(index);
    };

    const plugins = [
        createRowTitlePlugin<PokemonSummary>({
            height: TITLE_HEIGHT,
            renderRowTitle: row => (
                <Text text={railTitles()[row] ?? ""} size={22} bold color={colors.pokeYellow} translation={[0, 5]} />
            )
        }),
        focusHighlightWhile(() => focus.focusedId() === railsId)
    ];

    onMount(reload);

    return (
        <group>
            <ScreenHeader
                title="Browse"
                subtitle="FlexGrid rows with the row-titles plugin  ·  rows fetched near focus  ·  Tween hero crossfade"
                metrics={metrics()}
            />
            <group visible={pageShown()}>
                <Hero
                    slides={hero.slides()}
                    activeLayer={hero.activeLayer()}
                    target={hero.target()}
                    loading={hero.loading()}
                    error={hero.error()}
                    onArt={hero.onArt}
                    onMove={moveHero}
                    onActivate={activateHero}
                />
                {/* The parent clips, not the grid, so a focused card can grow past its cell. The
                    row-titles plugin draws each title above its row, so the first row starts one
                    title height down. */}
                <group translation={[80, 582]} clippingRect={[0, 0, 1760, 498]}>
                    <Rails
                        focusId={railsId}
                        translation={[16, 11 + TITLE_HEIGHT]}
                        width={1728}
                        height={487 - TITLE_HEIGHT}
                        numRows={RAIL_TYPES.length}
                        numCols={RAIL_LIMIT}
                        cellSize={RAIL_CARD_SIZE}
                        cellSpacing={[24, 36]}
                        focus={railFocus}
                        getCellComponent={pokemonCell}
                        plugins={plugins}
                        rows={rows}
                        onFocusChanged={row => {
                            for (let index = row; index <= row + RAIL_LOOKAHEAD; index++) void loadRail(index);
                        }}
                        onItemSelected={openDetailOnSelect(host)}
                        onEdgeReached={edge => {
                            if (edge === "top") focus.setFocus(heroId);
                        }}
                    />
                </group>
            </group>
            <StatusPanel
                state={status()}
                message={
                    status() === "error" ? "Browse did not load" : "Loading the featured Pokémon and the type rails…"
                }
                detail={status() === "error" ? errorText() : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={() => {
                    focus.setFocus(heroId);
                    reload();
                }}
            />
        </group>
    );
}

export default defineScreen("TsBrowseScreen", { initialFocus: heroId, navigationMap }, BrowseContent);
