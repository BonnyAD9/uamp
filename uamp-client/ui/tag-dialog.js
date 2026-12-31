import Api from "../api.js";

/** Offer removal when at least one selected song belongs to a visible tag. */
export function tagActions(selection) {
    const songs = [...new Set(selection)].filter(
        (song) => song && !song.deleted,
    );
    if (!songs.length) return [];

    const actions = [
        { label: "Add to Tag", action: () => openDialog(songs, false) },
    ];
    const canRemove = visibleTags().some((tag) =>
        songs.some((song) => tag.hasSong(song)),
    );
    if (canRemove) {
        actions.push({
            label: "Remove from Tag",
            action: () => openDialog(songs, true),
        });
    }
    return actions;
}

function openDialog(songs, remove) {
    const dialog = document.querySelector("#tag-dialog");
    const form = dialog.querySelector("form");
    const input = form.querySelector("input");
    const choices = form.querySelector("select");
    const error = form.querySelector('[role="alert"]');
    const submit = form.querySelector('[type="submit"]');

    const field = remove ? choices : input;
    const tags = visibleTags();

    form.reset();
    error.textContent = "";

    form.querySelector("h2").textContent = remove
        ? "Remove from Tag"
        : "Add to Tag";
    form.querySelector(".tag-summary").textContent =
        songCount(songs.length) + " selected";
    form.querySelector("label").htmlFor = field.id;

    input.hidden = input.disabled = remove;
    choices.hidden = choices.disabled = !remove;

    if (remove) {
        fillRemoveOptions(choices, tags, songs);
    }

    setupSuggestions(input, remove ? [] : tags);

    submit.textContent = remove ? "Remove" : "Add";
    submit.disabled = false;
    submit.classList.toggle("primary", !remove);
    submit.classList.toggle("danger", remove);
    dialog.onclick = (event) => {
        if (
            event.target === dialog ||
            event.target.closest('button[type="button"]')
        ) {
            dialog.close();
        }
    };
    form.oninput = () => {
        error.textContent = "";
    };
    form.onsubmit = async function save(event) {
        event.preventDefault();
        if (submit.disabled) return;
        const name = remove ? choices.value : input.value.trim();
        if (!name) {
            error.textContent = "Enter a tag name.";
            field.focus();
            return;
        }

        const tag = Object.hasOwn(app.library.tags, name)
            ? app.library.tags[name]
            : null;
        const changes = songs.filter((song) =>
            remove ? tag?.hasSong(song) : !tag?.hasSong(song),
        );
        if (!changes.length) {
            error.textContent = remove
                ? "These songs are no longer in this tag."
                : "This tag already contains the selection.";
            return;
        }

        submit.disabled = true;
        try {
            const response = remove
                ? await Api.removeTag(name, changes)
                : await Api.addTag(name, changes);
            if (
                response.status === 400 &&
                (await response.text()).includes("OneOrVec")
            ) {
                if (form.onsubmit !== save) return;
                error.textContent =
                    "The server rejected this tag command. Restart Uamp with a build that supports tag editing.";
                submit.disabled = false;
                return;
            }
            if (!response.ok) throw new Error(response.statusText);
            if (form.onsubmit === save) dialog.close();
        } catch {
            if (form.onsubmit !== save) return;
            error.textContent = "Could not update the tag. Please try again.";
            submit.disabled = false;
        }
    };
    dialog.showModal();
    field.focus();
}

function songCount(n) {
    return n === 1 ? "1 song" : `${n} songs`;
}

function visibleTags() {
    return Object.values(app.library.tags ?? {})
        .filter((tag) => !tag.hidden)
        .sort((a, b) => a.name.localeCompare(b.name));
}

function fillRemoveOptions(select, tags, songs) {
    const activeId =
        app.activeScreen === "#tag-detail" ? app.activeScreenArgs?.id : null;

    const options = [];
    for (const tag of tags) {
        const count = songs.filter((song) => tag.hasSong(song)).length;
        if (!count) continue;

        const option = new Option(
            `${tag.name} · ${songCount(count)}`,
            tag.name,
        );
        if (tag.name === activeId) option.selected = true;
        options.push(option);
    }
    select.replaceChildren(...options);
}

/** Keep focus in the text field so Enter can also submit a new tag. */
function setupSuggestions(input, tags) {
    const list = document.getElementById("tag-suggestions");
    let active = null;

    function select(option) {
        active?.setAttribute("aria-selected", "false");
        active = option;
        if (!active) {
            input.removeAttribute("aria-activedescendant");
            return;
        }
        active.setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", active.id);
        active.scrollIntoView({ block: "nearest" });
    }

    function close() {
        select(null);
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
    }

    function render() {
        close();
        const query = input.value.trim().toLowerCase();
        list.replaceChildren();
        for (const tag of tags) {
            if (!tag.name.toLowerCase().includes(query)) continue;

            const option = document.createElement("div");
            option.id = `tag-option-${list.childElementCount}`;
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");

            const name = document.createElement("span");
            name.textContent = tag.name;
            const count = document.createElement("small");
            count.textContent = songCount(tag.songs.length);

            option.append(name, count);
            option.onclick = () => {
                input.value = tag.name;
                input.focus();
                close();
            };
            list.appendChild(option);
        }
        list.scrollTop = 0;
        list.hidden = !list.childElementCount;
        input.setAttribute("aria-expanded", String(!list.hidden));
    }

    input.oninput = render;
    input.onclick = () => {
        if (list.hidden) render();
    };
    input.onkeydown = (event) => {
        if (event.isComposing) return;
        if (event.key === "Escape" && !list.hidden) {
            event.preventDefault();
            close();
        } else if (event.key === "Enter" && active) {
            event.preventDefault();
            active.click();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (list.hidden) render();
            if (list.hidden) return;
            event.preventDefault();
            select(
                event.key === "ArrowDown"
                    ? (active?.nextElementSibling ?? list.firstElementChild)
                    : (active?.previousElementSibling ?? list.lastElementChild),
            );
        }
    };
    render();
}

export function confirmTagDeletion(name) {
    const dialog = document.querySelector("#delete-tag-dialog");
    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const error = form.querySelector('[role="alert"]');

    error.hidden = true;
    submit.disabled = false;

    dialog.querySelector("#delete-tag-message").textContent =
        `Delete “${name}” from your library? All songs and their other tags will be kept.`;
    dialog.onclick = (event) => {
        if (
            event.target === dialog ||
            event.target.closest('button[type="button"]')
        ) {
            dialog.close();
        }
    };

    form.onsubmit = async function confirm(event) {
        event.preventDefault();
        if (submit.disabled) return;

        submit.disabled = true;
        try {
            const response = await Api.removeTag(
                name,
                app.library.tags[name]?.songs ?? [],
            );
            if (!response.ok) throw new Error(response.statusText);
            if (form.onsubmit === confirm) dialog.close();
        } catch {
            if (form.onsubmit !== confirm) return;

            error.textContent = "Could not delete the tag. Please try again.";
            error.hidden = false;
            submit.disabled = false;
        }
    };
    dialog.showModal();
}
