/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { createReadStream, statSync } from "fs";
import { request } from "https";

const plainUrl = (text: string) => /^https?:\/\//.test(text) ? text : undefined;

// Une page d'erreur HTML devient son titre ("500 | Internal Server Error") plutôt que du code illisible
export const errorText = (text: string) => (text.match(/<title>([^<]*)<\/title>/i)?.[1] ?? text).trim().slice(0, 120);

// Lit le fichier depuis le disque au fur et à mesure : sa taille n'a aucun effet sur la mémoire utilisée
export function postFile(url: string, fields: Record<string, string>, fileField: string, path: string, fileName: string, onProgress?: (sent: number) => void, signal?: AbortSignal, extract: (text: string) => string | undefined = plainUrl) {
    return new Promise<string>((resolve, reject) => {
        const boundary = `----OmniUpload${Date.now()}`;
        const textParts = Object.entries(fields).map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
        const head = Buffer.from(`${textParts.join("")}--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${fileName.replace(/["\r\n]/g, "_")}"\r\nContent-Type: application/octet-stream\r\n\r\n`);
        const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
        const host = new URL(url).hostname;

        const req = request(url, {
            method: "POST",
            signal,
            headers: {
                "Content-Type": `multipart/form-data; boundary=${boundary}`,
                "Content-Length": head.length + statSync(path).size + tail.length,
                "User-Agent": "OmniFakeNitro"
            }
        }, res => {
            let text = "";
            res.setEncoding("utf8");
            res.on("data", chunk => text += chunk);
            res.on("error", reject);
            res.on("end", () => {
                text = text.trim();
                const link = res.statusCode === 200 ? extract(text) : undefined;
                if (link) resolve(link);
                else reject(new Error(`${host} a refusé le fichier (${res.statusCode} : ${errorText(text)})`));
            });
        });
        req.on("error", reject);

        const file = createReadStream(path, { signal });
        file.on("error", e => req.destroy(e));
        file.on("end", () => req.end(tail));
        let sent = 0;
        file.on("data", chunk => onProgress?.(sent += chunk.length));
        req.write(head);
        file.pipe(req, { end: false });
    });
}
