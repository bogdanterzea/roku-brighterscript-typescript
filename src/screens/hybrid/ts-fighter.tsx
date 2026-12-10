import { Tween } from "@roku-sdk/components";
import type { DomNode } from "@roku-sdk/interfaces";
import { type AnchorNodeImplementation, defineAnchorNode, FieldType } from "@roku-sdk/rsg-ts";
import { createEffect, createSignal, on, onCleanup } from "@roku-sdk/solid";

import { Text } from "../../components/text";
import { roundedEffect } from "../../lib/effects";
import { useAlive } from "../../lib/lifecycle";
import { errorMessage, pokeApi, urls } from "../../lib/poke";
import { colors, haloColor } from "../../lib/theme";

// The same fields as brighterscript/components/screens/hybrid/BsFighter.xml, so the BrighterScript
// host drives both fighters through one code path. `ready` is { id, title, hp, attack, defense,
// speed } once loaded, or { id, error } on failure.
const descriptor = {
    componentName: "TsFighter",
    extends: "Group" as const,
    inputFields: {
        pokemonId: FieldType.Number(0),
        // Incremented by the host to load the same Pokémon again: writing an unchanged
        // pokemonId notifies nothing.
        attempt: FieldType.Number(0),
        facing: FieldType.String("left"),
        attack: FieldType.Number(0),
        strike: FieldType.Object(),
        ping: FieldType.Number(0)
    },
    outputFields: {
        ready: FieldType.Object(),
        hp: FieldType.Number(),
        attackDone: FieldType.Number(),
        pong: FieldType.Number()
    }
};

const BAR_WIDTH = 500;
const REST: [number, number] = [150, 80];
const SHAKE: [number, number][] = [[130, 80], [170, 80], [135, 80], [160, 80], REST];

const TsFighter: AnchorNodeImplementation<typeof descriptor> = (inputs, outputs) => {
    const alive = useAlive();
    const [art, setArt] = createSignal<DomNode | undefined>(undefined);
    const [fill, setFill] = createSignal<DomNode | undefined>(undefined);
    const [title, setTitle] = createSignal("…");
    const [halo, setHalo] = createSignal<string>(colors.chip);
    const [maxHp, setMaxHp] = createSignal(0);
    const [hp, setHp] = createSignal(0);
    const [lungeTarget, setLungeTarget] = createSignal<[number, number]>(REST);
    const [artPosition, setArtPosition] = createSignal<[number, number]>(REST);
    const [artOpacity, setArtOpacity] = createSignal(1);
    let lungePhase: "idle" | "out" | "back" = "idle";
    let loadGeneration = 0;
    let reported = false;
    const timers: number[] = [];
    onCleanup(() => timers.forEach(timer => clearTimeout(timer)));

    createEffect(
        on([() => inputs.pokemonId ?? 0, () => inputs.attempt ?? 0], ([pokemonId]) => {
            const generation = ++loadGeneration;
            // Back to the field's initial empty object, which carries no id, so the host reads it as
            // not ready. BsFighter writes invalid instead; a TypeScript output cannot: writing null
            // throws on Roku OS 16.0.4 (anchorNodeApi.onAnchorNodeNullPropChange is undefined).
            if (reported) outputs.ready({});
            reported = false;
            if (pokemonId <= 0) return;
            setTitle("…");
            const isCurrent = () => alive() && generation === loadGeneration;
            pokeApi.pokemon(pokemonId).then(
                ({ data }) => {
                    if (!isCurrent()) return;
                    const stat = (key: string) => data.stats.find(entry => entry.key === key)?.value ?? 0;
                    // Base HP alone ends a fight in two hits, so the arena scales it up.
                    const total = stat("hp") * 3;
                    setTitle(data.title);
                    setHalo(haloColor(data.types[0]));
                    setMaxHp(total);
                    setHp(total);
                    reported = true;
                    outputs.ready({
                        id: pokemonId,
                        title: data.title,
                        hp: total,
                        attack: stat("attack"),
                        defense: stat("defense"),
                        speed: stat("speed")
                    });
                },
                (error: unknown) => {
                    if (!isCurrent()) return;
                    setTitle("Did not load");
                    reported = true;
                    outputs.ready({ id: pokemonId, error: errorMessage(error) });
                }
            );
        })
    );

    createEffect(
        on(
            () => inputs.attack ?? 0,
            attack => {
                if (attack <= 0) return;
                lungePhase = "out";
                const direction = (inputs.facing ?? "left") === "left" ? -1 : 1;
                setLungeTarget([REST[0] + 120 * direction, 60]);
            },
            { defer: true }
        )
    );

    createEffect(
        on(
            () => inputs.strike as { seq?: number; amount?: number } | undefined,
            strike => {
                if (strike?.seq === undefined) return;
                const remaining = Math.max(0, hp() - (strike.amount ?? 0));
                setHp(remaining);
                outputs.hp(remaining);
                SHAKE.forEach((position, index) => {
                    timers.push(
                        setTimeout(
                            () => {
                                setArtPosition(position);
                                setArtOpacity(index % 2 === 0 && index < SHAKE.length - 1 ? 0.3 : 1);
                            },
                            (index + 1) * 90
                        )
                    );
                });
            },
            { defer: true }
        )
    );

    createEffect(
        on(
            () => inputs.ping ?? 0,
            ping => outputs.pong(ping),
            { defer: true }
        )
    );

    const barColor = () => {
        if (hp() * 4 < maxHp()) return colors.danger;
        if (hp() * 2 < maxHp()) return colors.warning;
        return colors.success;
    };
    const pill = roundedEffect(20);
    const bar = roundedEffect(10);
    const circle = roundedEffect(240);

    return (
        <group>
            <rectangle translation={[110, 40]} width={480} height={480} color={halo()} effect={circle} />
            <poster
                ref={node => setArt(node as DomNode)}
                translation={artPosition()}
                opacity={artOpacity()}
                width={400}
                height={400}
                loadWidth={400}
                loadHeight={400}
                loadDisplayMode="scaleToFit"
                uri={(inputs.pokemonId ?? 0) > 0 ? urls.artwork(inputs.pokemonId ?? 0) : ""}
            />
            <rectangle width={210} height={40} color={colors.typescript} effect={pill} />
            <Text text="TYPESCRIPT" size={20} bold width={210} height={40} horizAlign="center" vertAlign="center" />
            <Text text={title()} size={44} bold translation={[0, 560]} width={700} horizAlign="center" />
            <rectangle translation={[100, 630]} width={BAR_WIDTH} height={20} color="0xFFFFFF1F" effect={bar} />
            <rectangle
                ref={node => setFill(node as DomNode)}
                translation={[100, 630]}
                width={BAR_WIDTH}
                height={20}
                color={barColor()}
                effect={bar}
            />
            <Text
                text={maxHp() > 0 ? `HP ${hp()} / ${maxHp()}` : ""}
                size={26}
                color={colors.textMuted}
                translation={[0, 664]}
                width={700}
                horizAlign="center"
            />
            <Tween
                targetNode={fill}
                field="width"
                targetValue={maxHp() > 0 ? (hp() / maxHp()) * BAR_WIDTH : BAR_WIDTH}
                duration={0.6}
                easeFunction="outCubic"
            />
            <Tween
                targetNode={art}
                field="translation"
                targetVector={lungeTarget()}
                duration={0.21}
                easeFunction="inOutQuad"
                onAnimationState={state => {
                    if (state !== "stopped") return;
                    if (lungePhase === "out") {
                        lungePhase = "back";
                        setLungeTarget(REST);
                    } else if (lungePhase === "back") {
                        lungePhase = "idle";
                        outputs.attackDone(inputs.attack ?? 0);
                    }
                }}
            />
        </group>
    );
};

export default defineAnchorNode(descriptor, TsFighter);
