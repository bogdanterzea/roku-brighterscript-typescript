import { onPress, useFocusable } from "@roku-sdk/navigation";

import { sharedEffect } from "../lib/effects";
import { colors } from "../lib/theme";
import { Text } from "./text";

export interface PillButtonProps {
    text: string;
    width: number;
    translation?: [number, number];
    accent?: string;
    focusId?: object;
    height?: number;
    onSelect: () => void;
}

// The TypeScript twin of brighterscript/components/widgets/LabButton.
export function PillButton(props: PillButtonProps) {
    const { ref, isFocused } = useFocusable({
        focusId: props.focusId,
        onKey: { OK: onPress(() => props.onSelect()) }
    });
    const height = () => props.height ?? 64;
    const accent = () => props.accent ?? colors.typescript;
    const rounded = sharedEffect(`pill-${height()}`, () => <effect borderRadius={height() / 2} />);
    const dot = sharedEffect("dot-12", () => <effect borderRadius={6} />);
    return (
        <group ref={ref} translation={props.translation ?? [0, 0]}>
            <group scale={isFocused() ? [1.06, 1.06] : [1, 1]} scaleRotateCenter={[props.width / 2, height() / 2]}>
                <rectangle
                    width={props.width}
                    height={height()}
                    color={isFocused() ? accent() : "0xFFFFFF14"}
                    effect={rounded}
                />
                <rectangle
                    width={12}
                    height={12}
                    translation={[28, (height() - 12) / 2]}
                    color={isFocused() ? "0xFFFFFFFF" : accent()}
                    effect={dot}
                />
                <Text
                    text={props.text}
                    size={28}
                    bold
                    translation={[56, 0]}
                    width={props.width - 76}
                    height={height()}
                    vertAlign="center"
                    color={isFocused() ? "0xFFFFFFFF" : colors.text}
                />
            </group>
        </group>
    );
}
