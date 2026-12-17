export const PROFILE_AVATARS = [
    {
        id: 'scholar',
        label: 'Scholar',
        localSrc: '/avatars/scholar.svg',
        remoteUrl: 'https://noteground.in/avatars/scholar.svg'
    },
    {
        id: 'coder',
        label: 'Coder',
        localSrc: '/avatars/coder.svg',
        remoteUrl: 'https://noteground.in/avatars/coder.svg'
    },
    {
        id: 'scientist',
        label: 'Researcher',
        localSrc: '/avatars/scientist.svg',
        remoteUrl: 'https://noteground.in/avatars/scientist.svg'
    },
    {
        id: 'artist',
        label: 'Creator',
        localSrc: '/avatars/artist.svg',
        remoteUrl: 'https://noteground.in/avatars/artist.svg'
    },
    {
        id: 'astronaut',
        label: 'Explorer',
        localSrc: '/avatars/astronaut.svg',
        remoteUrl: 'https://noteground.in/avatars/astronaut.svg'
    },
    {
        id: 'owl',
        label: 'Night Owl',
        localSrc: '/avatars/owl.svg',
        remoteUrl: 'https://noteground.in/avatars/owl.svg'
    },
    {
        id: 'cat',
        label: 'Study Cat',
        localSrc: '/avatars/cat.svg',
        remoteUrl: 'https://noteground.in/avatars/cat.svg'
    },
    {
        id: 'bot',
        label: 'Study Bot',
        localSrc: '/avatars/bot.svg',
        remoteUrl: 'https://noteground.in/avatars/bot.svg'
    }
];

const AVATAR_REMOTE_PREFIX = 'https://noteground.in/avatars/';
const AVATAR_HTTP_PREFIX = 'http://noteground.in/avatars/';

/**
 * Maps canonical `https://noteground.in/avatars/*.svg` URLs to local `/avatars/*.svg`
 * so presets load instantaneously in local dev, production, and offline PWA mode
 * while still satisfying strict `https://` Firestore rules.
 */
export function resolveAvatarSrc(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith(AVATAR_REMOTE_PREFIX)) {
        return `/avatars/${url.slice(AVATAR_REMOTE_PREFIX.length)}`;
    }
    if (url.startsWith(AVATAR_HTTP_PREFIX)) {
        return `/avatars/${url.slice(AVATAR_HTTP_PREFIX.length)}`;
    }
    return url;
}

export function isPresetAvatarSelected(currentPhotoUrl, preset) {
    if (!currentPhotoUrl || !preset) return false;
    return currentPhotoUrl === preset.remoteUrl || currentPhotoUrl === preset.localSrc;
}
