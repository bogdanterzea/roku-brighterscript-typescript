import { enableExceptionTagging, main, registerAnchorNode } from "@roku-sdk/rsg-ts";

import TsAboutScreen from "./screens/about/about-screen";

main(() => {
    enableExceptionTagging();
    registerAnchorNode(TsAboutScreen);
});
