/**
 * Chronicle VN Reader
 * Entry point for the SillyTavern extension.
 * All visual changes are kept in an overlay; chat objects and message DOM nodes
 * are never rewritten by this extension.
 */
import { initializeChronicleVN } from './src/app.js';

(function bootstrap() {
    try {
        initializeChronicleVN();
    } catch (error) {
        console.error('[Chronicle VN] Initialization failed:', error);
    }
})();
