/**
 * Icon mappings that to make them react based on the state of the app. Adding
 * entries allows all the icons using the set svg to animate/react.
 *
 * Each entry supports:
 * - `getState(app)`: gets the current state from the given app.
 * - `getAnimation(value, prevValue)`: returns the `<animate>` ID to trigger
 * - `initState`: the initial state of the SVG
 */
export const STATEFUL_ICONS = {
    "play_pause.svg": {
        getState: (app) => Boolean(app.player?.isPlaying()),
        getAnimation: (playing) =>
            playing ? "from_play_to_pause" : "from_pause_to_play",
        initState: false,
    },
};

const connectedIcons = new Set();
const lastIconStates = new WeakMap();

/**
 * Registers an `<svg-icon>` to receive state-driven animations.
 *
 * It skips the icon if it's not in the `STATEFUL_ICONS` mapping.
 */
export function registerStatefulIcon(icon) {
    const src = icon.getAttribute("src");
    const stateful = Boolean(src && STATEFUL_ICONS[src]);
    if (stateful) {
        connectedIcons.add(icon);
    }
}

/** Unregisters an `<svg-icon>` when disconnected. */
export function unregisterStatefulIcon(icon) {
    connectedIcons.delete(icon);
    lastIconStates.delete(icon);
}

/**
 * Clears cached state for an `<svg-icon>`.
 *
 * This can be used, for example, when the `src` changes.
 */
export function resetSvgIconState(icon) {
    lastIconStates.delete(icon);
}

/**
 * Syncs all connected stateful `<svg-icon>` elements with given app.
 *
 * `app` defaults to `window.app`.
 */
export function syncStatefulIcons(app = window.app) {
    connectedIcons.forEach((icon) => {
        if (icon.isLoaded) syncSvgIconState(icon, app);
    });
}

/**
 * Syncs the given `<svg-icon>` element to the given app state.
 * @param {HTMLElement} icon - `<svg-icon>` instance
 */
export function syncSvgIconState(icon, app = window.app) {
    const spec = STATEFUL_ICONS[icon.getAttribute("src")];
    if (!spec) return;

    const prev = lastIconStates.has(icon)
        ? lastIconStates.get(icon)
        : spec.initState;
    const next = spec.getState(app);
    lastIconStates.set(icon, next);

    if (prev === next) return;

    const anim = spec.getAnimation(next, prev);
    if (anim) {
        icon.triggerAnimation(anim);
    }
}
