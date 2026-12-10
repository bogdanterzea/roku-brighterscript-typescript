import { onCleanup } from "@roku-sdk/solid";

import type { AnchorNodeFieldValueObject, OutputHandler } from "@roku-sdk/interfaces";

import type { ScreenParams } from "./screen";

// A screen that has been popped must not write signals for a request it started.
// PokeAPI calls are shared between callers, so a screen ignores the result instead of cancelling.
export function useAlive(): () => boolean {
    let alive = true;
    onCleanup(() => {
        alive = false;
    });
    return () => alive;
}

interface ScreenOutputs {
    navigate: OutputHandler<AnchorNodeFieldValueObject>;
    closeRequested: OutputHandler<boolean>;
    toast: OutputHandler<string>;
}

export function useHost(outputs: ScreenOutputs) {
    let toastCount = 0;
    return {
        open: (component: string, params: ScreenParams = {}) => outputs.navigate({ component, params }),
        close: () => outputs.closeRequested(true),
        // The host observes a string field: an invisible suffix makes a repeated message notify again.
        toast: (message: string) => outputs.toast(message + "​".repeat(toastCount++ % 2))
    };
}

export function clock() {
    const started = performance.now();
    return () => performance.now() - started;
}
