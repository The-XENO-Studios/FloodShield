"""Accuracy for the water class, counted over every valid pixel of a whole test set.

IoU = TP / (TP + FP + FN): how much the predicted water and the real water overlap.
Precision: of the pixels called water, how many really were. Recall: of the real water, how much was found.
"""

import numpy as np


class Score:
    def __init__(self):
        self.tp = self.fp = self.fn = self.tn = 0

    def add(self, pred: np.ndarray, label: np.ndarray):
        valid = label >= 0
        p, t = pred.astype(bool)[valid], (label == 1)[valid]
        self.tp += int(np.sum(p & t))
        self.fp += int(np.sum(p & ~t))
        self.fn += int(np.sum(~p & t))
        self.tn += int(np.sum(~p & ~t))
        return self

    def result(self) -> dict:
        tp, fp, fn, tn = self.tp, self.fp, self.fn, self.tn
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        return {
            "iou": tp / (tp + fp + fn) if tp + fp + fn else 0.0,
            "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
            "precision": precision,
            "recall": recall,
            "accuracy": (tp + tn) / (tp + fp + fn + tn) if tp + fp + fn + tn else 0.0,
            "pixels": tp + fp + fn + tn,
        }


def score(preds, labels) -> dict:
    s = Score()
    for p, l in zip(preds, labels):
        s.add(p, l)
    return s.result()
