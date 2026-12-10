import { Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { createSignal, For } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { sharedEffect } from "../../lib/effects";
import type { Stat } from "../../lib/poke";
import { colors } from "../../lib/theme";

const BAR_WIDTH = 600;
const STAT_MAX = 200;

function statColor(value: number): string {
    if (value < 50) return colors.danger;
    if (value < 80) return colors.warning;
    if (value < 110) return colors.pokeYellow;
    return colors.success;
}

function StatRow(props: { stat: Stat; y: number }) {
    const [bar, setBar] = createSignal<DomNode | undefined>(undefined);
    const rounded = sharedEffect("bar-7", () => <effect borderRadius={7} />);
    const target = () => Math.min((props.stat.value / STAT_MAX) * BAR_WIDTH, BAR_WIDTH);
    return (
        <group translation={[0, props.y]}>
            <Text text={props.stat.label} size={24} color={colors.textMuted} />
            <Text text={String(props.stat.value)} size={24} bold width={60} horizAlign="right" translation={[130, 0]} />
            <rectangle translation={[220, 9]} width={BAR_WIDTH} height={14} color="0xFFFFFF14" effect={rounded} />
            <rectangle
                ref={node => setBar(node as DomNode)}
                translation={[220, 9]}
                width={0}
                height={14}
                color={statColor(props.stat.value)}
                effect={rounded}
            />
            {/* A new row mounts at width 0, and writing targetValue starts the tween. */}
            <Tween targetNode={bar} field="width" targetValue={target()} duration={0.8} easeFunction="outCubic" />
        </group>
    );
}

export function StatBars(props: { stats: Stat[]; total: number; translation: [number, number] }) {
    return (
        <group translation={props.translation}>
            <For each={props.stats}>{(stat, index) => <StatRow stat={stat} y={index() * 38} />}</For>
            <Text
                text={props.total > 0 ? `TOTAL  ${props.total}` : ""}
                size={22}
                bold
                color={colors.textFaint}
                translation={[BAR_WIDTH + 250, 0]}
            />
        </group>
    );
}
