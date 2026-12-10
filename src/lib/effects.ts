import { getDeviceInfo } from "@roku-sdk/runtime/device-info";
import { createRoot } from "@roku-sdk/solid";

// The Effect node (rounded corners, borders) needs Roku OS 16 and the OpenGL backend.
let drawsEffects: boolean | undefined;

export function deviceDrawsEffects(): boolean {
    if (drawsEffects === undefined) {
        const info = getDeviceInfo();
        drawsEffects = info !== null && Number(info.osVersion.major) >= 16 && info.graphicsPlatform === "opengl";
    }
    return drawsEffects;
}

// One Effect node can back any number of Rectangles and Posters, so the common shapes are made
// once and shared: a grid of 60 cards then holds two Effect nodes instead of 120.
const shared = new Map<string, unknown>();

export function sharedEffect<T>(key: string, create: () => T): T {
    let effect = shared.get(key) as T | undefined;
    if (effect === undefined) {
        // createRoot detaches the node from whichever component happened to ask first, so it is
        // not disposed when that screen is popped while other screens still point at it.
        effect = createRoot(() => create());
        shared.set(key, effect);
    }
    return effect;
}
