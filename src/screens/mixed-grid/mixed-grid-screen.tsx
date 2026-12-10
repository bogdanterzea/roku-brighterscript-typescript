import { RootFocusBoundary, useFocusable } from "@roku-sdk/navigation";
import { type AnchorNodeImplementation, defineAnchorNode } from "@roku-sdk/rsg-ts";

import { ScreenHeader } from "../../components/screen-header";
import { Text } from "../../components/text";
import { screenDescriptor } from "../../lib/screen";
import { colors } from "../../lib/theme";

// Placeholder until the feature is built; it keeps the component registered.
const descriptor = screenDescriptor("TsMixedGridScreen");
const placeholderId: object = {};

function Placeholder() {
    const { ref } = useFocusable({ focusId: placeholderId });
    return <group ref={ref} />;
}

const TsMixedGridScreen: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => (
    <RootFocusBoundary
        keyEvent={inputs.keyEvent as Parameters<typeof RootFocusBoundary>[0]["keyEvent"]}
        focusActive={inputs.focusActive ?? false}
        setHandledKeys={outputs.handledKeys}
        initialFocus={placeholderId}
    >
        <ScreenHeader title="Mixed grid" subtitle="Not built yet" />
        <Text text="This screen is still being built." size={32} color={colors.textMuted} translation={[96, 260]} />
        <Placeholder />
    </RootFocusBoundary>
);

export default defineAnchorNode(descriptor, TsMixedGridScreen);
