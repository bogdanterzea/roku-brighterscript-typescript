import { Match, Switch } from "@roku-sdk/solid";

import { colors } from "../lib/theme";
import { PillButton } from "./pill-button";
import { Spinner } from "./spinner";
import { Text } from "./text";

export type StatusState = "loading" | "error" | "empty" | "hidden";

export interface StatusPanelProps {
    state: StatusState;
    message: string;
    detail?: string;
    translation?: [number, number];
    areaWidth?: number;
    retryFocusId?: object;
    onRetry?: () => void;
}

// Loading, error and empty states; the TypeScript twin of the StatusPanel widget.
export function StatusPanel(props: StatusPanelProps) {
    const center = () => (props.areaWidth ?? 1920) / 2;
    return (
        <group translation={props.translation ?? [0, 0]} visible={props.state !== "hidden"}>
            <group translation={[center(), 0]}>
                <Switch>
                    <Match when={props.state === "loading"}>
                        <Spinner />
                    </Match>
                    <Match when={props.state === "empty"}>
                        <poster width={160} height={160} translation={[-80, -80]} uri="pkg:/images/placeholder.png" />
                    </Match>
                </Switch>
                <Text
                    text={props.message}
                    size={34}
                    bold
                    width={900}
                    translation={[-450, 96]}
                    horizAlign="center"
                    wrap
                />
                <Text
                    text={props.detail ?? ""}
                    size={26}
                    color={colors.textMuted}
                    width={900}
                    translation={[-450, 150]}
                    horizAlign="center"
                    wrap
                />
                <Switch>
                    <Match when={props.state === "error" && props.onRetry !== undefined}>
                        <PillButton
                            text="Try again"
                            width={260}
                            translation={[-130, 250]}
                            accent={colors.pokeRed}
                            focusId={props.retryFocusId}
                            onSelect={() => props.onRetry?.()}
                        />
                    </Match>
                </Switch>
            </group>
        </group>
    );
}
