import { For, Show } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { roundedEffect } from "../../lib/effects";
import { urls } from "../../lib/poke";
import { colors } from "../../lib/theme";
import type { Result } from "./dialog-kinds";

export function ResultPanel(props: { result: Result; about: string; history: string[] }) {
    const panel = roundedEffect(28);
    const halo = roundedEffect(144);
    return (
        <group translation={[696, 214]}>
            <rectangle width={1128} height={790} color={colors.surface} effect={panel} />
            <Text text="RESULT" size={22} bold color={colors.pokeYellow} translation={[48, 40]} />
            <Text text={props.result.title} size={44} bold width={700} translation={[48, 80]} />
            <Text text={props.result.outcome} size={28} width={700} wrap maxLines={3} translation={[48, 150]} />
            <Text text={props.result.detail} size={24} color={colors.textMuted} width={700} translation={[48, 280]} />
            <rectangle translation={[792, 40]} width={288} height={288} color={colors.chip} effect={halo} />
            <poster
                translation={[806, 54]}
                width={260}
                height={260}
                loadWidth={260}
                loadHeight={260}
                loadDisplayMode="scaleToFit"
                failedBitmapUri="pkg:/images/placeholder.png"
                opacity={props.result.artId > 0 ? 1 : 0.35}
                uri={props.result.artId > 0 ? urls.artwork(props.result.artId) : "pkg:/images/pokeball.png"}
            />
            <rectangle translation={[48, 368]} width={1032} height={2} color={colors.stroke} />
            <Text text="ABOUT THIS DIALOG" size={22} bold color={colors.pokeYellow} translation={[48, 400]} />
            <Text text={props.about} size={28} width={1032} wrap maxLines={3} translation={[48, 440]} />
            <rectangle translation={[48, 578]} width={1032} height={2} color={colors.stroke} />
            <Text text="EARLIER" size={22} bold color={colors.pokeYellow} translation={[48, 610]} />
            <Show
                when={props.history.length > 0}
                fallback={
                    <Text
                        text="Earlier results appear here."
                        size={24}
                        color={colors.textFaint}
                        translation={[48, 650]}
                    />
                }
            >
                <For each={props.history}>
                    {(line, index) => (
                        <Text
                            text={line}
                            size={24}
                            color={colors.textMuted}
                            width={1032}
                            translation={[48, 650 + index() * 40]}
                        />
                    )}
                </For>
            </Show>
        </group>
    );
}
