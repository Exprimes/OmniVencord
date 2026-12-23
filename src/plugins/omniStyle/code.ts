/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Style caché dans la bio en caractères invisibles : chaque caractère ASCII est décalé dans le bloc Unicode U+E0000.
// Pseudo : [$<police><effet><couleurs>], police et effet en base 36. Fondu : même code que FakeProfileThemes, qui sait donc le lire.

export interface NameStyle {
    fontId: number;
    effectId: number;
    colors: number[];
}

export interface OmniStyle {
    name?: NameStyle;
    theme?: [primary: number, accent: number];
}

const hex = (color: number) => color.toString(16).padStart(6, "0");

export function encodeStyle({ name, theme }: OmniStyle) {
    let code = "";
    if (name) code += `[$${name.fontId.toString(36)}${name.effectId.toString(36)}${name.colors.map(hex).join("")}]`;
    if (theme) code += `[#${hex(theme[0])},#${hex(theme[1])}]`;
    return code;
}

export function decodeStyle(code: string): OmniStyle {
    const name = code.match(/\[\$([0-9a-z])([0-9a-z])((?:[0-9a-f]{6}){1,5})\]/);
    const theme = code.match(/\[#([0-9a-f]{1,6}),#([0-9a-f]{1,6})\]/i);
    return {
        name: name ? {
            fontId: parseInt(name[1], 36),
            effectId: parseInt(name[2], 36),
            colors: name[3].match(/.{6}/g)!.map(c => parseInt(c, 16))
        } : undefined,
        theme: theme ? [parseInt(theme[1], 16), parseInt(theme[2], 16)] : undefined
    };
}

export const hide = (code: string) => Array.from(code, c => String.fromCodePoint(c.codePointAt(0)! + 0xe0000)).join("");

export function readHidden(bio: string) {
    let code = "";
    for (const ch of bio) {
        const cp = ch.codePointAt(0)!;
        if (cp >= 0xe0020 && cp <= 0xe007e) code += String.fromCodePoint(cp - 0xe0000);
    }
    return code;
}
