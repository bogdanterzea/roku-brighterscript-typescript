/// <reference types="jest" />

import { formatBitrate, formatMs, formatPreciseMs, formatTimecode } from "./format";

describe("formatMs", () => {
    it("prints whole milliseconds, then seconds with one decimal", () => {
        expect(formatMs(12.4)).toBe("12 ms");
        expect(formatMs(1530)).toBe("1.5 s");
    });
});

describe("formatPreciseMs", () => {
    it("keeps a tenth below 10 ms and truncates above it", () => {
        expect(formatPreciseMs(0.42)).toBe("0.4 ms");
        expect(formatPreciseMs(12.9)).toBe("12 ms");
    });
});

describe("formatTimecode", () => {
    it("prints minutes and zero-padded seconds", () => {
        expect(formatTimecode(83.7)).toBe("1:23");
        expect(formatTimecode(5)).toBe("0:05");
        expect(formatTimecode(-3)).toBe("0:00");
    });
});

describe("formatBitrate", () => {
    it("truncates to a tenth of a megabit", () => {
        expect(formatBitrate(6_249_000)).toBe("6.2 Mbps");
    });
});
