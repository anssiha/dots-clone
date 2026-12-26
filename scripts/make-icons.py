#!/usr/bin/env python3
"""Generates the PWA icons (pure standard library). Run: python3 scripts/make-icons.py"""
import struct
import zlib
from pathlib import Path

BG = (0x14, 0x15, 0x1C)
PALETTE = [(0xE4, 0x57, 0x2E), (0x29, 0xB6, 0xF6), (0xF9, 0xC8, 0x0E),
           (0x43, 0xAA, 0x8B), (0xB5, 0x65, 0xD9)]
# Dots stay inside the central 64% so the icon survives maskable cropping.
GRID = 3
SPAN = 0.64
DOT_RADIUS = 0.085


def render(size):
    centers = []
    step = SPAN / (GRID - 1)
    start = (1 - SPAN) / 2
    for i in range(GRID):
        for j in range(GRID):
            centers.append(((start + j * step) * size, (start + i * step) * size,
                            PALETTE[(i * GRID + j * 2) % len(PALETTE)]))
    radius = DOT_RADIUS * size
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px = (x + 0.5, y + 0.5)
            color = BG
            for cx, cy, dot in centers:
                if abs(px[0] - cx) > radius + 1 or abs(px[1] - cy) > radius + 1:
                    continue
                d = ((px[0] - cx) ** 2 + (px[1] - cy) ** 2) ** 0.5
                cover = max(0.0, min(1.0, radius - d + 0.5))
                if cover > 0:
                    color = tuple(round(c * cover + b * (1 - cover)) for c, b in zip(dot, color))
            row.extend(color)
        rows.append(bytes(row))
    return b''.join(rows)


def png(size):
    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body))
    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(render(size), 9)) + chunk(b'IEND', b''))


out = Path(__file__).resolve().parent.parent / 'icons'
out.mkdir(exist_ok=True)
for name, size in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)]:
    (out / name).write_bytes(png(size))
    print('wrote', out / name)
