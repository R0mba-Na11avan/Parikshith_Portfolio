"""Prepare the hub hero photo: background cutout + Fourier outline for the epicycle animation.

Usage:  pnpm hero:photo <photo.jpg>
Needs:  pip install "rembg[cpu]"   (MIT; runs locally, the photo never leaves your machine)

Writes:
  src/assets/hero-cutout.png   the photo with a transparent background
  src/data/hero-outline.json   silhouette contour + its DFT coefficients (largest first)
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parent.parent
N_SAMPLES = 1024   # contour resampled to this many evenly spaced points
N_COEFFS = 400     # epicycles kept (the animation drops from here toward 1)
N_STARS = 42       # constellation stars picked along the outline


def main(src: str) -> None:
    img = Image.open(src).convert("RGB")
    cut = remove(img, session=new_session("u2net_human_seg"), post_process_mask=True)
    cut.save(ROOT / "src/assets/hero-cutout.png")

    alpha = np.array(cut)[:, :, 3]
    mask = (alpha > 127).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(contours, key=cv2.contourArea)[:, 0, :].astype(np.float64)

    # Drop the straight run along the bottom edge (the crop line), it isn't part of the silhouette.
    h, w = mask.shape
    keep = c[:, 1] < h - 3
    c = c[keep] if keep.sum() > 100 else c

    # Resample evenly by arc length so the DFT treats every part of the outline equally.
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([c, c[:1]]), axis=0).T))]
    closed = np.vstack([c, c[:1]])
    t = np.linspace(0, seg[-1], N_SAMPLES, endpoint=False)
    pts = np.stack([np.interp(t, seg, closed[:, 0]), np.interp(t, seg, closed[:, 1])], axis=1)

    # Normalize to the photo frame: (0,0) top-left, (1,1) bottom-right.
    norm = pts / np.array([w, h])
    z = norm[:, 0] + 1j * norm[:, 1]
    F = np.fft.fft(z) / N_SAMPLES
    freqs = np.fft.fftfreq(N_SAMPLES, d=1 / N_SAMPLES).astype(int)
    order = np.argsort(-np.abs(F))[:N_COEFFS]
    coeffs = [[int(freqs[k]), round(float(F[k].real), 6), round(float(F[k].imag), 6)] for k in order]

    # Constellation: evenly spaced, nudged toward high-curvature points (shoulders, hair, chin).
    idx = np.linspace(0, N_SAMPLES, N_STARS, endpoint=False).astype(int)
    stars = [[round(float(norm[i, 0]), 4), round(float(norm[i, 1]), 4)] for i in idx]

    out = {
        "aspect": round(w / h, 6),
        "samples": N_SAMPLES,
        "coeffs": coeffs,
        "stars": stars,
    }
    (ROOT / "src/data/hero-outline.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"cutout + outline written: {len(c)} contour px -> {N_SAMPLES} samples, {N_COEFFS} coeffs, {N_STARS} stars")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: pnpm hero:photo <photo.jpg>")
    main(sys.argv[1])
