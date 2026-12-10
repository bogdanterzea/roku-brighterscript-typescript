import { onPress, useFocusable } from "@roku-sdk/navigation";

import { sharedEffect } from "../lib/effects";
import { urls } from "../lib/poke";
import { colors } from "../lib/theme";
import { Text } from "./text";

export interface MiniCardProps {
    pokemonId: number;
    title: string;
    detail?: string;
    current?: boolean;
    size?: number;
    translation?: [number, number];
    focusId?: object;
    onSelect: () => void;
}

// The TypeScript twin of brighterscript/components/widgets/MiniCard.
export function MiniCard(props: MiniCardProps) {
    const { ref, isFocused } = useFocusable({ focusId: props.focusId, onKey: { OK: onPress(() => props.onSelect()) } });
    const size = () => props.size ?? 128;
    const resting = sharedEffect("mini-resting", () => <effect borderRadius={22} />);
    const ring = sharedEffect("mini-ring", () => (
        <effect borderRadius={22} borderWidth={4} borderColor={colors.pokeYellow} />
    ));
    return (
        <group ref={ref} translation={props.translation ?? [0, 0]}>
            <group scale={isFocused() ? [1.08, 1.08] : [1, 1]} scaleRotateCenter={[size() / 2, size() / 2]}>
                <rectangle
                    width={size()}
                    height={size()}
                    color={isFocused() ? colors.surfaceRaised : colors.surface}
                    effect={isFocused() ? ring : resting}
                />
                <poster
                    width={size() - 24}
                    height={size() - 24}
                    loadWidth={size() - 24}
                    loadHeight={size() - 24}
                    translation={[12, 12]}
                    loadDisplayMode="scaleToFit"
                    loadingBitmapUri="pkg:/images/placeholder.png"
                    failedBitmapUri="pkg:/images/placeholder.png"
                    uri={urls.artwork(props.pokemonId)}
                />
            </group>
            <Text
                text={props.title}
                size={24}
                bold
                color={props.current ? colors.pokeYellow : colors.text}
                width={size() + 40}
                translation={[-20, size() + 10]}
                horizAlign="center"
            />
            <Text
                text={props.detail ?? ""}
                size={20}
                color={colors.textMuted}
                width={size() + 40}
                translation={[-20, size() + 42]}
                horizAlign="center"
            />
        </group>
    );
}
