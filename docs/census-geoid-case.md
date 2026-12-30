# Public-data case: 318 county identifiers with leading zeroes

The [U.S. Census Bureau GEOID reference](https://www.census.gov/programs-surveys/geography/guidance/geo-identifiers.html) describes a county GEOID as a five-digit geographic identifier. A spreadsheet's conversion of `01001` into `1001` changes that identifier, even if both strings look like numbers.

This is a local experiment on the actual [2026 national county Gazetteer file](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_counties_national.zip). The source is public government data; no real user's records or spreadsheet are included. The damaged return is deliberately simulated by converting only GEOID to integer strings. It is **not** an observed Excel or LibreOffice import/export.

## Recorded results

The CLI at [commit 62da013](https://github.com/mozzie49/csv-handoff-kit/tree/62da013b02846372a8d0aacc3b0570e94e0a6385) was used. Independent OOXML inspection of its generated workbook found:

| Measurement | Observed |
|---|---:|
| Source county records | 3,222 |
| GEOIDs beginning with a zero | 318 |
| GEOID cells stored as the exact original text | 3,222 / 3,222 |
| Formula cells | 0 |
| Unchanged workbook verification | exit 0 |
| Simulated integer coercion, keyed by independently intact GEOIDFQ | 318 changed cells |
| Unchanged records in that comparison | 2,904 |
| Added / removed / moved records in that comparison | 0 / 0 / 0 |

The first change was B2, `01001` to `1001`. The same test also shows a subtle distinction: GEOID is unique and nonempty in both files even after the deliberate damage. The standalone key audit passes for **each file's uniqueness**, but verifying with the damaged GEOID as the key reports 318 removed and 318 added records; it cannot infer those rows' identities from the changed key. In this specific experiment GEOIDFQ is independently known to be unchanged because it comes from the official source and is explicitly preserved in the simulated return. Do not guess that a similar-looking field is a stable key in a real handoff.

## Reproduce

Download the official ZIP above into a fresh directory as `2026_Gaz_counties_national.zip`. From a checkout of the pinned commit, run the following with Python 3.10 or newer. The source is pipe-delimited. Keep the original data unmodified.

```python
from pathlib import Path
import csv, hashlib, zipfile

archive = Path("2026_Gaz_counties_national.zip")
assert hashlib.sha256(archive.read_bytes()).hexdigest() == (
    "6a99ca00efbc0be5112e225d4102704c51d5ce3b16e3afd6e4159460595fd12a"
)
name = "2026_Gaz_counties_national.txt"
with zipfile.ZipFile(archive) as z:
    source = z.read(name)
assert hashlib.sha256(source).hexdigest() == (
    "0c9bb040b1cded73b77541cab8acae7b5851ff9c257ad97a1094c0d8adfab9c1"
)
Path(name).write_bytes(source)

# Deliberate control mutation of a separate return, not a spreadsheet export.
with Path(name).open(encoding="utf-8-sig", newline="") as f:
    reader = csv.DictReader(f, delimiter="|")
    fields = reader.fieldnames
    rows = list(reader)
assert len(rows) == 3222
assert sum(r["GEOID"].startswith("0") for r in rows) == 318
assert len({r["GEOIDFQ"] for r in rows}) == len(rows)
assert all(r["GEOIDFQ"].endswith(r["GEOID"]) for r in rows)
with Path("simulated-geoid-integer-coercion.csv").open(
    "w", encoding="utf-8", newline=""
) as f:
    w = csv.DictWriter(f, fieldnames=fields, delimiter="|", lineterminator="\n")
    w.writeheader()
    w.writerows(dict(r, GEOID=str(int(r["GEOID"]))) for r in rows)
```

Run the two comparisons in fresh output directories:

```sh
python scripts/csv_handoff.py pack 2026_Gaz_counties_national.txt \
  --delimiter '|' --key GEOIDFQ --number ALAND --number AWATER \
  --output-dir census-handoff
python scripts/csv_handoff.py verify census-handoff/handoff.xlsx \
  --contract census-handoff/contract.json --output-dir census-control
python scripts/csv_handoff.py verify simulated-geoid-integer-coercion.csv \
  --contract census-handoff/contract.json --output-dir census-damage
```

The first verify should exit 0. The deliberate damage should exit 1 and `census-damage/diff.json` should list the 318 `text_change` cells under GEOID with matching GEOIDFQ. The nonzero exit is the intended finding, not an instruction to overwrite a record.

To see the identity distinction, run the standalone [key audit](../skills/csv-key-audit/SKILL.md) and a second contract with GEOID as the nominated key:

```sh
python skills/csv-key-audit/scripts/csv_key_audit.py \
  2026_Gaz_counties_national.txt simulated-geoid-integer-coercion.csv \
  --delimiter '|' --key GEOID
python scripts/csv_handoff.py pack 2026_Gaz_counties_national.txt \
  --delimiter '|' --key GEOID --number ALAND --number AWATER \
  --output-dir census-geoid-key
python scripts/csv_handoff.py verify simulated-geoid-integer-coercion.csv \
  --contract census-geoid-key/contract.json --output-dir census-geoid-damage
```

The key audit passes (unique and nonempty in each input); the second verify exits 1 with 318 removed and 318 added records, not per-cell identity recovery.

This is evidence from one known public dataset and a controlled simulated failure. It does not establish native spreadsheet compatibility, guarantee semantic identity, restore missing identifiers, or authorize reimport or writeback. The local CLI does not merge records.
