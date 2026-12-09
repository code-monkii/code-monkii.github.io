document.addEventListener("DOMContentLoaded", loadDraftedPokemon);

const draftedStatNames = [
    ["hp", "HP"],
    ["attack", "ATK"],
    ["defense", "DEF"],
    ["special-attack", "SP. ATK"],
    ["special-defense", "SP. DEF"],
    ["speed", "SPEED"]
];

const draftedStatColorStops = [
    { value: 0, color: [255, 0, 0] },
    { value: 60, color: [255, 50, 0] },
    { value: 95, color: [255, 228, 0] },
    { value: 130, color: [102, 255, 0] },
    { value: 255, color: [102, 255, 0] }
];

async function loadDraftedPokemon() {
    const grid = document.getElementById("drafted-pokemon-grid");

    if (!grid) {
        console.error("The drafted Pokémon page is missing its card grid.");
        return;
    }

    grid.setAttribute("aria-busy", "true");
    grid.textContent = "Loading drafted Pokémon...";

    try {
        const [players, cacheData, bannedMegaPokemonIds] = await Promise.all([
            DataStore.getPlayers(),
            DataStore.getPokemonCache(),
            getBannedMegaPokemonIds()
        ]);
        const pokemonCache = cacheData.pokemon || cacheData;
        const entries = collectDraftedPokemon(players);
        const cards = [...entries.values()]
            .map(entry => ({
                ...entry,
                pokemon: pokemonCache[entry.id] || null,
                bannedMegaPokemonIds
            }))
            .sort((a, b) => {
                const nameA = a.pokemon?.name || formatPokemonName(a.id);
                const nameB = b.pokemon?.name || formatPokemonName(b.id);
                return nameA.localeCompare(nameB);
            })
            .map(createDraftedPokemonCard);

        if (cards.length === 0) {
            grid.textContent = "No drafted Pokémon were found.";
            return;
        }

        cards.forEach((card, index) => {
            card.dataset.originalIndex = String(index);
        });
        grid.replaceChildren(...cards);
    } catch (error) {
        console.error("Could not load drafted Pokémon:", error);
        grid.textContent = "Could not load drafted Pokémon. Please refresh and try again.";
    } finally {
        grid.removeAttribute("aria-busy");
    }
}

function normalizeMegaFormId(identifier) {
    return String(identifier)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/-megax$/, "-mega-x")
        .replace(/-megay$/, "-mega-y")
        .replace(/-megaz$/, "-mega-z");
}

async function getBannedMegaPokemonIds() {
    try {
        const rules = await DataStore.fetchJson("data/rules.json");
        return new Set(
            (rules["mega-pokemon"] || []).map(normalizeMegaFormId)
        );
    } catch (error) {
        console.warn("Could not load the banned Mega Pokémon list.", error);
        return new Set();
    }
}

function collectDraftedPokemon(players) {
    const entries = new Map();

    players.forEach(player => {
        (player.team || []).forEach(identifier => {
            const id = DataStore.normalizeId(identifier);
            let entry = entries.get(id);

            if (!entry) {
                entry = {
                    id,
                    players: [],
                    playerIds: new Set()
                };
                entries.set(id, entry);
            }

            if (!entry.playerIds.has(player.id)) {
                entry.players.push(player);
                entry.playerIds.add(player.id);
            }
        });
    });

    return entries;
}

function createDraftedPokemonCard(entry) {
    const { id, pokemon, players, bannedMegaPokemonIds } = entry;
    const name = pokemon?.name || formatPokemonName(id);
    const { megaForms, toggleForms } =
        getAvailableFormToggles(pokemon, bannedMegaPokemonIds);

    const card = document.createElement("article");
    card.className = "pokemon-slot pokemon-filled drafted-pokemon-card";
    card.dataset.pokemonId = id;

    const summaryArea = document.createElement("div");
    summaryArea.className = "drafted-pokemon-summary";

    const summary = document.createElement("button");
    summary.className = "pokemon-card-toggle pokemon-card-summary";
    summary.type = "button";
    summary.setAttribute("aria-expanded", "false");

    const details = document.createElement("div");
    details.className = "pokemon-details";
    details.hidden = true;
    details.id = `drafted-details-${id}`;
    summary.setAttribute("aria-controls", details.id);

    const formStatus = document.createElement("p");
    formStatus.className = "drafted-pokemon-form-status";
    formStatus.hidden = true;

    const sprite = document.createElement("img");
    sprite.className = "pokemon-sprite";
    sprite.loading = "lazy";
    sprite.decoding = "async";
    sprite.onerror = () => {
        sprite.src = "/assets/images/missingno.png";
        sprite.onerror = null;
    };

    const nameElement = document.createElement("div");
    nameElement.className = "pokemon-slot-name";

    const types = document.createElement("div");
    types.className = "pokemon-types";
    summary.append(sprite, nameElement, types);

    const updateSummary = activePokemon => {
        const activeName = activePokemon?.name || name;
        sprite.src = activePokemon?.sprite || "/assets/images/missingno.png";
        sprite.alt = `${activeName} sprite`;
        nameElement.textContent = activeName;
        types.replaceChildren();

        (activePokemon?.types || []).forEach(type => {
            const badge = document.createElement("span");
            badge.className = `pokemon-type type-${type.name}`;
            badge.textContent =
                type.displayName || formatPokemonName(type.name);
            types.appendChild(badge);
        });
    };

    let activePokemon = pokemon;
    let currentFormIndex = 0;
    updateSummary(activePokemon);

    summary.addEventListener("click", () => {
        const isOpening = details.hidden;
        const grid = card.parentElement;

        if (isOpening && details.dataset.rendered !== "true") {
            details.replaceChildren();
            renderPokemonDetails(
                details,
                activePokemon,
                players,
                getPokemonRole(activePokemon)
            );
            details.dataset.rendered = "true";
        }

        details.hidden = !isOpening;
        card.classList.toggle("expanded", isOpening);
        summary.setAttribute("aria-expanded", String(isOpening));

        if (isOpening) {
            const expandedCards = Array.from(
                grid.querySelectorAll(".pokemon-slot.expanded")
            ).filter(expandedCard => expandedCard !== card);
            const lastExpanded = expandedCards[expandedCards.length - 1];

            if (lastExpanded) {
                lastExpanded.after(card);
            } else {
                grid.prepend(card);
            }

            requestAnimationFrame(() => {
                card.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            });
        } else {
            restoreDraftedPokemonCardOrder(grid);
        }
    });

    summaryArea.appendChild(summary);

    if (toggleForms.length > 0) {
        const formButton = createFormToggleButton(megaForms.length > 0, name);

        formButton.addEventListener("click", async event => {
            event.stopPropagation();
            formButton.disabled = true;
            formStatus.hidden = true;

            const nextFormIndex =
                (currentFormIndex + 1) % (toggleForms.length + 1);

            try {
                const nextPokemon = nextFormIndex === 0
                    ? pokemon
                    : await PokemonAPI.getPokemonForm(
                        toggleForms[nextFormIndex - 1]
                    );

                activePokemon = nextPokemon;
                currentFormIndex = nextFormIndex;
                updateSummary(activePokemon);

                if (!details.hidden) {
                    details.replaceChildren();
                    renderPokemonDetails(
                        details,
                        activePokemon,
                        players,
                        getPokemonRole(activePokemon)
                    );
                    details.dataset.rendered = "true";
                } else {
                    details.dataset.rendered = "false";
                }
            } catch (error) {
                console.error(`Could not load a form for ${id}:`, error);
                formStatus.textContent =
                    `Could not load the alternate form for ${name}.`;
                formStatus.hidden = false;
            } finally {
                formButton.disabled = false;
            }
        });

        summaryArea.appendChild(formButton);
    }

    card.append(summaryArea, formStatus, details);
    return card;
}

function restoreDraftedPokemonCardOrder(grid) {
    const cards = Array.from(grid.children);
    const expandedCards = cards.filter(card =>
        card.classList.contains("expanded")
    );
    const collapsedCards = cards
        .filter(card => !card.classList.contains("expanded"))
        .sort((a, b) =>
            Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex)
        );

    [...expandedCards, ...collapsedCards].forEach(card => {
        grid.appendChild(card);
    });
}

function getAvailableFormToggles(pokemon, bannedMegaPokemonIds) {
    const forms = pokemon?.forms || [];
    const megaForms = forms.filter(form =>
        /-mega(?:-|$)/.test(form.id) &&
        !bannedMegaPokemonIds.has(normalizeMegaFormId(form.id))
    );
    const alternateForms = forms.filter(form =>
        form.api === "aegislash-blade"
    );

    return {
        megaForms,
        toggleForms: [...megaForms, ...alternateForms]
    };
}

function createFormToggleButton(hasMegaForms, pokemonName) {
    const button = document.createElement("button");
    const formType = hasMegaForms ? "Mega Evolution" : "alternate form";

    button.className = "pokemon-mega-toggle";
    button.type = "button";
    button.title = `Toggle ${formType}`;
    button.setAttribute("aria-label", `Toggle ${formType} for ${pokemonName}`);

    const icon = document.createElement("img");
    icon.src = `assets/images/${hasMegaForms ? "mega-icon" : "form-icon"}.png`;
    icon.alt = formType;
    button.appendChild(icon);

    return button;
}

function renderPokemonDetails(container, pokemon, players, role) {
    if (pokemon && hasCompleteStats(pokemon.stats)) {
        const statsHeading = document.createElement("h4");
        statsHeading.textContent = "BASE STATS";
        container.appendChild(statsHeading);

        const stats = document.createElement("div");
        stats.className = "pokemon-stats";
        draftedStatNames.forEach(([key, label]) => {
            stats.appendChild(createStatElement(pokemon.stats[key], label));
        });
        container.appendChild(stats);

        const roleHeading = document.createElement("h4");
        roleHeading.textContent = "ROLE PROFILE";
        container.appendChild(roleHeading);

        const roleDetails = document.createElement("p");
        roleDetails.className = "drafted-pokemon-role-details";
        roleDetails.textContent = role
            ? `${role.battleRole} | ODB ${role.odb.toFixed(1)} (${role.odbRole}) | PSB ${role.psb.toFixed(1)} (${role.psbRole})`
            : "Role information is unavailable.";
        container.appendChild(roleDetails);
    } else {
        const unavailable = document.createElement("p");
        unavailable.textContent =
            "Stat details are not available in the local Pokémon cache.";
        container.appendChild(unavailable);
    }

    if (pokemon) {
        const abilities = pokemon.abilities || [];
        if (abilities.length > 0) {
            const abilitiesHeading = document.createElement("h4");
            abilitiesHeading.textContent = "POSSIBLE ABILITIES";
            container.appendChild(abilitiesHeading);

            const abilityList = document.createElement("div");
            abilityList.className = "pokemon-abilities";
            abilities.forEach(ability => {
                abilityList.appendChild(createAbilityElement(ability));
            });
            container.appendChild(abilityList);
        }

        const smogonLink = document.createElement("a");
        smogonLink.className = "pokemon-smogon-link";
        smogonLink.href =
            `https://www.smogon.com/dex/champions/pokemon/${pokemon.smogon || pokemon.id}/`;
        smogonLink.target = "_blank";
        smogonLink.rel = "noopener noreferrer";
        smogonLink.textContent = "View on Smogon";
        container.appendChild(smogonLink);
    }

    renderDrafters(container, players);
}

function createStatElement(rawValue, label) {
    const numericValue = Number(rawValue);
    const hasValue = Number.isFinite(numericValue);
    const value = hasValue ? numericValue : 0;
    const barWidth = Math.min(100, Math.max(0, (value / 255) * 100));

    const stat = document.createElement("div");
    stat.className = "pokemon-stat";

    const statLabel = document.createElement("div");
    statLabel.className = "pokemon-stat-label";

    const name = document.createElement("span");
    name.textContent = label;

    const score = document.createElement("strong");
    score.textContent = hasValue ? String(value) : "—";
    statLabel.append(name, score);

    const bar = document.createElement("div");
    bar.className = "pokemon-stat-bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", `${label}: ${score.textContent}`);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "255");

    if (hasValue) {
        bar.setAttribute("aria-valuenow", String(value));
    }

    const fill = document.createElement("span");
    fill.style.width = `${barWidth}%`;
    fill.style.backgroundColor = getStatColor(value);
    bar.appendChild(fill);

    stat.append(statLabel, bar);
    return stat;
}

function createAbilityElement(ability) {
    const abilityContainer = document.createElement("div");
    abilityContainer.className = "pokemon-ability-container";

    const button = document.createElement("button");
    button.className = "pokemon-ability-button";
    button.type = "button";
    button.textContent =
        `${ability.displayName || formatPokemonName(ability.name)}` +
        (ability.isHidden ? " (Hidden)" : "");

    const description = document.createElement("div");
    description.className = "pokemon-ability-description";
    description.hidden = true;

    const effect = document.createElement("p");
    effect.className = "ability-full-effect";
    effect.textContent = ability.effect || ability.shortEffect || "";
    description.appendChild(effect);

    button.addEventListener("click", () => {
        description.hidden = !description.hidden;
        button.classList.toggle("active", !description.hidden);
    });

    abilityContainer.append(button, description);
    return abilityContainer;
}

function renderDrafters(container, players) {
    const drafters = document.createElement("div");
    drafters.className = "pokemon-ability-container drafted-pokemon-owners";

    const toggle = document.createElement("button");
    toggle.className = "pokemon-ability-button";
    toggle.type = "button";
    const count = players.length;
    toggle.textContent =
        `Drafted by ${count} trainer${count === 1 ? "" : "s"}`;
    toggle.setAttribute("aria-expanded", "false");

    const ownerList = document.createElement("div");
    ownerList.className =
        "pokemon-ability-description drafted-pokemon-owners-list";
    ownerList.hidden = true;

    const list = document.createElement("ul");
    players.forEach(player => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = `player.html?id=${encodeURIComponent(player.id)}`;
        link.textContent = player.name || player.id;
        item.appendChild(link);
        list.appendChild(item);
    });

    ownerList.appendChild(list);

    toggle.addEventListener("click", () => {
        ownerList.hidden = !ownerList.hidden;
        toggle.classList.toggle("active", !ownerList.hidden);
        toggle.setAttribute("aria-expanded", String(!ownerList.hidden));
    });

    drafters.append(toggle, ownerList);
    container.appendChild(drafters);
}

function getPokemonRole(pokemon) {
    return hasCompleteStats(pokemon?.stats)
        ? calculatePokemonRole(pokemon.stats)
        : null;
}

function hasCompleteStats(stats) {
    return draftedStatNames.every(([key]) =>
        Number.isFinite(Number(stats?.[key]))
    );
}

function getStatColor(value) {
    let lower = draftedStatColorStops[0];
    let upper = draftedStatColorStops[draftedStatColorStops.length - 1];

    for (let index = 0; index < draftedStatColorStops.length - 1; index++) {
        if (value <= draftedStatColorStops[index + 1].value) {
            lower = draftedStatColorStops[index];
            upper = draftedStatColorStops[index + 1];
            break;
        }
    }

    const progress =
        (value - lower.value) / (upper.value - lower.value);
    const rgb = lower.color.map((channel, index) =>
        Math.round(channel + (upper.color[index] - channel) * progress)
    );

    return `rgb(${rgb.join(", ")})`;
}

function formatPokemonName(identifier) {
    return String(identifier)
        .replace(/-/g, " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}