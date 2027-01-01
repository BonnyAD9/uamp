import Api from "../api.js";
import Song from "../library/song.js";

/**
 * Handles the songs click.
 * @param {PointerEvent} e - click event
 * @param {Song[]} songs - list of songs
 */
export function songClickHandler(e, songs) {
    const row = e.target.closest("tr");
    if (!row) return;
    Api.pushPlaylist(songs, row.dataset.index);
}

/**
 * Handles the album click.
 * @param {PointerEvent} e - click event
 */
export function albumClickHandler(e) {
    const card = e.target.closest(".card");
    if (!card) return;

    app.navigateTo("album-detail", { id: card.dataset.index });
}

export function displayAlbums(albumsList, albums) {
    albumsList.innerHTML = "";
    albums.forEach((album) => {
        const card = album.getCard();
        card.dataset.index = album.id;
        albumsList.appendChild(card);
    });
}

/**
 * Displays songs in the given table
 * @param {HTMLTableElement} table - table element to display songs in
 * @param {Song[]} songs - songs to be displayed
 * @param {boolean} icons - whether to display icons
 */
export function displaySongs(table, songs, icons = true, id = null) {
    const body = table.querySelector("tbody");
    body.innerHTML = "";

    songs.forEach((song, i) => {
        const row = song.getTableRow();
        row.dataset.index = i;
        row.dataset.songId = song.id;
        if (!icons) row.querySelector(".cover").remove();
        if (id === song.id) row.classList.add("active");

        body.appendChild(row);
    });
}

/**
 * Gets the songs header table element for use in the screen header
 * @param {(string) => void} sortHandler - function handling the song sorting
 * @returns {HTMLTableElement} - table for displaying the songs header
 */
export function getSongsHeader(sortHandler = null) {
    const template = document.getElementById("songs-template");
    const cloned = template.content.cloneNode(true);

    const table = cloned.querySelector("table");
    table.classList.remove("songs");

    if (!sortHandler) return table;

    table.querySelectorAll("thead th span").forEach((label) => {
        label.addEventListener("click", () => sortHandler(label.dataset.sort));
    });
    return table;
}

/**
 * Gets custom header similar to the songs table header
 * @param {string[]} labels - labels to be in the header
 * @param {(string) => void} sortHandler - sort handler when label is clicked
 * @returns {HTMLTableElement} - table for displaying the custom header
 */
export function getCustomHeader(labels, sortHandler) {
    const table = document.createElement("table");
    const thead = document.createElement("thead");

    let row = document.createElement("tr");
    labels.forEach((label) => {
        const span = document.createElement("span");
        const key = label.trim().toLowerCase().replace(/\s+/g, "-");
        span.addEventListener("click", () => sortHandler(key));
        span.textContent = label;
        span.dataset.sort = key;

        const th = document.createElement("th");
        th.appendChild(span);
        row.appendChild(th);
    });

    thead.appendChild(row);
    table.appendChild(thead);
    return table;
}

function hoverListeners() {
    document.addEventListener("mousemove", (e) => {
        if (typeof e.target?.closest !== "function") return;

        const grad = e.target.closest(".grad-hover");
        if (grad) handleGradHover(grad, e);

        const ddd = e.target.closest(".ddd-hover");
        if (ddd) handle3DHover(ddd, e);
    });
}

function handleGradHover(target, e) {
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    target.style.setProperty("--mouse-x", `${x}px`);
    target.style.setProperty("--mouse-y", `${y}px`);
}

function liftAlbum(card, rect) {
    const row = card.parentElement;
    const screen = card.closest("artist-screen");
    const bounds = screen.getBoundingClientRect();

    card.style.setProperty("--card-left", `${rect.left - bounds.left}px`);
    card.style.setProperty(
        "--card-top",
        `${rect.top - bounds.top + screen.scrollTop}px`,
    );
    card.style.setProperty("--card-width", `${rect.width}px`);
    card.style.setProperty("--card-height", `${rect.height}px`);
    card.classList.add("lifted");

    const controller = new AbortController();
    const options = { signal: controller.signal };
    const reset = () => {
        card.classList.remove("lifted");
        controller.abort();
    };
    card.addEventListener("mouseleave", reset, options);
    row.addEventListener("scroll", reset, options);
    window.addEventListener("resize", reset, options);
}

function handle3DHover(target, e) {
    const MAX_ROTATION = 20;

    const rect = target.getBoundingClientRect();

    if (
        target.matches("artist-screen .list .card:not(.lifted)") &&
        matchMedia("(max-width: 875px) and (any-hover: hover)").matches
    )
        liftAlbum(target, rect);

    const x = e.clientX - rect.x - rect.width / 2;
    const y = e.clientY - rect.y - rect.height / 2;

    const xNorm = (x / (rect.width / 2)) * MAX_ROTATION;
    const yNorm = (y / (rect.height / 2)) * MAX_ROTATION;

    target.style.setProperty("--rot-x", `${-yNorm}deg`);
    target.style.setProperty("--rot-y", `${xNorm}deg`);

    const glow = target.querySelector(".glow");
    glow.style.setProperty("--x", `${-x * 2 + rect.width / 2}px`);
    glow.style.setProperty("--y", `${-y * 2 + rect.height / 2}px`);
}

export function spawnScreens() {
    hoverListeners();
}

document.querySelectorAll(".search-wrapper").forEach((wrapper) => {
    const btn = wrapper.querySelector("button");
    const input = wrapper.querySelector('input[type="search"]');
    btn.addEventListener("click", () => {
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
    });
});
