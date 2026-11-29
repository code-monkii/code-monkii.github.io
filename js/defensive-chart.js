const DefensiveChart = (() => {

    const ATTACKING_TYPES = [
        "normal", "fire", "water", "electric", "grass", "ice",
        "fighting", "poison", "ground", "flying", "psychic", "bug",
        "rock", "ghost", "dragon", "dark", "steel", "fairy"
    ];

    const TYPE_ABBREVIATIONS = {
        normal: "NRM", fire: "FIR", water: "WTR", electric: "ELE",
        grass: "GRS", ice: "ICE", fighting: "FGT", poison: "PSN",
        ground: "GRN", flying: "FLY", psychic: "PSY", bug: "BUG",
        rock: "RCK", ghost: "GHO", dragon: "DRA", dark: "DRK",
        steel: "STL", fairy: "FAI"
    };

    function formatType(type) {
        return type.charAt(0).toUpperCase() + type.slice(1);
    }

    function createSprite(pokemon, previousSprite = null) {
        const sprite = document.createElement("img");

        sprite.className = "type-chart-sprite";
        sprite.alt = pokemon.name;
        sprite.src = previousSprite && !previousSprite.includes("missingno")
            ? previousSprite
            : pokemon.sprite || "assets/images/missingno.png";

        return sprite;
    }

    function render(options) {
        const {
            container,
            toggleButton = null,
            team = [],
            megaControllers = [],
            spriteFactory = createSprite,
            scrollState = { left: 0 },
            hiddenPokemonIds = new Set(),
            onVisibilityChange = null
        } = options;

        if (!container) return;

        const visibleEntries = team
            .map((pokemon, index) => ({
                pokemon,
                controller: megaControllers[index]
            }))
            .filter(entry =>
                !hiddenPokemonIds.has(String(entry.pokemon.id).toLowerCase())
            );

        const existingWrapper = container.querySelector(".type-chart-wrapper");

        if (existingWrapper?.scrollLeft > 0) {
            scrollState.left = existingWrapper.scrollLeft;
        }

        const previousScrollLeft = scrollState.left;

        const previousChartSprites = Array.from(
            container.querySelectorAll(".type-chart-pokemon-heading img"),
            image => image.src
        );

        const table = document.createElement("table");
        table.className = "type-chart-table";

        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");
        const typeHeading = document.createElement("th");

        typeHeading.textContent = "ATTACKING TYPE";
        headerRow.appendChild(typeHeading);

        visibleEntries.forEach(({ pokemon, controller: megaController }, chartIndex) => {
            const heading = document.createElement("th");
            heading.className = "type-chart-pokemon-heading";

            const sprite = spriteFactory(
                pokemon,
                previousChartSprites[chartIndex] || null
            );

            heading.appendChild(sprite);

            const minimizeButton = document.createElement("button");
            minimizeButton.className = "type-chart-minimize-toggle";
            minimizeButton.type = "button";
            minimizeButton.textContent = "x";
            minimizeButton.title = `Hide ${pokemon.name} from chart`;
            minimizeButton.setAttribute("aria-label", `Hide ${pokemon.name} from chart`);

            minimizeButton.addEventListener("click", event => {
                event.stopPropagation();

                hiddenPokemonIds.add(String(pokemon.id).toLowerCase());

                if (typeof onVisibilityChange === "function") {
                    onVisibilityChange();
                }
            });

            heading.appendChild(minimizeButton);

            if (megaController) {
                const megaButton = document.createElement("button");
                megaButton.className = "type-chart-mega-toggle";
                megaButton.type = "button";
                megaButton.title = `Toggle Mega Evolution for ${pokemon.name}`;
                megaButton.setAttribute("aria-label", `Toggle Mega Evolution for ${pokemon.name}`);
                megaButton.innerHTML = `<img src="assets/images/mega-icon.png" alt="">`;

                megaButton.addEventListener("click", async event => {
                    event.stopPropagation();

                    const chartWrapper = megaButton.closest(".type-chart-wrapper");
                    if (chartWrapper) {
                        scrollState.left = chartWrapper.scrollLeft;
                    }

                    megaButton.disabled = true;

                    try {
                        await megaController.toggle();
                    } finally {
                        megaButton.disabled = false;
                    }
                });

                heading.appendChild(megaButton);
            }

            headerRow.appendChild(heading);
        });

        thead.appendChild(headerRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");

        ATTACKING_TYPES.forEach(attackingType => {
            const row = document.createElement("tr");
            const typeCell = document.createElement("th");

            typeCell.className = `type-chart-type type-${attackingType}`;

            const fullTypeName = document.createElement("span");
            fullTypeName.className = "type-chart-full-name";
            fullTypeName.textContent = formatType(attackingType);

            const shortTypeName = document.createElement("span");
            shortTypeName.className = "type-chart-short-name";
            shortTypeName.textContent = TYPE_ABBREVIATIONS[attackingType];

            typeCell.append(fullTypeName, shortTypeName);
            row.appendChild(typeCell);

            visibleEntries.forEach(({ pokemon }) => {
                const defendingTypes = pokemon.types.map(type => type.name);
                const multiplier = TypeChart.getMultiplier(
                    attackingType,
                    defendingTypes
                );

                const cell = document.createElement("td");
                const value = document.createElement("span");

                value.className = "type-chart-cell";

                if (multiplier === 0) {
                    value.textContent = "0×";
                    value.classList.add("effectiveness-immune");
                    cell.classList.add("effectiveness-immune");
                } else if (multiplier < 1) {
                    value.textContent = `${multiplier}×`;
                    value.classList.add("effectiveness-resist");
                    cell.classList.add("effectiveness-resist");
                } else if (multiplier > 1) {
                    value.textContent = `${multiplier}×`;
                    value.classList.add("effectiveness-weak");
                    cell.classList.add("effectiveness-weak");
                } else {
                    value.textContent = "1×";
                    value.classList.add("effectiveness-neutral");
                    cell.classList.add("effectiveness-neutral");
                }

                cell.appendChild(value);
                row.appendChild(cell);
            });

            tbody.appendChild(row);
        });

        table.appendChild(tbody);

        container.querySelector(".type-chart-hidden-controls")?.remove();

        if (hiddenPokemonIds.size > 0) {
            const hiddenControls = document.createElement("div");
            hiddenControls.className = "type-chart-hidden-controls";

            const hiddenLabel = document.createElement("span");
            hiddenLabel.textContent = "HIDDEN:";
            hiddenControls.appendChild(hiddenLabel);

            team
                .filter(pokemon => hiddenPokemonIds.has(String(pokemon.id).toLowerCase()))
                .forEach(pokemon => {
                    const restoreButton = document.createElement("button");
                    restoreButton.type = "button";
                    restoreButton.className = "type-chart-hidden-button";
                    restoreButton.textContent = `+ ${pokemon.name}`;
                    restoreButton.title = `Show ${pokemon.name} in chart`;

                    restoreButton.addEventListener("click", () => {
                        hiddenPokemonIds.delete(String(pokemon.id).toLowerCase());

                        if (typeof onVisibilityChange === "function") {
                            onVisibilityChange();
                        }
                    });

                    hiddenControls.appendChild(restoreButton);
                });

            container.insertBefore(hiddenControls, existingWrapper || container.firstChild);
        }

        const wrapper = existingWrapper || document.createElement("div");
        wrapper.className = "type-chart-wrapper";
        wrapper.replaceChildren(table);

        if (!existingWrapper) {
            container.replaceChildren(wrapper);
        }

        wrapper.dataset.restoring = "true";

        const restorePosition = () => {
            wrapper.scrollLeft = previousScrollLeft;
            scrollState.left = previousScrollLeft;
        };

        wrapper.addEventListener("scroll", () => {
            if (wrapper.dataset.restoring !== "true") {
                scrollState.left = wrapper.scrollLeft;
            }
        }, { passive: true });

        restorePosition();

        requestAnimationFrame(() => {
            restorePosition();

            requestAnimationFrame(() => {
                restorePosition();

                window.setTimeout(() => {
                    restorePosition();
                    delete wrapper.dataset.restoring;
                }, 100);
            });
        });

        if (toggleButton) {
            toggleButton.onclick = () => {
                const isHidden = container.hidden;
                container.hidden = !isHidden;

                toggleButton.textContent = isHidden
                    ? "HIDE DEFENSIVE TYPE CHART"
                    : "VIEW DEFENSIVE TYPE CHART";
            };
        }

        return wrapper;
    }

    return {
        types: ATTACKING_TYPES,
        render
    };

})();
