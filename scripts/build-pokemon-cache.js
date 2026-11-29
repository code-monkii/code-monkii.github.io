const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PLAYERS_PATH = path.join(PROJECT_ROOT, "data", "players.json");
const OVERRIDES_PATH = path.join(PROJECT_ROOT, "data", "pokemon.json");
const CACHE_PATH = path.join(PROJECT_ROOT, "data", "pokemon-cache.json");

const API_BASE = "https://pokeapi.co/api/v2/pokemon/";
const SPECIES_API_BASE = "https://pokeapi.co/api/v2/pokemon-species/";
const ABILITY_API_BASE = "https://pokeapi.co/api/v2/ability/";

const forceRefresh = process.argv.includes("--force");

function normalizeId(identifier) {
    return String(identifier)
        .trim()
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/\s+/g, "-");
}

function formatName(identifier) {
    return String(identifier)
        .replace(/-/g, " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function getSpriteId(pokemonId) {
    return pokemonId
        .replace("-mega-x", "-megax")
        .replace("-mega-y", "-megay")
        .replace("-mega-z", "-megaz");
}

function getApiSprite(data) {
    const preferredVersions = [
        ["generation-v", "black-white"],
        ["generation-vii", "ultra-sun-ultra-moon"],
        ["generation-vii", "sun-moon"],
        ["generation-viii", "brilliant-diamond-and-shining-pearl"],
        ["generation-vi", "x-y"]
    ];

    const versions = data.sprites?.versions || {};

    for (const [generation, game] of preferredVersions) {
        const sprite = versions[generation]?.[game]?.front_default;
        if (sprite) return sprite;
    }

    for (const generationName of Object.keys(versions).reverse()) {
        const games = Object.values(versions[generationName] || {});

        for (const game of games) {
            if (game?.front_default) return game.front_default;
        }
    }

    return data.sprites?.front_default || null;
}

async function fetchJson(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}: ${url}`);
    }

    return response.json();
}

async function fetchAbility(identifier) {
    const data = await fetchJson(
        `${ABILITY_API_BASE}${encodeURIComponent(normalizeId(identifier))}`
    );

    const englishEffect = data.effect_entries.find(
        entry => entry.language.name === "en"
    );

    return {
        name: data.name,
        displayName: formatName(data.name),
        shortEffect: englishEffect?.short_effect || "No short description available.",
        effect: englishEffect?.effect || "No detailed description available."
    };
}

async function fetchPokemon(identifier) {
    const pokemonId = normalizeId(identifier);
    const data = await fetchJson(
        `${API_BASE}${encodeURIComponent(pokemonId)}`
    );

    const stats = {};

    data.stats.forEach(stat => {
        stats[stat.stat.name] = stat.base_stat;
    });

    const types = data.types
        .sort((a, b) => a.slot - b.slot)
        .map(entry => ({
            name: entry.type.name,
            displayName: formatName(entry.type.name)
        }));

    const abilityRequests = data.abilities.map(async entry => {
        try {
            const ability = await fetchAbility(entry.ability.name);

            return {
                ...ability,
                isHidden: entry.is_hidden
            };
        } catch (error) {
            console.warn(`  Ability unavailable: ${entry.ability.name}`);

            return {
                name: entry.ability.name,
                displayName: formatName(entry.ability.name),
                shortEffect: "Description unavailable.",
                effect: "Description unavailable.",
                isHidden: entry.is_hidden
            };
        }
    });

    const abilities = await Promise.all(abilityRequests);

    return {
        id: data.name,
        name: formatName(data.name),
        types,
        stats,
        abilities,
        sprite: getApiSprite(data),
        forms: [],
        smogon: data.name
    };
}

async function fetchSpeciesForms(identifier) {
    const speciesId = normalizeId(identifier);

    const data = await fetchJson(
        `${SPECIES_API_BASE}${encodeURIComponent(speciesId)}`
    );

    return data.varieties
        .filter(variety => !variety.pokemon.name.includes("-gmax"))
        .map(variety => {
            const varietyId = variety.pokemon.name;

            return {
                id: varietyId,
                name: formatName(varietyId),
                api: varietyId,
                apiUrl: variety.pokemon.url,
                spriteId: getSpriteId(varietyId)
            };
        });
}

async function fetchInBatches(items, batchSize, task) {
    const results = [];

    for (let index = 0; index < items.length; index += batchSize) {
        const batch = items.slice(index, index + batchSize);
        const batchResults = await Promise.all(batch.map(task));
        results.push(...batchResults);
    }

    return results;
}

function readJson(filePath, fallback) {
    if (!fs.existsSync(filePath)) {
        return fallback;
    }

    return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function main() {
    const playersData = readJson(PLAYERS_PATH, { players: [] });
    const overrides = readJson(OVERRIDES_PATH, {});

    const existingCache = readJson(CACHE_PATH, {
        version: 1,
        source: "pokeapi",
        updatedAt: null,
        pokemon: {}
    });

    const pokemonCache =
        existingCache.pokemon && typeof existingCache.pokemon === "object"
            ? { ...existingCache.pokemon }
            : {};

    const draftedIds = new Set();

    for (const player of playersData.players || []) {
        for (const pokemonId of player.team || []) {
            draftedIds.add(normalizeId(pokemonId));
        }
    }

    const idsToFetch = [...draftedIds].filter(id => {
        return forceRefresh || !pokemonCache[id];
    });

    console.log(`Found ${draftedIds.size} drafted Pokémon.`);
    console.log(`Fetching ${idsToFetch.length} missing Pokémon${forceRefresh ? " (forced refresh)" : ""}.`);

    await fetchInBatches(idsToFetch, 4, async draftedId => {
        const override = overrides[draftedId];
        const primaryId = override?.api
            ? normalizeId(override.api)
            : draftedId;

        console.log(`Fetching ${draftedId}...`);

        const primaryPokemon = await fetchPokemon(primaryId);

        primaryPokemon.smogon = override?.smogon || primaryPokemon.id;

        let forms = [];

        if (override?.forms?.length) {
            forms = override.forms.map(form => ({
                id: normalizeId(form.id),
                name: formatName(`${draftedId}-${form.id}`),
                api: normalizeId(form.api),
                apiUrl: `${API_BASE}${encodeURIComponent(normalizeId(form.api))}`,
                spriteId: form.sprite || getSpriteId(normalizeId(form.api))
            }));
        } else {
            try {
                forms = await fetchSpeciesForms(primaryId);
            } catch (error) {
                console.warn(`  Forms unavailable for ${draftedId}: ${error.message}`);
            }
        }

        primaryPokemon.forms = forms;

        pokemonCache[draftedId] = primaryPokemon;

        if (primaryId !== draftedId) {
            pokemonCache[draftedId] = {
                ...primaryPokemon,
                id: draftedId,
                name: formatName(draftedId)
            };
        } else {
            pokemonCache[draftedId] = primaryPokemon;
        }

        for (const form of forms) {
            if (pokemonCache[form.api] && !forceRefresh) {
                continue;
            }

            try {
                const formPokemon = await fetchPokemon(form.api);

                formPokemon.forms = [];
                formPokemon.smogon = primaryPokemon.smogon;
                pokemonCache[form.api] = formPokemon;
            } catch (error) {
                console.warn(`  Form unavailable: ${form.api}: ${error.message}`);
            }
        }
    });

    const updatedCache = {
        version: 1,
        source: "pokeapi",
        updatedAt: new Date().toISOString(),
        pokemon: pokemonCache
    };

    fs.writeFileSync(CACHE_PATH, `${JSON.stringify(updatedCache, null, 4)}\n`);

    console.log(`\nWrote ${Object.keys(pokemonCache).length} entries to ${path.relative(PROJECT_ROOT, CACHE_PATH)}.`);
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
