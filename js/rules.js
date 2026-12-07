/* =========================
   LOAD RULES
========================= */

async function loadRules() {
    try {
        const rulesFile = document.body.dataset.rulesFile || "data/rules.json";
        const response = await fetch(rulesFile);

        if (!response.ok) {
            throw new Error(
                `Could not load ${rulesFile}: ${response.status}`
            );
        }

        const rules = await response.json();

        renderClauses(rules.clauses);

        renderItemList(
            rules.items,
            "banned-items-container"
        );

        renderList(
            rules.abilities,
            "banned-abilities-container"
        );

        renderList(
            rules.moves,
            "banned-moves-container"
        );

        renderPokemonList(
            rules.pokemon,
            "banned-pokemon-container"
        );

        renderPokemonList(
            rules["mega-pokemon"],
            "banned-mega-pokemon-container"
        );

    } catch (error) {
        console.error("Could not load tournament rules:", error);
    }
}


/* =========================
   CLAUSES
========================= */

function renderClauses(clauses) {
    const container =
        document.getElementById("clauses-container");

    if (!container) return;

    container.innerHTML = "";

    clauses.forEach(clause => {
        const card = document.createElement("div");
        card.className = "clause-card";

        const title = document.createElement("h3");
        title.textContent = clause.title;

        const description = document.createElement("p");
        description.textContent = clause.description;

        card.appendChild(title);
        card.appendChild(description);

        container.appendChild(card);
    });
}


/* =========================
   BANNED ITEMS
========================= */

function renderItemList(items, containerId) {
    const container =
        document.getElementById(containerId);

    if (!container) return;

    container.innerHTML = "";

    items.forEach(item => {
        const card = document.createElement("div");
        card.className = "banlist-entry banlist-description-entry";

        const sprite = document.createElement("img");
        sprite.className = "banlist-sprite";
        sprite.src =
            `assets/images/sprites/items/${normalizeRulesApiId(item.id)}.png`;
        sprite.alt = item.name;

        const name = document.createElement("span");
        name.textContent = item.name;

        const description = document.createElement("p");
        description.className = "banlist-description";
        description.textContent = "Loading description...";
        description.hidden = true;

        card.appendChild(sprite);
        card.appendChild(name);
        card.appendChild(description);
        setupBanlistDescriptionToggle(card, description);
        container.appendChild(card);

        fetchApiDescription("item", item.id).then(text => {
            description.textContent = text;
        });
    });
}


/* =========================
   BANNED ABILITIES / MOVES
========================= */

function renderList(entries, containerId) {
    const container =
        document.getElementById(containerId);

    if (!container) return;

    container.innerHTML = "";

    const isAbilityList = containerId.includes("abilities");

    entries.forEach(entry => {
        const card = document.createElement("div");
        card.className = "banlist-entry banlist-description-entry";

        const name = document.createElement("span");
        name.textContent = entry.name;

        const description = document.createElement("p");
        description.className = "banlist-description";
        description.textContent = "Loading description...";
        description.hidden = true;

        card.appendChild(name);
        card.appendChild(description);
        container.appendChild(card);

        if (isAbilityList && typeof PokemonAPI !== "undefined") {

            PokemonAPI.getAbility(normalizeRulesApiId(entry.id))
                .then(ability => {
                    description.textContent =
                        ability.effect || "Description unavailable.";
                })
                .catch(() => {
                    description.textContent = "Description unavailable.";
                });

        } else {

            fetchApiDescription("move", entry.id).then(text => {
                description.textContent = text;
            });
        }

        setupBanlistDescriptionToggle(card, description);
    });
}


/* =========================
   BANNED POKÉMON / MEGAS
========================= */

function normalizePokemonApiId(id) {
    return id
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/-megax$/, "-mega-x")
        .replace(/-megay$/, "-mega-y")
        .replace(/-megaz$/, "-mega-z");
}

async function renderPokemonList(pokemonIds, containerId) {
    const container =
        document.getElementById(containerId);

    if (!container) return;

    container.innerHTML = "";

    await Promise.all(
        pokemonIds.map(async (pokemonId, index) => {

            const card = document.createElement("div");
            card.className = "pokemon-slot pokemon-filled";
            card.dataset.originalIndex = index;
            card.dataset.pokemonId = normalizePokemonApiId(pokemonId);

            const sprite = document.createElement("img");
            sprite.className = "pokemon-sprite";
            sprite.alt = formatPokemonName(pokemonId);
            sprite.src = "assets/images/missingno.png";

            const name = document.createElement("span");
            name.className = "pokemon-slot-name";
            name.textContent = formatPokemonName(pokemonId);

            const types = document.createElement("span");
            types.className = "pokemon-types";

            const summary = document.createElement("button");
            summary.className = "pokemon-card-summary pokemon-card-toggle";
            summary.type = "button";
            summary.setAttribute("aria-expanded", "false");
            summary.setAttribute(
                "aria-label",
                `Show details for ${name.textContent}`
            );
            summary.appendChild(sprite);
            summary.appendChild(name);
            summary.appendChild(types);

            const details = document.createElement("div");
            details.className = "pokemon-details";
            details.hidden = true;
            details.textContent = "Loading details...";

            card.appendChild(summary);
            card.appendChild(details);
            container.appendChild(card);

            summary.addEventListener("click", () => {
                const isOpen = !details.hidden;
                details.hidden = isOpen;
                card.classList.toggle("expanded", !isOpen);
                summary.setAttribute("aria-expanded", String(!isOpen));
                summary.setAttribute(
                    "aria-label",
                    `${isOpen ? "Show" : "Hide"} details for ${name.textContent}`
                );

                if (isOpen) {
                    restorePokemonCardOrder(container);
                    return;
                }

                const expandedCards = Array.from(
                    container.querySelectorAll(".pokemon-slot.expanded")
                );
                const lastExpanded = expandedCards[expandedCards.length - 1];

                if (lastExpanded) {
                    lastExpanded.after(card);
                } else {
                    container.prepend(card);
                }

                requestAnimationFrame(() => {
                    card.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                });
            });

            try {
                const normalizedId = normalizePokemonApiId(pokemonId);
                const localSprite = `assets/images/sprites/pokemon/${normalizedId}.png`;
                let localSpriteLoaded = false;
                let pokemonData = null;

                sprite.onload = () => {
                    localSpriteLoaded = sprite.src.endsWith(localSprite);
                };
                sprite.onerror = () => {
                    sprite.src = pokemonData?.sprite || "assets/images/missingno.png";
                };
                sprite.src = localSprite;

                pokemonData = await PokemonAPI.getPokemon(normalizedId);

                if (!localSpriteLoaded && pokemonData.sprite) {
                    sprite.src = pokemonData.sprite;
                }

                name.textContent = pokemonData.name || formatPokemonName(pokemonId);
                summary.setAttribute(
                    "aria-label",
                    `Show details for ${name.textContent}`
                );
                renderPokemonTypes(pokemonData.types || [], types);
                renderPokemonDetails(pokemonData, details);

            } catch (error) {
                console.warn(
                    `Could not load details for ${pokemonId}:`,
                    error
                );
                details.textContent = "Pokémon details are unavailable.";
            }
        })
    );
}

function restorePokemonCardOrder(container) {
    const cards = Array.from(container.children);
    const expandedCards = cards.filter(card =>
        card.classList.contains("expanded")
    );
    const collapsedCards = cards
        .filter(card => !card.classList.contains("expanded"))
        .sort((a, b) =>
            Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex)
        );

    [...expandedCards, ...collapsedCards].forEach(card => {
        container.appendChild(card);
    });
}

function renderPokemonTypes(pokemonTypes, container) {
    container.innerHTML = "";

    pokemonTypes.forEach(type => {
        const label = document.createElement("span");
        label.className = `pokemon-type type-${type.name}`;
        label.textContent = type.displayName;
        container.appendChild(label);
    });
}

function getRulesStatColor(value) {
    const stops = [
        { value: 0, color: [255, 0, 0] },
        { value: 60, color: [255, 50, 0] },
        { value: 95, color: [255, 228, 0] },
        { value: 130, color: [102, 255, 0] },
        { value: 255, color: [102, 255, 0] }
    ];

    let lower = stops[0];
    let upper = stops[stops.length - 1];

    for (let i = 0; i < stops.length - 1; i++) {
        if (value <= stops[i + 1].value) {
            lower = stops[i];
            upper = stops[i + 1];
            break;
        }
    }

    const progress = (value - lower.value) / (upper.value - lower.value);
    const rgb = lower.color.map((channel, index) =>
        Math.round(channel + (upper.color[index] - channel) * progress)
    );

    return `rgb(${rgb.join(", ")})`;
}

function renderPokemonDetails(pokemon, container) {
    container.innerHTML = "";

    const statsHeading = document.createElement("h4");
    statsHeading.textContent = "BASE STATS";
    container.appendChild(statsHeading);

    const stats = document.createElement("div");
    stats.className = "pokemon-stats";

    const statNames = [
        ["hp", "HP"],
        ["attack", "ATK"],
        ["defense", "DEF"],
        ["special-attack", "SP. ATK"],
        ["special-defense", "SP. DEF"],
        ["speed", "SPEED"]
    ];

    statNames.forEach(([key, label]) => {
        const value = Number(pokemon.stats?.[key]) || 0;
        const stat = document.createElement("div");
        stat.className = "pokemon-stat";
        stat.innerHTML = `
            <div class="pokemon-stat-label">
                <span>${label}</span>
                <strong>${value}</strong>
            </div>
            <div
                class="pokemon-stat-bar"
                role="progressbar"
                aria-label="${label}: ${value}"
                aria-valuemin="0"
                aria-valuemax="255"
                aria-valuenow="${value}"
            >
                <span
                    style="
                        width: ${Math.min(100, Math.max(0, value / 255 * 100))}%;
                        background-color: ${getRulesStatColor(value)};
                    "
                ></span>
            </div>
        `;
        stats.appendChild(stat);
    });

    container.appendChild(stats);

    const abilitiesHeading = document.createElement("h4");
    abilitiesHeading.textContent = "POSSIBLE ABILITIES";
    container.appendChild(abilitiesHeading);

    const abilities = document.createElement("div");
    abilities.className = "pokemon-abilities";

    (pokemon.abilities || []).forEach(ability => {
        const abilityContainer = document.createElement("div");
        abilityContainer.className = "pokemon-ability-container";

        const abilityButton = document.createElement("button");
        abilityButton.className = "pokemon-ability-button";
        abilityButton.type = "button";
        abilityButton.textContent =
            ability.displayName + (ability.isHidden ? " (Hidden)" : "");

        const description = document.createElement("div");
        description.className = "pokemon-ability-description";
        description.hidden = true;

        const effect = document.createElement("p");
        effect.className = "ability-full-effect";
        effect.textContent = ability.effect || "Description unavailable.";
        description.appendChild(effect);

        abilityButton.addEventListener("click", () => {
            const isOpen = !description.hidden;

            abilities.querySelectorAll(".pokemon-ability-description")
                .forEach(entry => {
                    entry.hidden = true;
                });
            abilities.querySelectorAll(".pokemon-ability-button")
                .forEach(button => {
                    button.classList.remove("active");
                });

            if (!isOpen) {
                description.hidden = false;
                abilityButton.classList.add("active");
            }
        });

        abilityContainer.appendChild(abilityButton);
        abilityContainer.appendChild(description);
        abilities.appendChild(abilityContainer);
    });

    container.appendChild(abilities);

    const smogonLink = document.createElement("a");
    smogonLink.className = "pokemon-smogon-link";
    smogonLink.href =
        `https://www.smogon.com/dex/champions/pokemon/${pokemon.smogon || pokemon.id}/`;
    smogonLink.target = "_blank";
    smogonLink.rel = "noopener noreferrer";
    smogonLink.textContent = "View on Smogon";
    container.appendChild(smogonLink);
}


/* =========================
   FORMAT POKÉMON NAMES
========================= */

function formatPokemonName(id) {
    return id
        .replace(/-megax$/i, " Mega X")
        .replace(/-megay$/i, " Mega Y")
        .replace(/-megaz$/i, " Mega Z")
        .replace(/-mega$/i, " Mega")
        .replace(/-/g, " ")
        .replace(/\b\w/g, letter =>
            letter.toUpperCase()
        );
}


/* =========================
   START
========================= */

document.addEventListener(
    "DOMContentLoaded",
    loadRules
);

/* =========================
   API DESCRIPTION FETCHING
========================= */

const RULES_API_BASE = "https://pokeapi.co/api/v2/";

function normalizeRulesApiId(id) {
    const normalizedIds = {
        brightpowder: "bright-powder",
        sandveil: "sand-veil",
        snowcloak: "snow-cloak",
        doubleteam: "double-team",
        sleeppowder: "sleep-powder",
        kingsrock: "kings-rock"
    };

    const normalized = id
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-");

    return normalizedIds[normalized] || normalized;
}

async function fetchApiDescription(endpoint, id) {

    try {

        const response = await fetch(
            `${RULES_API_BASE}${endpoint}/${encodeURIComponent(normalizeRulesApiId(id))}`
        );

        if (!response.ok) {
            return "Description unavailable.";
        }

        const data = await response.json();

        if (endpoint === "item") {

            const englishEffect = data.effect_entries?.find(
                entry => entry.language.name === "en"
            );
            const englishFlavor = data.flavor_text_entries?.find(
                entry => entry.language.name === "en"
            );

            return (englishEffect?.effect || englishFlavor?.text)
                ?.replace(/\s+/g, " ")
                .trim() || "Description unavailable.";
        }

        const englishEntry = data.effect_entries?.find(
            entry => entry.language.name === "en"
        );

        return englishEntry?.effect
            ?.replace(/\s+/g, " ")
            .trim() || "Description unavailable.";

    } catch (error) {

        console.warn(`Could not load ${endpoint} description for ${id}:`, error);
        return "Description unavailable.";
    }
}

/* =========================
   TOGGLE DESCRIPTION
========================= */

function setupBanlistDescriptionToggle(card, description) {
    card.classList.add("banlist-description-entry");
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-expanded", "false");
    description.hidden = true;

    const toggleDescription = () => {

        const isOpen = !description.hidden;

        card.closest(".banlist-grid")
            ?.querySelectorAll(".banlist-description")
            .forEach(otherDescription => {

                if (otherDescription !== description) {
                    otherDescription.hidden = true;

                    const otherCard = otherDescription.closest(".banlist-entry");
                    otherCard?.classList.remove("active");
                    otherCard?.setAttribute("aria-expanded", "false");
                }
            });

        description.hidden = isOpen;
        card.classList.toggle("active", !isOpen);
        card.setAttribute("aria-expanded", String(!isOpen));
    };

    card.addEventListener("click", toggleDescription);

    card.addEventListener("keydown", event => {

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggleDescription();
        }
    });
}
