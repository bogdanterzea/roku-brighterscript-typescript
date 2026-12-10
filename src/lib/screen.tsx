import type { AnchorNodeFieldValueObject } from "@roku-sdk/interfaces";
import { type KeyPressHandlerMap, type NavigationMap, RootFocusBoundary } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode, FieldType } from "@roku-sdk/rsg-ts";
import type { Component } from "@roku-sdk/solid";

// The contract every TypeScript screen shares with the BrighterScript host
// (brighterscript/components/base/LabScreen.xml declares the same fields).
// FocusBoundaryBase, keyEvent, focusActive and handledKeys are what the SDK's
// RootFocusBoundary needs to receive remote keys; the rest is ours.
function screenDescriptor<const Name extends string>(componentName: Name) {
    return {
        componentName,
        extends: "FocusBoundaryBase" as const,
        inputFields: {
            keyEvent: FieldType.Object(),
            focusActive: FieldType.Boolean(false),
            isActive: FieldType.Boolean(false),
            params: FieldType.Object()
        },
        outputFields: {
            handledKeys: FieldType.Object(),
            navigate: FieldType.Object(),
            closeRequested: FieldType.Boolean(),
            toast: FieldType.String()
        }
    };
}

type ScreenImplementation = AnchorNodeImplementation<ReturnType<typeof screenDescriptor>>;
export type ScreenInputs = Parameters<ScreenImplementation>[0];
export type ScreenOutputs = Parameters<ScreenImplementation>[1];

export interface ScreenProps {
    inputs: ScreenInputs;
    outputs: ScreenOutputs;
}

// FocusBoundaryBase claims every key, Back included, while handledKeys is empty, and the root
// reports an empty set whenever the focused leaf claims nothing itself, as when a native
// MarkupGrid holds real focus. A key no remote sends keeps the set non-empty, so a Back the
// screen does not handle still bubbles to the host.
const NOTHING_CLAIMED = { none: true };

export interface ScreenFocus {
    initialFocus: object;
    // Omitted, directional keys do not move focus at the root: the SDK documents "vertical" as
    // the default, but its boundary navigates only on an axis it is given.
    navigation?: "vertical" | "horizontal" | "grid";
    navigationMap?: NavigationMap;
    onUnhandledKey?: KeyPressHandlerMap;
}

// The content renders inside the root boundary, so its focusables, FlexGrids and
// useFocusActions() register with that boundary.
export function defineScreen<const Name extends string>(
    componentName: Name,
    focus: ScreenFocus,
    Content: Component<ScreenProps>
) {
    const descriptor = screenDescriptor(componentName);
    const implementation: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => {
        const claimKeys = (keys: Record<string, boolean>) =>
            outputs.handledKeys(Object.keys(keys).length > 0 ? keys : NOTHING_CLAIMED);
        return (
            <RootFocusBoundary
                keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
                focusActive={inputs.focusActive ?? false}
                setHandledKeys={claimKeys}
                initialFocus={focus.initialFocus}
                navigation={focus.navigation}
                navigationMap={focus.navigationMap}
                onUnhandledKey={focus.onUnhandledKey}
            >
                <Content inputs={inputs} outputs={outputs} />
            </RootFocusBoundary>
        );
    };
    return defineAnchorNode(descriptor, implementation);
}

// A type alias rather than an interface: only object types without declared members are
// assignable to the index signature an Object output field takes.
export type ScreenParams = AnchorNodeFieldValueObject;
