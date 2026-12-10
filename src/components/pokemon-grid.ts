import { floatingFocusStrategy, floatingFocusYStrategy } from "@roku-sdk/flex-grid";
import { createFocusHighlightPlugin } from "@roku-sdk/flex-grid/focus-highlight";

import type { Host } from "../lib/lifecycle";
import type { PokemonSummary } from "../lib/poke";

// Shared by reference on purpose: a FlexGrid remounts whenever a structural prop changes identity.
export const floatingGridFocus = {
    horizontal: { strategy: floatingFocusStrategy, options: { focusOffset: 0 } },
    vertical: { strategy: floatingFocusYStrategy, options: { focusOffset: 0 } }
};

// A cell's focused() follows the grid's own position, so without this plugin the card focused
// last keeps its ring while focus is somewhere else on the screen.
export function focusHighlightWhile(gridHasFocus: () => boolean) {
    return createFocusHighlightPlugin<PokemonSummary>({ visible: gridHasFocus, renderNode: false });
}

// The onItemSelected of every grid of Pokémon cards: OK opens the chosen one's detail screen.
export function openDetailOnSelect(host: Host) {
    return (_row: number, _col: number, item: PokemonSummary | undefined): boolean => {
        if (item === undefined) return false;
        host.open("TsDetailScreen", { id: item.id });
        return true;
    };
}
