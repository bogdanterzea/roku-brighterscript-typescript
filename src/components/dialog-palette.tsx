import { colors } from "../lib/theme";

// Native dialogs draw in Roku's grey unless they are given these colours. Build it once per
// screen and pass the same node to every dialog: built inside a dialog's props it would be
// rebuilt on every change. brighterscript/source/shared/Theme.bs has the same palette.
export function dialogPalette() {
    return (
        <rsgPalette
            colors={{
                dialogBackgroundColor: colors.surface,
                dialogTextColor: colors.text,
                dialogItemColor: colors.text,
                dialogSecondaryTextColor: colors.textMuted,
                dialogSecondaryItemColor: colors.textMuted,
                dialogFocusColor: colors.pokeYellow,
                dialogFocusItemColor: colors.textOnFocus,
                dialogFootprintColor: "0xFFFFFF1F",
                dialogInputFieldColor: colors.surfaceRaised
            }}
        />
    );
}
