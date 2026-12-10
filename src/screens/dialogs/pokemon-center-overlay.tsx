import { PillButton } from "../../components/pill-button";
import { Text } from "../../components/text";
import { roundedEffect } from "../../lib/effects";
import { colors } from "../../lib/theme";

export const healId: object = {};

export function PokemonCenterOverlay(props: { onChoice: (choice: "heal" | "decline") => void }) {
    const rounded = roundedEffect(32);
    return (
        <group translation={[460, 310]}>
            <rectangle width={1000} height={460} color={colors.surfaceRaised} effect={rounded} />
            <poster translation={[56, 56]} width={88} height={88} uri="pkg:/images/pokeball.png" />
            <Text text="Welcome to the Pokémon Center" size={40} bold width={776} translation={[176, 60]} />
            <Text
                text="Shall we heal your Pokémon? It only takes a moment."
                size={28}
                width={776}
                wrap
                maxLines={3}
                translation={[176, 128]}
            />
            <Text
                text="Back closes this overlay without reaching the screen behind it."
                size={24}
                color={colors.textMuted}
                width={776}
                translation={[176, 236]}
            />
            <PillButton
                focusId={healId}
                text="Heal them"
                width={300}
                translation={[176, 340]}
                onSelect={() => props.onChoice("heal")}
            />
            <PillButton
                text="No thanks"
                width={300}
                translation={[500, 340]}
                onSelect={() => props.onChoice("decline")}
            />
        </group>
    );
}
