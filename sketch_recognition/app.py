from __future__ import annotations

import io
import os
from dataclasses import dataclass
from typing import List, Tuple

import numpy as np
from PIL import Image, ImageTk
import tkinter as tk
from tkinter import ttk

from preprocessing import preprocess_canvas_image
from model import load_or_build_model, predict_topk


@dataclass
class Prediction:
    label: str
    prob: float


class SketchApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("Real-time Sketch Recognition")

        # Configuration
        self.canvas_size: int = 320
        self.brush_width: int = 10
        self.stroke_color: str = "black"
        self.bg_color: str = "white"
        self.top_k: int = 3

        # Model and labels
        labels_path = os.path.join(os.path.dirname(__file__), "labels.txt")
        with open(labels_path, "r", encoding="utf-8") as f:
            self.labels: List[str] = [line.strip() for line in f if line.strip()]

        self.model = load_or_build_model(
            model_path=os.path.join(os.path.dirname(__file__), "models", "sketch_cnn.h5"),
            input_shape=(64, 64, 1),
            num_classes=len(self.labels),
        )

        # UI layout
        main = ttk.Frame(root, padding=8)
        main.grid(row=0, column=0, sticky="nsew")
        root.rowconfigure(0, weight=1)
        root.columnconfigure(0, weight=1)

        left = ttk.Frame(main)
        left.grid(row=0, column=0, sticky="n")
        right = ttk.Frame(main)
        right.grid(row=0, column=1, padx=12, sticky="n")

        # Canvas
        self.canvas = tk.Canvas(left, width=self.canvas_size, height=self.canvas_size,
                                 bg=self.bg_color, highlightthickness=1, highlightbackground="#999")
        self.canvas.grid(row=0, column=0, columnspan=3)

        # Controls
        self.clear_btn = ttk.Button(left, text="Clear", command=self.clear_canvas)
        self.clear_btn.grid(row=1, column=0, pady=8, sticky="ew")
        self.undo_btn = ttk.Button(left, text="Undo", command=self.undo_last_stroke)
        self.undo_btn.grid(row=1, column=1, pady=8, sticky="ew")
        self.brush_scale = ttk.Scale(left, from_=4, to=24, orient="horizontal",
                                     command=self.on_brush_change)
        self.brush_scale.set(self.brush_width)
        self.brush_scale.grid(row=1, column=2, padx=6, pady=8, sticky="ew")

        # Prediction display
        ttk.Label(right, text="Top predictions:").grid(row=0, column=0, sticky="w")
        self.pred_vars = [tk.StringVar(value="-") for _ in range(self.top_k)]
        for i in range(self.top_k):
            ttk.Label(right, textvariable=self.pred_vars[i], font=("TkDefaultFont", 12)).grid(row=i+1, column=0, sticky="w")

        # Bind drawing events
        self.canvas.bind("<ButtonPress-1>", self.on_press)
        self.canvas.bind("<B1-Motion>", self.on_draw)
        self.canvas.bind("<ButtonRelease-1>", self.on_release)

        # Internal state for undo
        self.stroke_ids: List[int] = []
        self.current_stroke_ids: List[int] = []
        self.is_drawing = False
        self.last_pos: Tuple[int, int] | None = None

    def on_brush_change(self, value: str):
        try:
            self.brush_width = int(float(value))
        except Exception:
            pass

    def on_press(self, event: tk.Event):
        self.is_drawing = True
        self.last_pos = (event.x, event.y)
        self.current_stroke_ids = []

    def on_draw(self, event: tk.Event):
        if not self.is_drawing or self.last_pos is None:
            return
        x0, y0 = self.last_pos
        x1, y1 = event.x, event.y
        # Draw a smooth line segment
        seg_id = self.canvas.create_line(x0, y0, x1, y1, fill=self.stroke_color, width=self.brush_width, capstyle=tk.ROUND, smooth=True)
        self.current_stroke_ids.append(seg_id)
        self.last_pos = (x1, y1)
        self.update_prediction()

    def on_release(self, event: tk.Event):
        if not self.is_drawing:
            return
        self.is_drawing = False
        if self.current_stroke_ids:
            # Group stroke segments by storing the first id (others follow)
            self.stroke_ids.append(self.current_stroke_ids[-1])
        self.current_stroke_ids = []
        self.last_pos = None
        self.update_prediction()

    def clear_canvas(self):
        self.canvas.delete("all")
        self.stroke_ids.clear()
        self.current_stroke_ids = []
        self.update_prediction()

    def undo_last_stroke(self):
        if not self.stroke_ids:
            return
        last_id = self.stroke_ids.pop()
        # A simple approach: remove last line id. For more robust grouping, track all ids per stroke.
        self.canvas.delete(last_id)
        self.update_prediction()

    def _canvas_to_pil(self) -> Image.Image:
        # Extract the canvas content by drawing to a PIL image using postscript snapshot
        # Note: Using postscript is widely supported in Tkinter; alternatively, integrate a PIL ImageDraw canvas.
        ps = self.canvas.postscript(colormode='color', pagewidth=self.canvas_size-1, pageheight=self.canvas_size-1)
        img = Image.open(io.BytesIO(ps.encode('utf-8')))
        # Convert to RGB then to target (preprocessing converts to L)
        img = img.convert("RGB").resize((self.canvas_size, self.canvas_size))
        return img

    def update_prediction(self):
        try:
            pil_img = self._canvas_to_pil()
            batch = preprocess_canvas_image(pil_img, target_size=(64, 64))
            topk = predict_topk(self.model, batch, self.labels, k=self.top_k)
            for i, (label, prob) in enumerate(topk):
                self.pred_vars[i].set(f"{i+1}. {label}: {prob*100:.1f}%")
            # Clear remaining lines if fewer than k
            for j in range(len(topk), self.top_k):
                self.pred_vars[j].set("-")
        except Exception as e:
            # Show minimal feedback in UI; in a real app, add logging.
            self.pred_vars[0].set(f"Error: {type(e).__name__}")


if __name__ == "__main__":
    root = tk.Tk()
    app = SketchApp(root)
    root.mainloop()
