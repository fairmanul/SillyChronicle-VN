function normalize(value) {
    return String(value ?? '').trim().toLocaleLowerCase();
}

function parseIgnoredSpeakerKeys(value) {
    return new Set((Array.isArray(value) ? value : String(value ?? '').split(/[\n,;]+/))
        .map(item => normalize(item))
        .filter(Boolean));
}

function isIgnoredSpeaker(speaker, ignoredNames) {
    return ignoredNames.has(normalize(speaker?.name)) || ignoredNames.has(normalize(speaker?.id));
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function withoutExtension(value) {
    return String(value ?? '').replace(/\.[^/.]+$/, '');
}

function splitNames(value) {
    return String(value ?? '')
        .split(/[\n,;]+/)
        .map(name => name.trim())
        .filter(Boolean);
}

function parseFolderOverrides(value) {
    const result = new Map();
    for (const line of String(value ?? '').split(/\r?\n/)) {
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const name = line.slice(0, separator).trim();
        const folder = line.slice(separator + 1).trim();
        if (name && folder) result.set(normalize(name), folder);
    }
    return result;
}

function getNativeExpressionOverride(context, avatar) {
    const avatarKey = withoutExtension(avatar);
    if (!avatarKey) return '';
    const overrides = context?.extensionSettings?.expressionOverrides;
    if (!Array.isArray(overrides)) return '';
    const match = overrides.find(item => normalize(item?.name) === normalize(avatarKey));
    return typeof match?.path === 'string' ? match.path.trim() : '';
}

function getAvatarFallback(context, avatar) {
    if (!avatar || avatar === 'none') return '';
    try {
        return context?.getThumbnailUrl?.('avatar', avatar) ?? '';
    } catch (error) {
        console.debug('[Chronicle VN] Could not resolve character portrait:', avatar, error);
        return '';
    }
}

function getUserAvatarFallback(context) {
    if (typeof document === 'undefined') return '';
    try {
        const selected = document.querySelector('#user_avatar_block .avatar-container.selected');
        const avatarId = selected?.getAttribute('data-avatar-id') || '';
        if (avatarId) return context?.getThumbnailUrl?.('persona', avatarId) ?? '';
        const nativeUserImage = document.querySelector('#chat .mes[is_user="true"] .avatar img');
        return nativeUserImage?.currentSrc || nativeUserImage?.src || '';
    } catch (error) {
        console.debug('[Chronicle VN] Could not resolve the active persona portrait.', error);
        return '';
    }
}

function createSpeaker({ id, name, kind, avatar = '', spriteFolders = [], settings, context }) {
    const customOverride = parseFolderOverrides(settings.characterFolderOverrides).get(normalize(name));
    const nativeOverride = kind === 'character' ? getNativeExpressionOverride(context, avatar) : '';
    // Native Expression Overrides use the avatar filename stem as their key.
    // Custom Chronicle folders take precedence, followed by ST's native override,
    // the card name, and finally the avatar filename stem.
    const folders = [customOverride, nativeOverride, ...spriteFolders].filter(Boolean);
    return {
        id,
        name: String(name ?? '').trim(),
        kind,
        avatar,
        spriteFolders: [...new Set(folders)],
        avatarFallback: kind === 'user' ? getUserAvatarFallback(context) : (kind === 'narrator' ? '' : getAvatarFallback(context, avatar)),
    };
}

function charactersOf(context) {
    return Array.isArray(context?.characters) ? context.characters : [];
}

// The full Tavern card library can be large. Keep a weakly-held index per
// characters array, similar to Teyvat's card-index.js, rather than scanning all
// cards for every speaker heading on every page render.
const cardLibraryIndexes = new WeakMap();

function buildCardLibraryIndex(cards) {
    const byAvatar = new Map();
    const byName = new Map();
    for (let index = 0; index < cards.length; index++) {
        const card = cards[index];
        if (card?.avatar != null && !byAvatar.has(String(card.avatar))) {
            byAvatar.set(String(card.avatar), index);
        }
        const name = normalize(card?.name);
        if (name && !byName.has(name)) byName.set(name, index);
    }
    const cached = {
        // SillyTavern can mutate a card's name/avatar in place without
        // replacing the `characters` array or changing its length. A cheap
        // identity snapshot keeps the lookup index correct after renames.
        signature: JSON.stringify(cards.map(card => [
            String(card?.avatar ?? ''),
            normalize(card?.name),
        ])),
        byAvatar,
        byName,
    };
    cardLibraryIndexes.set(cards, cached);
    return cached;
}

function cardLibraryIndex(cards) {
    const cached = cardLibraryIndexes.get(cards);
    const signature = JSON.stringify(cards.map(card => [
        String(card?.avatar ?? ''),
        normalize(card?.name),
    ]));
    if (cached && cached.signature === signature) return cached;
    return buildCardLibraryIndex(cards);
}

function cardByAvatar(context, avatar) {
    if (!avatar) return undefined;
    const cards = charactersOf(context);
    if (!cards.length) return undefined;
    let index = cardLibraryIndex(cards);
    let position = index.byAvatar.get(String(avatar));
    if (position !== undefined && String(cards[position]?.avatar ?? '') !== String(avatar)) {
        index = buildCardLibraryIndex(cards);
        position = index.byAvatar.get(String(avatar));
    }
    if (position === undefined) {
        const found = cards.find(card => String(card?.avatar ?? '') === String(avatar));
        if (found) buildCardLibraryIndex(cards);
        return found;
    }
    return cards[position];
}

function cardByName(context, name, preferredAvatar = '') {
    const key = normalize(name);
    if (!key) return undefined;
    const cards = charactersOf(context);
    if (!cards.length) return undefined;
    let index = cardLibraryIndex(cards);
    let position = index.byName.get(key);
    if (position !== undefined && normalize(cards[position]?.name) !== key) {
        index = buildCardLibraryIndex(cards);
        position = index.byName.get(key);
    }
    if (position === undefined) {
        const found = cards.find(card => normalize(card?.name) === key);
        if (found) {
            buildCardLibraryIndex(cards);
            position = cardLibraryIndex(cards).byName.get(key);
        }
    }
    if (position === undefined) return undefined;
    const first = cards[position];
    if (!preferredAvatar || first.avatar === preferredAvatar) return first;
    // Duplicate display names are rare; preserve the previous behavior of
    // preferring a matching avatar while otherwise using the first library hit.
    return cards.slice(position + 1).find(card => normalize(card?.name) === key && card.avatar === preferredAvatar) ?? first;
}

/**
 * Extract only line-leading labels. The result is used to resolve names against
 * the actual Tavern card library; arbitrary prose such as "North: the wind..."
 * is not promoted to a speaker unless a matching character card exists.
 */
export function extractSpeakerHeadingNames(source) {
    const normalizedSource = String(source ?? '')
        .replace(/<br\s*\/?\s*>/gi, '\n')
        .replace(/<\/(?:p|blockquote)\s*>/gi, '\n');
    const names = [];
    const labelPattern = /^\s*(?:\*\*|__|\*|_)?\s*\[?([\p{L}\p{N}][\p{L}\p{M}\p{N}'’._ -]{0,59}?)\]?\s*(?:\(([^)\r\n]{1,40})\)|\[([^\]\r\n]{1,40})\])?\s*(?:\*\*|__|\*|_)?\s*[:：]\s*/u;
    const standalonePattern = /^\s*(?:\*\*|__|\*|_)?\s*\[?([\p{L}\p{N}][\p{L}\p{M}\p{N}'’._ -]{0,59}?)\]?(?:\s*(?:\(([^)\r\n]{1,40})\)|\[([^\]\r\n]{1,40})\]))?\s*(?:\*\*|__|\*|_)?\s*$/u;
    const divStack = [];
    for (const line of normalizedSource.split(/\r\n|\r|\n/)) {
        let insideYanooc = divStack.some(item => item.yanooc);
        for (const match of line.matchAll(/<\s*(\/?)\s*div\b([^>]*)>/gi)) {
            if (match[1]) {
                if (divStack.length) divStack.pop();
            } else {
                const classMatch = match[2].match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
                const classes = classMatch?.[1] ?? classMatch?.[2] ?? classMatch?.[3] ?? '';
                const isYanooc = /(?:^|[\s_-])yanooc(?:$|[\s_-])/i.test(classes);
                insideYanooc ||= isYanooc;
                divStack.push({ yanooc: isYanooc || divStack.some(item => item.yanooc) });
            }
        }
        if (insideYanooc) continue;
        const clean = line.replace(/<[^>]*>/g, '');
        const match = clean.match(labelPattern) || clean.match(standalonePattern);
        const name = match?.[1]?.trim();
        if (name && !names.some(item => normalize(item) === normalize(name))) names.push(name);
    }
    return names;
}

function containsSpeakerTag(source, tagName) {
    const escaped = escapeRegex(tagName);
    return new RegExp(`<\\s*${escaped}(?::[a-z0-9_-]+)?(?=\\s|>)`, 'i').test(String(source ?? ''));
}

function containsNamedSpriteMarker(source, speakerName) {
    const escaped = escapeRegex(speakerName);
    return new RegExp(`<img\\s*(?:=\\s*|\\s+src\\s*=\\s*)["']?${escaped}_`, 'i').test(String(source ?? ''));
}

function extractSpeakerTagAliasTargets(source, aliases) {
    const targets = [];
    for (const line of String(aliases ?? '').split(/\r?\n/)) {
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const speakerName = line.slice(0, separator).trim();
        const names = line.slice(separator + 1).split(/[,;]+/).map(value => value.trim()).filter(Boolean);
        if (names.some(name => containsSpeakerTag(source, name))) targets.push(speakerName);
    }
    return targets;
}

function referencedMarkupSpeakerNames(source, context, settings) {
    const value = String(source ?? '');
    const names = new Set(extractSpeakerTagAliasTargets(value, settings?.speakerTagAliases));
    const tagBases = new Set();
    for (const match of value.matchAll(/<\s*([a-z][\w:-]*)\b[^>]*>/gi)) {
        const tagName = match[1].split(':', 1)[0];
        if (tagName && !['div', 'span', 'p', 'img', 'br', 'style', 'script', 'a', 'strong', 'em', 'b', 'i'].includes(tagName.toLowerCase())) {
            tagBases.add(normalize(tagName));
        }
    }
    for (const card of charactersOf(context)) {
        const name = String(card?.name ?? '').trim();
        if (!name) continue;
        if (tagBases.has(normalize(name)) || containsNamedSpriteMarker(value, name)) names.add(name);
    }
    return [...names];
}

function makeCardSpeaker(context, card, settings) {
    if (!card?.name) return null;
    const avatar = String(card.avatar ?? '');
    return createSpeaker({
        id: `character:${avatar || normalize(card.name)}`,
        name: card.name,
        kind: 'character',
        avatar,
        spriteFolders: [card.name, withoutExtension(avatar)],
        settings,
        context,
    });
}

/**
 * Build the known speakers for this message.
 *
 * In addition to the active character/group, discover card-backed names used
 * as explicit speaker headings in the message. This mirrors Teyvat's
 * cardByName/cardByAvatar lookup and allows an AI to voice another card from
 * the Tavern library without requiring a manual extra-speaker entry.
 */
export function buildSpeakerDirectory(context, message, settings) {
    const speakers = [];
    const add = speaker => {
        if (!speaker?.name) return;
        const key = `${normalize(speaker.name)}|${speaker.avatar ?? ''}|${speaker.kind}`;
        if (!speakers.some(item => item._key === key)) speakers.push({ ...speaker, _key: key });
    };

    const group = context?.groupId
        ? context.groups?.find(item => String(item.id) === String(context.groupId))
        : null;
    const activeMembers = new Set();
    const disabledMembers = new Set(group?.disabled_members ?? []);

    if (group) {
        for (const avatar of group.members ?? []) {
            if (!avatar || disabledMembers.has(avatar)) continue;
            activeMembers.add(String(avatar));
            const card = cardByAvatar(context, avatar);
            const speaker = makeCardSpeaker(context, card, settings);
            if (speaker) add(speaker);
        }
    } else if (context?.characterId !== undefined && context?.characterId !== null && Number.isInteger(Number(context.characterId))) {
        const card = charactersOf(context)[Number(context.characterId)];
        const speaker = makeCardSpeaker(context, card, settings);
        if (speaker) add(speaker);
    }

    const personaName = String(context?.name1 || 'User').trim();
    add(createSpeaker({
        id: 'user', name: personaName, kind: 'user',
        spriteFolders: [settings.userSpriteFolder || personaName], settings, context,
    }));

    const userMessage = Boolean(message?.is_user);
    const ownerName = userMessage ? (message?.name || personaName) : (message?.name || context?.name2 || 'Character');
    const ownerAvatar = message?.original_avatar || '';

    // The message owner is authoritative. Resolve by avatar first, then by card
    // name, as a group member can be present even if context.characters ordering
    // or the current group cache changed since the message was stored.
    if (!userMessage) {
        const ownerCard = cardByAvatar(context, ownerAvatar) || cardByName(context, ownerName, ownerAvatar);
        if (ownerCard) add(makeCardSpeaker(context, ownerCard, settings));
        else if (!speakers.some(item => normalize(item.name) === normalize(ownerName))) {
            add(createSpeaker({
                id: `message-owner:${ownerAvatar || ownerName}`,
                name: ownerName,
                kind: 'character',
                avatar: ownerAvatar,
                spriteFolders: [ownerName, withoutExtension(ownerAvatar)],
                settings,
                context,
            }));
        }
    } else if (normalize(ownerName) !== normalize(personaName)) {
        add(createSpeaker({ id: `user-message:${ownerName}`, name: ownerName, kind: 'user', settings, context }));
    }

    const narratorName = String(settings.narratorName || 'Narrator').trim();
    if (narratorName && !speakers.some(item => normalize(item.name) === normalize(narratorName))) {
        add(createSpeaker({
            id: 'narrator',
            name: narratorName,
            kind: 'narrator',
            spriteFolders: [],
            settings,
            context,
        }));
    }

    // Resolve headings against the complete Tavern character library. A card
    // that is not a group member can still be explicitly voiced in one message.
    // Disabled members remain disabled unless a user deliberately labels them
    // as an external guest (not possible when the same avatar belongs to group).
    for (const headingName of extractSpeakerHeadingNames(message?.mes)) {
        if (normalize(headingName) === normalize(narratorName)) continue;
        const existingCharacter = speakers.find(item => item.kind === 'character' && normalize(item.name) === normalize(headingName));
        if (existingCharacter) continue;
        const card = cardByName(context, headingName, ownerAvatar);
        if (!card) continue;
        if (group && group.members?.includes(card.avatar) && disabledMembers.has(card.avatar)) continue;
        // The card and user persona are allowed to share a visible name. Their
        // IDs/kinds stay distinct, so the renderer can choose the right portrait.
        add(makeCardSpeaker(context, card, settings));
    }

    // Named sprite markers and custom speaker tags can reference a card that is
    // not a current group member. Resolve those references before parsing so a
    // marker can update the target actor's expression without changing who speaks.
    for (const referencedName of referencedMarkupSpeakerNames(message?.mes, context, settings)) {
        if (normalize(referencedName) === normalize(narratorName)) continue;
        if (speakers.some(item => item.kind === 'character' && normalize(item.name) === normalize(referencedName))) continue;
        const card = cardByName(context, referencedName, ownerAvatar);
        if (!card) continue;
        if (group && group.members?.includes(card.avatar) && disabledMembers.has(card.avatar)) continue;
        add(makeCardSpeaker(context, card, settings));
    }

    for (const name of splitNames(settings.extraSpeakerNames)) {
        if (speakers.some(item => normalize(item.name) === normalize(name))) continue;
        const card = cardByName(context, name, ownerAvatar);
        if (card) {
            add(makeCardSpeaker(context, card, settings));
            continue;
        }
        add(createSpeaker({
            id: `extra:${normalize(name)}`,
            name,
            kind: normalize(name) === normalize(narratorName) ? 'narrator' : 'character',
            spriteFolders: [name],
            settings,
            context,
        }));
    }

    const messageSpeaker = userMessage
        ? speakers.find(item => item.kind === 'user' && normalize(item.name) === normalize(ownerName))
        : speakers.find(item => item.avatar && item.avatar === ownerAvatar)
            ?? speakers.find(item => normalize(item.name) === normalize(ownerName));

    const originalSpeaker = messageSpeaker ?? createSpeaker({
        id: userMessage ? 'user' : `message-owner:${ownerAvatar || ownerName}`,
        name: ownerName,
        kind: userMessage ? 'user' : 'character',
        avatar: ownerAvatar,
        spriteFolders: [ownerName, withoutExtension(ownerAvatar)],
        settings,
        context,
    });

    // Keep the active membership set exposed for callers/tests, without adding
    // mutable state to the original SillyTavern context or message.
    return {
        speakers: speakers.map(({ _key, ...speaker }) => speaker),
        originalSpeaker,
        activeMemberAvatars: activeMembers,
    };
}

/**
 * Return the cast to show behind a dialogue part. In group chats this includes
 * known cast cards plus explicitly voiced card-backed guests. Narrator is only
 * a name plate and never occupies a sprite slot.
 */
export function buildVisibleCast(context, message, activeSpeaker, settings) {
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const ignoredNames = parseIgnoredSpeakerKeys(settings?.ignoredSpeakerNames);
    const visibleSpeakers = speakers.filter(speaker => !isIgnoredSpeaker(speaker, ignoredNames));
    const visibleActiveSpeaker = activeSpeaker && !isIgnoredSpeaker(activeSpeaker, ignoredNames) ? activeSpeaker : null;
    const activeId = visibleActiveSpeaker?.id;
    const activeIsUser = visibleActiveSpeaker?.kind === 'user';
    const activeAllowed = Boolean(visibleActiveSpeaker && visibleActiveSpeaker.kind !== 'narrator'
        && (activeIsUser ? settings.showUserSprites : settings.showCharacterSprites));

    let companions = settings.showCompanions
        ? visibleSpeakers.filter(speaker => {
            if (speaker.kind === 'user' || speaker.kind === 'narrator') return false;
            if (speaker.id?.startsWith('extra:') || speaker.id?.startsWith('message-owner:')) {
                return speaker.id === activeId;
            }
            return settings.showCharacterSprites;
        })
        : [];

    if (settings.autoHideSprites) companions = companions.filter(speaker => speaker.id === activeId);

    // The active speaker owns the first slot. Character cards and the active
    // persona can legitimately share a display name, but showing both creates
    // a misleading duplicate portrait. Deduplicate by visible name as well as
    // identity, always preserving the active speaker's sprite.
    const ordered = [];
    const seenIds = new Set();
    const seenNames = new Set();
    const pushUnique = speaker => {
        if (!speaker || seenIds.has(speaker.id)) return;
        const nameKey = normalize(speaker.name).replace(/\s+/g, ' ');
        if (nameKey && seenNames.has(nameKey)) return;
        seenIds.add(speaker.id);
        if (nameKey) seenNames.add(nameKey);
        ordered.push(speaker);
    };

    if (activeAllowed) pushUnique(visibleActiveSpeaker);
    for (const speaker of companions) pushUnique(speaker);

    if (settings.showUserSprites) {
        const userSpeaker = visibleSpeakers.find(speaker => speaker.kind === 'user');
        pushUnique(userSpeaker);
    }

    const limit = Math.max(1, Number(settings.maxCastSprites) || 6);
    return ordered.slice(0, limit);
}

/** True for messages that should appear in the reader's history. */
export function isNavigableMessage(message) {
    if (!message || typeof message.mes !== 'string' || !message.mes.trim()) return false;
    if (message.is_system && message.extra?.type !== 'narrator') return false;
    if (message.extra?.is_hidden || message.extra?.hidden) return false;
    return true;
}
