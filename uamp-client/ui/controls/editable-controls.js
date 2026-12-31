import Api from "../../api.js";
import { contextMenu } from "../context-menu.js";
import { controlModal } from "./control-modal.js";

/**
 * @typedef {Object} ControlConfig
 * @property {string} [id]
 * @property {string} icon
 * @property {string} action
 * @property {string} [title]
 */

const STORAGE_PREFIX = "uamp.controls.";
const activeInstances = new Set();

/**
 * Manages the editable action controls with context menu, drag-and-drop
 * reordering and localStorage persistance.
 */
export class EditableControls {
    /**
     * @param {Object} options
     * @param {HTMLElement} options.container - DOM element holding control icons
     * @param {string} options.storageKey - unique key for localStorage persistence
     * @param {ControlConfig[]} options.defaults - fallback default controls
     * @param {string} [options.itemClass] - optional class applied to each icon
     * @param {(controls: ControlConfig[]) => void} [options.onRender] - hook after render
     */
    constructor({
        container,
        storageKey,
        defaults,
        itemClass = "",
        onRender = null,
    }) {
        this.container = container;
        this.storageKey = `${STORAGE_PREFIX}${storageKey}`;
        this.defaults = cloneControls(defaults);
        this.itemClass = itemClass;
        this.onRender = onRender;

        this.editing = false;
        this.controls = this.#load();
        this.dragIndex = null;
        this.dropTargetIndex = null;

        activeInstances.add(this);
        this.#setupListeners();
        this.render();
    }

    /** Replaces current controls and re-renders. */
    setControls(controls, persist = true) {
        this.#commit(() => (this.controls = cloneControls(controls)), persist);
    }

    /** Toggles or sets edit mode and re-renders. */
    setEditing(editing) {
        if (this.editing === editing) return;
        this.editing = editing;
        this.dragIndex = null;
        this.dropTargetIndex = null;
        this.render();
    }

    /** Resets controls to defaults and clears saved overrides. */
    reset() {
        localStorage.removeItem(this.storageKey);
        this.controls = cloneControls(this.defaults);
        this.render();
    }

    /** Removes the control at `index`. */
    removeAt(index) {
        if (index < 0 || index >= this.controls.length) return;
        this.#commit(() => this.controls.splice(index, 1));
    }

    /** Opens the add/edit modal (adding when `index === null`). */
    openModal(index = null) {
        const existing = index !== null ? this.controls[index] : null;
        controlModal.open({
            control: existing,
            onSave: (updated) => {
                this.#commit(() => {
                    if (index !== null) this.controls[index] = updated;
                    else this.controls.push(updated);
                });
            },
            onDelete: index !== null ? () => this.removeAt(index) : null,
        });
    }

    /** Renders the controls in either normal or edit mode. */
    render() {
        this.container.innerHTML = "";
        this.container.classList.add("editable-controls");
        this.container.classList.toggle(
            "editable-controls-editing",
            this.editing,
        );

        if (this.editing) {
            this.#renderEditMode();
        } else {
            this.#renderNormalMode();
        }

        this.onRender?.(this.controls);
    }

    #commit(mutator, persist = true) {
        mutator();
        if (persist) this.#save();
        this.render();
    }

    #renderNormalMode() {
        if (this.controls.length === 0) {
            const emptyBtn = document.createElement("button");
            emptyBtn.type = "button";
            emptyBtn.className = "controls-empty-btn";
            emptyBtn.title = "No controls. Click or right-click to edit.";
            emptyBtn.textContent = "+";
            this.container.appendChild(emptyBtn);
            return;
        }

        const frag = document.createDocumentFragment();
        this.controls.forEach((ctrl, index) => {
            frag.appendChild(this.#createIconElement(ctrl, index));
        });
        this.container.appendChild(frag);
    }

    #renderEditMode() {
        const frag = document.createDocumentFragment();
        this.controls.forEach((ctrl, index) => {
            const item = document.createElement("div");
            item.className = "control-edit-item";
            item.draggable = true;
            item.dataset.index = String(index);
            item.title = `Click to edit, drag to reorder`;

            const icon = this.#createIconElement(ctrl, index);
            icon.removeAttribute("title");

            item.append(icon);
            frag.appendChild(item);
        });

        frag.append(
            makeEditActionButton("control-add-btn", "Add control", "add.svg"),
            makeEditActionButton(
                "control-done-btn",
                "Done editing",
                "check.svg",
            ),
        );
        this.container.appendChild(frag);
    }

    #createIconElement(ctrl, index) {
        const btn = document.createElement("svg-icon");
        btn.setAttribute("src", ctrl.icon);
        if (this.itemClass) btn.classList.add(this.itemClass);
        if (ctrl.id) btn.dataset.controlId = ctrl.id;
        if (ctrl.title) btn.setAttribute("title", ctrl.title);
        btn.dataset.action = ctrl.action;
        btn.dataset.controlIndex = String(index);
        return btn;
    }

    #setupListeners() {
        this.container.addEventListener("click", (e) => this.#onClick(e));
        this.container.addEventListener("contextmenu", (e) =>
            this.#onContextMenu(e),
        );
        this.#setupDragListeners();
    }

    #onClick(e) {
        if (!this.editing) {
            if (e.target.closest(".controls-empty-btn")) {
                this.setEditing(true);
                return;
            }
            const btn = e.target.closest("svg-icon");
            if (btn?.dataset?.action) Api.ctrl(btn.dataset.action);
            return;
        }

        if (e.target.closest(".control-add-btn")) {
            this.openModal(null);
            return;
        }
        if (e.target.closest(".control-done-btn")) {
            this.setEditing(false);
            return;
        }

        const item = e.target.closest(".control-edit-item");
        if (item) this.openModal(Number(item.dataset.index));
    }

    #onContextMenu(e) {
        e.preventDefault();
        e.stopPropagation();

        const itemEl = e.target.closest(
            "[data-control-index], .control-edit-item",
        );
        const index = itemEl?.dataset.index ?? itemEl?.dataset.controlIndex;
        const id = index !== undefined ? Number(index) : -1;

        const items = [];
        if (!this.editing) {
            items.push(
                { label: "Edit Controls", action: () => this.setEditing(true) },
                {
                    label: "Add Control",
                    action: () => {
                        this.setEditing(true);
                        this.openModal(null);
                    },
                },
            );
        } else {
            items.push(
                {
                    label: "Done Editing",
                    action: () => this.setEditing(false),
                },
                { label: "Add Control", action: () => this.openModal(null) },
            );
            if (id >= 0 && id < this.controls.length) {
                items.push(
                    {
                        label: "Edit",
                        action: () => this.openModal(id),
                    },
                    {
                        label: "Delete",
                        action: () => this.removeAt(id),
                    },
                );
            }
        }

        if (this.#isModified()) {
            items.push({
                label: "Reset to Defaults",
                action: () => this.reset(),
            });
        }

        contextMenu.show(e, items, null);
    }

    #setupDragListeners() {
        this.container.addEventListener("dragstart", (e) =>
            this.#onDragStart(e),
        );

        this.container.addEventListener("dragover", (e) => {
            this.#onDragOver(e);
        });

        this.container.addEventListener("dragleave", (e) => {
            this.#onDragLeave(e);
        });

        this.container.addEventListener("drop", (e) => {
            this.#onDrop(e);
        });

        this.container.addEventListener("dragend", () => {
            this.#onDragEnd();
        });
    }

    #onDragStart(e) {
        if (!this.editing) return;
        const item = e.target.closest(".control-edit-item");
        if (!item) return;

        this.dragIndex = Number(item.dataset.index);
        this.dropTargetIndex = null;

        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(this.dragIndex));
        requestAnimationFrame(() => item.classList.add("dragging"));
    }

    #onDragOver(e) {
        if (!this.editing || this.dragIndex === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";

        const items = Array.from(
            this.container.querySelectorAll(".control-edit-item"),
        );
        this.#clearDropIndicators(items);

        let targetIndex = items.length;
        for (let i = 0; i < items.length; i++) {
            const rect = items[i].getBoundingClientRect();
            if (e.clientX < rect.left + rect.width / 2) {
                targetIndex = i;
                break;
            }
        }

        this.dropTargetIndex = targetIndex;
        if (targetIndex < items.length) {
            items[targetIndex].classList.add("drop-before");
        } else if (items.length > 0) {
            items[items.length - 1].classList.add("drop-after");
        }
    }

    #onDragLeave(e) {
        if (!this.container.contains(e.relatedTarget)) {
            this.#clearDropIndicators();
        }
    }

    #onDrop(e) {
        if (!this.editing || this.dragIndex === null) return;
        e.preventDefault();

        const from = this.dragIndex;
        const to = this.dropTargetIndex;
        this.dragIndex = null;
        this.dropTargetIndex = null;
        this.#clearDropIndicators();

        if (to === null || to === from || to === from + 1) {
            this.render();
            return;
        }

        const insertAt = to > from ? to - 1 : to;
        this.#commit(() => {
            const [moved] = this.controls.splice(from, 1);
            this.controls.splice(insertAt, 0, moved);
        });
    }

    #onDragEnd() {
        this.dragIndex = null;
        this.dropTargetIndex = null;
        this.#clearDropIndicators();
        this.container
            .querySelectorAll(".control-edit-item.dragging")
            .forEach((el) => el.classList.remove("dragging"));
    }

    #clearDropIndicators(items = null) {
        const els =
            items ?? this.container.querySelectorAll(".control-edit-item");
        els.forEach((el) => el.classList.remove("drop-before", "drop-after"));
    }

    #isModified() {
        return JSON.stringify(this.controls) !== JSON.stringify(this.defaults);
    }

    #load() {
        try {
            const raw = localStorage.getItem(this.storageKey);
            if (!raw) return cloneControls(this.defaults);
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return cloneControls(this.defaults);

            const valid = parsed.filter(isValidCtrl);
            return valid.length === parsed.length
                ? cloneControls(valid)
                : cloneControls(this.defaults);
        } catch {
            return cloneControls(this.defaults);
        }
    }

    #save() {
        localStorage.setItem(this.storageKey, JSON.stringify(this.controls));
    }
}

function isValidCtrl(item) {
    return (
        item &&
        typeof item.icon === "string" &&
        item.icon.trim() !== "" &&
        typeof item.action === "string" &&
        item.action.trim() !== ""
    );
}

function cloneControls(controls) {
    return controls.map((ctrl) => {
        const copy = { icon: ctrl.icon, action: ctrl.action };
        if (ctrl.id) copy.id = ctrl.id;
        if (ctrl.title) copy.title = ctrl.title;
        return copy;
    });
}

function makeEditActionButton(className, title, iconSrc) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `control-edit-action ${className}`;
    btn.title = title;

    const icon = document.createElement("svg-icon");
    icon.setAttribute("src", iconSrc);
    btn.appendChild(icon);
    return btn;
}

document.addEventListener(
    "keydown",
    (e) => {
        if (e.key !== "Escape") return;

        if (controlModal.isOpen()) {
            e.preventDefault();
            e.stopImmediatePropagation();
            controlModal.close();
            return;
        }

        const editing = Array.from(activeInstances).filter(
            (inst) => inst.editing,
        );
        if (editing.length > 0) {
            e.preventDefault();
            e.stopImmediatePropagation();
            editing.forEach((inst) => inst.setEditing(false));
        }
    },
    true,
);
