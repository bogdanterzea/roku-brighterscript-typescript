import { createEffect, createSignal, onCleanup, onMount, untrack } from "@roku-sdk/solid";

import type { Host } from "../../lib/lifecycle";
import { errorMessage, pokeApi, type Pokemon, type Species, urls } from "../../lib/poke";
import { readSettings } from "../../lib/store";

export const FEATURED = [6, 25, 150, 445, 448];
const ROTATE_MS = 6000;
const ART_TIMEOUT_MS = 3000;

export interface HeroSlide {
    pokemon: Pokemon;
    species: Species | undefined;
    index: number;
}

export type HeroLayers = [HeroSlide | undefined, HeroSlide | undefined];

interface HeroCarouselOptions {
    host: Host;
    alive: () => boolean;
    isActive: () => boolean;
    onSlideShown: () => void;
    // A load failed before any slide was on screen.
    onUnavailable: (message: string) => void;
}

// The featured Pokémon, two layers that crossfade, and the rotation that advances them while the
// screen is on top and the autoplayHero setting is on.
export function useHeroCarousel(options: HeroCarouselOptions) {
    const [slides, setSlides] = createSignal<HeroLayers>([undefined, undefined]);
    const [activeLayer, setActiveLayer] = createSignal(-1);
    const [target, setTarget] = createSignal(0);
    const [shown, setShown] = createSignal(false);
    const [error, setError] = createSignal("");
    const [loading, setLoading] = createSignal(true);
    let generation = 0;
    let shownIndex = -1;
    let failed = false;
    let staged: { layer: number; index: number } | undefined;
    const readyArt = ["", ""];
    let artTimer: ReturnType<typeof setTimeout> | undefined;
    let rotation: ReturnType<typeof setTimeout> | undefined;
    let autoplay = true;
    let screenActive = false;

    const restartRotation = () => {
        clearTimeout(rotation);
        rotation = undefined;
        if (autoplay && screenActive && shown()) {
            rotation = setTimeout(() => void request((target() + 1) % FEATURED.length), ROTATE_MS);
        }
    };

    const prefetch = (index: number) => {
        const id = FEATURED[index];
        void pokeApi.pokemon(id).catch(() => undefined);
        void pokeApi.species(id).catch(() => undefined);
    };

    const revealStaged = () => {
        if (staged === undefined) return;
        clearTimeout(artTimer);
        setActiveLayer(staged.layer);
        shownIndex = staged.index;
        staged = undefined;
        setShown(true);
        failed = false;
        setLoading(false);
        setError("");
        options.onSlideShown();
        restartRotation();
        prefetch((shownIndex + 1) % FEATURED.length);
    };

    // The incoming layer is filled while it is still transparent and only fades in once its
    // artwork has decoded, so a crossfade never reveals an empty frame.
    const stage = (slide: HeroSlide) => {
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

    const fail = (message: string) => {
        if (shown()) {
            setTarget(shownIndex);
            options.host.toast(`The featured Pokémon did not load: ${message}`);
            restartRotation();
            return;
        }
        failed = true;
        setLoading(false);
        setError(message);
        options.onUnavailable(message);
    };

    const request = async (index: number) => {
        const current = ++generation;
        setTarget(index);
        if (!shown()) {
            setError("");
            setLoading(true);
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
            if (!options.alive() || current !== generation) return;
            stage({ pokemon: pokemon.data, species, index });
        } catch (error) {
            if (options.alive() && current === generation) fail(errorMessage(error));
        }
    };

    createEffect(() => {
        screenActive = options.isActive();
        untrack(restartRotation);
    });
    onCleanup(() => {
        clearTimeout(rotation);
        clearTimeout(artTimer);
    });
    onMount(() => {
        void readSettings().then(
            settings => {
                autoplay = settings.autoplayHero;
                if (options.alive()) restartRotation();
            },
            () => undefined
        );
    });

    return {
        slides,
        activeLayer,
        target,
        shown,
        // The spinner shows only while no error message fills the banner.
        loading: () => loading() && error() === "",
        // Once a slide is on screen a failure is reported as a toast, not in the banner.
        error: () => (shown() ? "" : error()),
        failed: () => failed,
        shownId: () => FEATURED[shownIndex],
        onArt,
        load: () => {
            failed = false;
            void request(target());
        },
        move: (delta: number) => {
            clearTimeout(rotation);
            void request((target() + delta + FEATURED.length) % FEATURED.length);
        }
    };
}
