import {
    registerStatefulIcon,
    resetSvgIconState,
    syncSvgIconState,
    unregisterStatefulIcon,
} from "../controls/stateful-icons.js";

const svgCache = new Map();

/**
 * Fetches an SVG icon from `/app/assets/svg/` with caching.
 * @param {string} src - SVG filename located in `/app/assets/svg/`
 * @returns {Promise<string|null>} SVG markup or null when unavailable
 */
export async function fetchSvgAsset(src) {
    if (!src || src.includes("..") || src.startsWith("/")) {
        return null;
    }

    if (!svgCache.has(src)) {
        const promise = fetch(`/app/assets/svg/${src}`)
            .then((res) => (res.ok ? res.text() : null))
            .catch(() => null);
        svgCache.set(src, promise);
    }

    const svg = await svgCache.get(src);
    if (svg === null) {
        svgCache.delete(src);
    }
    return svg;
}

export default class SvgIcon extends HTMLElement {
    static get observedAttributes() {
        return ["src"];
    }

    constructor() {
        super();

        this._loadToken = 0;
        this.isLoaded = false;
        this._readyPromise = new Promise((resolve) => {
            this._resolveReady = resolve;
        });
    }

    async connectedCallback() {
        registerStatefulIcon(this);
        await this.#load(this.getAttribute("src"));
    }

    disconnectedCallback() {
        unregisterStatefulIcon(this);
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (name === "src" && oldValue !== newValue && this.isConnected) {
            this.isLoaded = false;
            resetSvgIconState(this);
            this._readyPromise = new Promise((resolve) => {
                this._resolveReady = resolve;
            });
            this.#load(newValue);
        }
    }

    async #load(src) {
        const token = ++this._loadToken;
        if (!src) {
            this.innerHTML = "";
            this.isLoaded = false;
            this._resolveReady();
            return;
        }

        const svg = await fetchSvgAsset(src);
        if (token !== this._loadToken) return;

        this.innerHTML = svg ?? "";
        this.isLoaded = Boolean(svg);
        if (this.isLoaded) syncSvgIconState(this);
        this._resolveReady();
    }

    /**
     * Checks if the svg icon finished loading.
     * @returns {Promise}
     */
    waitReady() {
        return this._readyPromise;
    }

    /**
     * Triggers SMIL animation with given ID.
     * @param {string} id - the ID of the animate tag
     */
    triggerAnimation(id) {
        const anim = this.querySelector(`#${id}`);
        if (anim && typeof anim.beginElement === "function") {
            anim.beginElement();
        }
    }
}
