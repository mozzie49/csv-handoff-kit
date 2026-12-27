# A correct total can hide the wrong return

A five-minute, fictional return-review exercise for an analyst, colleague, or agent. It demonstrates why unchanged totals and exit codes are not approval decisions.

**Work order:** sort rows if you want, but change only the quantity on stable row reference `R-B`, from 3 to 4. Keep the other field values exactly as sent. The sender assigned the independent `RowRef` before handoff; the SKU itself is not the matching key because it may be corrupted.

This is synthetic data, not customer or billing information. No receiving application's native import is tested here.

Optional walkthrough: [Same Total, Wrong Data (4-minute video)](https://www.youtube.com/watch?v=FMvLtgk2ETw), an original narrated replay of the same invented records and checks. The exercise and commands below work independently of the video.

## 1. Save these five CSV files in a fresh directory

### `source.csv`: Original

```csv
RowRef,SKU,Quantity,Note
R-A,0072,5,NA
R-B,72,3,ready
R-C,00123,4,NULL
R-D,123,2,ready
```

### `expected.csv`: Only the requested edit, with reordered rows

```csv
RowRef,SKU,Quantity,Note
R-D,123,2,ready
R-B,72,4,ready
R-C,00123,4,NULL
R-A,0072,5,NA
```

### `totals-match.csv`: Both counts are wrong but the source total is unchanged

```csv
RowRef,SKU,Quantity,Note
R-D,123,2,ready
R-B,72,5,ready
R-C,00123,4,NULL
R-A,0072,3,NA
```

### `identity-lost.csv`: The requested edit plus a lost leading-zero identifier

```csv
RowRef,SKU,Quantity,Note
R-D,123,2,ready
R-B,72,4,ready
R-C,00123,4,NULL
R-A,72,5,NA
```

### `note-lost.csv`: The requested edit plus a lost literal note

```csv
RowRef,SKU,Quantity,Note
R-D,123,2,ready
R-B,72,4,ready
R-C,00123,4,NULL
R-A,0072,5,
```

## 2. Compare against a trusted source contract

From a checkout of this repository, with Python 3.10+ (standard library only), save the source files in the checkout root or change the example paths below. Choose new output directories.

```sh
python scripts/csv_handoff.py pack source.csv --delimiter ',' --key RowRef --number Quantity --output-dir lab-baseline
python scripts/csv_handoff.py verify lab-baseline/handoff.xlsx --contract lab-baseline/contract.json --output-dir lab-packed
python scripts/csv_handoff.py verify source.csv --contract lab-baseline/contract.json --output-dir lab-unchanged
python scripts/csv_handoff.py verify expected.csv --contract lab-baseline/contract.json --output-dir lab-expected
python scripts/csv_handoff.py verify totals-match.csv --contract lab-baseline/contract.json --output-dir lab-totals
python scripts/csv_handoff.py verify identity-lost.csv --contract lab-baseline/contract.json --output-dir lab-identity
python scripts/csv_handoff.py verify note-lost.csv --contract lab-baseline/contract.json --output-dir lab-note
```

Run each `verify` even if the previous command exited with code 1. That code means observations exist, not that the requested work was necessarily incorrect. The original packed workbook reports no changes (exit 0).

## 3. Compare with the work order, not just the exit code

Actual results from version 0.2.1, using exactly these fictional inputs and an independently computed work-order comparison:

| Returned CSV | Exit | Changed records | Moved rows | Quantity total | Distinct SKUs | Matches this work order? |
|---|---:|---:|---:|---:|---:|---|
| `source.csv` | 0 | 0 | 0 | 14 | 4 | No, hold |
| `expected.csv` | 1 | 1 | 2 | 15 | 4 | Yes, review before applying |
| `totals-match.csv` | 1 | 2 | 2 | 14 | 4 | No, hold |
| `identity-lost.csv` | 1 | 2 | 2 | 15 | 3 | No, hold |
| `note-lost.csv` | 1 | 2 | 2 | 15 | 4 | No, hold |


The `expected.csv` report shows exactly one requested value change (R-B, 3 → 4) and two separate row movements. In `totals-match.csv`, R-A changes 5 → 3 and R-B changes 3 → 5; both are wrong for this work order even though the source and return each sum to 14. In `identity-lost.csv`, R-A's SKU changes from `0072` to `72`, reducing distinct SKUs from four to three while the expected total of 15 survives. In `note-lost.csv`, the literal `NA` is replaced with an empty field; the business meaning of that change is not inferred.

**Decision boundary:** the tool reports observations under a comparison contract. It does not know your work order, prove real-world identity, perform native import validation, or approve a database update. If the stable key, original contract, or source freshness is uncertain, pause. A reviewer should compare the actual reports with the requested changes and verify the receiving application's native mapping, preview and side effects before applying anything. Keep original and returned values private when using real records.
