import { FocusBoundary, onPress, RootFocusBoundary, useFocusActions } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";
import { createEffect, createSignal, For, on, Show } from "@roku-sdk/solid";

import { MiniCard } from "../../components/mini-card";
import { PillButton } from "../../components/pill-button";
import { ScreenHeader } from "../../components/screen-header";
import { StatusPanel, type StatusState } from "../../components/status-panel";
import { Text } from "../../components/text";
import { TypeChips } from "../../components/type-chips";
import { sharedEffect } from "../../lib/effects";
import { clock, useAlive, useHost } from "../../lib/lifecycle";
import {
    errorMessage,
    type EvolutionStage,
    numberLabel,
    pokeApi,
    POKEDEX_SIZE,
    type Pokemon,
    type Species,
    urls
} from "../../lib/poke";
import { screenDescriptor } from "../../lib/screen";
import { readFavorites, toggleFavorite } from "../../lib/store";
import { colors, formatMs, typeColor } from "../../lib/theme";
import { StatBars } from "./stat-bars";

const descriptor = screenDescriptor("TsDetailScreen");
type Outputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[1];
type Inputs = Parameters<AnchorNodeImplementation<typeof descriptor>>[0];

const evolutionRegion: object = {};
const actionRegion: object = {};
const favoriteId: object = {};
const entryEvolutionId: object = {};
const retryId: object = {};
const navigationMap = new Map([
    [evolutionRegion, { right: actionRegion }],
    [actionRegion, { left: evolutionRegion }]
]);

const DEFAULT_ID = 25;
const MAX_EVOLUTION_CARDS = 4;

function DetailContent(props: { inputs: Inputs; outputs: Outputs }) {
    const host = useHost(props.outputs);
    const alive = useAlive();
    const focus = useFocusActions();
    const [id, setId] = createSignal(DEFAULT_ID);
    const [paramsArrived, setParamsArrived] = createSignal(false);
    const [pokemon, setPokemon] = createSignal<Pokemon | undefined>(undefined);
    const [species, setSpecies] = createSignal<Species | undefined>(undefined);
    const [stages, setStages] = createSignal<EvolutionStage[]>([]);
    const [status, setStatus] = createSignal<StatusState>("loading");
    const [errorText, setErrorText] = createSignal("");
    const [metrics, setMetrics] = createSignal("");
    const [favorite, setFavorite] = createSignal(false);
    const [shiny, setShiny] = createSignal(false);
    let generation = 0;

    // The params field starts out as an empty object and the host's value arrives in a later
    // update, so loading on that first run would fetch the default Pokémon before the one asked for.
    createEffect(() => {
        const params = props.inputs.params as { id?: unknown } | undefined;
        if (params === undefined || Object.keys(params).length === 0) return;
        const requested = Number(params.id ?? DEFAULT_ID);
        setId(requested >= 1 && requested <= POKEDEX_SIZE ? requested : DEFAULT_ID);
        setParamsArrived(true);
    });

    const load = async (pokemonId: number) => {
        const current = ++generation;
        const isCurrent = () => alive() && current === generation;
        const elapsed = clock();
        setStatus("loading");
        setPokemon(undefined);
        setSpecies(undefined);
        setStages([]);
        setShiny(false);
        setMetrics("");
        setFavorite(false);

        let requests = 2;
        const pokemonRequest = pokeApi.pokemon(pokemonId);
        // Settles with the failure instead of rejecting: nothing awaits it when the Pokémon
        // request fails or a newer load takes over.
        const speciesFailure = (async () => {
            const { data } = await pokeApi.species(pokemonId);
            if (!isCurrent()) return;
            setSpecies(data);
            if (data.evolutionChainId > 0) {
                requests++;
                const chain = await pokeApi.evolution(data.evolutionChainId);
                if (isCurrent()) setStages(chain.data.stages);
            }
        })().then(
            () => undefined,
            (error: unknown) => errorMessage(error)
        );
        void readFavorites().then(
            saved => {
                if (isCurrent()) setFavorite(saved.some(entry => entry.id === pokemonId));
            },
            () => undefined
        );

        try {
            const { data } = await pokemonRequest;
            if (!isCurrent()) return;
            setPokemon(data);
            setStatus("hidden");
            focus.setFocus(actionRegion);
        } catch (error) {
            if (!isCurrent()) return;
            setErrorText(errorMessage(error));
            setStatus("error");
            focus.setFocus(retryId);
            return;
        }
        const failure = await speciesFailure;
        if (!isCurrent()) return;
        if (failure !== undefined) host.toast(`Species details did not load: ${failure}`);
        setMetrics(`${requests} requests, Promise-driven  ·  ready in ${formatMs(elapsed())}`);
    };

    createEffect(
        on([paramsArrived, id], ([arrived, pokemonId]) => {
            if (arrived) void load(pokemonId);
        })
    );

    const moveBy = (delta: number) => {
        let next = id() + delta;
        if (next < 1) next = POKEDEX_SIZE;
        if (next > POKEDEX_SIZE) next = 1;
        setId(next);
    };

    const onFavorite = async () => {
        const current = pokemon();
        if (current === undefined) return;
        try {
            const added = await toggleFavorite(current.id, current.name);
            if (!alive()) return;
            if (id() === current.id) setFavorite(added);
            host.toast(added ? `${current.title} saved to favorites` : `${current.title} removed from favorites`);
        } catch (error) {
            if (alive()) host.toast(`Favorites could not be saved: ${errorMessage(error)}`);
        }
    };

    const haloEffect = sharedEffect("circle-280", () => <effect borderRadius={280} />);
    const halo = () => {
        const primary = pokemon()?.types[0];
        return primary === undefined ? "0xFFFFFF14" : `${typeColor(primary).slice(0, 8)}40`;
    };
    const facts = () => {
        const current = pokemon();
        if (current === undefined) return [];
        const list: [string, string][] = [
            ["HEIGHT", `${current.heightM} m`],
            ["WEIGHT", `${current.weightKg} kg`],
            ["BASE XP", String(current.baseExperience)]
        ];
        const details = species();
        if (details !== undefined) {
            list.push(["GENERATION", details.generation]);
            list.push(["CAPTURE RATE", String(details.captureRate)]);
        }
        return list;
    };
    const genus = () => {
        const details = species();
        if (details === undefined) return "";
        return details.genus + (details.legendary ? "  ·  Legendary" : "") + (details.mythical ? "  ·  Mythical" : "");
    };

    return (
        <group>
            <poster uri="pkg:/images/pokeball.png" translation={[1480, 620]} width={520} height={520} opacity={0.05} />
            <ScreenHeader title="" subtitle="Promise-driven requests, reactive stats, shiny swap" metrics={metrics()} />
            <group visible={pokemon() !== undefined}>
                <rectangle translation={[150, 200]} width={560} height={560} color={halo()} effect={haloEffect} />
                <poster
                    translation={[170, 220]}
                    width={520}
                    height={520}
                    loadWidth={520}
                    loadHeight={520}
                    loadDisplayMode="scaleToFit"
                    failedBitmapUri="pkg:/images/placeholder.png"
                    uri={shiny() ? urls.shinyArtwork(id()) : urls.artwork(id())}
                />
                <group translation={[820, 0]}>
                    <Text
                        text={pokemon()?.number ?? numberLabel(id())}
                        size={30}
                        bold
                        color={colors.pokeYellow}
                        translation={[0, 196]}
                    />
                    <Text text={pokemon()?.title ?? ""} size={80} bold translation={[0, 226]} />
                    <Text text={genus()} size={30} color={colors.textMuted} translation={[0, 322]} />
                    <TypeChips types={pokemon()?.types ?? []} translation={[0, 374]} />
                    <Text
                        text={species()?.flavorText ?? ""}
                        size={28}
                        width={1000}
                        wrap
                        maxLines={2}
                        translation={[0, 440]}
                    />
                    <For each={facts()}>
                        {(fact, index) => (
                            <group translation={[index() * 200, 540]}>
                                <Text text={fact[0]} size={20} bold color={colors.textFaint} />
                                <Text text={fact[1]} size={32} bold translation={[0, 30]} />
                            </group>
                        )}
                    </For>
                    <StatBars stats={pokemon()?.stats ?? []} total={pokemon()?.statTotal ?? 0} translation={[0, 640]} />
                </group>
                <Show when={stages().length > 1}>
                    <group translation={[96, 790]}>
                        <Text text="EVOLUTION" size={22} bold color={colors.pokeYellow} />
                        <FocusBoundary
                            focusId={evolutionRegion}
                            navigation="horizontal"
                            initialFocus={entryEvolutionId}
                        >
                            <For each={stages().slice(0, MAX_EVOLUTION_CARDS)}>
                                {(stage, index) => (
                                    <MiniCard
                                        focusId={
                                            index() === Math.min(stages().length, MAX_EVOLUTION_CARDS) - 1
                                                ? entryEvolutionId
                                                : undefined
                                        }
                                        pokemonId={stage.id}
                                        title={stage.title}
                                        detail={stage.detail}
                                        current={stage.id === id()}
                                        translation={[24 + index() * 168, 46]}
                                        onSelect={() => setId(stage.id)}
                                    />
                                )}
                            </For>
                        </FocusBoundary>
                        <Show when={stages().length > MAX_EVOLUTION_CARDS}>
                            <Text
                                text={`+${stages().length - MAX_EVOLUTION_CARDS} more`}
                                size={24}
                                bold
                                color={colors.textMuted}
                                translation={[24 + MAX_EVOLUTION_CARDS * 168, 96]}
                            />
                        </Show>
                    </group>
                </Show>
                <FocusBoundary
                    focusId={actionRegion}
                    navigation="horizontal"
                    initialFocus={favoriteId}
                    onUnhandledKey={{ rewind: onPress(() => moveBy(-1)), fastforward: onPress(() => moveBy(1)) }}
                >
                    <PillButton
                        focusId={favoriteId}
                        text={favorite() ? "In favorites" : "Add to favorites"}
                        accent={favorite() ? colors.pokeRed : colors.typescript}
                        width={330}
                        translation={[820, 960]}
                        onSelect={() => void onFavorite()}
                    />
                    <PillButton
                        text={shiny() ? "Normal form" : "Shiny form"}
                        width={240}
                        translation={[1170, 960]}
                        onSelect={() => setShiny(!shiny())}
                    />
                    <PillButton text="Previous" width={190} translation={[1430, 960]} onSelect={() => moveBy(-1)} />
                    <PillButton text="Next" width={170} translation={[1640, 960]} onSelect={() => moveBy(1)} />
                </FocusBoundary>
            </group>
            <StatusPanel
                state={status()}
                message={
                    status() === "error" ? `Could not load ${numberLabel(id())}` : `Looking up ${numberLabel(id())}…`
                }
                detail={status() === "error" ? errorText() : ""}
                translation={[0, 420]}
                retryFocusId={retryId}
                onRetry={() => void load(id())}
            />
        </group>
    );
}

const TsDetailScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={actionRegion}
        navigationMap={navigationMap}
    >
        <DetailContent inputs={inputs} outputs={outputs} />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsDetailScreen);
