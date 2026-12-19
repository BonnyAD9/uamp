import Song from "./song.js";

export default class Tag {
    /**
     * Creates new tag
     * @param {string} name
     * @param {Song[]} songs
     * @param {boolean} hidden
     */
    constructor(name, songs, hidden) {
        /** @type {string} */
        this.name = name;
        /** @type {Song[]} */
        this.songs = songs;
        /** @type {boolean} */
        this.hidden = hidden;
    }

    #members;

    /** @param {Song} song */
    hasSong(song) {
        this.#members ??= new Set(this.songs);
        return this.#members.has(song);
    }

    static from(obj, allSongs) {
        const songs = obj.songs
            .map((id) => allSongs[id])
            .filter((song) => song && !song.deleted);
        return new Tag(obj.name, songs, Boolean(obj.hidden));
    }
}
