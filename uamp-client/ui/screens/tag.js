import Api from "../../api.js";
import { getSongsHeader, songClickHandler } from "../pages.js";
import { getHeaderlessTable } from "../tables.js";
import VirtualTable from "../virtual-table.js";
import Screen from "./screen.js";

export default class TagScreen extends Screen {
    constructor() {
        super("tag-screen-template");
        this.songs = [];
    }

    onReady() {
        this.heading = this.querySelector("h1");
        this.empty = this.querySelector(".library-empty");

        this.header = getSongsHeader();
        this.querySelector(".header").appendChild(this.header);
        const table = getHeaderlessTable(
            (event) => songClickHandler(event, this.songs),
            ["with-song-context"],
        );
        this.querySelector(".screen-wrapper").appendChild(table);
        this.table = new VirtualTable(
            () => this.songs,
            "tag-screen",
            ".songs tbody",
            () => app.player.getPlayingId(),
        );
    }

    onNavigate({ id }) {
        this.scrollTop = 0;
        this.render(id);
    }

    render(id) {
        const tag = Object.hasOwn(app.library.tags, id)
            ? app.library.tags[id]
            : null;
        this.songs = tag?.songs ?? [];

        this.heading.textContent = tag?.name ?? "Tag unavailable";
        this.heading.title = this.heading.textContent;

        this.empty.hidden = this.songs.length > 0;
        this.empty.textContent = tag
            ? "No songs in this tag yet."
            : "This tag is no longer in the library.";

        this.table.render();
        document.querySelector("nav-menu").setLabel(this.songs);
    }
}
