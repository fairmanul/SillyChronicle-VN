const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

/**
 * Per-speaker overrides:
 *   Yar = 620Hz | 85% | 22ms
 * Values are pitch in Hz, speaker volume multiplier, and text interval.
 */
export function parseSpeakerBlipOverrides(source) {
    const result = new Map();
    for (const line of String(source ?? '').split(/\r?\n/)) {
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const name = line.slice(0, separator).trim().toLocaleLowerCase();
        if (!name) continue;
        const fields = line.slice(separator + 1).split('|').map(value => value.trim());
        const frequency = clamp(fields[0]?.replace(/\s*hz$/i, ''), 120, 2200, NaN);
        const volume = fields[1] === undefined ? 100 : clamp(fields[1].replace(/\s*%$/, ''), 0, 100, 100);
        const delay = fields[2] === undefined ? null : clamp(fields[2].replace(/\s*ms$/i, ''), 0, 250, null);
        if (!Number.isFinite(frequency)) continue;
        result.set(name, { frequency, volumeMultiplier: volume, delayMs: delay, source: 'chronicle' });
    }
    return result;
}

function extensionVoiceProfile(context, speaker) {
    const blipSettings = context?.extensionSettings?.blip;
    if (!blipSettings || typeof blipSettings !== 'object') return null;
    const voiceMap = blipSettings.voiceMap && typeof blipSettings.voiceMap === 'object' ? blipSettings.voiceMap : {};
    const voice = voiceMap[speaker?.name] ?? voiceMap.default ?? null;
    const audioSettings = voice?.audioSettings ?? {};
    const minFrequency = clamp(audioSettings.minFrequency ?? blipSettings.generatedMinFrequency, 120, 2200, 440);
    const maxFrequency = clamp(audioSettings.maxFrequency ?? blipSettings.generatedMaxFrequency, minFrequency, 2200, minFrequency);
    const hasVoiceProfile = Boolean(voice);
    const hasGeneratedFrequency = voice?.audioOrigin === 'generated'
        || (!voice && Number.isFinite(Number(blipSettings.generatedMinFrequency)));
    return {
        ...(hasGeneratedFrequency ? { frequency: (minFrequency + maxFrequency) / 2 } : {}),
        volumeMultiplier: clamp(voice?.audioVolume ?? voice?.audioVolumeMultiplier, 0, 100, 100),
        delayMs: hasVoiceProfile ? clamp(voice?.textSpeed, 0, 250, null) : null,
        commaPauseMs: hasVoiceProfile ? clamp(voice?.commaDelay, 0, 1000, null) : null,
        sentencePauseMs: hasVoiceProfile ? clamp(voice?.phraseDelay, 0, 1500, null) : null,
        source: hasVoiceProfile ? 'extension-blip' : 'extension-blip-default',
    };
}

/** Combine Chronicle overrides with Blip's saved voiceMap when it is available. */
export function resolveSpeakerBlipProfile(context, speaker, settings = {}) {
    const name = String(speaker?.name ?? '').toLocaleLowerCase();
    const override = parseSpeakerBlipOverrides(settings.speakerBlipOverrides).get(name);
    const extension = settings.useBlipExtensionProfiles === false ? null : extensionVoiceProfile(context, speaker);
    const fallback = {
        frequency: clamp(settings.streamingBlipFrequency, 120, 2200, 640),
        volumeMultiplier: 100,
        delayMs: null,
        commaPauseMs: null,
        sentencePauseMs: null,
        source: 'default',
    };
    const profile = { ...fallback, ...(extension || {}) };
    if (override) Object.assign(profile, override);
    profile.frequency = clamp(profile.frequency, 120, 2200, fallback.frequency);
    profile.volumeMultiplier = clamp(profile.volumeMultiplier, 0, 100, 100);
    profile.delayMs = profile.delayMs === null ? null : clamp(profile.delayMs, 0, 250, null);
    profile.commaPauseMs = profile.commaPauseMs === null ? null : clamp(profile.commaPauseMs, 0, 1000, null);
    profile.sentencePauseMs = profile.sentencePauseMs === null ? null : clamp(profile.sentencePauseMs, 0, 1500, null);
    return profile;
}

/** Small synthesized Blip voice; no external audio assets or private Blip API required. */
export class BlipSynth {
    constructor() {
        this.audioContext = null;
        this.disposed = false;
    }

    getContext() {
        if (this.disposed || typeof window === 'undefined') return null;
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        try {
            if (!this.audioContext) this.audioContext = new AudioContextClass();
            return this.audioContext;
        } catch {
            return null;
        }
    }

    unlock() {
        const context = this.getContext();
        if (context?.state === 'suspended') context.resume().catch(() => {});
    }

    play(profile = {}, masterVolume = 10, durationMs = 16) {
        const volume = clamp(masterVolume, 0, 100, 10) / 100
            * clamp(profile.volumeMultiplier, 0, 100, 100) / 100;
        if (!volume || this.disposed) return;
        const context = this.getContext();
        if (!context) return;
        if (context.state === 'suspended') context.resume().catch(() => {});

        try {
            const now = context.currentTime;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            const duration = clamp(durationMs, 5, 80, 16) / 1000;
            oscillator.type = 'triangle';
            const pitch = clamp(profile.frequency, 120, 2200, 640);
            oscillator.frequency.setValueAtTime(pitch, now);
            oscillator.frequency.exponentialRampToValueAtTime(Math.max(120, pitch * 0.96), now + duration);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.32), now + 0.002);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(now);
            oscillator.stop(now + duration + 0.005);
            oscillator.onended = () => {
                oscillator.disconnect();
                gain.disconnect();
            };
        } catch (error) {
            console.debug('[Chronicle VN] Blip playback was unavailable.', error);
        }
    }

    dispose() {
        this.disposed = true;
        const context = this.audioContext;
        this.audioContext = null;
        if (context && context.state !== 'closed') context.close().catch(() => {});
    }
}
