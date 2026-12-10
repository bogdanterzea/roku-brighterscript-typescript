import { colors, fonts } from "../lib/theme";

export interface TextProps {
    text: string;
    size: number;
    bold?: boolean;
    color?: string;
    translation?: [number, number];
    width?: number;
    height?: number;
    wrap?: boolean;
    maxLines?: number;
    horizAlign?: "left" | "center" | "right";
    vertAlign?: "top" | "center" | "bottom";
    opacity?: number;
    visible?: boolean;
}

// A Label with a sized system font. The eight `font:…SystemFont` presets ignore any
// size, so every label goes through SystemFontFile / BoldSystemFontFile instead.
export function Text(props: TextProps) {
    // Built once: written inline in the label's props, every change to the text, colour or
    // position would build a new Font node. Its own fields still follow size and bold.
    const font = <font uri={props.bold ? fonts.bold : fonts.regular} size={props.size} />;
    return (
        <label
            text={props.text}
            color={props.color ?? colors.text}
            translation={props.translation ?? [0, 0]}
            width={props.width ?? 0}
            height={props.height ?? 0}
            wrap={props.wrap ?? false}
            maxLines={props.maxLines ?? 0}
            horizAlign={props.horizAlign ?? "left"}
            vertAlign={props.vertAlign ?? "top"}
            opacity={props.opacity ?? 1}
            visible={props.visible ?? true}
            font={font}
        />
    );
}
