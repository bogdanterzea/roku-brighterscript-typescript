// Ui.formatMs and Ui.formatMicroseconds (brighterscript/source/shared/Ui.bs) are the BrighterScript
// twins of formatMs and formatPreciseMs, so both halves print the same numbers the same way.

// A stopwatch: the function it returns reads the milliseconds since clock() was called.
export function clock(): () => number {
    const started = performance.now();
    return () => performance.now() - started;
}

export function formatMs(ms: number): string {
    return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

// A registry read or a filter pass takes well under a millisecond, which formatMs would print as "0 ms".
export function formatPreciseMs(ms: number): string {
    return ms < 10 ? `${ms.toFixed(1)} ms` : formatMs(Math.floor(ms));
}

// A playback position: 83 seconds is "1:23".
export function formatTimecode(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));
    const remainder = whole % 60;
    return `${Math.floor(whole / 60)}:${remainder < 10 ? "0" : ""}${remainder}`;
}

export function formatBitrate(bitsPerSecond: number): string {
    return `${(Math.floor(bitsPerSecond / 100000) / 10).toFixed(1)} Mbps`;
}
