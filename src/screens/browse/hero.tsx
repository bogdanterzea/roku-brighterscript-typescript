import { Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { onPress, useFocusable } from "@roku-sdk/navigation";
import { createSignal, Index, Show } from "@roku-sdk/solid";

import { StatusPanel } from "../../components/status-panel";
import { Text } from "../../components/text";
import { TypeChips } from "../../components/type-chips";
import { ringEffect, roundedEffect } from "../../lib/effects";
import { urls } from "../../lib/poke";
import { colors, haloColor } from "../../lib/theme";
import { FEATURED, type HeroLayers, type HeroSlide } from "./hero-carousel";

export const heroId: object = {};

function HeroLayer(props: {
    slide: HeroSlide | undefined;
    shown: boolean;
    onArt: (uri: string, status: string) => void;
}) {
    const [layer, setLayer] = createSignal<DomNode | undefined>(undefined);
    const haloEffect = roundedEffect(150);
    const halo = () => haloColor(props.slide?.pokemon.types[0]);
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
    slides: HeroLayers;
    activeLayer: number;
    target: number;
    loading: boolean;
    error: string;
    onArt: (layer: number, uri: string, status: string) => void;
    onMove: (delta: number) => void;
    onActivate: () => void;
}

export function Hero(props: HeroProps) {
    const { ref, isFocused } = useFocusable({
        focusId: heroId,
        onKey: {
            left: onPress(() => props.onMove(-1)),
            right: onPress(() => props.onMove(1)),
            OK: onPress(() => props.onActivate()),
            up: onPress(() => undefined)
        }
    });
    const resting = roundedEffect(32);
    const ring = ringEffect(32, 5, colors.pokeYellow);
    const dotEffect = roundedEffect(5);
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
