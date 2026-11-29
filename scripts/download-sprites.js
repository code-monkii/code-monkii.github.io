const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PLAYERS_PATH = path.join(PROJECT_ROOT, "data", "players.json");
const CACHE_PATH = path.join(PROJECT_ROOT, "data", "pokemon-cache.json");
const RULES_PATH = path.join(PROJECT_ROOT, "data", "rules.json");

const POKEMON_OUTPUT_DIR = path.join(
    PROJECT_ROOT,
    "assets",
    "images",
    "sprites",
    "pokemon"
);

const TRAINER_OUTPUT_DIR = path.join(
    PROJECT_ROOT,
    "assets",
    "images",
    "sprites",
    "trainers"
);

const ITEM_OUTPUT_DIR = path.join(
    PROJECT_ROOT,
    "assets",
    "images",
    "sprites",
    "items"
);

const forceRefresh = process.argv.includes("--force");

function normalizeFileName(identifier) {
    return String(identifier)
        .trim()
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "unknown";
}

function readJson(filePath, fallback) {
    if (!fs.existsSync(filePath)) {
        return fallback;
    }

    return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

async function downloadFile(url, outputPath) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}: ${url}`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());

    if (bytes.length === 0) {
        throw new Error(`Downloaded file was empty: ${url}`);
    }

    fs.writeFileSync(outputPath, bytes);
    return bytes.length;
}

async function downloadInBatches(items, batchSize, task) {
    for (let index = 0; index < items.length; index += batchSize) {
        const batch = items.slice(index, index + batchSize);
        await Promise.all(batch.map(task));
    }
}

async function downloadPokemonSprites(cacheData) {
    const pokemonEntries = Object.entries(cacheData.pokemon || {});
    let downloaded = 0;
    let skipped = 0;

    await downloadInBatches(pokemonEntries, 6, async ([key, pokemon]) => {
        const fileName = `${normalizeFileName(key)}.png`;
        const outputPath = path.join(POKEMON_OUTPUT_DIR, fileName);

        if (!forceRefresh && fs.existsSync(outputPath)) {
            skipped++;
            pokemon.sprite = `assets/images/sprites/pokemon/${fileName}`;
            return;
        }

        if (!pokemon.sprite || !/^https?:\/\//i.test(pokemon.sprite)) {
            skipped++;
            return;
        }

        try {
            await downloadFile(pokemon.sprite, outputPath);
            pokemon.sprite = `assets/images/sprites/pokemon/${fileName}`;
            downloaded++;
            console.log(`Downloaded Pokémon: ${key}`);
        } catch (error) {
            console.warn(`Could not download Pokémon sprite ${key}: ${error.message}`);
        }

        if (Array.isArray(pokemon.forms)) {
            for (const form of pokemon.forms) {
                if (!form.api) continue;

                const formKey = normalizeFileName(form.api);
                const formData = cacheData.pokemon?.[form.api]
                    || cacheData.pokemon?.[form.id];

                if (formData?.sprite) {
                    form.sprite = `assets/images/sprites/pokemon/${formKey}.png`;
                } else {
                    form.sprite = `assets/images/sprites/pokemon/${normalizeFileName(form.spriteId || form.api)}.png`;
                }
            }
        }
    });

    // Update alternate-form entries and any sprite references that point
    // at one of them after the Pokémon downloads finish.
    for (const pokemon of Object.values(cacheData.pokemon || {})) {
        if (!Array.isArray(pokemon.forms)) continue;

        for (const form of pokemon.forms) {
            if (!form.api) continue;

            const formFileName = normalizeFileName(form.api);

            if (fs.existsSync(path.join(POKEMON_OUTPUT_DIR, `${formFileName}.png`))) {
                form.sprite = `assets/images/sprites/pokemon/${formFileName}.png`;
            }
        }
    }

    return { downloaded, skipped };
}

async function downloadTrainerSprites(playersData) {
    const players = playersData.players || [];
    let downloaded = 0;
    let skipped = 0;

    await downloadInBatches(players, 6, async player => {
        if (!player.sprite) {
            skipped++;
            return;
        }

        const fileName = path.basename(player.sprite);
        const outputPath = path.join(TRAINER_OUTPUT_DIR, fileName);

        if (!forceRefresh && fs.existsSync(outputPath)) {
            skipped++;
            return;
        }

        const url = `https://play.pokemonshowdown.com/sprites/trainers/${encodeURIComponent(fileName)}`;

        try {
            await downloadFile(url, outputPath);
            downloaded++;
            console.log(`Downloaded trainer: ${player.name || player.id}`);
        } catch (error) {
            console.warn(`Could not download trainer sprite ${fileName}: ${error.message}`);
        }
    });

    return { downloaded, skipped };
}

async function fetchJson(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}: ${url}`);
    }

    return response.json();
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

async function downloadBannedPokemonSprites(rulesData, cacheData) {
    const bannedIds = new Set([
        ...(rulesData.pokemon || []),
        ...(rulesData["mega-pokemon"] || [])
    ]);

    let downloaded = 0;
    let skipped = 0;

    await downloadInBatches([...bannedIds], 4, async pokemonId => {
        const normalizedId = normalizeFileName(pokemonId);
        const fileName = `${normalizedId}.png`;
        const outputPath = path.join(POKEMON_OUTPUT_DIR, fileName);

        if (!forceRefresh && fs.existsSync(outputPath)) {
            skipped++;
            return;
        }

        try {
            const pokemonData = await fetchJson(
                `https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(normalizedId)}`
            );

            const spriteUrl = getApiSprite(pokemonData);

            if (!spriteUrl) {
                skipped++;
                console.warn(`No Pokémon API sprite found for ${pokemonId}`);
                return;
            }

            await downloadFile(spriteUrl, outputPath);

            if (cacheData.pokemon) {
                if (cacheData.pokemon[normalizedId]) {
                    cacheData.pokemon[normalizedId].sprite =
                        `assets/images/sprites/pokemon/${fileName}`;
                } else {
                    cacheData.pokemon[normalizedId] = {
                        id: normalizedId,
                        name: normalizedId
                            .split("-")
                            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                            .join(" "),
                        types: [],
                        stats: {},
                        abilities: [],
                        sprite: `assets/images/sprites/pokemon/${fileName}`,
                        forms: [],
                        smogon: normalizedId
                    };
                }
            }

            downloaded++;
            console.log(`Downloaded banned Pokémon: ${pokemonId}`);
        } catch (error) {
            console.warn(`Could not download banned Pokémon sprite ${pokemonId}: ${error.message}`);
        }
    });

    return { downloaded, skipped };
}

async function downloadItemSprites(rulesData) {
    const items = rulesData.items || [];
    let downloaded = 0;
    let skipped = 0;

    await downloadInBatches(items, 6, async item => {
        const itemId = normalizeFileName(item.id);
        const fileName = `${itemId}.png`;
        const outputPath = path.join(ITEM_OUTPUT_DIR, fileName);

        if (!forceRefresh && fs.existsSync(outputPath)) {
            skipped++;
            return;
        }

        const url = `https://play.pokemonshowdown.com/sprites/itemicons/${encodeURIComponent(itemId)}.png`;

        try {
            await downloadFile(url, outputPath);
            downloaded++;
            console.log(`Downloaded item: ${item.name || item.id}`);
        } catch (error) {
            console.warn(`Could not download item sprite ${itemId}: ${error.message}`);
        }
    });

    return { downloaded, skipped };
}

async function main() {
    fs.mkdirSync(POKEMON_OUTPUT_DIR, { recursive: true });
    fs.mkdirSync(TRAINER_OUTPUT_DIR, { recursive: true });
    fs.mkdirSync(ITEM_OUTPUT_DIR, { recursive: true });

    const playersData = readJson(PLAYERS_PATH, { players: [] });
    const rulesData = readJson(RULES_PATH, {
        items: [],
        pokemon: [],
        "mega-pokemon": []
    });
    const cacheData = readJson(CACHE_PATH, {
        version: 1,
        source: "pokeapi",
        updatedAt: null,
        pokemon: {}
    });

    console.log("Downloading Pokémon sprites...");
    const pokemonStats = await downloadPokemonSprites(cacheData);

    console.log("\nDownloading trainer sprites...");
    const trainerStats = await downloadTrainerSprites(playersData);

    console.log("\nDownloading banned Pokémon sprites...");
    const bannedPokemonStats = await downloadBannedPokemonSprites(rulesData, cacheData);

    console.log("\nDownloading banned item sprites...");
    const itemStats = await downloadItemSprites(rulesData);

    fs.writeFileSync(CACHE_PATH, `${JSON.stringify(cacheData, null, 4)}\n`);

    console.log("\nSprite download complete.");
    console.log(`Pokémon: ${pokemonStats.downloaded} downloaded, ${pokemonStats.skipped} skipped`);
    console.log(`Trainers: ${trainerStats.downloaded} downloaded, ${trainerStats.skipped} skipped`);
    console.log(`Banned Pokémon: ${bannedPokemonStats.downloaded} downloaded, ${bannedPokemonStats.skipped} skipped`);
    console.log(`Items: ${itemStats.downloaded} downloaded, ${itemStats.skipped} skipped`);
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
