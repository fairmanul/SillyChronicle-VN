/**
 * Chronicle VN Reader entry point.
 * Register during extension activation, then build UI after SillyTavern has
 * emitted APP_INITIALIZED. In ST 1.19.1 the activate hook runs before the
 * application finishes mounting its interface.
 */
import { initializeChronicleVN } from './src/app.js';

let controller = null;
let pendingActivationCleanup = null;

function removePendingActivation() {
    pendingActivationCleanup?.();
    pendingActivationCleanup = null;
}

function startChronicle() {
    if (controller) return;
    try {
        controller = initializeChronicleVN() || null;
        if (!controller) {
            console.error('[Chronicle VN] Initialisation did not return a controller. Check the SillyTavern context and extension panel.');
        }
    } catch (error) {
        console.error('[Chronicle VN] Initialisation failed:', error);
        controller = null;
    }
}

export function activate() {
    if (controller || pendingActivationCleanup) return;

    const context = window.SillyTavern?.getContext?.();
    const eventSource = context?.eventSource;
    const eventTypes = context?.event_types || context?.eventTypes || {};
    const appInitialized = eventTypes.APP_INITIALIZED;

    // APP_INITIALIZED is emitted after the core UI and extension settings
    // containers exist. SillyTavern 1.19.1 also replays this event to listeners
    // registered after initialization, so this covers both timing cases.
    if (eventSource?.on && appInitialized) {
        let started = false;
        const cleanup = () => {
            if (typeof eventSource.off === 'function') eventSource.off(appInitialized, onInitialized);
            else eventSource.removeListener?.(appInitialized, onInitialized);
        };
        const onInitialized = () => {
            if (started) return;
            started = true;
            cleanup();
            pendingActivationCleanup = null;
            startChronicle();
        };

        pendingActivationCleanup = cleanup;
        try {
            eventSource.on(appInitialized, onInitialized);
            // Some EventEmitter implementations replay APP_INITIALIZED
            // synchronously when a late listener is attached.
            if (started) pendingActivationCleanup = null;
        } catch (error) {
            cleanup();
            pendingActivationCleanup = null;
            console.warn('[Chronicle VN] Could not subscribe to APP_INITIALIZED; starting immediately.', error);
            startChronicle();
        }
        return;
    }

    // Compatibility fallback for unusual/custom ST builds without lifecycle events.
    startChronicle();
}

export async function deactivate() {
    removePendingActivation();
    try {
        await controller?.dispose?.();
    } catch (error) {
        console.error('[Chronicle VN] Deactivation failed:', error);
    } finally {
        controller = null;
    }
}
