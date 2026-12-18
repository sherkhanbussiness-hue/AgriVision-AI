"""Keep the first render in sync with the API, including column and model order."""

from scripts.export_page_data import OUTPUT, render


def test_page_data_matches_api():
    assert OUTPUT.read_text(encoding="utf-8") == render(), (
        "Run python -m scripts.export_page_data after changing the API data."
    )
