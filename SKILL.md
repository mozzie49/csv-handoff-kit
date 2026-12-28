---
name: csv-handoff-kit
description: Prepare a small UTF-8 CSV for a literal-value spreadsheet handoff, retaining exact text columns and explicitly selected numeric columns, then compare a returned CSV or XLSX with the original fixed-order or explicitly keyed contract. Use for ID-preserving handoffs and return checks, not general spreadsheet editing or recovering already-lost digits.
---

# CSV handoff kit

Use the bundled Python 3.10+ CLI. It needs no installed packages, account, network, or global skill installation. Resolve `scripts/csv_handoff.py` relative to this skill directory; do not assume the current directory is the skill directory.

## Prepare a handoff

1. Use the user's original UTF-8 CSV, before opening it in a spreadsheet app. Determine its explicit delimiter and quote convention; do not sniff or guess. The standard quote character is `"`, doubled inside quoted fields. For another quote convention pass `--quotechar`.
2. Default every column to exact text. Add `--number 'Exact header name'` only for numeric columns explicitly selected by the user. Repeat for additional columns. A label such as `Amount` alone is not consent to convert it. Never select IDs as numbers based on their appearance. Confirm that the source convention uses a dot as a decimal point for each selected column. A semicolon delimiter does not determine the number locale: `1.000` can mean one thousand in some sources but this tool parses it as one if selected as numeric. When the convention is unknown or different, keep the original column as text; do not silently normalize it.
3. Run into a fresh, local output directory:

   `python /path/to/csv-handoff-kit/scripts/csv_handoff.py pack original.csv --delimiter ',' --output-dir handoff`

   With an explicitly numeric Amount column, append `--number Amount`.
4. If the user explicitly chooses key columns for sorted returns, add `--key 'Exact header name'` at pack time. Repeat for a composite key. Keys must remain text; never guess a key, choose numbers as keys, or infer consent from an ID-like header. Without this choice, preserve fixed row order. If rows may be inserted, removed, or reordered, confirm the key is an independently trusted, stable record identifier; uniqueness in two files is not proof of business identity.
5. Inspect `receipt.txt` and `risks.json`. Risk flags identify potentially surprising strings; they are heuristic observations, not proof of corrupted data. Unsafe or ambiguous numeric values cause an error; do not silently change their spelling, drop digits, or switch their type to make a run pass. Keep that column as text or ask what the user intends.
6. Deliver `handoff.xlsx` and summarize the column choices. Keep `contract.json` unchanged for the return check. The contract, risk report, and later diff contain source cell values and may be sensitive; do not upload or share them without the relevant authorization.

## Check a returned file

`python /path/to/csv-handoff-kit/scripts/csv_handoff.py verify returned.xlsx --contract handoff/contract.json --output-dir check`

- Use `returned.csv` in the same command for a UTF-8 CSV with the original dialect.
- If an independently trusted expected baseline digest was recorded at handoff, pass it as `--expected-contract-sha256 EXPECTED_SHA256` (64 hexadecimal characters). A mismatch stops with exit 2 before reading the return or writing a comparison. Never derive the expected value from a possibly wrong incoming contract, edit the contract to match, or interpret a matching digest as proof of issuer, identity, approval, or freshness.
- Read both `diff.txt` and `diff.json`. Exit 0 means unchanged under this contract; 1 means differences; 2 means invalid, unsafe, unsupported, or over-limit input. Do not conflate a rejected input with a completed comparison.
- Report exact cell locations and distinguish text changes, storage-type changes, numeric value changes, numeric spelling changes, and shape/header changes. Differences may be intentional edits. In the default v1 mode, sorting rows is a positional difference. In explicit v2 key mode, use `record_summary`, `record_changes`, and `row_movements`; read [docs/keyed-matching.md](docs/keyed-matching.md) for exact semantics. A sorted-only return has unchanged content but exits 1 for changed row positions.
- In key mode, keep exact headers/column order and the originally selected text keys. Empty, duplicate, missing, or non-text XLSX keys stop verification. Do not drop ambiguous rows, trim whitespace, normalize Unicode, fold case, coerce numbers into strings, or edit the trusted contract to force a match. A changed key is removed + added. No matching-mode override is supported at verification time.
- A completed comparison is evidence for review, not permission to merge or reimport. If the source has changed since export, or identity is uncertain (including a changed business key without a separate stable ID), stop before approving any merge and resolve the ambiguity against the trusted source. A file diff cannot prove a target application's import mapping, update semantics, or side effects; use its own authorized preview or validation separately.
- Returned XLSX must have one sheet named `Data`, literal values only. Any formula, including a newly added `SUM`, stops verification, even if a cached value exists. Ask for a literal-values copy; never evaluate formulas or trust cached formula results.
- Formula-looking text stays literal in the generated XLSX. Raw CSV is not a safe spreadsheet handoff: reopening a CSV in another application may infer types or formulas again.
- Do not claim Microsoft Excel testing, generalize the one documented LibreOfficeDev test to other versions, claim recovery of lost digits or byte-for-byte CSV preservation, or promise protection after arbitrary spreadsheet edits. Exact text refers to decoded CSV field values, including Unicode and embedded newlines. Numeric spelling and display formatting are not preserved.

See [README.md](README.md) for limits, a runnable fictional example, numeric rules, and test commands. Stop rather than bypassing the safety limits or installing a general spreadsheet editor.

## 中文要点

默认全部文本、按原行序比较。只有用户明确指定时才加入 `--number` 或 `--key`；选数值列前还须确认源字段以点作小数点（分号字段分隔符并不表明数字格式，`1.000` 在本工具内按数值 1 处理，而不是 1000）。含义不明或约定不同则保留文本，不自动转换；键必须是文本，可重复 `--key` 组成复合键。保留可信原约定，不能为了通过核对而修改它。若交接时已独立保存可信的 contract.json SHA-256，可用 `--expected-contract-sha256` 锁定准确字节；不匹配即退出 2。不得从收到的可疑约定临时计算预期摘要，也不得将摘要匹配当作身份、授权或最新版证明。空键、重复键和非文本 XLSX 键中止检查，不跳过、不归一化、不猜测身份。键变更按删除加新增报告；行位置变化与内容变化分开，纯排序仍退出 1。唯一键不等于稳定身份；源数据已变化或身份存疑时，停止批准合并，另行核实可信来源。文件核对不能证明接收系统的导入映射、更新规则或副作用。真实数据及键可能敏感，分享前仍需相应授权。
