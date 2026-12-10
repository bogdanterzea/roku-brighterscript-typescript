import { For } from "@roku-sdk/solid";

import { sharedEffect } from "../lib/effects";
import { typeColor, typeTextColor } from "../lib/theme";
import { estimateTextWidth } from "./metrics";
import { Text } from "./text";

export function TypeChips(props: { types: string[]; translation?: [number, number] }) {
    const rounded = sharedEffect("pill-22", () => <effect borderRadius={22} />);
    const layout = () => {
        let x = 0;
        return props.types.map(typeName => {
            const width = estimateTextWidth(typeName.toUpperCase(), 22, true) + 40;
            const chip = { typeName, x, width };
            x += width + 14;
            return chip;
        });
    };
    return (
        <group translation={props.translation ?? [0, 0]}>
            <For each={layout()}>
                {chip => (
                    <group translation={[chip.x, 0]}>
                        <rectangle width={chip.width} height={44} color={typeColor(chip.typeName)} effect={rounded} />
                        <Text
                            text={chip.typeName.toUpperCase()}
                            size={22}
                            bold
                            width={chip.width}
                            height={44}
                            horizAlign="center"
                            vertAlign="center"
                            color={typeTextColor(chip.typeName)}
                        />
                    </group>
                )}
            </For>
        </group>
    );
}
