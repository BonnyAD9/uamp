/**
 * @typedef {Object} ContextMenuItem
 * @property {string} label
 * @property {boolean} [danger]
 * @property {(object) => {}} action
 */

import Api from "../api.js";
import { confirmTagDeletion, tagActions } from "./tag-dialog.js";

/**
 * Abstract context menu implementation (menu on right click).
 */
class ContextMenu {
    constructor() {
        this.element = document.createElement("ul");
        this.element.classList.add("context-menu");
        document.body.appendChild(this.element);

        document.addEventListener("click", () => this.hide());
        document.addEventListener("scroll", () => this.hide(), true);
    }

    /**
     * Shows context menu with the given items.
     * @param {MouseEvent} event - the contextmenu event
     * @param {[ContextMenuItem]} items - items to be display in the menu
     * @param {any} data - data passed to the item `action`
     */
    show(event, items, data) {
        event.preventDefault();

        this.element.innerHTML = "";
        items.forEach((item) => {
            const li = document.createElement("li");
            li.textContent = item.label;
            if (item.danger) li.classList.add("danger");
            li.onclick = () => {
                item.action(data);
                this.hide();
            };

            this.element.appendChild(li);
        });

        this.element.style.display = "block";
        let { pageX, pageY } = event;

        const mx = window.innerWidth - this.element.offsetWidth - 5;
        const my = window.innerHeight - this.element.offsetHeight - 5;

        this.element.style.left = `${Math.min(pageX, mx)}px`;
        this.element.style.top = `${Math.min(pageY, my)}px`;
    }

    /**
     * Hides the context menu.
     */
    hide() {
        this.element.style.display = "none";
    }
}

// ContextMenu singleton
export const contextMenu = new ContextMenu();

document.addEventListener("contextmenu", (e) => {
    for (const { selector, resolve } of CONTEXT_TARGETS) {
        const target = e.target.closest(selector);
        if (!target) continue;

        const menu = resolve(target);
        if (!menu) return;

        contextMenu.show(e, menu.items, menu.data);
        return;
    }
});

function insertSongs(songs, next, playlist = 0) {
    if (!songs || songs.length === 0) return;

    const id = next
        ? app.player.getPlaylist(playlist).getNextPId()
        : app.player.getPlaylist(playlist).songs.length;
    Api.insertIntoPlaylist(songs, id, playlist);
}

function queueItems(getSongs) {
    return [
        {
            label: "Play Next",
            action: (i) => insertSongs(getSongs(i), true),
        },
        {
            label: "Add to Queue",
            action: (i) => insertSongs(getSongs(i), false),
        },
    ];
}

export const SONG_CONTEXT_ITEMS = queueItems((id) => [app.library.getSong(id)]);

export const ALBUM_CONTEXT_ITEMS = queueItems(
    (id) => app.library.allAlbums[id]?.songs.get() ?? [],
);

export const ARTIST_CONTEXT_ITEMS = queueItems(
    (id) => app.library.allArtists[id]?.songs.get() ?? [],
);

export const PLAYLIST_CONTEXT_ITEMS = [
    {
        label: "Play Next",
        action: ({ id, playlist }) => {
            const pl = app.player.getPlaylist(playlist);
            if (pl === null) return;

            let pos = app.player.getPlaylist(playlist).getNextPId();
            if (id < pos) pos--;
            if (pos == id) return;

            Api.movePlaylistSongs([pl.songs[id]], [id, id + 1], pos, playlist);
        },
    },
    {
        label: "Remove from Playlist",
        action: ({ id, playlist }) =>
            Api.removeFromPlaylist([[id, id + 1]], playlist),
    },
];

const CONTEXT_TARGETS = [
    {
        selector: ".tag-list button[data-tag-id]",
        resolve: (el) => {
            const tag = app.library.tags[el.dataset.tagId];
            if (!tag) return null;

            const items = tag.songs.length
                ? [...queueItems(() => tag.songs), ...tagActions(tag.songs)]
                : [];
            items.push({
                label: "Delete tag",
                danger: true,
                action: () => confirmTagDeletion(tag.name),
            });
            return { items, data: tag };
        },
    },
    {
        selector: ".with-song-context tr[data-song-id]",
        resolve: (el) => {
            const id = Number(el.dataset.songId);
            const songs = [app.library.getSong(id)];
            return {
                items: [...SONG_CONTEXT_ITEMS, ...tagActions(songs)],
                data: id,
            };
        },
    },
    {
        selector: ".with-album-context .card",
        resolve: (el) => {
            const id = el.dataset.index;
            const songs = app.library.allAlbums[id]?.songs.get() ?? [];
            return {
                items: [...ALBUM_CONTEXT_ITEMS, ...tagActions(songs)],
                data: id,
            };
        },
    },
    {
        selector: ".with-artist-context tr[data-index]",
        resolve: (el) => {
            const id = el.dataset.index;
            const songs = app.library.allArtists[id]?.songs.get() ?? [];
            return {
                items: [...ARTIST_CONTEXT_ITEMS, ...tagActions(songs)],
                data: id,
            };
        },
    },
    {
        selector: ".with-playlist-context tr[data-index]",
        resolve: (el) => {
            const data = {
                id: Number(el.dataset.index),
                playlist: app.playlistTab,
            };
            const song = app.player.getPlaylist(data.playlist)?.songs[data.id];
            const songs = song ? [song] : [];
            return {
                items: [...PLAYLIST_CONTEXT_ITEMS, ...tagActions(songs)],
                data,
            };
        },
    },
];
