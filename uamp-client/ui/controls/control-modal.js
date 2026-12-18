import Api from "../../api.js";
import { fetchSvgAsset } from "../components/svg-icon.js";
import { AVAILABLE_ICONS } from "./icons.js";

class ControlModal {
    constructor() {
        this.overlay = null;
        this.onSave = null;
        this.onDelete = null;
        this.existingId = null;

        this.actionTimer = null;
        this.actionCheckToken = 0;
        this.iconCheckToken = 0;
        this.lastValidatedAction = null;
        this.lastActionValid = false;
    }

    open({ control, onSave, onDelete }) {
        this.#createDom();
        this.onSave = onSave;
        this.onDelete = onDelete;
        this.existingId = control?.id ?? null;

        const isEdit = Boolean(control);
        this.heading.textContent = isEdit ? "Edit Control" : "Add Control";
        this.saveBtn.textContent = isEdit ? "Save" : "Add";
        this.deleteBtn.style.display = onDelete ? "inline-flex" : "none";

        this.actionInput.value = control?.action ?? "";
        this.titleInput.value = control?.title ?? "";
        this.iconInput.value = control?.icon ?? "circle.svg";

        this.lastValidatedAction = null;
        this.lastActionValid = false;
        this.#setStatus(this.actionStatus, "", "");
        this.actionInput.classList.remove("invalid");

        this.#updateIconSelection(this.iconInput.value);
        this.#validateIcon(this.iconInput.value);
        if (this.actionInput.value.trim()) {
            this.#validateAction(this.actionInput.value);
        }

        this.overlay.classList.add("open");
        requestAnimationFrame(() => this.actionInput.focus());
    }

    close() {
        if (!this.overlay) return;
        this.overlay.classList.remove("open");
        clearTimeout(this.actionTimer);
    }

    isOpen() {
        return Boolean(this.overlay?.classList.contains("open"));
    }

    #createDom() {
        if (this.overlay) return;

        const overlay = document.createElement("div");
        overlay.className = "control-modal-overlay";

        const modal = document.createElement("form");
        modal.className = "control-modal";
        modal.noValidate = true;

        const header = document.createElement("div");
        header.className = "control-modal-header";
        this.heading = document.createElement("h2");
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "control-modal-close";
        closeBtn.textContent = "×";
        closeBtn.title = "Close";
        closeBtn.onclick = () => this.close();
        header.append(this.heading, closeBtn);

        this.actionInput = document.createElement("input");
        this.actionInput.type = "text";
        this.actionInput.className = "form-input";
        this.actionInput.placeholder = "pp";
        this.actionStatus = document.createElement("span");
        this.actionStatus.className = "control-modal-status";
        const actionGroup = makeField(
            "Action",
            this.actionInput,
            "e.g. pp, ps, ns, stop, mute, push=none, pop, ff=10, rw=10",
        );
        actionGroup.appendChild(this.actionStatus);

        this.titleInput = document.createElement("input");
        this.titleInput.type = "text";
        this.titleInput.className = "form-input";
        this.titleInput.placeholder = "Text...";
        const titleGroup = makeField(
            "Tooltip",
            this.titleInput,
            "Title text shown on hover.",
        );

        const iconGroup = this.#buildIconField();
        const footer = this.#buildFooter();

        modal.append(header, actionGroup, titleGroup, iconGroup, footer);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        this.overlay = overlay;

        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) this.close();
        });
        this.actionInput.addEventListener("input", () => {
            clearTimeout(this.actionTimer);
            const val = this.actionInput.value;
            this.actionTimer = setTimeout(() => this.#validateAction(val), 200);
        });
        this.iconInput.addEventListener("input", () => {
            const val = this.iconInput.value.trim();
            this.#updateIconSelection(val);
            this.#validateIcon(val);
        });
        modal.addEventListener("submit", async (e) => {
            e.preventDefault();
            await this.#submit();
        });
    }

    #buildIconField() {
        const iconGroup = document.createElement("div");
        iconGroup.className = "control-modal-field";

        const iconLabel = document.createElement("span");
        iconLabel.className = "control-modal-label";
        iconLabel.textContent = "Icon (/app/assets/svg/...)";

        const iconRow = document.createElement("div");
        iconRow.className = "control-icon-input-row";
        const preview = document.createElement("div");
        preview.className = "icon-preview";
        this.iconPreviewEl = document.createElement("svg-icon");
        preview.appendChild(this.iconPreviewEl);

        this.iconInput = document.createElement("input");
        this.iconInput.type = "text";
        this.iconInput.className = "form-input";
        this.iconInput.placeholder = "play.svg";
        iconRow.append(preview, this.iconInput);

        this.iconStatus = document.createElement("span");
        this.iconStatus.className = "control-modal-status";

        this.iconGrid = document.createElement("div");
        this.iconGrid.className = "icon-picker-grid";
        for (const name of AVAILABLE_ICONS) {
            const tile = document.createElement("button");
            tile.type = "button";
            tile.className = "icon-picker-item";
            tile.dataset.icon = name;
            tile.title = name;
            const iconEl = document.createElement("svg-icon");
            iconEl.setAttribute("src", name);
            tile.appendChild(iconEl);
            tile.addEventListener("click", () => {
                this.iconInput.value = name;
                this.#updateIconSelection(name);
                this.#validateIcon(name);
            });
            this.iconGrid.appendChild(tile);
        }

        iconGroup.append(iconLabel, iconRow, this.iconStatus, this.iconGrid);
        return iconGroup;
    }

    #buildFooter() {
        const footer = document.createElement("div");
        footer.className = "control-modal-footer";

        this.deleteBtn = document.createElement("button");
        this.deleteBtn.type = "button";
        this.deleteBtn.className = "control-modal-btn danger";
        this.deleteBtn.textContent = "Delete";
        this.deleteBtn.onclick = () => {
            if (this.onDelete) this.onDelete();
            this.close();
        };

        const spacer = document.createElement("div");
        spacer.className = "control-modal-spacer";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "control-modal-btn";
        cancelBtn.textContent = "Cancel";
        cancelBtn.onclick = () => this.close();

        this.saveBtn = document.createElement("button");
        this.saveBtn.type = "submit";
        this.saveBtn.className = "control-modal-btn primary";
        this.saveBtn.textContent = "Save";

        footer.append(this.deleteBtn, spacer, cancelBtn, this.saveBtn);
        return footer;
    }

    #updateIconSelection(iconName) {
        const trimmed = iconName.trim();
        this.iconPreviewEl.setAttribute("src", trimmed);
        this.iconGrid.querySelectorAll(".icon-picker-item").forEach((tile) => {
            tile.classList.toggle("selected", tile.dataset.icon === trimmed);
        });
    }

    async #validateIcon(iconName) {
        const token = ++this.iconCheckToken;
        const trimmed = iconName.trim();
        if (!trimmed) {
            this.iconInput.classList.add("invalid");
            this.#setStatus(this.iconStatus, "Icon is required.", "error");
            return false;
        }

        const svg = await fetchSvgAsset(trimmed);
        if (token !== this.iconCheckToken) return false;

        if (!svg) {
            this.iconInput.classList.add("invalid");
            this.#setStatus(
                this.iconStatus,
                `Icon "${trimmed}" not found in /app/assets/svg/.`,
                "error",
            );
            return false;
        }

        this.iconInput.classList.remove("invalid");
        this.#setStatus(this.iconStatus, "", "");
        return true;
    }

    async #validateAction(actionStr) {
        const token = ++this.actionCheckToken;
        const trimmed = actionStr.trim();
        const parts = splitCtrlActions(trimmed);

        if (!trimmed || parts.length === 0) {
            this.actionInput.classList.add("invalid");
            this.#setStatus(this.actionStatus, "Action is required.", "error");
            this.lastValidatedAction = trimmed;
            this.lastActionValid = false;
            return false;
        }

        try {
            const results = await Api.checkCtrl(parts);
            if (token !== this.actionCheckToken) return this.lastActionValid;

            const error = results.find((r) => r !== null);
            this.lastValidatedAction = trimmed;
            if (error) {
                this.lastActionValid = false;
                this.actionInput.classList.add("invalid");
                this.#setStatus(this.actionStatus, error, "error");
                return false;
            }

            this.lastActionValid = true;
            this.actionInput.classList.remove("invalid");
            this.#setStatus(
                this.actionStatus,
                "Valid control action.",
                "valid",
            );
            return true;
        } catch {
            if (token !== this.actionCheckToken) return true;
            this.actionInput.classList.remove("invalid");
            this.#setStatus(
                this.actionStatus,
                "Could not verify action with server.",
                "warn",
            );
            return true;
        }
    }

    async #submit() {
        const action = this.actionInput.value.trim();
        const icon = this.iconInput.value.trim();
        const title = this.titleInput.value.trim();

        const [actionOk, iconOk] = await Promise.all([
            this.lastValidatedAction === action && this.lastActionValid
                ? true
                : this.#validateAction(action),
            this.#validateIcon(icon),
        ]);

        if (!actionOk || !iconOk) return;

        const result = { icon, action };
        if (title) result.title = title;
        if (this.existingId) result.id = this.existingId;

        if (this.onSave) {
            this.onSave(result);
        }
        this.close();
    }

    #setStatus(el, text, state) {
        el.textContent = text;
        el.classList.remove("error", "valid", "warn");
        if (state) el.classList.add(state);
    }
}

export const controlModal = new ControlModal();

/** Splits the given query into individual ctrl actions. */
function splitCtrlActions(query) {
    return query
        .split("&")
        .map((part) => {
            const raw = part.replace(/\+/g, " ");
            try {
                return decodeURIComponent(raw);
            } catch {
                return raw;
            }
        })
        .filter((part) => part.length > 0);
}

/** Creates the modal field. */
function makeField(label, input, hint = "") {
    const field = document.createElement("label");
    field.className = "control-modal-field";

    const labelEl = document.createElement("span");
    labelEl.className = "control-modal-label";
    labelEl.textContent = label;

    field.append(labelEl);
    if (hint) {
        const hintEl = document.createElement("span");
        hintEl.className = "control-modal-hint";
        hintEl.textContent = hint;
        field.appendChild(hintEl);
    }

    field.append(input);
    return field;
}
