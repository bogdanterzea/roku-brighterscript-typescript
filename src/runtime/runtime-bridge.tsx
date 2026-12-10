import { type AnchorNodeImplementation, defineAnchorNode, FieldType } from "@roku-sdk/rsg-ts";
import { createEffect } from "@roku-sdk/solid";

import { simulateFailures } from "../lib/poke";

// AppScene creates one of these when it needs it. TypeScript shares no memory with BrighterScript,
// so app-wide values from the host (launch parameters today) reach the TypeScript runtime here.
const descriptor = {
    componentName: "TsRuntimeBridge",
    extends: "Group" as const,
    inputFields: {
        failRequests: FieldType.Number(0)
    },
    outputFields: {
        applied: FieldType.Number()
    }
};

// `applied` echoes each value once it is in effect, so the host can wait before opening a screen:
// a field write to this node and the creation of a screen node reach TypeScript in no fixed order.
// A plain createEffect on purpose: written as createEffect(on(...)) at the top of this anchor
// node it never ran on the device, while this form runs on mount and on every change.
const TsRuntimeBridge: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => {
    createEffect(() => {
        const count = inputs.failRequests ?? 0;
        simulateFailures(count);
        outputs.applied(count);
    });
    return <group />;
};

export default defineAnchorNode(descriptor, TsRuntimeBridge);
