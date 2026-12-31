import { getSongsHeader, songClickHandler } from "../pages.js";
import { displaySort, getHeaderlessTable } from "../tables.js";
import VirtualTable from "../virtual-table.js";
import Screen from "./screen.js";

export default class LibraryScreen extends Screen {
    constructor() {
        super("library-screen-template");
        this.table = null;
        this.selectedTags = new Set();
    }

    onReady() {
        this.table = new VirtualTable(
            () => app.library.songs.get(),
            "library-screen",
            ".songs tbody",
            () => app.player.getPlayingId(),
        );

        this.dom = {
            menu: document.querySelector("nav-menu"),
            search: this.querySelector("search-bar input"),
            tags: this.querySelector(".library-tags"),
            empty: this.querySelector(".library-empty"),
        };
        this.querySelector(".header").appendChild(this.dom.tags);

        this.#spawnElements();
    }

    setLibrary(library) {
        const tags = Object.entries(library.tags)
            .filter(([, tag]) => !tag.hidden)
            .sort(([, a], [, b]) => a.name.localeCompare(b.name));

        const previous = this.selectedTags;
        this.selectedTags = new Set();
        this.dom.tags.replaceChildren();
        for (const [id, tag] of tags) {
            if (previous.has(id)) this.selectedTags.add(id);

            const button = document.createElement("button");
            button.type = "button";
            button.textContent = tag.name;
            button.setAttribute("aria-pressed", String(previous.has(id)));
            button.onclick = () => {
                if (!this.selectedTags.delete(id)) this.selectedTags.add(id);
                button.setAttribute(
                    "aria-pressed",
                    String(this.selectedTags.has(id)),
                );
                this.filter();
            };
            this.dom.tags.appendChild(button);
        }
        this.#applyFilters();
    }

    #applyFilters() {
        const tags = Array.from(
            this.selectedTags,
            (id) => app.library.tags[id],
        );
        app.library.searchLibrary(this.dom.search.value, tags);
    }

    filter() {
        this.#applyFilters();
        this.scrollTop = 0;
        this.render();
    }

    onNavigate(_args) {
        this.render();
    }

    /** Renders the library table and the menu label */
    render() {
        this.table.render();
        this.dom.menu.setLabel(app.library.songs.get());
    }

    /**
     * Sorts the library songs by the given key.
     * @param {string} key - key to sort by
     */
    sort(key) {
        const songs = app.library.sortLibrary(key);
        this.table.render();
        displaySort(this.dom.header, songs.key, songs.ascending);
    }

    #spawnElements() {
        const header = getSongsHeader((key) => this.sort(key));
        this.querySelector(".header").appendChild(header);
        this.dom.header = header;

        const table = getHeaderlessTable((e) =>
            songClickHandler(e, app.library.songs.get()),
        );
        table.classList.add("with-song-context");
        this.querySelector(".screen-wrapper").appendChild(table);
    }
}
