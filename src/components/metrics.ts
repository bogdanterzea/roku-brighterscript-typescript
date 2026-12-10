// The system font's average advance is about half its size. Pills and chips are sized from this
// estimate because measuring a label means a round trip to the render thread and back.
export function estimateTextWidth(text: string, size: number, bold = false): number {
    return Math.ceil(text.length * size * (bold ? 0.55 : 0.47));
}
