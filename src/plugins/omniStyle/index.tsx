/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { Devs } from "@utils/constants";
import { copyWithToast, fetchUserProfile } from "@utils/discord";
import { useAwaiter } from "@utils/react";
import definePlugin, { OptionType } from "@utils/types";
import { findComponentByCodeLazy } from "@webpack";
import { UserProfileStore, UserStore, useStateFromStores } from "@webpack/common";

import { decodeStyle, encodeStyle, hide, NameStyle, OmniStyle, readHidden } from "./code";
import { getOnlineCode, OnlineShare, startOnline, stopOnline } from "./online";

// Le composant de Discord qui dessine un pseudo stylé
const StyledName = findComponentByCodeLazy<{
    userName: string;
    displayNameStyles: NameStyle;
    effectDisplayType: number;
    loop?: boolean;
}>('location:"UserNameWithEffects"');
const ANIMATED = 2;

// Numéros de Discord. Bangers, BioRhyme, Compagnon et Ribes existent aussi, mais Discord les affiche comme la police normale
const FONTS: [id: number, label: string][] = [
    [11, "Normale"], [15, "Gothique"], [10, "Sinistre"], [8, "Pixel"], [14, "Futuriste"], [17, "Hexagone"], [6, "Moderne"],
    [7, "Néo Castel"], [12, "Machine à écrire"], [16, "Manuscrite"], [13, "Écolier"], [3, "Bulle"], [4, "Cartoon"]
];
const EFFECTS: [id: number, label: string, defaultColors: number[]][] = [
    [1, "Uni", [0xf93722]],
    [2, "Dégradé", [0xe45eff, 0x267de0]],
    [3, "Néon", [0xc32aff]],
    [4, "Toon", [0xf42098]],
    [5, "Pop", [0x1c98fb]],
    [7, "Prisme", [0xfe9242, 0x35ed7e, 0xffe047, 0xff4cd2, 0x5865f2]],
    [8, "Gummy", [0xff6fc2, 0xf54fa8, 0xff9bd6, 0xd96ab7]]
];
const DEFAULT_NAME: NameStyle = { fontId: 11, effectId: 2, colors: EFFECTS[1][2] };
const DEFAULT_THEME: [number, number] = [0x000000, 0x8a7a00];

const settings = definePluginSettings({
    editor: {
        type: OptionType.COMPONENT,
        component: ErrorBoundary.wrap(StyleEditor, { noop: true })
    },
    showOthers: {
        displayName: "Afficher le style des autres",
        description: "Désactive pour voir les pseudos et les profils des autres normalement",
        type: OptionType.BOOLEAN,
        default: true,
        onChange: () => UserProfileStore.emitChange()
    },
    code: {
        type: OptionType.CUSTOM,
        default: ""
    }
});

// Gardé par code : le même style redonne le même objet, sinon Discord redessinerait les pseudos sans arrêt
const styleCache = new Map<string, OmniStyle>();
function cachedStyle(key: string, readCode: (key: string) => string) {
    let style = styleCache.get(key);
    if (!style) styleCache.set(key, style = decodeStyle(readCode(key)));
    return style;
}

function getStyle(userId?: string): OmniStyle | undefined {
    if (!userId) return;
    if (userId === UserStore.getCurrentUser()?.id) return cachedStyle(settings.store.code, code => code);
    if (!settings.store.showOthers) return;

    const online = getOnlineCode(userId, "style");
    if (online) return cachedStyle(online, code => code);

    const bio = UserProfileStore.getUserProfile(userId)?.bio;
    return bio ? cachedStyle(bio, readHidden) : undefined;
}

const toCss = (color: number) => "#" + color.toString(16).padStart(6, "0");

function ColorInput({ label, color, onChange }: { label: string; color: number; onChange(color: number): void; }) {
    return <input type="color" aria-label={label} title={label} value={toCss(color)} onChange={e => onChange(parseInt(e.currentTarget.value.slice(1), 16))} />;
}

function StyleEditor() {
    const { code } = settings.use(["code"]);
    const user = UserStore.getCurrentUser();
    // Charge ta propre bio, pour dire si le code y est déjà
    useAwaiter(() => fetchUserProfile(user.id));
    const bio = useStateFromStores([UserProfileStore], () => UserProfileStore.getUserProfile(user.id)?.bio ?? "");

    const { name, theme } = decodeStyle(code);
    const save = (change: OmniStyle) => {
        settings.store.code = encodeStyle({ name, theme, ...change });
        UserProfileStore.emitChange(); // Redessine les pseudos et les profils déjà affichés
    };

    const userName = user.globalName ?? user.username;
    const upToDate = encodeStyle(decodeStyle(readHidden(bio))) === code;

    return (
        <div className="omni-style">
            <Heading>Aperçu</Heading>
            <div className="omni-style-preview" style={theme && { background: `linear-gradient(${toCss(theme[0])}, ${toCss(theme[1])})` }}>
                {name ? <StyledName userName={userName} displayNameStyles={name} effectDisplayType={ANIMATED} loop /> : userName}
            </div>

            <div className="omni-style-row">
                <Heading>Style du pseudo</Heading>
                <Button size="small" variant="secondary" onClick={() => save({ name: name ? undefined : DEFAULT_NAME })}>
                    {name ? "Enlever" : "Activer"}
                </Button>
            </div>
            {name && <>
                <div className="omni-style-grid">
                    {FONTS.map(([fontId, label]) => (
                        <button key={fontId} className="omni-style-choice" aria-pressed={name.fontId === fontId} onClick={() => save({ name: { ...name, fontId } })}>
                            <StyledName userName={userName} displayNameStyles={{ ...name, fontId }} effectDisplayType={0} />
                            <small>{label}</small>
                        </button>
                    ))}
                </div>
                <div className="omni-style-grid">
                    {EFFECTS.map(([effectId, label, colors]) => (
                        <button key={effectId} className="omni-style-choice" aria-pressed={name.effectId === effectId} onClick={() => save({ name: { ...name, effectId, colors } })}>
                            <StyledName userName={userName} displayNameStyles={{ ...name, effectId, colors }} effectDisplayType={1} />
                            <small>{label}</small>
                        </button>
                    ))}
                </div>
                <div className="omni-style-row">
                    <Paragraph>Couleurs du pseudo :</Paragraph>
                    {name.colors.map((color, i) => (
                        <ColorInput key={i} label={`Couleur ${i + 1} du pseudo`} color={color} onChange={c => save({ name: { ...name, colors: name.colors.with(i, c) } })} />
                    ))}
                </div>
            </>}

            <div className="omni-style-row">
                <Heading>Fondu du profil</Heading>
                <Button size="small" variant="secondary" onClick={() => save({ theme: theme ? undefined : DEFAULT_THEME })}>
                    {theme ? "Enlever" : "Activer"}
                </Button>
                {theme && <>
                    <ColorInput label="Couleur du haut" color={theme[0]} onChange={c => save({ theme: [c, theme[1]] })} />
                    <ColorInput label="Couleur du bas" color={theme[1]} onChange={c => save({ theme: [theme[0], c] })} />
                </>}
            </div>

            <Heading>Partager mon style</Heading>
            <OnlineShare field="style" code={code} />
            <Paragraph>
                <strong>Par la bio</strong> : copie le code invisible et colle-le n'importe où dans ta bio (Paramètres → Profils → À propos de moi).
                Les autres utilisateurs d'OmniStyle verront ton style après avoir ouvert ton profil. Recopie-le après chaque changement, et efface l'ancien.
            </Paragraph>
            {code && <>
                <Paragraph>{upToDate ? "✅ Ta bio contient ton code à jour." : "⚠️ Ta bio ne contient pas ton code actuel."}</Paragraph>
                <div className="omni-style-row">
                    <Button size="small" onClick={() => copyWithToast(hide(code), "Code copié ! Colle-le dans ta bio.")}>
                        Copier mon code ({code.length} caractères)
                    </Button>
                    <Button size="small" variant="secondary" onClick={() => save({ name: undefined, theme: undefined })}>
                        Réinitialiser
                    </Button>
                </div>
            </>}
        </div>
    );
}

export default definePlugin({
    name: "OmniStyle",
    description: "Police, effets et couleurs pour ton pseudo, et fondu de couleurs sur ton profil. Visible par ceux qui ont le plugin.",
    authors: [Devs.Exprimes],
    tags: ["Appearance", "Customisation"],
    settings,

    patches: [
        {
            // Le style du pseudo : profil, chat et liste des membres passent tous par ici
            find: 'location:"useDisplayNameStyles"',
            replacement: {
                match: /return (\i\|\|\i\?void 0!==\i\?null===\i&&null!=\i\?(\i)\?\.displayNameStyles:\i:)(?=\i\?\.displayNameStyles\?\?\2\?\.displayNameStyles)/,
                replace: "let omniStyle=$self.useNameStyle($2?.id);return $1omniStyle??"
            }
        },
        {
            // Le fondu de la carte de profil (compatible avec les patches de FakeProfileThemes au même endroit)
            find: "}getPreviewThemeColors(",
            replacement: [
                {
                    match: /(?<=}getPreviewThemeColors\((\i)\){)/,
                    replace: "if($1?.[0]==null&&$self.getTheme(this))return $self.getTheme(this);"
                },
                {
                    match: /(?<=canEditThemes\(\){return )/,
                    replace: "$self.getTheme(this)!=null||"
                }
            ]
        }
    ],

    start: startOnline,
    stop: stopOnline,

    useNameStyle: (userId?: string) => useStateFromStores([UserProfileStore], () => getStyle(userId)?.name, [userId]),

    getTheme: (profile: { userId: string; }) => getStyle(profile.userId)?.theme
});
