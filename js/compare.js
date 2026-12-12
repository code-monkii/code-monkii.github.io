/*
 * compare.html provides the trainer selectors and two roster containers.
 * Start the page setup after those elements have been parsed by the browser.
 */
document.addEventListener("DOMContentLoaded", initializeComparePage);




// Incremented whenever a selection changes, so an older, slower request
// cannot overwrite the results for the latest pair of trainers.
let activeCompareRequestId = 0;

async function initializeComparePage() {
    // Get the left and right trainer, controls, status
    const leftSelect = document.getElementById("left-trainer-select");
    const rightSelect = document.getElementById("right-trainer-select");
    const controls = document.querySelector(".compare-controls");
    const status = createStatusMessage(controls);

    // Fail clearly if the page markup and this script get out of sync.
    if (!leftSelect || !rightSelect) {
        console.error("The compare page is missing one or more trainer selectors.");
        setStatus(status, "The trainer selectors could not be found.", true);
        return;
    }

    try {
        // Reuse the site's existing data loader instead of fetching players.json
        // directly. It also caches the response for other code on this page.
        const [players, bannedMegaPokemonIds] = await Promise.all([
            DataStore.getPlayers(),
            getBannedMegaPokemonIds()
        ]);

        if (players.length === 0) {
            throw new Error("No trainers were found in players.json.");
        }

        // Both dropdowns use the same trainer list, but store stable IDs as
        // option values so display-name changes do not break comparisons.
        populateTrainerSelect(leftSelect, players);
        populateTrainerSelect(rightSelect, players);

        // Preselect the first trainer when arriving from a player page.
        // Example: compare.html?left=code_monkii
        const leftTrainerId =
            new URLSearchParams(window.location.search).get("left");

        if (players.some(player =>
            player.id.toLowerCase() === leftTrainerId?.toLowerCase()
        )) {
            leftSelect.value = players.find(player =>
                player.id.toLowerCase() === leftTrainerId.toLowerCase()
            ).id;
        }

        // Changing either selection refreshes the comparison automatically.
        const updateComparison = () => {
            compareSelectedTrainers({
                leftSelect,
                rightSelect,
                players,
                bannedMegaPokemonIds,
                status
            });
        };

        leftSelect.addEventListener("change", updateComparison);
        rightSelect.addEventListener("change", updateComparison);

        // Show the prompt for the second trainer, or load immediately when
        // both selections were supplied in the page URL.
        updateComparison();
    } catch (error) {
        // Keep the failure visible instead of leaving empty dropdowns unexplained.
        console.error("Could not initialize the trainer comparison:", error);
        setStatus(status, "Could not load trainers. Please refresh and try again.", true);
    }
}

function createStatusMessage(controls) {
    if (!controls) {
        return null;
    }

    // Add a small live status area without requiring another HTML edit.
    const status = document.createElement("p");
    status.className = "compare-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    controls.after(status);

    return status;
}

function setStatus(status, message, isError = false) {
    if (!status) {
        return;
    }

    status.textContent = message;
    status.classList.toggle("error", isError);
}

function populateTrainerSelect(select, players) {
    players.forEach(player => {
        const option = document.createElement("option");
        option.value = player.id;
        option.textContent = `${player.name || player.id} (@${player.id})`;
        select.appendChild(option);
    });
}

function getComparisonTargets(leftId, rightId, players) {
    const playersById = new Map(
        players.map(player => [player.id, player])
    );

    return {
        leftPlayer: playersById.get(leftId),
        rightPlayer: playersById.get(rightId)
    };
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

function renderTypeCounts(container, countsByType) {
    const overview = document.createElement("div");
    overview.className = "team-overview";

    const heading = document.createElement("h3");
    heading.className = "compare-summary-title";
    heading.textContent = "Defensive Spread";

    const typeList = document.createElement("div");
    typeList.className = "team-overview-list";

    types.forEach(type => {
        const counts = countsByType[type];
        const badge = document.createElement("div");
        badge.className = `team-overview-badge type-${type}`;

        const name = document.createElement("span");
        name.className = "team-overview-type-name";
        name.textContent = `${typeAbbreviations[type]}: ${counts.drafted}`;

        const details = document.createElement("span");
        details.className = "team-overview-counts";

        const weaknesses = document.createElement("span");
        weaknesses.title = "Weaknesses";
        weaknesses.textContent = `W ${counts.weak}`;

        const resistances = document.createElement("span");
        resistances.title = "Resistances";
        resistances.textContent = `R ${counts.resist}`;

        details.append(weaknesses, resistances);
        badge.append(name, details);
        typeList.appendChild(badge);
    });

    overview.append(heading, typeList);
    container.prepend(overview);
}

function getActiveTeam(roster) {
    return roster
        .map(pokemon => pokemon.activePokemon)
        .filter(Boolean);
}


async function compareSelectedTrainers({
    leftSelect,
    rightSelect,
    players,
    bannedMegaPokemonIds,
    status
}) {
    const requestId = ++activeCompareRequestId;

    // Get selected trainers
    const leftId = leftSelect.value;
    const rightId = rightSelect.value;
    const { leftPlayer, rightPlayer } =
        getComparisonTargets(leftId, rightId, players);

    const leftName = document.getElementById("left-trainer-name");
    const rightName = document.getElementById("right-trainer-name");
    const leftRoster = document.getElementById("left-roster");
    const rightRoster = document.getElementById("right-roster");
    const leftRoleName = document.getElementById("left-role-name");
    const rightRoleName = document.getElementById("right-role-name");
    const leftRoleCounts = document.getElementById("left-role-counts");
    const rightRoleCounts = document.getElementById("right-role-counts");
    const leftRoleRoster = document.getElementById("left-role-roster");
    const rightRoleRoster = document.getElementById("right-role-roster");
    const leftOverallName = document.getElementById("left-overall-name");
    const rightOverallName = document.getElementById("right-overall-name");
    const leftOverallCounts = document.getElementById("left-overall-counts");
    const rightOverallCounts = document.getElementById("right-overall-counts");
    const leftDefensiveName = document.getElementById("left-defensive-name");
    const rightDefensiveName = document.getElementById("right-defensive-name");
    const leftDefensiveRoster = document.getElementById("left-defensive-roster");
    const rightDefensiveRoster = document.getElementById("right-defensive-roster");
    if (
        !leftName || !rightName || !leftRoster || !rightRoster ||
        !leftRoleName || !rightRoleName ||
        !leftRoleCounts || !rightRoleCounts ||
        !leftRoleRoster || !rightRoleRoster ||
        !leftOverallName || !rightOverallName ||
        !leftOverallCounts || !rightOverallCounts ||
        !leftDefensiveName || !rightDefensiveName ||
        !leftDefensiveRoster || !rightDefensiveRoster
    ) {
        setStatus(status, "The roster display areas could not be found.", true);
        return;
    }

    // Clear old results immediately so they cannot be mistaken for the new
    // selection while its Pokémon data is loading.
    renderTrainerHeading(leftName, leftPlayer, "First trainer");
    renderTrainerHeading(rightName, rightPlayer, "Second trainer");
    renderTrainerHeading(leftRoleName, leftPlayer, "First trainer");
    renderTrainerHeading(rightRoleName, rightPlayer, "Second trainer");
    renderTrainerHeading(leftOverallName, leftPlayer, "First trainer");
    renderTrainerHeading(rightOverallName, rightPlayer, "Second trainer");
    renderTrainerHeading(leftDefensiveName, leftPlayer, "First trainer");
    renderTrainerHeading(rightDefensiveName, rightPlayer, "Second trainer");
    leftRoster.textContent = leftId
        ? "Choose a second trainer to compare."
        : "Select a trainer to see their roster.";
    rightRoster.textContent = rightId
        ? "Choose a different first trainer to compare."
        : "Select a trainer to see their roster.";
    leftRoleCounts.textContent = leftId
        ? "Choose a second trainer to compare."
        : "Select a trainer to see their role distribution.";
    rightRoleCounts.textContent = rightId
        ? "Choose a different first trainer to compare."
        : "Select a trainer to see their role distribution.";
    leftRoleRoster.textContent = "";
    rightRoleRoster.textContent = "";
    leftOverallCounts.textContent = leftId
        ? "Choose a second trainer to compare."
        : "Select a trainer to see their overall summary.";
    rightOverallCounts.textContent = rightId
        ? "Choose a different first trainer to compare."
        : "Select a trainer to see their overall summary.";
    leftDefensiveRoster.textContent = leftId
        ? "Choose a second trainer to compare."
        : "Select a trainer to see their defensive typings.";

    rightDefensiveRoster.textContent = rightId
        ? "Choose a different first trainer to compare."
        : "Select a trainer to see their defensive typings.";

    // Wait until both dropdowns have a value before comparing.
    if (!leftId || !rightId) {
        setStatus(status, "");
        return;
    }

    if (leftId === rightId) {
        setStatus(status, "Choose two different trainers to compare.", true);
        return;
    }

    if (!leftPlayer || !rightPlayer) {
        setStatus(status, "Could not find one of the selected trainers.", true);
        return;
    }

    leftRoster.textContent = "Loading roster...";
    rightRoster.textContent = "Loading roster...";
    leftRoleCounts.textContent = "Calculating role distribution...";
    rightRoleCounts.textContent = "Calculating role distribution...";
    leftRoleRoster.textContent = "Loading Pokémon roles...";
    rightRoleRoster.textContent = "Loading Pokémon roles...";
    leftOverallCounts.textContent = "Calculating role distribution...";
    rightOverallCounts.textContent = "Calculating role distribution...";
    leftDefensiveRoster.textContent = "Loading defensive typings...";
    rightDefensiveRoster.textContent = "Loading defensive typings...";
    setStatus(status, "Loading both rosters...");

    try {
        // Load both teams together so their results appear at the same time.
        await Promise.all([
            renderSpeedRoster(
                leftPlayer,
                bannedMegaPokemonIds,
                leftRoster,
                leftRoleCounts,
                leftRoleRoster,
                leftOverallCounts,
                leftDefensiveRoster,
                requestId,
                status
            ),
            renderSpeedRoster(
                rightPlayer,
                bannedMegaPokemonIds,
                rightRoster,
                rightRoleCounts,
                rightRoleRoster,
                rightOverallCounts,
                rightDefensiveRoster,
                requestId,
                status
            )
        ]);

        // Ignore status updates from an older selection while newer data loads.
        if (requestId !== activeCompareRequestId) {
            return;
        }

        setStatus(status, "");
    } catch (error) {
        if (requestId !== activeCompareRequestId) {
            return;
        }

        console.error("Could not compare the selected trainers:", error);
        leftRoleCounts.textContent = "Could not calculate role distribution.";
        rightRoleCounts.textContent = "Could not calculate role distribution.";
        leftOverallCounts.textContent = "Could not calculate role distribution.";
        rightOverallCounts.textContent = "Could not calculate role distribution.";
        leftRoleRoster.textContent = "";
        rightRoleRoster.textContent = "";
        setStatus(status, "Could not load both rosters. Please try again.", true);
    }
}

function renderTrainerHeading(heading, player, fallbackName) {
    heading.innerHTML = "";

    if (!player) {
        heading.textContent = fallbackName;
        return;
    }

    // Trainer sprite filenames are stored on each player in players.json.
    if (player.sprite) {
        const sprite = document.createElement("img");
        sprite.className = "compare-player-sprite";
        sprite.src = `assets/images/sprites/trainers/${player.sprite}`;
        sprite.alt = "";
        sprite.onerror = () => {
            sprite.hidden = true;
        };
        heading.appendChild(sprite);
    }

    const name = document.createElement("span");
    name.textContent = player.name || player.id;
    heading.appendChild(name);
}

async function renderSpeedRoster(
    player,
    bannedMegaPokemonIds,
    container,
    roleCountsContainer,
    roleRosterContainer,
    overallCountsContainer,
    defensiveRosterContainer,
    requestId,
    status
) {
    const pokemonIds = (player.team || []).slice(0, 10);

    if (pokemonIds.length === 0) {
        container.textContent = "This trainer has no Pokémon listed.";
        roleCountsContainer.textContent = "This trainer has no Pokémon to classify.";
        roleRosterContainer.textContent = "";
        defensiveRosterContainer.textContent = "This trainer has no Pokémon listed.";
        defensiveRosterContainer.textContent = "";
        renderOverviewRoleCounts(overallCountsContainer, []);
        renderTypeCounts(overallCountsContainer, TypeChart.getTypeCounts([]));
        return;
    }

    // Load base stats, types, sprites, and available forms through the same
    // Pokémon API/cache used by the player pages.
    const roster = await Promise.all(
        pokemonIds.map(async pokemonId => {
            try {
                return {
                    id: pokemonId,
                    basePokemon: await PokemonAPI.getPokemonWithForms(pokemonId),
                    formIndex: 0,
                    row: null,
                    speed: null
                };
            } catch (error) {
                console.error(`Could not load ${pokemonId} for ${player.id}:`, error);

                return {
                    id: pokemonId,
                    basePokemon: null,
                    formIndex: 0,
                    row: null,
                    speed: null
                };
            }
        })
    );

    // A user may change a selection before network requests finish.
    // Do not let those stale results replace the current comparison.
    if (requestId !== activeCompareRequestId) {
        return;
    }

    const list = document.createElement("ol");
    list.className = "compare-speed-list";

    roster.forEach(pokemon => {
        pokemon.forms = (pokemon.basePokemon?.forms || []).filter(form =>
            /-mega(?:-|$)/.test(form.id) &&
            !bannedMegaPokemonIds.has(normalizeMegaFormId(form.id))
        );

        pokemon.activePokemon = pokemon.basePokemon;
        pokemon.row = createPokemonRow(
            pokemon,
            list,
            roster,
            status,
            requestId,
            roleCountsContainer,
            overallCountsContainer
        );
        list.appendChild(pokemon.row);
    });
    // Sort the roster by base Speed and update each Pokémon's tier number.
    // Replace the loading text with the sorted list of Pokémon rows.
    sortAndUpdateRoster(roster, list);

    container.replaceChildren(list);

    renderRoleRoster(
        roster,
        roleCountsContainer,
        roleRosterContainer,
        overallCountsContainer,
        list,
        status,
        requestId
    );

    renderTypeCounts(
        overallCountsContainer,
        TypeChart.getTypeCounts(getActiveTeam(roster))
    );

    renderDefensiveRoster(
        roster,
        defensiveRosterContainer,
        list,
        roleCountsContainer,
        overallCountsContainer,
        status,
        requestId
    );
}

function renderDefensiveRoster(
    roster,
    container,
    speedList,
    roleCountsContainer,
    overallCountsContainer,
    status,
    requestId
) {
    const list = document.createElement("ol");
    list.className = "compare-defensive-list";

    roster.forEach(pokemon => {
        const row = document.createElement("li");
        row.className = "compare-defensive-row";

        // Pokémon identity
        const details = document.createElement("div");
        details.className = "compare-pokemon-info";

        const sprite = document.createElement("img");
        sprite.className = "compare-pokemon-sprite";
        sprite.alt = "";
        sprite.onerror = () => {
            sprite.src = "assets/images/missingno.png";
            sprite.onerror = null;
        };

        const text = document.createElement("div");
        text.className = "compare-pokemon-text";

        const name = document.createElement("span");
        name.className = "compare-speed-name";

        const nameLine = document.createElement("span");
        nameLine.className = "compare-defensive-name-line";
        nameLine.appendChild(name);

        const typeList = document.createElement("span");
        typeList.className = "pokemon-types compare-pokemon-types";

        text.append(nameLine, typeList);
        details.append(sprite, text);

        // Matchup details
        const matchups = document.createElement("div");
        matchups.className = "compare-defensive-matchups";

        const weaknesses = document.createElement("div");
        weaknesses.className = "compare-defensive-group";

        const resistances = document.createElement("div");
        resistances.className = "compare-defensive-group";

        const immunities = document.createElement("div");
        immunities.className = "compare-defensive-group";

        matchups.append(weaknesses, resistances, immunities);

        row.append(details, matchups);

        // Store the elements on the shared Pokémon object.
        pokemon.defensiveElements = {
            sprite,
            name,
            nameLine,
            tooltipRequestId: 0,
            types: typeList,
            weaknesses,
            resistances,
            immunities
        };

        updatePokemonDefensiveRow(pokemon);

        // Use the same Mega button system as the other sections.
        if (pokemon.forms.length > 0) {
            const megaButton = createMegaToggleButton(pokemon);

            pokemon.megaButtons = pokemon.megaButtons || [];
            pokemon.megaButtons.push(megaButton);

            megaButton.addEventListener("click", () =>
                togglePokemonForm(
                    pokemon,
                    roster,
                    speedList,
                    status,
                    requestId,
                    roleCountsContainer,
                    overallCountsContainer
                )
            );

            row.appendChild(megaButton);
        }

        list.appendChild(row);
    });

    container.replaceChildren(list);
}


function updatePokemonDefensiveRow(pokemon) {
    const elements = pokemon.defensiveElements;

    if (!elements) {
        return;
    }

    const activePokemon = pokemon.activePokemon;
    const name = activePokemon?.name || formatPokemonName(pokemon.id);
    const defendingTypes = (activePokemon?.types || [])
        .map(type => type.name);

    // Update Pokémon identity.
    elements.name.textContent = name;
    elements.nameLine
        .querySelector(".ability-tooltip-trigger")
        ?.remove();

    const tooltipRequestId = ++elements.tooltipRequestId;
    DefensiveChart.createAbilityTooltip(activePokemon)
        .then(tooltip => {
            if (
                tooltipRequestId !== elements.tooltipRequestId ||
                !elements.nameLine.isConnected
            ) {
                return;
            }

            if (tooltip) {
                elements.nameLine.appendChild(tooltip);
            }
        })
        .catch(error => {
            console.error(
                `Could not create an ability tooltip for ${name}:`,
                error
            );
        });

    elements.sprite.alt = `${name} sprite`;
    elements.sprite.src =
        activePokemon?.sprite || "assets/images/missingno.png";

    elements.types.replaceChildren();

    (activePokemon?.types || []).forEach(type => {
        const badge = document.createElement("span");
        badge.className = `pokemon-type type-${type.name}`;
        badge.textContent = type.displayName;
        elements.types.appendChild(badge);
    });

    // Calculate defensive matchups against every attacking type.
    const weaknesses = [];
    const resistances = [];
    const immunities = [];

    types.forEach(attackingType => {
        const multiplier = TypeChart.getMultiplier(
            attackingType,
            defendingTypes
        );

        if (multiplier === 0) {
            immunities.push(attackingType);
        } else if (multiplier > 1) {
            weaknesses.push({
                type: attackingType,
                multiplier
            });
        } else if (multiplier < 1) {
            resistances.push({
                type: attackingType,
                multiplier
            });
        }
    });

    // Sort strongest weaknesses first (4x, then 2x)
    weaknesses.sort((a, b) => b.multiplier - a.multiplier);

    // Sort best resistances first (¼x, then ½x)
    resistances.sort((a, b) => a.multiplier - b.multiplier);

    // Helper to create a matchup group.
    function renderMatchupGroup(container, headingText, matchups) {
        container.replaceChildren();

        // Don't render anything if there are no matchups.
        if (matchups.length === 0) {
            container.hidden = true;
            return;
        }

        container.hidden = false;

        const heading = document.createElement("span");
        heading.className = "compare-defensive-group-title";
        heading.textContent = headingText;

        const badges = document.createElement("div");
        badges.className = "compare-defensive-badges";

        matchups.forEach(matchup => {
            const type = typeof matchup === "string"
                ? matchup
                : matchup.type;

            const multiplier = typeof matchup === "string"
                ? 0
                : matchup.multiplier;

            const badge = document.createElement("span");
            badge.className = `pokemon-type type-${type}`;

            let multiplierText = "0×";

            if (multiplier === 4) {
                multiplierText = "4×";
            } else if (multiplier === 2) {
                multiplierText = "2×";
            } else if (multiplier === 0.5) {
                multiplierText = "½×";
            } else if (multiplier === 0.25) {
                multiplierText = "¼×";
            }

            badge.textContent =
                `${typeAbbreviations[type]} ${multiplierText}`;

            badges.appendChild(badge);
        });

        container.append(heading, badges);
    }

    renderMatchupGroup(
        elements.weaknesses,
        `Weaknesses (${weaknesses.length})`,
        weaknesses
    );

    renderMatchupGroup(
        elements.resistances,
        `Resistances (${resistances.length})`,
        resistances
    );

    renderMatchupGroup(
        elements.immunities,
        `Immunities (${immunities.length})`,
        immunities
    );
}

function createPokemonRow(
    pokemon,
    list,
    roster,
    status,
    requestId,
    roleCountsContainer,
    overallCountsContainer
) {
    const row = document.createElement("li");
    row.className = "compare-speed-row";

    const tier = document.createElement("span");
    tier.className = "compare-speed-tier";

    const details = document.createElement("div");
    details.className = "compare-pokemon-info";

    const sprite = document.createElement("img");
    sprite.className = "compare-pokemon-sprite";
    sprite.alt = "";
    sprite.onerror = () => {
        sprite.src = "assets/images/missingno.png";
        sprite.onerror = null;
    };

    const text = document.createElement("div");
    text.className = "compare-pokemon-text";

    const name = document.createElement("span");
    name.className = "compare-speed-name";

    const types = document.createElement("span");
    types.className = "pokemon-types compare-pokemon-types";

    text.appendChild(name);
    text.appendChild(types);
    details.appendChild(sprite);
    details.appendChild(text);

    const speed = document.createElement("span");
    speed.className = "compare-speed-value";

    row.appendChild(tier);
    row.appendChild(details);
    row.appendChild(speed);

    if (pokemon.forms.length > 0) {
        const megaButton = createMegaToggleButton(pokemon);
        pokemon.megaButtons = pokemon.megaButtons || [];
        pokemon.megaButtons.push(megaButton);
        megaButton.addEventListener("click", () =>
            togglePokemonForm(
                pokemon,
                roster,
                list,
                status,
                requestId,
                roleCountsContainer,
                overallCountsContainer
            )
        );

        row.appendChild(megaButton);
    }

    pokemon.row = row;
    pokemon.tierElement = tier;
    pokemon.spriteElement = sprite;
    pokemon.nameElement = name;
    pokemon.typesElement = types;
    pokemon.speedElement = speed;
    updatePokemonRow(pokemon);

    return row;
}

function createMegaToggleButton(pokemon) {
    const megaButton = document.createElement("button");
    megaButton.className = "pokemon-mega-toggle";
    megaButton.type = "button";
    megaButton.title = "Toggle Mega Evolution";
    megaButton.setAttribute(
        "aria-label",
        `Toggle Mega Evolution for ${pokemon.basePokemon.name}`
    );

    const icon = document.createElement("img");
    icon.src = "assets/images/mega-icon.png";
    icon.alt = "";
    megaButton.appendChild(icon);

    return megaButton;
}

async function togglePokemonForm(
    pokemon,
    roster,
    speedList,
    status,
    requestId,
    roleCountsContainer,
    overallCountsContainer
) {
    const megaButtons = pokemon.megaButtons || [];
    if (megaButtons.some(button => button.disabled)) {
        return;
    }

    megaButtons.forEach(button => {
        button.disabled = true;
    });

    const nextFormIndex =
        (pokemon.formIndex + 1) % (pokemon.forms.length + 1);

    try {
        // Form index 0 is the base Pokémon; later indexes are its Megas.
        pokemon.activePokemon = nextFormIndex === 0
            ? pokemon.basePokemon
            : await PokemonAPI.getPokemonForm(
                pokemon.forms[nextFormIndex - 1]
            );

        if (requestId !== activeCompareRequestId) {
            return;
        }

        pokemon.formIndex = nextFormIndex;

        updatePokemonRow(pokemon);
        updatePokemonDefensiveRow(pokemon);
        sortAndUpdateRoster(roster, speedList);
        updatePokemonRoleRow(pokemon);
        renderBattleRoleCounts(roleCountsContainer, roster);
        renderOverviewRoleCounts(overallCountsContainer, roster);
        renderTypeCounts(
            overallCountsContainer,
            TypeChart.getTypeCounts(getActiveTeam(roster))
        );
    } catch (error) {
        console.error(`Could not load a Mega form for ${pokemon.id}:`, error);
        if (requestId === activeCompareRequestId) {
            setStatus(status, `Could not load the Mega form for ${pokemon.id}.`, true);
        }
    } finally {
        megaButtons.forEach(button => {
            button.disabled = false;
        });
    }
}

function updatePokemonRow(pokemon) {
    const activePokemon = pokemon.activePokemon;
    const fallbackName = formatPokemonName(pokemon.id);
    const name = activePokemon?.name || fallbackName;

    pokemon.nameElement.textContent = name;
    pokemon.spriteElement.alt = `${name} sprite`;
    pokemon.spriteElement.src =
        activePokemon?.sprite || "assets/images/missingno.png";

    pokemon.typesElement.innerHTML = "";
    (activePokemon?.types || []).forEach(type => {
        const badge = document.createElement("span");
        badge.className = `pokemon-type type-${type.name}`;
        badge.textContent = type.displayName;
        pokemon.typesElement.appendChild(badge);
    });

    const speed = Number(activePokemon?.stats?.speed);
    pokemon.speed = Number.isFinite(speed) ? speed : null;
}

function sortAndUpdateRoster(roster, list) {
    // Sorting uses the active form, so choosing a Mega also updates its Speed tier.
    const sortedRoster = [...roster].sort((a, b) => {
        if (a.speed === null) return b.speed === null ? 0 : 1;
        if (b.speed === null) return -1;
        return b.speed - a.speed ||
            (a.activePokemon?.name || a.id).localeCompare(b.activePokemon?.name || b.id);
    });

    let currentTier = 0;
    let previousSpeed = null;

    sortedRoster.forEach((pokemon, index) => {
        if (pokemon.speed === null) {
            pokemon.tierElement.textContent = "—";
            pokemon.speedElement.textContent = "Speed unavailable";
        } else {
            // Equal base-Speed values share a tier number.
            if (pokemon.speed !== previousSpeed) {
                currentTier = index + 1;
            }

            pokemon.tierElement.textContent = `Tier ${currentTier}`;
            pokemon.speedElement.textContent = `Base Speed: ${pokemon.speed}`;
            previousSpeed = pokemon.speed;
        }

        list.appendChild(pokemon.row);
    });
}

function formatPokemonName(identifier) {
    return identifier
        .replace(/-/g, " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function renderRoleRoster(
    roster,
    countsContainer,
    rosterContainer,
    overallCountsContainer,
    speedList,
    status,
    requestId
) {
    const list = document.createElement("ol");
    list.className = "compare-role-list";

    roster.forEach(pokemon => {
        const row = document.createElement("li");
        row.className = "compare-role-row";

        const details = document.createElement("div");
        details.className = "compare-pokemon-info";

        const sprite = document.createElement("img");
        sprite.className = "compare-pokemon-sprite";
        sprite.alt = "";
        sprite.onerror = () => {
            sprite.src = "assets/images/missingno.png";
            sprite.onerror = null;
        };

        const text = document.createElement("div");
        text.className = "compare-pokemon-text";

        const name = document.createElement("span");
        name.className = "compare-speed-name";

        const types = document.createElement("span");
        types.className = "pokemon-types compare-pokemon-types";

        const role = document.createElement("span");
        role.className = "compare-role-value";

        const scores = document.createElement("span");
        scores.className = "compare-role-scores";

        text.appendChild(name);
        text.appendChild(types);
        text.appendChild(role);
        text.appendChild(scores);
        details.appendChild(sprite);
        details.appendChild(text);
        row.appendChild(details);
        list.appendChild(row);

        pokemon.roleNameElement = name;
        pokemon.roleTypesElement = types;
        pokemon.roleElement = role;
        pokemon.roleScoresElement = scores;
        pokemon.roleSpriteElement = sprite;
        updatePokemonRoleRow(pokemon);

        if (pokemon.forms.length > 0) {
            const megaButton = createMegaToggleButton(pokemon);
            pokemon.megaButtons = pokemon.megaButtons || [];
            pokemon.megaButtons.push(megaButton);
            megaButton.addEventListener("click", () =>
                togglePokemonForm(
                    pokemon,
                    roster,
                    speedList,
                    status,
                    requestId,
                    countsContainer,
                    overallCountsContainer
                )
            );
            row.appendChild(megaButton);
        }
    });

    rosterContainer.replaceChildren(list);
    renderBattleRoleCounts(countsContainer, roster);
    renderOverviewRoleCounts(overallCountsContainer, roster);
}

function updatePokemonRoleRow(pokemon) {
    const activePokemon = pokemon.activePokemon;
    const name = activePokemon?.name || formatPokemonName(pokemon.id);
    const role = activePokemon?.stats
        ? calculatePokemonRole(activePokemon.stats)
        : null;

    pokemon.role = role;
    pokemon.roleNameElement.textContent = name;
    pokemon.roleSpriteElement.alt = `${name} sprite`;
    pokemon.roleSpriteElement.src =
        activePokemon?.sprite || "assets/images/missingno.png";

    pokemon.roleTypesElement.replaceChildren();
    (activePokemon?.types || []).forEach(type => {
        const badge = document.createElement("span");
        badge.className = `pokemon-type type-${type.name}`;
        badge.textContent = type.displayName;
        pokemon.roleTypesElement.appendChild(badge);
    });

    pokemon.roleElement.textContent = role?.battleRole || "";
    pokemon.roleScoresElement.textContent = role
        ? `ODB ${role.odb.toFixed(1)}: ${role.odbRole} | PSB ${role.psb.toFixed(1)}: ${role.psbRole}`
        : "";
}


// Battle Roles
const battleRoles = [
    "Balanced",
    "Physical Wall",
    "Special Wall",
    "Mixed Wall",
    "Balanced Physical",
    "Balanced Special",
    "Physical Sweeper",
    "Special Sweeper",
    "Mixed Sweeper"
];

function countBattleRoles(roster) {
    // Initialize counts for each battle role to zero
    const counts = Object.fromEntries(
        battleRoles.map(role => [role, 0])
    );

    roster.forEach(pokemon => {
        const battleRole = pokemon.role?.battleRole;
        if (Object.prototype.hasOwnProperty.call(counts, battleRole)) {
            counts[battleRole]++;
        }
    });

    return counts;
}

// Display the counts of each battle role in the provided container
function renderBattleRoleCounts(container, roster, headingText = null) {
    const counts = countBattleRoles(roster);
    const list = document.createElement("ul");

    battleRoles.forEach(role => {
        const item = document.createElement("li");
        item.textContent = `${role}: ${counts[role]}`;
        item.className = "compare-role-count";
        list.appendChild(item);
    });

    if (headingText) {
        const heading = document.createElement("h3");
        heading.className = "compare-summary-title";
        heading.textContent = headingText;
        container.replaceChildren(heading, list);
        return;
    }

    container.replaceChildren(list);
}

function countSpeedRoles(roster) {
    const counts = Object.fromEntries(
        speedRanges.map(({ role }) => [role, 0])
    );

    roster.forEach(pokemon => {
        const speedValue = pokemon.activePokemon?.stats?.speed;
        if (speedValue === null || speedValue === undefined) {
            return;
        }

        const speed = Number(speedValue);
        if (!Number.isFinite(speed)) {
            return;
        }

        const role = calculateSpeedRole(speed)?.role;
        if (Object.prototype.hasOwnProperty.call(counts, role)) {
            counts[role]++;
        }
    });

    return counts;
}

function renderOverviewRoleCounts(container, roster) {
    renderBattleRoleCounts(container, roster, "Role Spread");

    const counts = countSpeedRoles(roster);
    const heading = document.createElement("h3");
    heading.className = "compare-summary-title";
    heading.textContent = "Speed Role Spread";

    const list = document.createElement("ul");
    speedRanges.forEach(({ role }) => {
        const item = document.createElement("li");
        item.textContent = `${role}: ${counts[role]}`;
        item.className = "compare-role-count";
        list.appendChild(item);
    });

    container.append(heading, list);
}

