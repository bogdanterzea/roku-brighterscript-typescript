import { enableExceptionTagging, main, registerAnchorNode } from "@roku-sdk/rsg-ts";

import { warmUpConnection } from "./lib/poke";
import TsRuntimeBridge from "./runtime/runtime-bridge";
import TsAboutScreen from "./screens/about/about-screen";
import TsBenchScreen from "./screens/bench/bench-screen";
import TsBrowseScreen from "./screens/browse/browse-screen";
import TsDetailScreen from "./screens/detail/detail-screen";
import TsDialogsScreen from "./screens/dialogs/dialogs-screen";
import TsFavoritesScreen from "./screens/favorites/favorites-screen";
import TsGridScreen from "./screens/grid/grid-screen";
import TsFighter from "./screens/hybrid/ts-fighter";
import TsListsScreen from "./screens/lists/lists-screen";
import TsMixedGridScreen from "./screens/mixed-grid/mixed-grid-screen";
import TsMotionScreen from "./screens/motion/motion-screen";
import TsPlayerScreen from "./screens/player/player-screen";
import TsSearchScreen from "./screens/search/search-screen";

// Every TypeScript screen is an anchor node: registering it here is what makes its name
// usable from BrighterScript, where the host creates it with CreateObject("roSGNode", name).
main(() => {
    enableExceptionTagging();
    warmUpConnection();
    registerAnchorNode(TsGridScreen);
    registerAnchorNode(TsBrowseScreen);
    registerAnchorNode(TsDetailScreen);
    registerAnchorNode(TsSearchScreen);
    registerAnchorNode(TsFavoritesScreen);
    registerAnchorNode(TsDialogsScreen);
    registerAnchorNode(TsListsScreen);
    registerAnchorNode(TsPlayerScreen);
    registerAnchorNode(TsMotionScreen);
    registerAnchorNode(TsBenchScreen);
    registerAnchorNode(TsAboutScreen);
    registerAnchorNode(TsMixedGridScreen);
    registerAnchorNode(TsFighter);
    registerAnchorNode(TsRuntimeBridge);
});
