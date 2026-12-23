/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Icônes officielles du CDN de Discord : [code, nom, image]. Le code (un seul caractère) est partagé : ne jamais le changer.
// Staff, Partenaire et Modérateur sont exclus : les autres les verraient, et ils serviraient à se faire passer pour Discord.
export const BADGES: [code: string, name: string, hash: string][] = [
    ["a", "Événements HypeSquad", "bf01d1073931f921909045f3a39fd264"],
    ["b", "HypeSquad Bravery", "8a88d63823d8a71cd5e390baa45efa02"],
    ["c", "HypeSquad Brilliance", "011940fd013da3f7fb926e4a1cd2e618"],
    ["d", "HypeSquad Balance", "3aa41de486fa12454c3761e8e223442e"],
    ["e", "Discord Bug Hunter", "2717692c7dca7289b35297368a940dd0"],
    ["f", "Discord Bug Hunter niveau 2", "848f79194d4be5ff5f81505cbd0ce1e6"],
    ["g", "Soutien de la première heure", "7060786766c9c840eb3019e725d2b358"],
    ["h", "Développeur de bot vérifié de la première heure", "6df5892e0f35b051f8b61eace34f4967"],
    ["i", "Développeur actif", "6bdc42827a38498929a4920da12695d9"],
    ["j", "Abonné Nitro", "2ba85e8026a8614b640c2837bcdfe21b"],
    ["k", "Nitro Bronze (1 mois)", "4f33c4a9c64ce221936bd256c356f91f"],
    ["l", "Nitro Silver (3 mois)", "4514fab914bdbfb4ad2fa23df76121a6"],
    ["m", "Nitro Gold (6 mois)", "2895086c18d5531d499862e41d1155a6"],
    ["n", "Nitro Platinum (1 an)", "0334688279c8359120922938dcb1d6f8"],
    ["o", "Nitro Diamond (2 ans)", "0d61871f72bb9a33a7ae568c1fb4f20a"],
    ["p", "Nitro Emerald (3 ans)", "11e2d339068b55d3a506cff34d3780f3"],
    ["q", "Nitro Ruby (5 ans)", "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4"],
    ["r", "Nitro Opal (6 ans et +)", "5b154df19c53dce2af92c9b61e6be5e2"],
    ["s", "Boost depuis 1 mois", "51040c70d4f20a921ad6674ff86fc95c"],
    ["t", "Boost depuis 2 mois", "0e4080d1d333bc7ad29ef6528b6f2fb7"],
    ["u", "Boost depuis 3 mois", "72bed924410c304dbe3d00a6e593ff59"],
    ["v", "Boost depuis 6 mois", "df199d2050d3ed4ebf84d64ae83989f8"],
    ["w", "Boost depuis 9 mois", "996b3e870e8a22ce519b3a50e6bdd52f"],
    ["x", "Boost depuis 1 an", "991c9f39ee33d7537d9f408c3e53141e"],
    ["y", "Boost depuis 15 mois", "cb3ae83c15e970e8f3d410bc62cb8b99"],
    ["z", "Boost depuis 18 mois", "7142225d31238f6387d9f09efaa02759"],
    ["0", "Boost depuis 2 ans", "ec92202290b48d0879b7413d2dde3bab"],
    ["1", "Quête terminée", "7d9ae358c8c5e118768335dbe68b4fb8"],
    ["2", "Apprenti des Orbs", "83d8a1eb09a8d64e59233eec5d4d5c2d"],
    ["3", "Anciennement connu sous un autre nom", "6de6d34650760ba5551a79732e98ed60"]
];

export const badgeIcon = (hash: string) => `https://cdn.discordapp.com/badge-icons/${hash}.png`;
