import { Show } from "@roku-sdk/solid";

import { sharedEffect } from "../lib/effects";
import { colors } from "../lib/theme";
import { estimateTextWidth } from "./metrics";
import { Text } from "./text";

export interface ScreenHeaderProps {
    title: string;
    subtitle: string;
    metrics?: string;
    lang?: "ts" | "hybrid";
}

const BADGE_WIDTH = 168;

// The TypeScript twin of brighterscript/components/widgets/ScreenHeader.
export function ScreenHeader(props: ScreenHeaderProps) {
    const pill = sharedEffect("pill-20", () => <effect borderRadius={20} />);
    const chip = sharedEffect("pill-26", () => <effect borderRadius={26} />);
    const metricsWidth = () => estimateTextWidth(props.metrics ?? "", 22) + 48;
    return (
        <group>
            <Text text={props.title} size={56} bold translation={[96, 52]} />
            <rectangle
                translation={[98, 128]}
                width={BADGE_WIDTH}
                height={40}
                color={props.lang === "hybrid" ? colors.hybrid : colors.typescript}
                effect={pill}
            />
            <Text
                text={props.lang === "hybrid" ? "HYBRID" : "TYPESCRIPT"}
                size={20}
                bold
                translation={[98, 128]}
                width={BADGE_WIDTH}
                height={40}
                horizAlign="center"
                vertAlign="center"
            />
            <Text
                text={props.subtitle}
                size={24}
                color={colors.textMuted}
                translation={[98 + BADGE_WIDTH + 18, 128]}
                height={40}
                vertAlign="center"
            />
            <Show when={(props.metrics ?? "") !== ""}>
                <group translation={[1824 - metricsWidth(), 60]}>
                    <rectangle width={metricsWidth()} height={52} color={colors.chip} effect={chip} />
                    <Text
                        text={props.metrics ?? ""}
                        size={22}
                        color={colors.textMuted}
                        width={metricsWidth()}
                        height={52}
                        horizAlign="center"
                        vertAlign="center"
                    />
                </group>
            </Show>
        </group>
    );
}
