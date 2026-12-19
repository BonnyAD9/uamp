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

    static from(obj, allSongs) {
        const songs = obj.songs.map((s, _) => allSongs[s]);
        return new Tag(obj.name, songs, Boolean(obj.hidden));
    }
}
