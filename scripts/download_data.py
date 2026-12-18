"""Download the original UCI Dry Bean workbook for training or testing."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

URL = "https://archive.ics.uci.edu/static/public/602/dry+bean+dataset.zip"
ARCHIVE_HASH = "0a64eff5be87f48c3dbbfc0a12a56c5d5b5167ef8e61cd45d69b3e7c7130c06f"
WORKBOOK_HASH = "a9efa69741c6c5d95167c962a13da23a456f7e940402a5add12639790e01f714"
TARGET = Path(__file__).resolve().parents[1] / "data" / "Dry_Bean_Dataset.xlsx"


def verify(content, expected):
    if sha256(content).hexdigest() != expected:
        raise ValueError("SHA-256 mismatch. Check the source before using this data.")


def main():
    if TARGET.exists():
        verify(TARGET.read_bytes(), WORKBOOK_HASH)
    else:
        with urlopen(URL, timeout=60) as response:
            archive = response.read()
        verify(archive, ARCHIVE_HASH)
        with ZipFile(BytesIO(archive)) as source:
            workbook = source.read("DryBeanDataset/" + TARGET.name)
        verify(workbook, WORKBOOK_HASH)
        TARGET.parent.mkdir(exist_ok=True)
        with TARGET.open("xb") as out:
            out.write(workbook)
    print(f"Verified {TARGET.name} (SHA-256 {WORKBOOK_HASH})")


if __name__ == "__main__":
    main()
