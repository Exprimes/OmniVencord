/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const FENCE = "```";
const CLOSE = "\n" + FENCE;

/** Coupe un texte en morceaux d'au plus `max` caractères : aux retours à la ligne, sinon entre deux mots. */
export function splitMessage(text: string, max: number): string[] {
    const chunks: string[] = [];
    let rest = text;
    let reopen = ""; // Un bloc de code coupé en deux est refermé puis rouvert dans le morceau suivant

    while (reopen.length + rest.length > max) {
        const room = max - reopen.length - CLOSE.length;
        let cut = rest.lastIndexOf("\n", room);
        if (cut < room / 2) cut = rest.lastIndexOf(" ", room);
        if (cut < room / 2) cut = room;

        let chunk = reopen + rest.slice(0, cut);
        rest = rest.slice(cut).replace(/^[\n ]/, "");

        const insideCode = chunk.split(FENCE).length % 2 === 0;
        reopen = insideCode ? FENCE + "\n" : "";
        if (insideCode) chunk += CLOSE;
        chunks.push(chunk);
    }

    chunks.push(reopen + rest);
    return chunks.filter(c => c.trim());
}
