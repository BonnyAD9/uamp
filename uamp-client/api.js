export default class Api {
    /**
     * Sends API ctrl get request with the given query.
     * @param {string} query - ctrl query, should be encoded for URL
     * @returns {Promise} fetch promise
     */
    static async ctrl(query) {
        return fetch(`/api/ctrl?${query}`)
            .then((res) => {
                if (!res.ok) {
                    throw new Error(`HTTP error! status: ${res.status}`);
                }
                return res.text();
            })
            .catch((error) => {
                console.error("Fetch error:", error);
            });
    }

    /**
     * Sends API ctrl post request with the given data.
     * @param {any} data - data to be sent
     * @returns {Promise} fetch promise
     */
    static async postCtrl(data) {
        return fetch("/api/ctrl", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
    }

    /**
     * Validates ctrl action strings against the API.
     * @param {string[]} actions - ctrl action strings to validate
     * @returns {Promise<(string|null)[]>} null when valid, else error string
     */
    static async checkCtrl(actions) {
        const res = await fetch("/api/check_ctrl", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(actions),
        });
        if (!res.ok) {
            throw new Error(`HTTP error (status: ${res.status}).`);
        }
        return res.json();
    }

    /**
     * Sends push playlist API ctrl post request.
     * @param {Song[]} songs - songs to be pushed to the playlist
     * @param {number} pos - playing song in the playlist
     */
    static async pushPlaylist(songs, pos) {
        const data = {
            songs: songs.map((s) => s.id),
            position: Number(pos),
            play: true,
        };
        return Api.postCtrl({ SetPlaylist: data });
    }

    /**
     * Sends insert into playlist API ctrl post request.
     * @param {Song[]} songs - songs to be inserted
     * @param {number} pos - where to insert
     * @param {number} playlist - ID of playlist to insert into
     * @returns {Promise} fetch promise
     */
    static async insertIntoPlaylist(songs, pos, playlist = 0) {
        return Api.postCtrl(insertIntoPlaylist(songs, pos, playlist));
    }

    /**
     * Sends remove from playlist API ctrl post request.
     * @param {number[][]} ranges - ranges of songs to remove
     * @param {number} playlist - ID of playlist to remove from
     * @returns {Promise} fetch promise
     */
    static async removeFromPlaylist(ranges, playlist = 0) {
        return Api.postCtrl(removeFromPlaylist(ranges, playlist));
    }

    /**
     * Moves playlist songs to given position in given playlist.
     * @param {Song[]} songs - songs to be moved
     * @param {number[]} range - range of the songs to be moved
     * @param {number} pos - position to move songs to
     * @param {number} playlist - ID of the playlist to move songs in
     * @returns {Promise} fetch promise
     */
    static async movePlaylistSongs(songs, range, pos, playlist = 0) {
        const data = [
            removeFromPlaylist([range], playlist),
            insertIntoPlaylist(songs, pos, playlist),
        ];
        return Api.postCtrl(data);
    }

    /**
     * Adds the given songs to the tag.
     * @param {string} name - tag name
     * @param {Song[]} songs - songs to add to tag
     * @returns {Promise} fetch promise
     */
    static async addTag(name, songs) {
        return Api.postCtrl({
            AddTag: { name, hidden: null, songs: songs.map((s) => s.id) },
        });
    }

    /**
     * Removes the given songs from the tag.
     * @param {string} name - tag name
     * @param {Song[]} songs - songs to remove from tag
     * @returns {Promise} fetch promise
     */
    static async removeTag(name, songs) {
        return Api.postCtrl({
            RemoveTag: { name, songs: songs.map((s) => s.id) },
        });
    }
}

window.apiCtrl = Api.ctrl;

function insertIntoPlaylist(songs, pos, playlist) {
    return {
        InsertIntoPlaylist: {
            songs: songs.map((s) => s.id),
            position: Number(pos),
            playlist: Number(playlist),
        },
    };
}

function removeFromPlaylist(ranges, playlist) {
    return {
        RemoveFromPlaylist: {
            ranges,
            playlist: Number(playlist),
        },
    };
}
