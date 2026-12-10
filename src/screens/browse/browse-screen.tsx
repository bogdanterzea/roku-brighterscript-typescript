import { Tween } from "@roku-sdk/components";
import { defineFlexGrid, fixedFocusStrategy, floatingFocusStrategy } from "@roku-sdk/flex-grid";
import { createFocusHighlightPlugin } from "@roku-sdk/flex-grid/focus-highlight";
import { createRowTitlePlugin } from "@roku-sdk/flex-grid/row-titles";
import type { DomNode } from "@roku-sdk/interfaces";
import { onPress, RootFocusBoundary, useFocusable, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createSignal, Index, onCleanup, onMount, Show, untrack } from "@roku-sdk/solid";

import { pokemonCell } from "../../components/pokemon-cell";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { TypeChips } from "../../components/type-chips";
import { sharedEffect } from "../../lib/effects";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import {
    errorMessage,
    pokeApi,
    type Pokemon,
    type PokemonSummary,
    type Species,
    type Timing,
    title,
    urls
} from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { readSettings } from "../../lib/store";
import { colors, formatMs, typeColor } from "../../lib/theme";

const descriptor = screenDescriptor("TsBrowseScreen");
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];

const FEATURED = [6, 25, 150, 445, 448];
const RAIL_TYPES = ["fire", "water", "grass", "electric", "psychic", "dragon", "ghost", "fairy"];
const RAIL_LIMIT = 20;
const EAGER_RAILS = 3;
// A rail starts loading while it is still two rows below the focused one.
const RAIL_LOOKAHEAD = 2;
const ROTATE_MS = 6000;
const ART_TIMEOUT_MS = 3000;
const CARD_SIZE: [number, number] = [220, 250];
const TITLE_HEIGHT = 44;

const heroId: object = {};
const railsId: object = {};
const retryId: object = {};
const navigationMap = new Map([[heroId, { down: railsId }]]);
// Module scope: the grid remounts whenever a structural prop changes identity.
const Rails = defineFlexGrid<PokemonSummary>();
const railFocus = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: fixedFocusStrategy, options: { focusOffset: 0 } }
};

interface HeroSlide {
    pokemon: Pokemon;
    species: Species | undefined;
    index: number;
}

type RailState = "idle" | "loading" | "loaded" | "failed";

const railTitle = (typeName: string, detail: string) => `${typeName.toUpperCase()} TYPE  ·  ${detail}`;

function HeroLayer(props: {
    slide: HeroSlide | undefined;
    shown: boolean;
    onArt: (uri: string, status: string) => void;
}) {
    const [layer, setLayer] = createSignal<DomNode | undefined>(undefined);
    const haloEffect = sharedEffect("circle-150", () => <effect borderRadius={150} />);
    const halo = () => {
        const primary = props.slide?.pokemon.types[0];
        return primary === undefined ? "0xFFFFFF14" : `${typeColor(primary).slice(0, 8)}40`;
    };
    const artUri = () => (props.slide !== undefined ? urls.artwork(props.slide.pokemon.id) : "");
    return (
        <group>
            <group ref={node => setLayer(node as DomNode)} opacity={0}>
                <rectangle translation={[1358, 30]} width={300} height={300} color={halo()} effect={haloEffect} />
                <poster
                    onLoadStatus={(status: string) => props.onArt(artUri(), status)}
                    translation={[1348, 20]}
                    width={320}
                    height={320}
                    loadWidth={320}
                    loadHeight={320}
                    loadDisplayMode="scaleToFit"
                    failedBitmapUri="pkg:/images/placeholder.png"
                    uri={artUri()}
                />
                <Text
                    text={props.slide !== undefined ? `FEATURED  ·  ${props.slide.pokemon.number}` : ""}
                    size={22}
                    bold
                    color={colors.pokeYellow}
                    translation={[60, 28]}
                />
                <Text text={props.slide?.pokemon.title ?? ""} size={60} bold translation={[60, 54]} />
                <Text
                    text={props.slide?.species?.genus ?? ""}
                    size={30}
                    color={colors.textMuted}
                    translation={[60, 132]}
                />
                <TypeChips types={props.slide?.pokemon.types ?? []} translation={[60, 178]} />
                <Text
                    text={props.slide?.species?.flavorText ?? ""}
                    size={28}
                    width={1180}
                    wrap
                    maxLines={2}
                    translation={[60, 240]}
                />
            </group>
            <Tween
                targetNode={layer}
                field="opacity"
                targetValue={props.shown ? 1 : 0}
                duration={0.5}
                easeFunction="inOutQuad"
            />
        </group>
    );
}

interface HeroProps {
    slides: [HeroSlide | undefined, HeroSlide | undefined];
    activeLayer: number;
    target: number;
    loading: boolean;
    error: string;
    onArt: (layer: number, uri: string, status: string) => void;
    onMove: (delta: number) => void;
    onActivate: () => void;
}

function Hero(props: HeroProps) {
    const { ref, isFocused } = useFocusable({
        focusId: heroId,
        onKey: {
            left: onPress(() => props.onMove(-1)),
            right: onPress(() => props.onMove(1)),
            OK: onPress(() => props.onActivate()),
            up: onPress(() => undefined)
        }
    });
    const resting = sharedEffect("hero-resting", () => <effect borderRadius={32} />);
    const ring = sharedEffect("hero-ring", () => (
        <effect borderRadius={32} borderWidth={5} borderColor={colors.pokeYellow} />
    ));
    const dotEffect = sharedEffect("dot-5", () => <effect borderRadius={5} />);
    const dots = () => {
        let x = 0;
        return FEATURED.map((_, index) => {
            const width = index === props.target ? 36 : 10;
            const dot = { x, width, active: index === props.target };
            x += width + 10;
            return dot;
        });
    };
    const dotsWidth = FEATURED.length * 20 + 26;
    return (
        <group ref={ref} translation={[96, 206]}>
            <rectangle width={1728} height={360} color={colors.surface} effect={isFocused() ? ring : resting} />
            <HeroLayer
                slide={props.slides[0]}
                shown={props.activeLayer === 0}
                onArt={(uri, status) => props.onArt(0, uri, status)}
            />
            <HeroLayer
                slide={props.slides[1]}
                shown={props.activeLayer === 1}
                onArt={(uri, status) => props.onArt(1, uri, status)}
            />
            <Show when={props.error !== ""}>
                <group translation={[60, 96]}>
                    <Text text="The featured Pokémon did not load" size={34} bold />
                    <Text text={props.error} size={26} color={colors.textMuted} width={1180} translation={[0, 56]} />
                    <Text
                        text="Press OK to try again"
                        size={24}
                        bold
                        color={colors.pokeYellow}
                        translation={[0, 112]}
                    />
                </group>
            </Show>
            <StatusPanel
                state={props.loading ? "loading" : "hidden"}
                message="Finding a featured Pokémon…"
                translation={[0, 130]}
                areaWidth={1728}
            />
            <group translation={[60, 332]}>
                <Index each={dots()}>
                    {dot => (
                        <rectangle
                            translation={[dot().x, 0]}
                            width={dot().width}
                            height={10}
                            color={dot().active ? colors.pokeYellow : colors.textFaint}
                            effect={dotEffect}
                        />
                    )}
                </Index>
            </group>
            <Text
                text="Left / Right  switch   ·   OK  details"
                size={22}
                color={colors.textFaint}
                visible={isFocused()}
                translation={[60 + dotsWidth + 18, 317]}
                height={40}
                vertAlign="center"
            />
        </group>
    );
}

function BrowseContent(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();

    const [pageShown, setPageShown] = createSignal(false);
    const [status, setStatus] = createSignal<StatusState>("loading");
    const [errorText, setErrorText] = createSignal("");
    const [metrics, setMetrics] = createSignal("");
    const [slides, setSlides] = createSignal<[HeroSlide | undefined, HeroSlide | undefined]>([undefined, undefined]);
    const [activeLayer, setActiveLayer] = createSignal(-1);
    const [heroTarget, setHeroTarget] = createSignal(0);
    const [heroShown, setHeroShown] = createSignal(false);
    const [heroError, setHeroError] = createSignal("");
    const [heroLoading, setHeroLoading] = createSignal(true);
    const [rows, setRows] = createSignal<(PokemonSummary[] | undefined)[]>(RAIL_TYPES.map(() => undefined));
    const [railTitles, setRailTitles] = createSignal(RAIL_TYPES.map(typeName => railTitle(typeName, "LOADING…")));

    const railStates: RailState[] = RAIL_TYPES.map(() => "idle");
    let railGeneration = 0;
    let loadedRails = 0;
    let firstRailMs = -1;
    let lastRail: Timing | undefined;
    let lastError = "";
    let openedAt = clock();

    let heroGeneration = 0;
    let heroIndex = -1;
    let heroFailed = false;
    let staged: { layer: number; index: number } | undefined;
    const readyArt = ["", ""];
    let artTimer: ReturnType<typeof setTimeout> | undefined;
    let rotation: ReturnType<typeof setTimeout> | undefined;
    let autoplay = true;
    let screenActive = false;

    const showPage = () => {
        if (pageShown()) return;
        setPageShown(true);
        setStatus("hidden");
        focus.setFocus(heroId);
    };

    // The first screenful failed outright: the hero and every eagerly loaded rail.
    const checkInitialFailure = () => {
        if (pageShown() || !heroFailed) return;
        if (railStates.slice(0, EAGER_RAILS).some(state => state !== "failed")) return;
        setErrorText(lastError);
        setStatus("error");
        focus.setFocus(retryId);
    };

    // ---- hero ----

    const restartRotation = () => {
        clearTimeout(rotation);
        rotation = undefined;
        if (autoplay && screenActive && heroShown()) {
            rotation = setTimeout(() => void requestHero((heroTarget() + 1) % FEATURED.length), ROTATE_MS);
        }
    };

    const prefetchHero = (index: number) => {
        const id = FEATURED[index];
        void pokeApi.pokemon(id).catch(() => undefined);
        void pokeApi.species(id).catch(() => undefined);
    };

    const revealStaged = () => {
        if (staged === undefined) return;
        clearTimeout(artTimer);
        setActiveLayer(staged.layer);
        heroIndex = staged.index;
        staged = undefined;
        setHeroShown(true);
        heroFailed = false;
        setHeroLoading(false);
        setHeroError("");
        showPage();
        restartRotation();
        prefetchHero((heroIndex + 1) % FEATURED.length);
    };

    // The incoming layer is filled while it is still transparent and only fades in once its
    // artwork has decoded, so a crossfade never reveals an empty frame.
    const stageHero = (slide: HeroSlide) => {
        const incoming = activeLayer() === 0 ? 1 : 0;
        staged = { layer: incoming, index: slide.index };
        setSlides(previous => (incoming === 0 ? [slide, previous[1]] : [previous[0], slide]));
        if (readyArt[incoming] === urls.artwork(slide.pokemon.id)) {
            revealStaged();
            return;
        }
        clearTimeout(artTimer);
        artTimer = setTimeout(revealStaged, ART_TIMEOUT_MS);
    };

    const onArt = (layer: number, uri: string, artStatus: string) => {
        readyArt[layer] = artStatus === "ready" ? uri : "";
        if (staged?.layer === layer && (artStatus === "ready" || artStatus === "failed")) revealStaged();
    };

    const failHero = (message: string) => {
        lastError = message;
        if (heroShown()) {
            setHeroTarget(heroIndex);
            host.toast(`The featured Pokémon did not load: ${message}`);
            restartRotation();
            return;
        }
        heroFailed = true;
        setHeroLoading(false);
        setHeroError(message);
        checkInitialFailure();
    };

    const requestHero = async (index: number) => {
        const generation = ++heroGeneration;
        setHeroTarget(index);
        if (!heroShown()) {
            setHeroError("");
            setHeroLoading(true);
        }
        const id = FEATURED[index];
        try {
            const [pokemon, species] = await Promise.all([
                pokeApi.pokemon(id),
                pokeApi.species(id).then(
                    loaded => loaded.data,
                    () => undefined
                )
            ]);
            if (!alive() || generation !== heroGeneration) return;
            stageHero({ pokemon: pokemon.data, species, index });
        } catch (error) {
            if (alive() && generation === heroGeneration) failHero(errorMessage(error));
        }
    };

    const moveHero = (delta: number) => {
        if (!pageShown()) return;
        clearTimeout(rotation);
        void requestHero((heroTarget() + delta + FEATURED.length) % FEATURED.length);
    };

    const activateHero = () => {
        if (!pageShown()) return;
        if (heroShown()) {
            host.open("TsDetailScreen", { id: FEATURED[heroIndex] });
        } else if (heroFailed) {
            heroFailed = false;
            void requestHero(heroTarget());
        }
    };

    // ---- rails ----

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
        heroFailed = false;
        setPageShown(false);
        setMetrics("");
        setStatus("loading");
        railStates.fill("idle");
        setRows(RAIL_TYPES.map(() => undefined));
        void requestHero(heroTarget());
        for (let index = 0; index < EAGER_RAILS; index++) void loadRail(index);
    };

    const plugins = [
        createRowTitlePlugin<PokemonSummary>({
            height: TITLE_HEIGHT,
            renderRowTitle: row => (
                <Text text={railTitles()[row] ?? ""} size={22} bold color={colors.pokeYellow} translation={[0, 5]} />
            )
        }),
        // Without it the remembered card keeps its focus ring while the hero holds focus.
        createFocusHighlightPlugin<PokemonSummary>({ visible: () => focus.focusedId() === railsId, renderNode: false })
    ];

    createEffect(() => {
        screenActive = props.inputs.isActive ?? false;
        untrack(restartRotation);
    });
    onCleanup(() => {
        clearTimeout(rotation);
        clearTimeout(artTimer);
    });
    onMount(() => {
        void readSettings().then(settings => {
            autoplay = settings.autoplayHero;
            if (alive()) restartRotation();
        });
        reload();
    });

    return (
        <group>
            <ScreenHeader
                title="Browse"
                subtitle="FlexGrid rows with the row-titles plugin  ·  rows fetched near focus  ·  Tween hero crossfade"
                metrics={metrics()}
            />
            <group visible={pageShown()}>
                <Hero
                    slides={slides()}
                    activeLayer={activeLayer()}
                    target={heroTarget()}
                    loading={heroLoading() && heroError() === ""}
                    error={heroShown() ? "" : heroError()}
                    onArt={onArt}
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
                        cellSize={CARD_SIZE}
                        cellSpacing={[24, 36]}
                        focus={railFocus}
                        getCellComponent={pokemonCell}
                        plugins={plugins}
                        rows={rows}
                        onFocusChanged={row => {
                            for (let index = row; index <= row + RAIL_LOOKAHEAD; index++) void loadRail(index);
                        }}
                        onItemSelected={(_row, _col, item) => {
                            if (item === undefined) return false;
                            host.open("TsDetailScreen", { id: item.id });
                            return true;
                        }}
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

const TsBrowseScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={heroId}
        navigationMap={navigationMap}
    >
        <BrowseContent inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsBrowseScreen);
