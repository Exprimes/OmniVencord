/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { applyPalette, GIFEncoder, quantize } from "gifenc";

// Sur mobile, Discord étire une image jointe sur toute la largeur du message (environ 320 points) :
// une image déjà large de 320 px, transparente autour, garde donc l'emoji à sa taille normale.
const MIN_WIDTH = 320;

async function decode({ url, size }: { url: string; size: number; }) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} : HTTP ${res.status}`);

    const type = res.headers.get("content-type")!.split(";")[0];
    const decoder = new ImageDecoder({ data: await res.arrayBuffer(), type });
    await Promise.all([decoder.tracks.ready, decoder.completed]);

    const frames: { bitmap: ImageBitmap; end: number; }[] = [];
    let end = 0;
    for (let i = 0; i < decoder.tracks.selectedTrack!.frameCount; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        // Comme les navigateurs : une durée de 10 ms ou moins vaut 100 ms
        const ms = (image.duration ?? 0) / 1000;
        frames.push({ bitmap: await createImageBitmap(image), end: end += ms > 10 ? ms : 100 });
        image.close();
    }
    decoder.close();
    return { frames, size, duration: end };
}

/** Réunit les emojis dans une seule image : PNG s'ils sont tous fixes, GIF sinon */
export async function makeEmojiStrip(links: { url: string; name: string; }[]) {
    const items = await Promise.all(links.map(({ url }) => decode({ url, size: Number(new URL(url).searchParams.get("size")) })));

    const width = Math.max(MIN_WIDTH, ...items.map(i => i.size));
    let x = 0, y = 0, height = 0;
    const placed = items.map(item => {
        if (x + item.size > width) [x, y] = [0, height];
        const spot = { ...item, x, y };
        x += item.size;
        height = Math.max(height, y + item.size);
        return spot;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    const draw = (time: number) => {
        ctx.clearRect(0, 0, width, height);
        for (const { frames, duration, size, x, y } of placed) {
            const { bitmap } = frames.find(f => f.end > time % duration)!;
            const scale = size / Math.max(bitmap.width, bitmap.height);
            const w = bitmap.width * scale, h = bitmap.height * scale;
            ctx.drawImage(bitmap, x + (size - w) / 2, y + (size - h) / 2, w, h);
        }
    };

    const name = links.map(l => l.name.replace(/\W/g, "_")).join("_").slice(0, 80);
    const animated = placed.filter(i => i.frames.length > 1);
    if (!animated.length) {
        draw(0);
        const blob = await new Promise<Blob | null>(r => canvas.toBlob(r));
        return new File([blob!], `${name}.png`, { type: "image/png" });
    }

    // shortcut: la boucle dure autant que l'emoji le plus long, les plus courts peuvent sauter en fin de boucle.
    const total = Math.max(...animated.map(i => i.duration));
    // Sous 20 ms, les navigateurs ralentissent les GIF : les changements de plusieurs emojis sont donc regroupés
    const step = animated.length > 1 ? 20 : 10;
    const times = new Set([0]);
    for (const { frames, duration } of animated) {
        for (let loop = 0; loop < total; loop += duration) {
            for (const f of frames) {
                const time = Math.round((loop + f.end) / step) * step;
                if (time < total) times.add(time);
            }
        }
    }

    const gif = GIFEncoder();
    const sorted = [...times].sort((a, b) => a - b);
    for (const [i, time] of sorted.entries()) {
        const next = sorted[i + 1] ?? total;
        // Au milieu de l'intervalle : l'arrondi ne peut pas faire tomber sur l'image d'avant
        draw((time + next) / 2);
        const { data } = ctx.getImageData(0, 0, width, height);
        const palette = quantize(data, 255);
        const index = applyPalette(data, palette);
        const transparentIndex = palette.push([0, 0, 0]) - 1;
        for (let p = 0; p < index.length; p++) if (data[p * 4 + 3] < 128) index[p] = transparentIndex;

        gif.writeFrame(index, width, height, {
            palette,
            transparent: true,
            transparentIndex,
            delay: Math.max(20, next - time)
        });
    }
    gif.finish();
    return new File([gif.bytesView() as Uint8Array<ArrayBuffer>], `${name}.gif`, { type: "image/gif" });
}
