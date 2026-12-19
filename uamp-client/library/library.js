import Album from "./album.js";
import Artist from "./artist.js";
import Song from "./song.js";
import Sorter from "./sorter.js";
import Tag from "./tag.js";

/**
 * @typedef {Object} LibraryData
 * @property {object[]} songs
 * @property {object[]} tmp_songs
 * @property {object[]} artists
 * @property {object[]} albums
 * @property {Object<string, object>} tags
 */

export default class Library {
    /**
     * Creates new library from the given library data
     * @param {LibraryData} library
     */
    constructor({ songs, tmp_songs, artists, albums, tags }) {
        /** @type {Song[]} */
        this.allSongs = songs.map((s, i) => Song.from(i, s));
        /** @type {Object<string, Album>} */
        this.allAlbums = Object.entries(albums).reduce((acc, [id, album]) => {
            acc[id] = Album.from(id, album, this.allSongs);
            return acc;
        }, {});
        /** @type {Object<string, Artist>} */
        this.allArtists = Object.entries(artists).reduce((acc, [id, a]) => {
            acc[id] = Artist.from(id, a, this.allAlbums, this.allSongs);
            return acc;
        }, {});

        /** @type {Song[]} */
        this.tmpSongs = tmp_songs.map((s, i) => Song.from(-i - 1, s));
        /** @type {Object<string, Tag>} */
        this.tags = Object.fromEntries(
            Object.entries(tags).map(([id, tag]) => [
                id,
                Tag.from(tag, this.allSongs),
            ]),
        );

        /** @type {Sorter} */
        this.songs = new Sorter("id");
        /** @type {Sorter} */
        this.albums = new Sorter("year", [], false, ["name", "artist"]);
        /** @type {Sorter} */
        this.artists = new Sorter("name");

        this.#generate();
    }

    /**
     * Creates empty library.
     * @returns {Library} created library
     */
    static empty() {
        return new Library({
            songs: [],
            tmp_songs: [],
            artists: [],
            albums: [],
            tags: {},
        });
    }

    /**
     * Gets song from the library based on the given id
     * @param {number} id - id of the song
     * @returns {?Song} song when found, else null
     */
    getSong(id) {
        if (id < 0) return this.tmpSongs[-id - 1];
        return this.allSongs[id];
    }

    deleteTag(name) {
        const tags = { ...this.tags };
        delete tags[name];
        this.tags = tags;
    }

    /** Apply a server tag event, keeping re-added songs at the end. */
    updateTag({ name, songs, hidden }, remove = false) {
        const tag = Object.hasOwn(this.tags, name) ? this.tags[name] : null;
        if (remove && !tag) return;

        const ids = new Set(songs);
        const members = tag?.songs.filter((song) => !ids.has(song.id)) ?? [];
        if (!remove) {
            for (const id of ids) {
                const song = this.getSong(id);
                if (song && !song.deleted) members.push(song);
            }
        }

        if (members.length == 0) {
            const next = { ...this.tags };
            delete next[name];
            this.tags = next;
            return;
        }

        this.tags = {
            ...this.tags,
            [name]: new Tag(name, members, hidden ?? tag?.hidden ?? false),
        };
    }

    /**
     * @returns {Album[]} all library albums
     */
    getAlbums() {
        return Object.values(this.allAlbums);
    }

    /**
     * @returns {Artist[]} all library artists
     */
    getArtists() {
        return Object.values(this.allArtists);
    }

    /**
     * Gets artist by its name
     * @param {string} name - artist name
     * @returns {Artist|null} found artist or null
     */
    getArtistByName(name) {
        return this.getArtists().find(
            (a) => a.name.toLowerCase() === name.toLowerCase(),
        );
    }

    /**
     * Gets album by its keys
     * @param {string} artist - name of the author of the album
     * @param {string} name - album name
     * @returns {Album|null} found album or null
     */
    getAlbumByKey(artist, name) {
        return this.getAlbums().find(
            (a) =>
                a.name.toLowerCase() === name.toLowerCase() &&
                a.artist.toLowerCase() === artist.toLowerCase(),
        );
    }

    /**
     * Matches the search text and every selected tag.
     * @param {string} query
     * @param {Tag[]} tags
     */
    searchLibrary(query, tags = []) {
        const q = query.trim().toLowerCase();
        const queried = this.allSongs.filter((s) => {
            if (s.deleted || !tags.every((tag) => tag.hasSong(s))) return false;
            if (!q) return true;

            return (
                s.title?.toLowerCase()?.includes(q) ||
                s.album_artist?.toLowerCase()?.includes(q) ||
                s.artists.some((a) => a.toLowerCase().includes(q)) ||
                s.album?.toLowerCase()?.includes(q)
            );
        });
        this.songs.set(queried);
    }

    searchAlbums(query) {
        const q = query.trim().toLowerCase();
        if (!q) {
            this.albums.set(this.getAlbums());
            return;
        }

        const filtered = this.getAlbums().filter((a) => {
            return (
                a.artist.toLowerCase().includes(q) ||
                a.name.toLowerCase().includes(q)
            );
        });
        this.albums.set(filtered);
    }

    searchArtists(query) {
        const q = query.trim().toLowerCase();
        if (!q) {
            this.artists.set(this.getArtists());
            return;
        }

        const filtered = this.getArtists().filter((a) =>
            a.name.toLowerCase().includes(q),
        );
        this.artists.set(filtered);
    }

    /**
     * Sorts library songs by the given key.
     * @param {string} key - key to sort by
     * @returns {Sorter} - sorted songs
     */
    sortLibrary(key) {
        this.songs.toggleSort(key);
        return this.songs;
    }

    /**
     * Sorts albums by the given key.
     * @param {string} key - key to sort by
     * @returns {Sorter} - sorted albums
     */
    sortAlbums(key) {
        this.albums.toggleSort(key);
        return this.albums;
    }

    /**
     * Sorts artists by the given key.
     * @param {string} key - key to sort by
     * @returns {Sorter} - sorted artists
     */
    sortArtists(key) {
        this.artists.toggleSort(key);
        return this.artists;
    }

    /** Generates albums and artists */
    #generate() {
        for (const song of this.allSongs) {
            if (song.deleted) continue;
            this.songs.push(song);
        }

        this.getAlbums().forEach((album) => album.sortByTrack());
        this.albums.set(this.getAlbums());

        this.getArtists().forEach((artist) => artist.sortAlbums());
        this.artists.set(this.getArtists());
    }
}
