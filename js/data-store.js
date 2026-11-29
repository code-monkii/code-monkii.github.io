const DataStore = (() => {

    const cache = new Map();

    async function fetchJson(path) {
        if (!cache.has(path)) {
            const request = fetch(path).then(response => {
                if (!response.ok) {
                    throw new Error(`Could not load ${path}: ${response.status}`);
                }

                return response.json();
            }).catch(error => {
                cache.delete(path);
                throw error;
            });

            cache.set(path, request);
        }

        return cache.get(path);
    }

    function normalizeId(identifier) {
        return String(identifier)
            .trim()
            .toLowerCase()
            .replace(/['’]/g, "")
            .replace(/\s+/g, "-");
    }

    async function getPlayers() {
        const data = await fetchJson("data/players.json");
        return data.players || [];
    }

    async function getPlayer(playerId) {
        const normalizedId = normalizeId(playerId);

        const players = await getPlayers();

        return players.find(player =>
            normalizeId(player.id) === normalizedId
        ) || null;
    }

    async function getPokemonCache() {
        const data = await fetchJson("data/pokemon-cache.json");

        return data.pokemon && typeof data.pokemon === "object"
            ? data
            : { version: data.version || 1, pokemon: data };
    }

    async function getPokemon(identifier) {
        const cacheData = await getPokemonCache();
        const normalizedId = normalizeId(identifier);

        return cacheData.pokemon[normalizedId] || null;
    }

    async function getAbility(identifier) {
        const cacheData = await getPokemonCache();
        const normalizedId = normalizeId(identifier);

        for (const pokemon of Object.values(cacheData.pokemon || {})) {
            const ability = (pokemon.abilities || []).find(entry =>
                normalizeId(entry.name) === normalizedId
            );

            if (ability) {
                return ability;
            }
        }

        return null;
    }

    async function getTeam(playerId) {
        const player = await getPlayer(playerId);

        if (!player) {
            return [];
        }

        const pokemon = await Promise.all(
            (player.team || []).map(getPokemon)
        );

        return pokemon.filter(Boolean);
    }

    async function getRedraftData() {
        const data = await fetchJson("data/redrafts.json");

        return {
            version: data.version || 1,
            season: data.season || null,
            updatedAt: data.updatedAt || null,
            redrafts: Array.isArray(data.redrafts) ? data.redrafts : []
        };
    }

    async function getRedraftsForPlayer(playerId) {
        const normalizedId = normalizeId(playerId);
        const data = await getRedraftData();

        return data.redrafts.filter(redraft =>
            normalizeId(redraft.playerId || "") === normalizedId
        );
    }

    function clearCache() {
        cache.clear();
    }

    return {
        fetchJson,
        normalizeId,
        getPlayers,
        getPlayer,
        getPokemonCache,
        getPokemon,
        getAbility,
        getTeam,
        getRedraftData,
        getRedraftsForPlayer,
        clearCache
    };

})();
