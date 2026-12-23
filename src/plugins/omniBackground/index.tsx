/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import * as DataStore from "@api/DataStore";
import { definePluginSettings } from "@api/Settings";
import { disableStyle, enableStyle } from "@api/Styles";
import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import { useAwaiter } from "@utils/react";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { chooseFile } from "@utils/web";
import { showToast, TextInput, useState } from "@webpack/common";

import backgroundStyle from "./background.css?managed";

const Native = VencordNative.pluginHelpers.OmniBackground as PluginNative<typeof import("./native")>;

const logger = new Logger("OmniBackground");

const MAX_PER_TYPE = 10;
const MAX_FILE_MB = 50;
const FILE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

type BgType = "image" | "gif";
interface SavedBackground {
    /** Lien https, ou "local:<id>" pour un fichier gardé sur ce PC */
    url: string;
    type: BgType;
    name?: string;
}

function detectType(url: string): BgType {
    return /\.gif([?#]|$)/i.test(url) || url.includes("tenor.com") ? "gif" : "image";
}

// Les fichiers du PC restent dans la base locale de Discord : rien n'est envoyé sur internet
const LOCAL = "local:";
const fileKey = (url: string) => `omni-bg-${url.slice(LOCAL.length)}`;
const objectUrls = new Map<string, string>();

async function getImageUrl(url: string) {
    if (!url.startsWith(LOCAL)) return url;
    if (!objectUrls.has(url)) {
        const file = await DataStore.get<Blob>(fileKey(url));
        if (!file) return "";
        if (!objectUrls.has(url)) objectUrls.set(url, URL.createObjectURL(file)); // un autre appel a pu finir avant
    }
    return objectUrls.get(url)!;
}

// Discord réécrit le style de <html> et les classes de <body> au démarrage : on passe par nos propres <style>
const urlStyle = document.createElement("style");
urlStyle.dataset.vencordName = "omni-bg-url";
const filterStyle = document.createElement("style");
filterStyle.dataset.vencordName = "omni-bg-filter";

const badgeStyle = document.createElement("style");
badgeStyle.dataset.vencordName = "omni-bg-badges";

const DISCORD_RED = "#d83a42";

let started = false;

async function applyBackground() {
    if (!started) return;
    const { selected } = settings.store;
    const url = selected && await getImageUrl(selected).catch(e => logger.error("Fond illisible", e));
    if (!started || settings.store.selected !== selected) return; // changé pendant la lecture

    if (url) {
        urlStyle.textContent = `:root{--omni-bg-url:url("${url}")}`;
        document.head.append(urlStyle);
        applyFilter();
        enableStyle(backgroundStyle);
        if (!selected.startsWith(LOCAL)) ensureHostAllowed(url);
    } else {
        removeBackground();
    }
}

function applyFilter() {
    const { darkness, blur } = settings.store;
    filterStyle.textContent = darkness || blur ? `:root{--omni-bg-blur:${blur}px;--omni-bg-filter:blur(${blur}px) brightness(${1 - darkness / 100})}` : "";
    document.head.append(filterStyle);
}

// On vise les bulles elles-mêmes : changer la variable --badge-notification-background n'a pas d'effet dans l'app.
// Les bulles bleues ou grises (salon muet) portent une autre couleur dans leur style et sont laissées telles quelles.
const RED_BADGES = `:is(${[
    '[class*="numberBadge_"][style*="background-color"]:not([style*="--badge-primary"],[style*="--background-mod"])',
    '[class*="iconBadge_"][style*="--badge-notification"]',
    '[class*="badge_"][class*="notification_"]',
    '[class*="indicatorDot_"][class*="notification_"]'
].join()})`;

// Marche aussi sans fond
function applyBadgeColor() {
    const color = settings.store.badgeColor;
    if (!started || !/^#[0-9a-f]{6}$/i.test(color)) return badgeStyle.remove();

    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const text = r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#000" : "#fff"; // chiffre lisible même sur une couleur claire
    badgeStyle.textContent = `${RED_BADGES}{background-color:${color}!important;color:${text}!important}`;
    document.head.append(badgeStyle);
}

function removeBackground() {
    urlStyle.remove();
    filterStyle.remove();
    disableStyle(backgroundStyle);
}

// La CSP de Discord bloque les images de sites inconnus (ex: tenor.com) : on demande l'autorisation via Vencord
function ensureHostAllowed(url: string) {
    const img = new Image();
    img.onerror = async () => {
        try {
            if (await VencordNative.csp.isDomainAllowed(url, ["img-src"])) return;
            const res = await VencordNative.csp.requestAddOverride(url, ["img-src"], "OmniBackground");
            if (res === "ok") showToast({ text: "Site autorisé ! Redémarre Discord pour afficher le fond.", variant: "success" });
        } catch { }
    };
    img.src = url;
}

function Thumbnail({ bg, active, onSelect, onRemove }: { bg: SavedBackground; active: boolean; onSelect(): void; onRemove(): void; }) {
    const [src, , pending] = useAwaiter(() => getImageUrl(bg.url), { fallbackValue: "", deps: [bg.url] });
    const name = bg.name ?? bg.url;
    return (
        <div className="omni-bg-item">
            <button className="omni-bg-choice" aria-pressed={active} aria-label={`Utiliser ${name}`} title={name} onClick={onSelect}>
                {src ? <img src={src} alt="" /> : pending ? "…" : "Absent de ce PC"}
                {bg.type === "gif" && <span className="omni-bg-gif">GIF</span>}
            </button>
            <button className="omni-bg-remove" aria-label={`Supprimer ${name}`} title="Supprimer" onClick={onRemove}>✕</button>
        </div>
    );
}

function BackgroundManager() {
    const { backgrounds, selected, darkness, blur, badgeColor } = settings.use(["backgrounds", "selected", "darkness", "blur", "badgeColor"]);
    const [input, setInput] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const count = (type: BgType) => backgrounds.filter(b => b.type === type).length;
    const isFull = (type: BgType) => {
        if (count(type) < MAX_PER_TYPE) return false;
        setError(`Limite atteinte : ${MAX_PER_TYPE} ${type === "gif" ? "GIF" : "images"} maximum. Supprime-en un d'abord.`);
        return true;
    };

    function select(url: string) {
        settings.store.selected = url;
        applyBackground();
    }

    function save(bg: SavedBackground) {
        settings.store.backgrounds = [...settings.store.backgrounds, bg];
        select(bg.url);
    }

    async function addFile() {
        setError("");
        const file = await chooseFile(FILE_TYPES.join(","));
        if (!file) return;
        if (!FILE_TYPES.includes(file.type)) return setError("Ce fichier n'est pas une image PNG, JPG, WebP ou GIF.");
        if (file.size > MAX_FILE_MB * 1024 ** 2) return setError(`Image trop lourde (${MAX_FILE_MB} Mo maximum).`);

        const type = file.type === "image/gif" ? "gif" : "image";
        if (isFull(type)) return;

        const url = LOCAL + crypto.randomUUID();
        try {
            await DataStore.set(fileKey(url), new Blob([file], { type: file.type }));
        } catch (e) {
            logger.error("Image non enregistrée", e);
            return setError("Impossible d'enregistrer l'image : il manque peut-être de la place sur ton disque.");
        }
        save({ url, type, name: file.name });
    }

    async function addLink() {
        setError("");
        let url = input.trim();
        // Pas de guillemets ni d'antislash : le lien est injecté dans un url("...") CSS
        if (!/^https:\/\/[^\s"'\\]+$/i.test(url)) return setError("Lien invalide : il doit commencer par https:// (sans espaces ni guillemets).");

        if (url.includes("tenor.com") && !/\.gif([?#]|$)/i.test(url)) {
            setBusy(true);
            try { url = await Native.resolveBackgroundUrl(url); } catch { }
            setBusy(false);
        }

        const type = detectType(url);
        if (backgrounds.some(b => b.url === url)) return setError("Ce fond est déjà enregistré.");
        if (isFull(type)) return;

        setInput("");
        save({ url, type });
    }

    function remove(url: string) {
        settings.store.backgrounds = backgrounds.filter(b => b.url !== url);
        if (selected === url) select("");
        if (!url.startsWith(LOCAL)) return;
        DataStore.del(fileKey(url));
        URL.revokeObjectURL(objectUrls.get(url) ?? "");
        objectUrls.delete(url);
    }

    function setBadgeColor(color: string) {
        settings.store.badgeColor = color;
        applyBadgeColor();
    }

    const sliders = [["darkness", "Assombrir", darkness, 80, "%"], ["blur", "Flou", blur, 20, "px"]] as const;
    return (
        <div className="omni-bg-manager">
            <Heading>Mes fonds</Heading>
            <div className="omni-bg-grid">
                <button className="omni-bg-choice" aria-pressed={!selected} onClick={() => select("")}>Aucun fond</button>
                {backgrounds.map(b => (
                    <Thumbnail key={b.url} bg={b} active={b.url === selected} onSelect={() => select(b.url)} onRemove={() => remove(b.url)} />
                ))}
            </div>
            <div className="omni-bg-row">
                <Button size="small" onClick={addFile}>Choisir une image</Button>
                <Paragraph>Images : {count("image")}/{MAX_PER_TYPE} · GIF : {count("gif")}/{MAX_PER_TYPE}</Paragraph>
            </div>
            {error && <Paragraph className="omni-bg-error">{error}</Paragraph>}
            <Paragraph>PNG, JPG, WebP ou GIF, {MAX_FILE_MB} Mo maximum. L'image reste sur ton PC et toi seul la vois.</Paragraph>

            <details>
                <summary>J'ai déjà un lien</summary>
                <div className="omni-bg-row omni-bg-add">
                    <TextInput value={input} onChange={setInput} placeholder="https://files.catbox.moe/..." />
                    <Button size="small" disabled={busy || !input.trim()} onClick={addLink}>
                        {busy ? "…" : "Ajouter"}
                    </Button>
                </div>
            </details>

            <Heading>Réglages du fond</Heading>
            {sliders.map(([key, label, value, max, unit]) => (
                <label key={key} className="omni-bg-row omni-bg-slider">
                    <span>{label}</span>
                    <input
                        type="range"
                        min={0}
                        max={max}
                        value={value}
                        onChange={e => {
                            settings.store[key] = Number(e.currentTarget.value);
                            if (started && settings.store.selected) applyFilter();
                        }}
                    />
                    <span>{value} {unit}</span>
                </label>
            ))}

            <Heading>Couleur des notifications</Heading>
            <div className="omni-bg-row">
                <input type="color" aria-label="Couleur des notifications" value={badgeColor || DISCORD_RED} onChange={e => setBadgeColor(e.currentTarget.value)} />
                <Paragraph>Les bulles avec un chiffre, sur les serveurs et les salons.</Paragraph>
                {badgeColor && <Button size="small" variant="secondary" onClick={() => setBadgeColor("")}>Rouge de Discord</Button>}
            </div>
        </div>
    );
}

const settings = definePluginSettings({
    manager: {
        type: OptionType.COMPONENT,
        component: BackgroundManager
    },
    backgrounds: {
        type: OptionType.CUSTOM,
        default: [] as SavedBackground[]
    },
    selected: {
        type: OptionType.CUSTOM,
        default: ""
    },
    darkness: {
        type: OptionType.CUSTOM,
        default: 0
    },
    blur: {
        type: OptionType.CUSTOM,
        default: 0
    },
    badgeColor: {
        type: OptionType.CUSTOM,
        default: ""
    }
});

export default definePlugin({
    name: "OmniBackground",
    authors: [Devs.Exprimes],
    description: "Change le fond d'écran de Discord avec tes propres images et GIF (10 de chaque), choisis depuis ton PC. Flou et luminosité réglables.",
    tags: ["Appearance", "Customisation"],

    settings,

    start() {
        started = true;
        applyBackground();
        applyBadgeColor();
    },

    stop() {
        started = false;
        removeBackground();
        badgeStyle.remove();
    }
});
