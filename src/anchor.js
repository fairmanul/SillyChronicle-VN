/**
 * Anchor the VN reader to the visible SillyTavern chat rectangle without
 * changing #chat's display, flex, overflow, or positioning rules.
 *
 * The reader remains a DOM child of #chat so scoped theme/Regex selectors work,
 * but it is viewport-fixed so #chat's own scroll/layout cannot clip the reader.
 */
export function applyChatAnchor(root, chatHost) {
    if (!root || !chatHost || !root.style || typeof chatHost.getBoundingClientRect !== 'function') {
        return { ok: false, reason: 'missing-elements' };
    }

    const rect = chatHost.getBoundingClientRect();
    const values = [rect.top, rect.left, rect.width, rect.height];
    if (!values.every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) {
        return { ok: false, reason: 'zero-sized-chat', rect };
    }

    const set = (name, value) => root.style.setProperty(name, value, 'important');
    set('position', 'fixed');
    set('inset', 'auto');
    set('top', `${rect.top}px`);
    set('left', `${rect.left}px`);
    set('right', 'auto');
    set('bottom', 'auto');
    set('width', `${rect.width}px`);
    set('height', `${rect.height}px`);
    set('max-width', 'none');
    set('max-height', 'none');
    set('margin', '0');
    root.classList?.add('cvn-chat-anchored');
    root.dataset && (root.dataset.anchorState = 'valid');

    return {
        ok: true,
        rect: {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
        },
    };
}
