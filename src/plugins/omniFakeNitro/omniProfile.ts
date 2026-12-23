/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Profil Omni partagé (avatar, bannière, couleur d'aura et badges) sous forme de code, en ligne ou caché dans la bio

export interface OmniProfile {
    avatar?: string;
    banner?: string;
    color: string;
    /** Un caractère par badge, voir badges.ts */
    badges?: string;
}

// Hébergeurs autorisés par défaut dans Vencord : les autres utilisateurs verront l'image sans rien autoriser
export const SHARED_HOSTS = ["files.catbox.moe", "pomf2.lain.la", "i.imgur.com", "i.ibb.co", "cdn.discordapp.com", "media.discordapp.net"];

// Le lien finit dans un src d'image ou un url() CSS chez les autres : caractères sûrs uniquement
const SAFE_URL = /^https:\/\/[\w.\-~/?=&%+#:]+$/;
const CATBOX = "https://files.catbox.moe/";

export function isShareable(url?: string) {
    if (!url || !SAFE_URL.test(url)) return false;
    try {
        return SHARED_HOSTS.includes(new URL(url).host);
    } catch {
        return false;
    }
}

const shorten = (url?: string) => !isShareable(url) ? "" : url!.startsWith(CATBOX) ? "~" + url!.slice(CATBOX.length) : url!.slice("https://".length);

function expand(s: string) {
    if (!s) return undefined;
    const url = s.startsWith("~") ? CATBOX + s.slice(1) : "https://" + s;
    return isShareable(url) ? url : undefined;
}

export function encodeOmniProfile({ avatar, banner, color, badges }: OmniProfile) {
    return `[omni:${shorten(avatar)}|${shorten(banner)}|${color.replace("#", "").toLowerCase()}]${badges ? `[badges:${badges}]` : ""}`;
}

const DecodeRegex = /\[omni:([^|\]]*)\|([^|\]]*)\|([0-9a-fA-F]{6})\]/;

export function decodeOmniProfile(code: string): OmniProfile | null {
    const m = code.match(DecodeRegex);
    if (!m) return null;

    return { avatar: expand(m[1]), banner: expand(m[2]), color: "#" + m[3].toLowerCase(), badges: code.match(/\[badges:([0-9a-z]+)\]/)?.[1] };
}
