const SCENE_VIGNETTE = 'linear-gradient(180deg, rgba(7, 9, 8, .08), rgba(7, 9, 8, .18) 55%, rgba(7, 9, 8, .48))';

/**
 * Build the background style used by Chronicle's scene from SillyTavern's
 * computed #bg1 styles. #bg1 lives outside the browser fullscreen element, so
 * its image must be copied onto a descendant of the VN root before fullscreen.
 */
export function createSceneBackgroundSnapshot(computedStyle) {
    const image = String(computedStyle?.backgroundImage ?? '').trim();
    if (!image || image === 'none') return null;

    return {
        backgroundImage: `${SCENE_VIGNETTE}, ${image}`,
        backgroundSize: `cover, ${computedStyle.backgroundSize || 'auto'}`,
        backgroundPosition: `center, ${computedStyle.backgroundPosition || '0% 0%'}`,
        backgroundRepeat: `no-repeat, ${computedStyle.backgroundRepeat || 'repeat'}`,
        backgroundColor: computedStyle.backgroundColor || 'transparent',
        backgroundBlendMode: computedStyle.backgroundBlendMode || 'normal',
    };
}

/** Apply a previously captured background snapshot without touching #bg1. */
export function applySceneBackgroundSnapshot(target, snapshot) {
    if (!target?.style) return false;
    const properties = [
        'backgroundImage',
        'backgroundSize',
        'backgroundPosition',
        'backgroundRepeat',
        'backgroundColor',
        'backgroundBlendMode',
    ];

    if (!snapshot) {
        for (const property of properties) target.style[property] = '';
        return false;
    }

    for (const property of properties) {
        target.style[property] = snapshot[property] ?? '';
    }
    return true;
}
