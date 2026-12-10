import type { AnimationRef, AnimationState } from "@roku-sdk/components";
import { type Accessor, createEffect, createSignal, on, onCleanup } from "@roku-sdk/solid";

export type Point = [number, number];

export interface DemoProps {
    run: Accessor<number>;
    onFinished: () => void;
}

// Reports the end of a run, not the idle "stopped" a node may announce before it ever ran. Create
// it once per demo: a handler written inline as a component prop is a getter, so the Tween wrapper
// would build a fresh watcher on every read and lose the "running" it saw.
export function finishWatcher(props: DemoProps) {
    let running = false;
    return (state: AnimationState) => {
        if (state === "running") {
            running = true;
        } else if (state === "stopped" && running) {
            running = false;
            props.onFinished();
        }
    };
}

export function useAnimationReplay(run: Accessor<number>) {
    let animation: AnimationRef | undefined;
    createEffect(on(run, () => animation?.start(), { defer: true }));
    return (node: unknown) => {
        animation = node as AnimationRef;
    };
}

// A Tween animates from wherever its field is now, so a replay first snaps back to the start with
// a zero-length tween, then writes the real target on the next turn as a separate update.
export function useTweenReplay<T>(run: Accessor<number>, from: T, to: T, onStart?: () => void) {
    const [target, setTarget] = createSignal<T>(from);
    const [snapping, setSnapping] = createSignal(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    createEffect(
        on(
            run,
            () => {
                setSnapping(true);
                setTarget(() => from);
                clearTimeout(timer);
                timer = setTimeout(() => {
                    setSnapping(false);
                    setTarget(() => to);
                    onStart?.();
                }, 0);
            },
            { defer: true }
        )
    );
    onCleanup(() => clearTimeout(timer));
    return { target, duration: (seconds: number) => (snapping() ? 0 : seconds) };
}
