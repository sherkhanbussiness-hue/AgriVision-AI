# UCI Dry Bean

Murat Köklü and İlker Ali Özkan, *Dry Bean* (2020). [UCI Machine Learning Repository, ID 602](https://archive.ics.uci.edu/dataset/602/dry+bean+dataset) · [dataset DOI](https://doi.org/10.24432/C50S4B) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Run `python scripts/download_data.py` from the repository root before training or running the Python tests. The script retrieves `DryBeanDataset/Dry_Bean_Dataset.xlsx` from the [UCI archive](https://archive.ics.uci.edu/static/public/602/dry+bean+dataset.zip) and verifies the archive and workbook against the recorded checksums. Git ignores the downloaded workbook. The app serves predictions without it.

| File | SHA-256 |
| --- | --- |
| UCI archive | `0a64eff5be87f48c3dbbfc0a12a56c5d5b5167ef8e61cd45d69b3e7c7130c06f` |
| Workbook | `a9efa69741c6c5d95167c962a13da23a456f7e940402a5add12639790e01f714` |

Each row is a bean measured from an image. The first 16 columns are numeric measurements. The last column, `Class`, gives the variety. The original column names include `AspectRation` (major axis divided by minor axis) and lowercase `roundness`.

The analysis keeps the first occurrence of every complete row in memory. This removes 68 duplicate HOROZ rows before splitting. The workbook stays unchanged. Row references in the exports use Excel row numbers, with the header in row 1.

Original study — M. Köklü and İ. A. Özkan (2020), [Multiclass classification of dry beans using computer vision and machine learning techniques](https://doi.org/10.1016/j.compag.2020.105507), *Computers and Electronics in Agriculture*, 174, 105507.
