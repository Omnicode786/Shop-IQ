"""Optional independent proof for PDFs from check-print-browser.mjs.
Requires pdftoppm on PATH and Python packages pypdf, Pillow, zxing-cpp.
Usage: python tools/check-print-raster.py <PRINT_TEST_ARTIFACTS folder>
No printer or external API is used.
"""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from PIL import Image
from pypdf import PdfReader
import zxingcpp

folder = Path(sys.argv[1]).resolve()


def pdf_text(name):
    return "\n".join(page.extract_text() or "" for page in PdfReader(folder / name).pages)


receipt = pdf_text("receipt58.pdf")
assert all(value in receipt for value in ["Tea bags", "PKR 350", "INV-DEMO-001"])
assert "Print preview" not in receipt
assert "PKR" not in pdf_text("kitchen80.pdf")
assert "Extra raita" in pdf_text("kitchen80.pdf")
assert "Bag 90" in pdf_text("long80.pdf")

with TemporaryDirectory() as work:
    prefix = Path(work) / "label"
    for dpi in (203, 300):
        subprocess.run(["pdftoppm", "-png", "-r", str(dpi), "-f", "1", "-l", "1",
                        "-singlefile", str(folder / "barcode58.pdf"), str(prefix)], check=True)
        with Image.open(prefix.with_suffix(".png")) as im:
            codes = zxingcpp.read_barcodes(im)
        assert len(codes) == 1 and codes[0].text == "0019452800123", "Scanner mismatch"
        assert codes[0].format == zxingcpp.BarcodeFormat.Code128
print("PASS: decoded exact Code 128 at 203 and 300 DPI; PDF text and final receipt row intact")
