// Mirrors brighterscript/source/shared/Theme.bs: change both together.
export const colors = {
    background: "0x0E1124FF",
    backgroundDeep: "0x080A18FF",
    surface: "0x1A1F3DFF",
    surfaceRaised: "0x262C55FF",
    surfaceFocus: "0xFFFFFFFF",
    stroke: "0xFFFFFF26",
    scrim: "0x080A18D9",
    text: "0xF4F5FBFF",
    textMuted: "0xA3A8CCFF",
    textFaint: "0x6B7099FF",
    textOnFocus: "0x0E1124FF",
    brighterscript: "0x9B5DE5FF",
    typescript: "0x3178C6FF",
    typescriptLight: "0x5B9BE6FF",
    hybrid: "0x14B8A6FF",
    pokeRed: "0xE3350DFF",
    pokeYellow: "0xFFCB05FF",
    success: "0x22C55EFF",
    warning: "0xF59E0BFF",
    danger: "0xEF4444FF",
    chip: "0xFFFFFF14"
} as const;

export const fonts = {
    regular: "font:SystemFontFile",
    bold: "font:BoldSystemFontFile"
} as const;

const typePalette: Record<string, string> = {
    normal: "0xA8A77AFF",
    fire: "0xEE8130FF",
    water: "0x6390F0FF",
    electric: "0xF7D02CFF",
    grass: "0x7AC74CFF",
    ice: "0x96D9D6FF",
    fighting: "0xC22E28FF",
    poison: "0xA33EA1FF",
    ground: "0xE2BF65FF",
    flying: "0xA98FF3FF",
    psychic: "0xF95587FF",
    bug: "0xA6B91AFF",
    rock: "0xB6A136FF",
    ghost: "0x735797FF",
    dragon: "0x6F35FCFF",
    dark: "0x705746FF",
    steel: "0xB7B7CEFF",
    fairy: "0xD685ADFF"
};

const lightTypes = new Set(["electric", "ice", "ground", "steel", "normal", "bug", "rock"]);

export function typeColor(typeName: string): string {
    return typePalette[typeName] ?? "0x777777FF";
}

// The translucent circle behind a Pokémon's artwork, tinted by its first type.
export function haloColor(typeName: string | undefined): string {
    return typeName === undefined ? colors.chip : `${typeColor(typeName).slice(0, 8)}40`;
}

export function typeTextColor(typeName: string): string {
    return lightTypes.has(typeName) ? "0x1B1B1BFF" : "0xFFFFFFFF";
}

export function formatMs(ms: number): string {
    return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

// A registry read or a filter pass takes well under a millisecond, which formatMs would print as
// "0 ms". Ui.formatMicroseconds is the BrighterScript twin and truncates the same way.
export function formatPreciseMs(ms: number): string {
    return ms < 10 ? `${ms.toFixed(1)} ms` : formatMs(Math.floor(ms));
}
