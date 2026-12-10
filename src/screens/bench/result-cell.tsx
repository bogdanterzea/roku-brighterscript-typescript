import { Text } from "../../components/text";
import { colors } from "../../lib/theme";
import type { BenchResult } from "./workloads";

export type RunState = "idle" | "queued" | "running";

export function ResultCell(props: { result: BenchResult | undefined; state: RunState; x: number; mine: boolean }) {
    const text = () => {
        if (props.state === "running") return "Running…";
        if (props.state === "queued") return "Queued";
        if (props.result === undefined) return "—";
        return props.result.failed === true ? "failed" : `${props.result.ms} ms`;
    };
    const color = () => {
        if (props.state === "running") return colors.pokeYellow;
        if (props.state === "queued") return colors.textFaint;
        return props.mine ? colors.text : colors.textMuted;
    };
    return (
        <group>
            <Text
                text={text()}
                size={28}
                bold
                color={color()}
                width={180}
                horizAlign="right"
                translation={[props.x, 6]}
            />
            <Text
                text={props.state === "idle" ? (props.result?.detail ?? "") : ""}
                size={20}
                color={colors.textFaint}
                width={180}
                horizAlign="right"
                translation={[props.x, 46]}
            />
        </group>
    );
}
