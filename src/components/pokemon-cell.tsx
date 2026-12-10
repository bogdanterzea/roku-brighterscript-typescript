import type { CellRenderProps } from "@roku-sdk/flex-grid";
import type { Component } from "@roku-sdk/solid";

import { sharedEffect } from "../lib/effects";
import { type PokemonSummary, urls } from "../lib/poke";
import { colors } from "../lib/theme";
import { Text } from "./text";

export const CARD_SIZE: [number, number] = [262, 256];

// The FlexGrid cell twin of brighterscript/components/widgets/PokemonCard. The grid recycles
// cells, so everything item-specific is read from props inside JSX, never captured once.
export const PokemonCell: Component<CellRenderProps<PokemonSummary>> = props => {
    const resting = sharedEffect("card-resting", () => <effect borderRadius={24} />);
    const ring = sharedEffect("card-ring", () => (
        <effect borderRadius={24} borderWidth={5} borderColor={colors.pokeYellow} />
    ));
    const artSize = () => Math.min(props.height - 96, props.width - 40);
    const haloSize = () => artSize() - 8;
    const halo = sharedEffect(`circle-${haloSize()}`, () => <effect borderRadius={haloSize() / 2} />);
    return (
        <group scale={props.focused() ? [1.06, 1.06] : [1, 1]} scaleRotateCenter={[props.width / 2, props.height / 2]}>
            <rectangle
                width={props.width}
                height={props.height}
                color={props.focused() ? colors.surfaceRaised : colors.surface}
                effect={props.focused() ? ring : resting}
            />
            <rectangle
                width={haloSize()}
                height={haloSize()}
                translation={[(props.width - haloSize()) / 2, 18]}
                color="0xFFFFFF0F"
                effect={halo}
            />
            <poster
                width={artSize()}
                height={artSize()}
                loadWidth={artSize()}
                loadHeight={artSize()}
                translation={[(props.width - artSize()) / 2, 14]}
                loadDisplayMode="scaleToFit"
                loadingBitmapUri="pkg:/images/placeholder.png"
                failedBitmapUri="pkg:/images/placeholder.png"
                uri={props.item !== undefined ? urls.artwork(props.item.id) : ""}
            />
            <Text
                text={props.item?.number ?? ""}
                size={22}
                bold
                color={colors.textFaint}
                translation={[22, props.height - 76]}
                width={props.width - 44}
            />
            <Text
                text={props.item?.title ?? "Loading…"}
                size={28}
                bold
                color={props.focused() ? colors.pokeYellow : props.item !== undefined ? colors.text : colors.textFaint}
                translation={[22, props.height - 48]}
                width={props.width - 44}
            />
        </group>
    );
};

export function pokemonCell(): Component<CellRenderProps<PokemonSummary>> {
    return PokemonCell;
}
