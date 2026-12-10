import { FieldType } from "@roku-sdk/rsg-ts";

// The contract every TypeScript screen shares with the BrighterScript host
// (brighterscript/components/base/LabScreen.xml declares the same fields).
// FocusBoundaryBase, keyEvent, focusActive and handledKeys are what the SDK's
// RootFocusBoundary needs to receive remote keys; the rest is ours.
export function screenDescriptor<const Name extends string>(componentName: Name) {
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

export interface NavigateRequest {
    component: string;
    params?: Record<string, string | number | boolean>;
}
