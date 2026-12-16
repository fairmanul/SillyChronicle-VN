function normalize(value) {
    return String(value ?? '').trim().toLocaleLowerCase();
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

function createSpeaker({ id, name, kind, avatar = '', spriteFolders = [], settings, context }) {
    const customOverride = parseFolderOverrides(settings.characterFolderOverrides).get(normalize(name));
    const nativeOverride = kind === 'character' ? getNativeExpressionOverride(context, avatar) : '';
    // Match SillyTavern's native folder rule: the character's display name is
    // the default folder; expressionOverrides are keyed by the avatar filename
    // (without its extension) and point to an alternate folder/costume.
    // Chronicle's explicit per-character override takes precedence over ST's.
    const folders = [customOverride, nativeOverride, ...spriteFolders].filter(Boolean);
    return {
        id,
        name: String(name ?? '').trim(),
        kind,
        avatar,
        spriteFolders: [...new Set(folders)],
        avatarFallback: kind === 'user' ? '' : getAvatarFallback(context, avatar),
    };
}

/**
 * Build the known speakers for the selected conversation.
 * Group member records remain character cards; a virtual Narrator is only
 * created when no matching card exists in the active cast.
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

    if (group) {
        const disabled = new Set(group.disabled_members ?? []);
        for (const avatar of group.members ?? []) {
            if (disabled.has(avatar)) continue;
            const character = context.characters?.find(item => item.avatar === avatar);
            if (!character?.name) continue;
            add(createSpeaker({
                id: `character:${avatar}`,
                name: character.name,
                kind: 'character',
                avatar,
                spriteFolders: [character.name, withoutExtension(avatar)],
                settings,
                context,
            }));
        }
    } else if (context?.characterId !== undefined && context?.characterId !== null && Number.isInteger(Number(context.characterId))) {
        const character = context.characters?.[Number(context.characterId)];
        if (character?.name) {
            add(createSpeaker({
                id: `character:${character.avatar ?? character.name}`,
                name: character.name,
                kind: 'character',
                avatar: character.avatar,
                spriteFolders: [character.name, withoutExtension(character.avatar)],
                settings,
                context,
            }));
        }
    }

    const personaName = String(context?.name1 || 'User').trim();
    add(createSpeaker({
        id: 'user', name: personaName, kind: 'user',
        spriteFolders: [settings.userSpriteFolder || personaName], settings, context,
    }));

    const userMessage = Boolean(message?.is_user);
    const ownerName = userMessage ? (message?.name || personaName) : (message?.name || context?.name2 || 'Character');
    const ownerAvatar = message?.original_avatar || '';
    if (userMessage && normalize(ownerName) !== normalize(personaName)) {
        add(createSpeaker({ id: `user-message:${ownerName}`, name: ownerName, kind: 'user', settings, context }));
    } else if (!userMessage && !speakers.some(item => normalize(item.name) === normalize(ownerName))) {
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

    for (const name of splitNames(settings.extraSpeakerNames)) {
        if (speakers.some(item => normalize(item.name) === normalize(name))) continue;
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
        id: userMessage ? 'user' : `message-owner:${ownerName}`,
        name: ownerName,
        kind: userMessage ? 'user' : 'character',
        avatar: ownerAvatar,
        spriteFolders: [ownerName, withoutExtension(ownerAvatar)],
        settings,
        context,
    });

    return { speakers: speakers.map(({ _key, ...speaker }) => speaker), originalSpeaker };
}

/**
 * Return the cast to show behind a dialogue part. In group chats this includes
 * companions even when they are not the active speaker. A virtual narrator or
 * custom NPC appears when that speaker is actually speaking.
 */
export function buildVisibleCast(context, message, activeSpeaker, settings) {
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const activeId = activeSpeaker?.id;
    const activeIsUser = activeSpeaker?.kind === 'user';

    // Ordinary companions obey the cast setting. The user's persona is a separate
    // opt-in layer and remains pinned beside the scene even when companions are hidden.
    // Narrator is a dialogue attribution only. It must never occupy a sprite
    // slot or produce a placeholder/avatar card, even when narration is active.
    let cast = settings.showCompanions
        ? speakers.filter(speaker => {
            if (speaker.kind === 'user' || speaker.kind === 'narrator') return false;
            if (speaker.id?.startsWith('extra:') || speaker.id?.startsWith('message-owner:')) {
                return speaker.id === activeId;
            }
            return settings.showCharacterSprites;
        })
        : [activeSpeaker].filter(speaker => speaker && speaker.kind !== 'user' && speaker.kind !== 'narrator');

    if (settings.autoHideSprites) {
        cast = cast.filter(speaker => speaker.id === activeId);
    }

    if (settings.showUserSprites) {
        const userSpeaker = speakers.find(speaker => speaker.kind === 'user');
        if (userSpeaker && !cast.some(speaker => speaker.id === userSpeaker.id)) cast.push(userSpeaker);
    }

    if (activeSpeaker && activeSpeaker.kind !== 'narrator' && !cast.some(speaker => speaker.id === activeId)) {
        const allowed = activeIsUser ? settings.showUserSprites : settings.showCharacterSprites;
        if (allowed) cast.unshift(activeSpeaker);
    }

    // Keep the active speaker and the persona pinned even when the cast is capped.
    const unique = [];
    for (const speaker of cast) {
        if (!speaker || unique.some(item => item.id === speaker.id)) continue;
        unique.push(speaker);
    }
    const limit = Math.max(1, Number(settings.maxCastSprites) || 6);
    let capped = unique.slice(0, limit);
    if (activeSpeaker && activeSpeaker.kind !== 'narrator'
        && (activeIsUser ? settings.showUserSprites : settings.showCharacterSprites)
        && !capped.some(speaker => speaker.id === activeId)) {
        capped.splice(Math.max(0, capped.length - 1), 1, activeSpeaker);
    }
    const user = unique.find(speaker => speaker.kind === 'user');
    if (user && settings.showUserSprites && !capped.some(speaker => speaker.id === user.id)) {
        if (capped.length >= limit) capped[capped.length - 1] = user;
        else capped.push(user);
    }
    return capped;
}

/** True for messages that should appear in the reader's history. */
export function isNavigableMessage(message) {
    if (!message || typeof message.mes !== 'string' || !message.mes.trim()) return false;
    if (message.is_system && message.extra?.type !== 'narrator') return false;
    if (message.extra?.is_hidden || message.extra?.hidden) return false;
    return true;
}
