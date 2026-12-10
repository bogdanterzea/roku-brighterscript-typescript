/// <reference types="jest" />

import {
    benchFib,
    benchJson,
    benchSort,
    benchStrings,
    fibonacci,
    freshIds,
    resultsOf,
    withoutFailures
} from "./workloads";

describe("CPU workloads", () => {
    it("computes fib(24) by plain recursion", () => {
        expect(fibonacci(10)).toBe(55);
        expect(benchFib().detail).toBe("= 46368");
    });

    it("appends 20,000 name parts", () => {
        expect(benchStrings().detail).toBe("92000 chars");
    });

    it("reports the size of the JSON it round-trips", () => {
        expect(benchJson().detail).toMatch(/^\d+ chars$/);
    });

    it("times only the sort and reports no detail", () => {
        const result = benchSort();
        expect(result.ms).toBeGreaterThanOrEqual(0);
        expect(result.detail).toBe("");
    });
});

describe("freshIds", () => {
    it("never repeats an id and stays in the National Pokédex from #300", () => {
        const first = freshIds(10);
        const second = freshIds(10);
        const all = [...first, ...second];
        expect(new Set(all).size).toBe(20);
        for (const id of all) {
            expect(id).toBeGreaterThanOrEqual(300);
            expect(id).toBeLessThanOrEqual(1025);
        }
    });
});

describe("saved results", () => {
    it("reads only entries that carry a numeric time", () => {
        expect(
            resultsOf({ results: { fib: { ms: 12, detail: "= 46368" }, sort: { ms: "fast" }, json: null } })
        ).toEqual({ fib: { ms: 12, detail: "= 46368" } });
        expect(resultsOf(undefined)).toEqual({});
    });

    it("leaves failures out of what is saved", () => {
        expect(
            withoutFailures({ fib: { ms: 12, detail: "" }, network: { ms: 0, detail: "timeout", failed: true } })
        ).toEqual({ fib: { ms: 12, detail: "" } });
    });
});
