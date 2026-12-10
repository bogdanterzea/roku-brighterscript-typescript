/// <reference types="jest" />

import {
    idFromUrl,
    numberLabel,
    shapeEvolution,
    shapeList,
    shapePokemon,
    shapeSpecies,
    shapeType,
    title
} from "./poke";

const ref = (name: string, path: string) => ({ name, url: `https://pokeapi.co/api/v2/${path}/` });

describe("names and numbers", () => {
    it("reads the id at the end of a resource URL", () => {
        expect(idFromUrl("https://pokeapi.co/api/v2/pokemon/25/")).toBe(25);
        expect(idFromUrl("")).toBe(0);
    });

    it("titles hyphenated API names", () => {
        expect(title("mr-mime")).toBe("Mr Mime");
        expect(title("pikachu")).toBe("Pikachu");
    });

    it("pads Pokédex numbers to three digits", () => {
        expect(numberLabel(7)).toBe("#007");
        expect(numberLabel(1025)).toBe("#1025");
    });
});

describe("shapeList", () => {
    it("keeps National Pokédex entries and drops alternate forms", () => {
        const list = shapeList({
            count: 1351,
            results: [ref("bulbasaur", "pokemon/1"), ref("venusaur-mega", "pokemon/10033")]
        });
        expect(list.total).toBe(1025);
        expect(list.items).toEqual([{ id: 1, name: "bulbasaur", title: "Bulbasaur", number: "#001" }]);
    });

    it("survives a body without results", () => {
        expect(shapeList(null).items).toEqual([]);
    });
});

describe("shapePokemon", () => {
    const body = {
        id: 25,
        name: "pikachu",
        height: 4,
        weight: 60,
        base_experience: null,
        types: [{ slot: 1, type: ref("electric", "type/13") }],
        abilities: [{ ability: ref("static", "ability/9"), is_hidden: false }],
        stats: [
            { base_stat: 35, stat: ref("hp", "stat/1") },
            { base_stat: 50, stat: ref("special-attack", "stat/4") }
        ],
        species: ref("pikachu", "pokemon-species/25")
    };

    it("converts units and labels stats", () => {
        const pokemon = shapePokemon(body);
        expect(pokemon.heightM).toBeCloseTo(0.4);
        expect(pokemon.weightKg).toBe(6);
        expect(pokemon.types).toEqual(["electric"]);
        expect(pokemon.stats.map(stat => stat.label)).toEqual(["HP", "Sp. Atk"]);
        expect(pokemon.statTotal).toBe(85);
        expect(pokemon.speciesId).toBe(25);
    });

    it("turns a null field into zero instead of passing it on", () => {
        expect(shapePokemon(body).baseExperience).toBe(0);
    });

    it("rejects a body with no id", () => {
        expect(() => shapePokemon({})).toThrow();
    });
});

describe("shapeSpecies", () => {
    it("takes the newest English flavor text and cleans its line breaks", () => {
        const species = shapeSpecies({
            genera: [{ genus: "Mouse Pokémon", language: { name: "en" } }],
            flavor_text_entries: [
                { flavor_text: "Old\ftext", language: { name: "en" } },
                { flavor_text: "Neuer Text", language: { name: "de" } },
                { flavor_text: "When it is\nangered", language: { name: "en" } }
            ],
            generation: { name: "generation-iv" },
            habitat: null,
            is_legendary: false,
            capture_rate: 190,
            evolution_chain: { url: "https://pokeapi.co/api/v2/evolution-chain/10/" }
        });
        expect(species.genus).toBe("Mouse Pokémon");
        expect(species.flavorText).toBe("When it is angered");
        expect(species.generation).toBe("IV");
        expect(species.habitat).toBe("");
        expect(species.evolutionChainId).toBe(10);
    });
});

describe("shapeEvolution", () => {
    it("flattens a branching chain depth-first with how each stage evolves", () => {
        const { stages } = shapeEvolution({
            chain: {
                species: ref("eevee", "pokemon-species/133"),
                evolution_details: [],
                evolves_to: [
                    {
                        species: ref("vaporeon", "pokemon-species/134"),
                        evolution_details: [
                            { item: ref("water-stone", "item/84"), trigger: ref("use-item", "evolution-trigger/3") }
                        ],
                        evolves_to: []
                    },
                    {
                        species: ref("espeon", "pokemon-species/196"),
                        evolution_details: [{ min_happiness: 160, trigger: ref("level-up", "evolution-trigger/1") }],
                        evolves_to: []
                    }
                ]
            }
        });
        expect(stages.map(stage => [stage.title, stage.depth, stage.detail])).toEqual([
            ["Eevee", 0, ""],
            ["Vaporeon", 1, "Water Stone"],
            ["Espeon", 1, "Friendship"]
        ]);
    });
});

describe("shapeType", () => {
    it("lists the type's Pokémon without alternate forms", () => {
        const roster = shapeType({
            name: "fire",
            pokemon: [
                { pokemon: ref("charmander", "pokemon/4") },
                { pokemon: ref("charizard-mega-x", "pokemon/10034") }
            ]
        });
        expect(roster.title).toBe("Fire");
        expect(roster.items.map(item => item.id)).toEqual([4]);
    });
});
