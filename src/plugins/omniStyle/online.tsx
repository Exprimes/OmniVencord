/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Partage en ligne des profils Omni, commun à OmniStyle et OmniFakeNitro. Le code dans la bio reste possible sans lui.

import * as DataStore from "@api/DataStore";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { Logger } from "@utils/Logger";
import { OAuth2AuthorizeModal, openModal, showToast, UserProfileStore, UserStore, useState, useStateFromStores } from "@webpack/common";

// Identifiant public de l'application Discord. Vide : le partage en ligne est caché et rien n'est chargé
const DISCORD_APP_ID: string = "1585227712224825398";
const API = "https://rvgvonrnykrbbxhvlihd.supabase.co"; // à autoriser aussi dans src/main/csp/index.ts
const PUBLIC_KEY = "sb_publishable_YDNilNBgn3n2VECcUv0snQ_bKypcl7x"; // clé publique : lecture seule sur cette table
const SAVE_URL = `${API}/functions/v1/omni-profile`;
const PAGE = 1000; // maximum de lignes par réponse chez Supabase
const REFRESH = 10 * 60 * 1000;
const TOKENS_KEY = "omni-online-tokens";

const logger = new Logger("OmniOnline");

type Field = "style" | "profile";
interface Row extends Record<Field, string> {
    user_id: string;
    updated_at: string;
}

// shortcut: toute la liste est gardée en mémoire, ce qui évite de dire au serveur quels profils on regarde ; à revoir au-delà d'environ 1000 membres
const rows = new Map<string, Row>();
let since = "";

export const getOnlineCode = (userId: string, field: Field) => rows.get(userId)?.[field];

// Premier passage : tout. Ensuite : seulement ce qui a changé (une suppression se voit donc au prochain lancement de Discord)
async function load() {
    try {
        const changed: Row[] = [];
        for (let page: Row[] | undefined; !page || page.length === PAGE;) {
            const query = new URLSearchParams({ select: "user_id,style,profile,updated_at", order: "user_id", limit: `${PAGE}`, offset: `${changed.length}` });
            if (since) query.set("updated_at", `gt.${since}`);
            const res = await fetch(`${API}/rest/v1/omni_profiles?${query}`, { headers: { apikey: PUBLIC_KEY } });
            if (!res.ok) throw new Error(`Réponse ${res.status}`);
            page = await res.json() as Row[];
            changed.push(...page);
        }
        if (!changed.length) return;

        for (const row of changed) {
            rows.set(row.user_id, row);
            if (row.updated_at > since) since = row.updated_at;
        }
        UserProfileStore.emitChange(); // Redessine les pseudos et les profils déjà affichés
    } catch (e) {
        logger.warn("Profils en ligne non chargés", e);
    }
}

let users = 0;
let timer: ReturnType<typeof setInterval>;

export function startOnline() {
    if (!DISCORD_APP_ID || users++) return;
    load();
    timer = setInterval(load, REFRESH);
}

export function stopOnline() {
    if (DISCORD_APP_ID && !--users) clearInterval(timer);
}

type Tokens = Record<string, { token: string; expires: number; }>;

const authorize = () => new Promise<string>((resolve, reject) => openModal(props => (
    <OAuth2AuthorizeModal
        {...props}
        scopes={["identify"]}
        responseType="token"
        redirectUri={SAVE_URL}
        permissions={0n}
        clientId={DISCORD_APP_ID}
        cancelCompletesFlow={false}
        callback={async ({ location }: { location: string; }) => {
            try {
                // Le jeton est après le # de l'adresse, qui n'est jamais ouverte
                const params = new URLSearchParams(new URL(location).hash.slice(1));
                const token = params.get("access_token");
                if (!token) throw new Error("Connexion refusée");
                const expires = Date.now() + Number(params.get("expires_in")) * 1000;
                await DataStore.update<Tokens>(TOKENS_KEY, tokens => ({ ...tokens, [UserStore.getCurrentUser().id]: { token, expires } }));
                resolve(token);
            } catch (e) {
                reject(e);
            }
        }}
    />
), { onCloseCallback: () => setTimeout(() => reject(new Error("Connexion annulée")), 1000) })); // laisse finir une connexion réussie

async function send(change: Partial<Record<Field, string>> & { remove?: true; }) {
    const userId = UserStore.getCurrentUser().id;
    const post = (token: string) => fetch(SAVE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...change })
    });

    const saved = (await DataStore.get<Tokens>(TOKENS_KEY))?.[userId];
    const valid = saved && saved.expires > Date.now();
    let res = await post(valid ? saved.token : await authorize());
    if (res.status === 401 && valid) res = await post(await authorize()); // accès retiré dans les paramètres Discord
    if (!res.ok) throw new Error(await res.text() || `Erreur ${res.status}`);

    if (change.remove) rows.delete(userId);
    else rows.set(userId, { user_id: userId, style: "", profile: "", updated_at: "", ...rows.get(userId), ...change });
    UserProfileStore.emitChange();
}

export function OnlineShare({ field, code }: { field: Field; code: string; }) {
    const [busy, setBusy] = useState(false);
    const online = useStateFromStores([UserProfileStore], () => rows.get(UserStore.getCurrentUser().id));
    if (!DISCORD_APP_ID) return null;

    const run = async (change: Parameters<typeof send>[0], done: string) => {
        setBusy(true);
        try {
            await send(change);
            showToast({ text: done, variant: "success" });
        } catch (e) {
            logger.error("Partage en ligne", e);
            showToast({ text: `Partage en ligne : ${e instanceof Error ? e.message : "erreur"}`, variant: "critical" });
        }
        setBusy(false);
    };

    const upToDate = (online?.[field] ?? "") === code;
    return <>
        <Paragraph>
            <strong>En ligne (conseillé)</strong> : rien à mettre dans ta bio. Connecte-toi avec Discord, puis enregistre après chaque changement.
            Ton identifiant Discord et ce que tu partages ici sont alors enregistrés en ligne et lisibles publiquement.
        </Paragraph>
        <Paragraph>
            {!upToDate ? "⚠️ Tes derniers changements ne sont pas en ligne." : code ? "✅ Ton profil en ligne est à jour." : "Rien à partager pour l'instant."}
        </Paragraph>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <Button size="small" disabled={busy || upToDate} onClick={() => run({ [field]: code }, "Profil enregistré en ligne !")}>
                Enregistrer en ligne
            </Button>
            {online && (
                <Button size="small" variant="dangerSecondary" disabled={busy} onClick={() => run({ remove: true }, "Tes données en ligne sont supprimées.")}>
                    Supprimer mes données en ligne (OmniStyle et OmniFakeNitro)
                </Button>
            )}
        </div>
    </>;
}
