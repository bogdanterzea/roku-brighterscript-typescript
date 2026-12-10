import { onPress, useFocusable } from "@roku-sdk/navigation";
import type { JSX } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { ringEffect, roundedEffect } from "../../lib/effects";
import { colors } from "../../lib/theme";

export interface MotionTileProps {
    title: string;
    caption: string;
    translation: [number, number];
    focusId: object;
    onReplay: () => void;
    children: JSX.Element;
}

export function MotionTile(props: MotionTileProps) {
    const { ref, isFocused } = useFocusable({ focusId: props.focusId, onKey: { OK: onPress(() => props.onReplay()) } });
    const resting = roundedEffect(24);
    const ring = ringEffect(24, 4, colors.pokeYellow);
    const stage = roundedEffect(18);
    return (
        <group ref={ref} translation={props.translation}>
            <rectangle
                width={408}
                height={340}
                color={isFocused() ? colors.surfaceRaised : colors.surface}
                effect={isFocused() ? ring : resting}
            />
            <rectangle translation={[16, 16]} width={376} height={218} color="0x080A1880" effect={stage} />
            <Text
                text={props.title}
                size={28}
                bold
                color={isFocused() ? colors.pokeYellow : colors.text}
                translation={[24, 250]}
            />
            <Text text={props.caption} size={24} color={colors.textMuted} width={360} translation={[24, 292]} />
            {props.children}
        </group>
    );
}
