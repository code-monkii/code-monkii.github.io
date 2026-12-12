
/* =========================
   LOAD REPLAYS
========================= */

async function loadReplays() {
    const container = document.getElementById("replays-container");

    if (!container) return;

    try {
        const [playersResponse, replaysResponse] = await Promise.all([
            fetch("data/players.json"),
            fetch("data/replays.json")
        ]);

        if (!playersResponse.ok || !replaysResponse.ok) {
            throw new Error("Could not load replay data.");
        }

        const playersData = await playersResponse.json();
        const replaysData = await replaysResponse.json();

        renderReplays(
            playersData.players,
            replaysData.replays,
            container
        );

    } catch (error) {
        console.error("Could not load replays:", error);
        container.innerHTML =
            '<p class="loading">Could not load the replays.</p>';
    }
}


/* =========================
   RENDER TRAINER CARDS
========================= */

function renderReplays(players, replays, container) {
    container.innerHTML = "";

    const cardsByPlayerId = new Map();
    const restorePlayerOrder = () => {
        players.forEach(player => {
            const playerCard = cardsByPlayerId.get(player.id);
            if (playerCard) {
                container.appendChild(playerCard);
            }
        });
    };

    players.forEach(player => {
        const card = document.createElement("article");
        card.className = "player-card schedule-card";

        // Card header
        const header = document.createElement("button");
        header.className = "schedule-card-header";
        header.type = "button";
        header.setAttribute("aria-expanded", "false");

        // Trainer sprite
        const sprite = document.createElement("img");
        sprite.className = "player-sprite";
        sprite.src =
            `assets/images/sprites/trainers/${player.sprite}`;
        sprite.alt = "";

        // Trainer name
        const name = document.createElement("span");
        name.className = "player-name";
        name.textContent = player.name;

        // Replay count
        const playerReplays = replays.filter(replay =>
            replay.players.some(id =>
                id.toLowerCase() === player.id.toLowerCase()
            )
        );

        const replayCount = document.createElement("span");
        replayCount.className = "replay-count";
        replayCount.textContent =
            `${playerReplays.length} ${playerReplays.length === 1 ? "replay" : "replays"}`;

        // Expand indicator
        const arrow = document.createElement("span");
        arrow.className = "schedule-arrow";
        arrow.textContent = "+";

        header.appendChild(sprite);
        header.appendChild(name);
        header.appendChild(replayCount);
        header.appendChild(arrow);

        // Replay content
        const content = document.createElement("div");
        content.className = "schedule-card-content";
        content.hidden = true;

        if (playerReplays.length === 0) {
            const emptyMessage = document.createElement("p");
            emptyMessage.className = "loading";
            emptyMessage.textContent = "No replays available yet.";

            content.appendChild(emptyMessage);
        }

        playerReplays.forEach((replay, replayIndex) => {
            const opponentId = replay.players.find(id =>
                id.toLowerCase() !== player.id.toLowerCase()
            );

            const opponent = players.find(p =>
                p.id.toLowerCase() === opponentId?.toLowerCase()
            );

            if (!opponent) return;

            content.appendChild(
                createReplayRow(replay, opponent, replayIndex)
            );
        });

        // Toggle expansion
        header.addEventListener("click", () => {
            const isExpanded =
                header.getAttribute("aria-expanded") === "true";

            // Close any other expanded card
            const expandedCard =
                container.querySelector(".schedule-card.expanded");

            if (expandedCard && expandedCard !== card) {
                const expandedHeader =
                    expandedCard.querySelector(".schedule-card-header");

                const expandedContent =
                    expandedCard.querySelector(".schedule-card-content");

                const expandedArrow =
                    expandedCard.querySelector(".schedule-arrow");

                expandedHeader.setAttribute("aria-expanded", "false");
                expandedContent.hidden = true;
                expandedArrow.textContent = "+";
                expandedCard.classList.remove("expanded");
                restorePlayerOrder();
            }

            if (isExpanded) {
                // Hide any currently playing replay
                content.querySelectorAll(".replay-viewer").forEach(viewer => {
                    viewer.hidden = true;
                });

                content.querySelectorAll(".replay-toggle").forEach(button => {
                    button.setAttribute("aria-expanded", "false");
                    button.textContent = "WATCH REPLAY";
                });
                restoreReplayEntryOrder(content);

                // Collapse trainer card
                header.setAttribute("aria-expanded", "false");
                content.hidden = true;
                arrow.textContent = "+";
                card.classList.remove("expanded");
                restorePlayerOrder();
            } else {
                // Expand and move card to the top
                header.setAttribute("aria-expanded", "true");
                content.hidden = false;
                arrow.textContent = "−";
                card.classList.add("expanded");

                container.prepend(card);

                requestAnimationFrame(() => {
                    const heading = document.getElementById(
                        "replays-by-trainer-heading"
                    );

                    (heading || card).scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                });
            }
        });

        card.appendChild(header);
        card.appendChild(content);

        cardsByPlayerId.set(player.id, card);
        container.appendChild(card);
    });

    // Automatically expand a trainer when arriving from their profile
    const trainerId = new URLSearchParams(window.location.search)
        .get("trainer");

    if (trainerId) {
        const matchingCard = players.find(player =>
            player.id.toLowerCase() === trainerId.toLowerCase()
        );

        if (matchingCard) {
            const card = [...container.children].find(card =>
                card.querySelector(".player-name")?.textContent ===
                matchingCard.name
            );

            card?.querySelector(".schedule-card-header")?.click();
        }
    }
}


/* =========================
   CREATE REPLAY ROW
========================= */

function createReplayRow(replay, opponent, originalIndex) {
    const row = document.createElement("div");
    row.className = "replay-entry";
    row.dataset.originalIndex = String(originalIndex);

    // Opponent information
    const opponentInfo = document.createElement("a");
    opponentInfo.className = "schedule-opponent";
    opponentInfo.href =
        `player.html?id=${encodeURIComponent(opponent.id)}`;

    const opponentSprite = document.createElement("img");
    opponentSprite.src =
        `assets/images/sprites/trainers/${opponent.sprite}`;
    opponentSprite.alt = "";

    const opponentName = document.createElement("span");
    opponentName.textContent = opponent.name;

    opponentInfo.appendChild(opponentSprite);
    opponentInfo.appendChild(opponentName);

    // Watch replay button
    const watchButton = document.createElement("button");
    watchButton.className = "button replay-toggle";
    watchButton.type = "button";
    watchButton.textContent = "WATCH REPLAY";
    watchButton.setAttribute("aria-expanded", "false");

    // External Showdown link
    const externalLink = document.createElement("a");
    externalLink.className = "replay-external-link";
    externalLink.href = replay.url;
    externalLink.target = "_blank";
    externalLink.rel = "noopener noreferrer";
    externalLink.textContent = "Open in Showdown";

    // Embedded replay
    const viewer = document.createElement("div");
    viewer.className = "replay-viewer";
    viewer.hidden = true;

    watchButton.addEventListener("click", () => {
        const isExpanded =
            watchButton.getAttribute("aria-expanded") === "true";

        if (isExpanded) {
            viewer.hidden = true;
            watchButton.setAttribute("aria-expanded", "false");
            watchButton.textContent = "WATCH REPLAY";
            const replayList = row.parentElement;
            const otherOpenReplay = Array.from(
                replayList.querySelectorAll(".replay-entry")
            ).find(entry =>
                entry.querySelector(".replay-toggle")
                    ?.getAttribute("aria-expanded") === "true"
            );

            restoreReplayEntryOrder(replayList);
            if (otherOpenReplay) {
                replayList.prepend(otherOpenReplay);
            }
        } else {
            // Load iframe only when requested
            if (!viewer.querySelector("iframe")) {
                const iframe = document.createElement("iframe");

                iframe.src = replay.url;

                iframe.width = "100%";
                iframe.height = "500";
                iframe.loading = "lazy";
                iframe.allowFullscreen = true;
                iframe.title = `Replay against ${opponent.name}`;

                viewer.appendChild(iframe);
            }

            viewer.hidden = false;
            watchButton.setAttribute("aria-expanded", "true");
            watchButton.textContent = "HIDE REPLAY";
            row.parentElement.prepend(row);
        }
    });

    // Layout
    const opponentRow = document.createElement("div");
    opponentRow.className = "replay-opponent-row";

    opponentRow.appendChild(opponentInfo);
    opponentRow.appendChild(watchButton);
    opponentRow.appendChild(externalLink);

    row.appendChild(opponentRow);
    row.appendChild(viewer);

    return row;
}

function restoreReplayEntryOrder(container) {
    const replayRows = Array.from(
        container.querySelectorAll(".replay-entry")
    ).sort((left, right) =>
        Number(left.dataset.originalIndex) -
        Number(right.dataset.originalIndex)
    );

    replayRows.forEach(row => container.appendChild(row));
}


/* =========================
   START
========================= */

document.addEventListener("DOMContentLoaded", loadReplays);
