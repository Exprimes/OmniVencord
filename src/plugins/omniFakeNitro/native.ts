/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, BrowserWindow, dialog, IpcMainInvokeEvent, OpenDialogOptions } from "electron";
import { readFileSync, statSync, writeFileSync } from "fs";
import { basename, extname, join } from "path";

import { postFile } from "./upload";

const LITTERBOX_MAX_SIZE = 1024 ** 3; // Au-delà : temp.sh (4 Go max, gardé 3 jours)

// Gofile demande de réutiliser son compte invité plutôt que d'en créer un à chaque envoi
const gofileTokenFile = () => join(app.getPath("userData"), "omni-gofile-token.txt");
function readGofileToken() {
    try {
        return readFileSync(gofileTokenFile(), "utf8").trim();
    } catch {
        return "";
    }
}

function gofileLink(text: string) {
    try {
        const { status, data } = JSON.parse(text);
        if (status !== "ok" || typeof data?.downloadPage !== "string") return undefined;
        if (typeof data.guestToken === "string") writeFileSync(gofileTokenFile(), data.guestToken);
        return data.downloadPage as string;
    } catch {
        return undefined;
    }
}
const ALLOWED_TIMES = new Set(["1h", "12h", "24h", "72h"]);

// Choisi ici et gardé ici : le renderer ne peut pas demander l'envoi d'un autre fichier du PC
let pickedPath: string | null = null;

export async function pickBigFile(event: IpcMainInvokeEvent) {
    const options: OpenDialogOptions = { properties: ["openFile"] };
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths } = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options));
    if (canceled || !filePaths[0]) return null;

    pickedPath = filePaths[0];
    return { name: basename(pickedPath), size: statSync(pickedPath).size };
}

const IMAGE_MAX_MB = 20;

function pomfLink(text: string): string | undefined {
    try {
        return JSON.parse(text).files[0].url;
    } catch {
        return undefined;
    }
}

// Envoie une image choisie par l'utilisateur sur un site qui la garde sans limite de durée. Renvoie null si rien n'est choisi
export async function uploadProfileImage(event: IpcMainInvokeEvent): Promise<string | null> {
    const options: OpenDialogOptions = {
        properties: ["openFile"],
        filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp"] }]
    };
    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePaths: [path] } = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options));
    if (canceled || !path) return null;

    if (statSync(path).size > IMAGE_MAX_MB * 1024 ** 2) throw new Error(`Image trop lourde (${IMAGE_MAX_MB} Mo maximum).`);
    // Nom neutre : celui du fichier sur le PC n'a pas à être envoyé
    const name = "image" + extname(path).toLowerCase();
    try {
        return await postFile("https://catbox.moe/user/api.php", { reqtype: "fileupload" }, "fileToUpload", path, name, undefined, AbortSignal.timeout(60_000));
    } catch (catboxError) {
        try {
            return await postFile("https://pomf2.lain.la/upload.php", {}, "files[]", path, name, undefined, AbortSignal.timeout(60_000), pomfLink);
        } catch (pomfError) {
            throw new Error(`${(catboxError as Error).message} / ${(pomfError as Error).message}`);
        }
    }
}

let uploadProgress = 0;

export function getUploadProgress() {
    return uploadProgress;
}

let uploadAbort: AbortController | null = null;

export function cancelUpload() {
    uploadAbort?.abort();
}

// Renvoie null si l'envoi a été annulé
export async function uploadPickedFile(_: IpcMainInvokeEvent, time: string): Promise<string | null> {
    if (!pickedPath) throw new Error("Aucun fichier choisi.");
    const path = pickedPath;
    const name = basename(path);
    const { size } = statSync(path);
    const { signal } = uploadAbort = new AbortController();
    const onProgress = (sent: number) => uploadProgress = sent / size;

    const litterbox = () => postFile("https://litterbox.catbox.moe/resources/internals/api.php", {
        reqtype: "fileupload",
        time: ALLOWED_TIMES.has(time) ? time : "72h"
    }, "fileToUpload", path, name, onProgress, signal);
    const tempSh = () => postFile("https://temp.sh/upload", {}, "file", path, name, onProgress, signal);
    // Sans folderId : un nouveau dossier par envoi, sinon le lien montrerait aussi les fichiers précédents
    const gofile = () => {
        const token = readGofileToken();
        return postFile("https://upload.gofile.io/uploadfile", token ? { token } : {}, "file", path, name, onProgress, signal, gofileLink);
    };

    // Chacun prend le relais si le précédent refuse
    const hosts = size > LITTERBOX_MAX_SIZE ? [tempSh, gofile] : [litterbox, tempSh, gofile];
    const errors: string[] = [];
    for (const host of hosts) {
        uploadProgress = 0;
        try {
            return await host();
        } catch (e) {
            if (signal.aborted) return null;
            errors.push((e as Error).message);
        }
    }
    throw new Error(errors.join(" / "));
}

export async function resolveTenorUrl(_: IpcMainInvokeEvent, url: string): Promise<string> {
    if (!url || !url.includes("tenor.com")) return url;
    try {
        const res = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            }
        });
        const html = await res.text();
        const match = html.match(/https:\/\/media[0-9]*\.tenor\.com\/m\/[^\s"'<>]+\.gif/);
        if (match && match[0]) {
            return match[0];
        }
    } catch (e) {
        console.error("[OmniFakeNitro] Impossible de résoudre le lien Tenor:", e);
    }
    return url;
}

