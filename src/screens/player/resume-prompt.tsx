import { FocusBoundary } from "@roku-sdk/navigation";

import { PillButton } from "../../components/pill-button";
import { Text } from "../../components/text";
import { ringEffect } from "../../lib/effects";
import { formatTimecode } from "../../lib/format";
import { colors } from "../../lib/theme";

export const promptRegion: object = {};
const resumeId: object = {};

export function ResumePrompt(props: {
    visible: boolean;
    resumeFrom: number;
    onResume: () => void;
    onStartOver: () => void;
}) {
    const panel = ringEffect(32, 2, colors.stroke);
    return (
        <group translation={[580, 380]} visible={props.visible}>
            <rectangle width={760} height={320} color={colors.surface} effect={panel} />
            <Text text="RESUME" size={22} bold color={colors.pokeYellow} translation={[48, 44]} />
            <Text text="Pick up where you left off?" size={34} bold translation={[48, 78]} />
            <Text
                text="Saved on this Roku and shared by both versions"
                size={24}
                color={colors.textMuted}
                translation={[48, 130]}
            />
            <FocusBoundary focusId={promptRegion} navigation="horizontal" initialFocus={resumeId}>
                <PillButton
                    focusId={resumeId}
                    text={`Resume from ${formatTimecode(props.resumeFrom)}`}
                    width={340}
                    translation={[48, 208]}
                    onSelect={() => props.onResume()}
                />
                <PillButton
                    text="Start over"
                    width={260}
                    translation={[412, 208]}
                    onSelect={() => props.onStartOver()}
                />
            </FocusBoundary>
        </group>
    );
}
