/**
 * Chronicle VN Reader entry point.
 * Register during extension activation, then build UI after SillyTavern has
 * emitted APP_INITIALIZED. The actual ST 1.19.1 API is globalThis.SillyTavern.
 * Context access is deliberately resolved at activation time, not import time.
 */
// SillyTavern 1.19.1 exposes getContext() through globalThis.SillyTavern.
// Do not use a relative import here: ST can serve local and third-party
// extensions from different URL depths.
import { initializeChronicleVN } from './src/app.js';

let controller = null;
let pendingActivationCleanup = null;

function removePendingActivation() {
    pendingActivationCleanup?.();
    pendingActivationCleanup = null;
}

function getSTContext() {
    const api = globalThis.SillyTavern ?? globalThis.window?.SillyTavern;
    if (typeof api?.getContext !== 'function') {
        throw new Error('SillyTavern.getContext() is not available. Check that this extension is loaded by SillyTavern 1.19.1+.');
    }
    return api.getContext();
}

function startChronicle() {
    if (controller) return true;
    try {
        controller = initializeChronicleVN(getSTContext) || null;
        if (!controller) {
            console.error('[Chronicle VN] Initialisation returned no controller. Check the SillyTavern context and UI hosts.');
            return false;
        }
        return true;
    } catch (error) {
        console.error('[Chronicle VN] Initialisation failed:', error);
        controller = null;
        return false;
    }
}

function waitForUIAndStart() {
    if (controller || pendingActivationCleanup) return;
    let observer = null;
    const tryStart = () => {
        if (controller) {
            observer?.disconnect();
            observer = null;
            pendingActivationCleanup = null;
            return;
        }
        // Do not initialise just because #chat exists: the context and the
        // extension settings host must also be available. Otherwise retry on
        // the next DOM change instead of silently consuming the only attempt.
        let context = null;
        try { context = getSTContext(); } catch { return; }
        const hasSettingsHost = Boolean(document.querySelector('#extensions_settings, #extensions_settings2'));
        const hasChatHost = Boolean(document.querySelector('#chat'));
        if (!context || !hasSettingsHost || !hasChatHost) return;
        if (startChronicle()) {
            observer?.disconnect();
            observer = null;
            pendingActivationCleanup = null;
        }
    };

    if (typeof MutationObserver === 'function' && document.body) {
        observer = new MutationObserver(tryStart);
        observer.observe(document.body, { childList: true, subtree: true });
        pendingActivationCleanup = () => observer?.disconnect();
    }
    tryStart();
}

function subscribeOnce(eventSource, eventName, callback) {
    if (!eventSource?.on || !eventName) return null;
    let subscribed = true;
    const cleanup = () => {
        if (!subscribed) return;
        subscribed = false;
        if (typeof eventSource.removeListener === 'function') eventSource.removeListener(eventName, handler);
        else if (typeof eventSource.off === 'function') eventSource.off(eventName, handler);
    };
    const handler = () => {
        cleanup();
        if (pendingActivationCleanup === cleanup) pendingActivationCleanup = null;
        callback();
    };
    pendingActivationCleanup = cleanup;
    eventSource.on(eventName, handler);
    return cleanup;
}

export function activate() {
    if (controller || pendingActivationCleanup) return;

    let context = null;
    try {
        context = getSTContext();
    } catch (error) {
        console.error('[Chronicle VN] Could not access SillyTavern.getContext():', error);
    }

    const eventSource = context?.eventSource;
    const eventTypes = context?.eventTypes || context?.event_types || {};
    const initializedEvent = eventTypes.APP_INITIALIZED;
    const readyEvent = eventTypes.APP_READY;

    if (eventSource?.on && initializedEvent) {
        // APP_INITIALIZED is the normal startup point. If initialization still
        // cannot complete for a custom build, APP_READY is a second attempt.
        subscribeOnce(eventSource, initializedEvent, () => {
            if (!startChronicle() && readyEvent && readyEvent !== initializedEvent) {
                subscribeOnce(eventSource, readyEvent, () => {
                    if (!startChronicle()) waitForUIAndStart();
                });
            }
        });
        return;
    }

    // Fallback for custom SillyTavern builds without the public event bus.
    waitForUIAndStart();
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
