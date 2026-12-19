import Screen from "./screen.js";

export default class TagsScreen extends Screen {
    constructor() {
        super("tags-screen-template");
    }

    onReady() {
        this.list = this.querySelector(".tag-list");
        this.empty = this.querySelector(".library-empty");
        this.input = this.querySelector("search-bar input");
    }

    onNavigate() {
        if (this.tags === app.library.tags) return;

        this.tags = app.library.tags;
        const entries = Object.entries(this.tags)
            .filter(([, tag]) => !tag.hidden)
            .sort(([, a], [, b]) => a.name.localeCompare(b.name));

        this.list.replaceChildren();
        for (const [id, tag] of entries) {
            const row = document.createElement("button");
            row.type = "button";
            row.dataset.tagId = id;

            const name = document.createElement("span");
            name.textContent = tag.name;

            const count = document.createElement("small");
            const n = tag.songs.length;
            count.textContent = n === 1 ? "1 song" : `${n} songs`;

            row.append(name, count);
            row.onclick = () => app.navigateTo("tag-detail", { id });
            this.list.appendChild(row);
        }
        this.search();
    }

    search() {
        const query = this.input.value.trim().toLowerCase();
        let matches = 0;

        for (const row of this.list.children) {
            const name = row.firstElementChild.textContent;
            row.hidden = !name.toLowerCase().includes(query);
            if (!row.hidden) matches++;
        }

        this.empty.hidden = matches > 0;
        this.empty.textContent = this.list.childElementCount
            ? "No tags match your search."
            : "No tags in your library yet.";
        this.scrollTop = 0;
    }
}
