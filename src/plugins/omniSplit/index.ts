/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import { sendMessage } from "@utils/discord";
import definePlugin from "@utils/types";

import { splitMessage } from "./split";

// shortcut: toujours 2000, même avec Nitro (4000) : OmniFakeNitro peut faire croire à Discord qu'on a Nitro
const MAX = 2000;
// Discord accepte environ 5 messages par 5 secondes dans un salon
const DELAY_MS = 1100;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function sendRest(channelId: string, chunks: string[]) {
    for (const content of chunks) {
        await wait(DELAY_MS);
        sendMessage(channelId, { content }, false);
    }
}

export default definePlugin({
    name: "OmniSplit",
    description: "Écris des messages de plus de 2000 caractères : ils sont coupés automatiquement en plusieurs messages envoyés à la suite.",
    authors: [Devs.Exprimes],
    tags: ["Chat", "Utility"],

    patches: [
        {
            // La vérification avant l'envoi, qui ouvre la fenêtre « Ton message est trop long »
            find: 'type:"MESSAGE_LENGTH_UPSELL",channel:',
            replacement: {
                match: /(?<=let (\i)=\i\?4e3:2e3;)if\(\i\.length>\1\)/,
                replace: "if(false)"
            }
        }
    ],

    onBeforeMessageSend(channelId, msg) {
        if (msg.content.length <= MAX) return;

        const [first, ...others] = splitMessage(msg.content, MAX);
        msg.content = first; // Le premier part normalement, avec la réponse et les fichiers éventuels
        void sendRest(channelId, others); // Sans attendre : Vencord n'envoie le premier qu'après cette fonction
    }
});
