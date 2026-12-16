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

function getAvatarFallback(context, avatar) {
    if (!avatar || avatar === 'none') return '';
    return context?.getThumbnailUrl?.('avatar', avatar) ?? '';
}

function createSpeaker({ id, name, kind, avatar = '', spriteFolders = [], settings, context }) {
    const override = parseFolderOverrides(settings.characterFolderOverrides).get(normalize(name));
    const folders = [
        override,
        ...spriteFolders,
    ].filter(Boolean);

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
 * Build the cast for the currently selected chat. Group members are mapped by
 * their avatar identifiers; character names are used for dialogue headings.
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
                // In group chats, SillyTavern's standard expression system uses
                // the avatar filename as a sprite-folder candidate. Display name
                // is kept as a compatibility fallback and can be overridden.
                spriteFolders: [withoutExtension(avatar), character.name],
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

    // Register the active persona in every chat, not only user-authored
    // messages. This lets a speaker heading such as "Manul:" inside a shared
    // assistant response resolve to the user's actor and optional sprite pack.
    const personaName = String(context?.name1 || 'User').trim();
    add(createSpeaker({
        id: 'user',
        name: personaName,
        kind: 'user',
        settings,
        context,
    }));

    // Add the current message's speaker even if it is not in the active cast.
    const userMessage = Boolean(message?.is_user);
    const ownerName = userMessage ? (message?.name || personaName) : (message?.name || context?.name2 || 'Character');
    const ownerAvatar = message?.original_avatar || '';
    if (userMessage && normalize(ownerName) !== normalize(personaName)) {
        add(createSpeaker({
            id: `user-message:${ownerName}`,
            name: ownerName,
            kind: 'user',
            settings,
            context,
        }));
    } else if (!userMessage && !speakers.some(item => normalize(item.name) === normalize(ownerName))) {
        add(createSpeaker({
            id: `message-owner:${ownerAvatar || ownerName}`,
            name: ownerName,
            kind: 'character',
            avatar: ownerAvatar,
            spriteFolders: [withoutExtension(ownerAvatar), ownerName],
            settings,
            context,
        }));
    }

    // The configured Narrator label may refer to a real card in the current
    // group. If it does, keep that card; otherwise create a narrator-only actor.
    const narratorName = String(settings.narratorName || 'Narrator').trim();
    if (narratorName && !speakers.some(item => normalize(item.name) === normalize(narratorName))) {
        add(createSpeaker({
            id: 'narrator',
            name: narratorName,
            kind: 'narrator',
            spriteFolders: [settings.narratorSpriteFolder || narratorName],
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

    const fallback = messageSpeaker ?? createSpeaker({
        id: userMessage ? 'user' : `message-owner:${ownerName}`,
        name: ownerName,
        kind: userMessage ? 'user' : 'character',
        avatar: ownerAvatar,
        spriteFolders: [withoutExtension(ownerAvatar), ownerName],
        settings,
        context,
    });

    return { speakers: speakers.map(({ _key, ...speaker }) => speaker), originalSpeaker: fallback };
}

/** True for messages that should appear in the reader's history. */
export function isNavigableMessage(message) {
    if (!message || typeof message.mes !== 'string' || !message.mes.trim()) return false;
    // Exclude hidden/system control messages, but retain explicit narrator
    // messages that use SillyTavern's narrator message type.
    if (message.is_system && message.extra?.type !== 'narrator') return false;
    if (message.extra?.is_hidden || message.extra?.hidden) return false;
    return true;
}
