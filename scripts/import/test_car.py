"""Offline regression checks. Run python3 scripts/import/test_car.py."""

import hashlib
import json
from pathlib import Path
import unittest

DATA = Path(__file__).resolve().parents[2] / "data"
QUESTIONS = json.loads((DATA / "car.json").read_text(encoding="utf-8"))
BY_NO = {item["no"]: item for item in QUESTIONS}
HELD = json.loads((DATA / "car-holds.json").read_text(encoding="utf-8"))


class CarPack(unittest.TestCase):
    def test_inventory(self):
        self.assertEqual(len(QUESTIONS), 1062)
        self.assertEqual(len(HELD), 28)
        ids = [item["id"] for item in QUESTIONS + HELD]
        self.assertCountEqual(ids, [f"C{i:04d}" for i in range(1, 1091)])
        for item in QUESTIONS:
            self.assertEqual(item["id"], f"C{item['no']:04d}")
            for lang, pages in [("zh", 79), ("en", 86)]:
                text = item[lang]
                self.assertTrue(1 <= text["page"] <= pages)
                self.assertTrue(text["q"].strip())
                self.assertEqual(len(text["choices"]), 3)
                self.assertEqual(len(set(text["choices"])), 3)
                self.assertTrue(all(c.strip() for c in text["choices"]))
        # Extracted separately with PDFKit from each pinned answer column,
        # omitting the same 28 held IDs. One byte per 1-based answer index.
        keys = bytes(item["key"] for item in QUESTIONS)
        self.assertEqual(hashlib.sha256(keys).hexdigest(),
                         "be95256de5d6b8145a235353e13811c90ff51575d6866a24856c5beb5633bd51")

    def test_continuations_and_shared_suffixes(self):
        self.assertEqual(BY_NO[10]["zh"]["page"], 1)
        self.assertEqual(BY_NO[10]["en"]["page"], 2)
        self.assertTrue(BY_NO[10]["zh"]["choices"][2].endswith("迫使他車讓道。"))
        self.assertIn("公尺", BY_NO[822]["zh"]["q"])
        self.assertIn("meters", BY_NO[822]["en"]["q"])
        self.assertEqual(BY_NO[822]["zh"]["choices"][2], "除以四。")
        self.assertEqual(BY_NO[1090]["en"]["page"], 85)

    def test_images_and_picture_choices(self):
        images = {DATA / item["image"] for item in QUESTIONS if "image" in item}
        self.assertEqual(len(images), 189)
        self.assertEqual(images, set((DATA / "car").glob("*.png")))
        for path in images:
            self.assertEqual(path.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(BY_NO[183]["zh"]["choices"], ["圖 1", "圖 2", "圖 3"])
        self.assertIn("Figure 2", BY_NO[184]["en"]["choices"][1])
        self.assertEqual(BY_NO[1004]["en"]["choices"], ["Figure 1", "Figure 2", "Figure 3"])
        self.assertTrue(all("image" in item for item in QUESTIONS
                            if item["zh"]["q"] == "圖中所示的意義為何？"))


if __name__ == "__main__":
    unittest.main()
