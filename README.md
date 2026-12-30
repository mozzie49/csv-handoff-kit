# csv-handoff-kit

**The spreadsheet opened. The identifier changed.**

From the bundled fictional return example:

| Original | Returned | What the audit found |
|---|---|---|
| `00123` | `123` | B2: text changed |
| `12.50` | `12.5` | G2: same number, different spelling |

**Before sharing:** [Try the separate browser sample](https://mozzie49.github.io/csv-handoff-kit/) — click **Try a fictional sample** to download an XLSX where `00123` stays text. Browser conversion only; it does not audit returns.

**After receiving an edited file:** [See five exact changes in a real returned-file sample](https://mozzie49.github.io/csv-handoff-kit/sample-lab.html) and switch to a Text-format control with zero differences. This is a replay of a recorded experiment with invented records, not an auditor for your own files. [Run the returned-file example](#check-a-returned-file) with Python and the repository files for a new audit. The local audit reports changes against the original contract; it never merges updates or writes them back to your source.

**A column contract before the handoff. A cell-level diff when it comes back.**

A small local experiment for sharing a CSV as an XLSX without guessing which identifiers are numbers. All columns default to literal text; only explicitly named columns become numeric. Keep the baseline contract, then check the returned CSV or XLSX in fixed row order, or explicitly opt into exact unique-key matching when rows may be sorted.

Python 3.10+ · standard library only · MIT · no account, network calls, telemetry, or uploads

![Illustrated handoff preview, not a screenshot of Excel](docs/preview.svg)

## Browser-only conversion (text by default)

[Open the browser demo](https://mozzie49.github.io/csv-handoff-kit/) and click **Try a fictional sample** to download an all-text XLSX. No Python, clone, or account is needed. You can also choose a UTF-8 CSV; selected file bytes stay in your browser.

For calculation-ready amounts, click **Choose numeric columns** and select only the columns intended to be numbers. All other columns remain text; selected decimals are fully validated, and numeric formatting such as trailing zeros is not retained. This focused trial does not create contracts or risk receipts or compare returned files. See the [supported subset, limits, and validation](browser/README.md). The Python workflow below is unchanged.

**Public-data check:** [318 leading-zero county identifiers](docs/census-geoid-case.md) from the actual U.S. Census Bureau 2026 Gazetteer, plus a controlled integer-coercion test showing why a unique key is not always a stable identity.

## Try the fictional example

From this repository, choose output directories that do not already contain output files:

```sh
python scripts/csv_handoff.py pack examples/source.csv \
  --delimiter ',' --number Amount --output-dir handoff
python scripts/csv_handoff.py verify handoff/handoff.xlsx \
  --contract handoff/contract.json --output-dir check
```

Use another quote convention with `--quotechar`; quotes inside a quoted field are doubled. Delimiters are never inferred. Omit `--number Amount` to keep **every** column as text. Repeat `--number 'Exact header name'` to explicitly select more numeric columns. No column names are guessed. A short sample of rows is not a safe way to decide that a column is numeric: a padded identifier, leading `+`, or meaningful literal `NA` can appear later. Choose numeric columns from the business meaning of the full field, not its apparent pattern, and confirm that a dot is the decimal point in the source convention.

The example has Chinese names, `00123`, a 20-digit ID, `1E10`, `SEPT2`, literal `=1+1`, and numeric Amount values. All examples are invented; they are not real customer or billing records.

The bundle contains:

- `handoff.xlsx`: one `Data` sheet; text cells use actual string storage and Text format, not a leading apostrophe; selected numeric cells use numeric storage
- `contract.json`: column types, original field values, baseline values, fixed-row-order or explicit key matching, dialect, and SHA-256 references
- `risks.json`: per-cell, informational flags for leading zeros, long integers, scientific/date/formula-looking strings, whitespace, Unicode, and OOXML-escape-looking text
- `receipt.txt`: readable column choices and handoff instructions

**Privacy:** the contract, risks, and diff files include original or returned cell values. Treat them as sensitive when working with sensitive sources. Everything stays local; sharing a file is a separate action. The contract must remain trusted and unchanged. Hashes identify files; they are not signatures, encryption, or tamper-proof evidence.

## Check a returned file

```sh
python scripts/csv_handoff.py verify examples/returned-edited.csv \
  --contract examples/prepared/contract.json --output-dir returned-check
```

A returned `.csv` uses the original UTF-8 encoding/dialect contract. A returned `.xlsx` must contain exactly one worksheet named `Data`. Output: `diff.json` plus a concise `diff.txt`. The complete JSON includes every observation; the text preview shows at most 200 observations with bounded cell previews.

| Exit | Meaning |
| --- | --- |
| 0 | Unchanged under the comparison contract |
| 1 | Differences found; they may be intentional edits |
| 2 | Invalid, unsafe, unsupported, or over-limit input; comparison did not complete |

Text is compared by exact decoded field value. XLSX storage types are checked too. Numbers compare by decimal value: CSV `12.50` → `12.5` is a separate **representation change, values equal**, whereas `12.50` → `20.25` is a value change. Missing/empty spreadsheet cells are equivalent to empty fields; an empty numeric field remains empty, never zero. By default, sorting, deleting, or inserting rows yields positional differences. Optional key matching below reports these as records and row movements. Formatting is not compared.

Clearing a previously numeric cell is a `numeric_value_change`, including when
the previous value was zero. An empty value is allowed by the numeric contract;
it is neither zero nor a contract violation. Whitespace-only text is not empty.

**Returned formulas are rejected**, including ordinary added `SUM` formulas and formulas with cached results. Return a separate literal-values-only copy. Macros, external relationships, embeddings, defined names, merged cells, and unsupported package parts are also rejected. This is deliberately narrower than a general spreadsheet reader.

## Pin the exact baseline contract (optional)

When a handoff spans several jobs or revisions, record the SHA-256 of the
original, trusted `contract.json` when you prepare it. Keep that digest in a
separately trusted job record, not just alongside the incoming files. For example:

```sh
python -c "from hashlib import sha256; from pathlib import Path; print(sha256(Path('handoff/contract.json').read_bytes()).hexdigest())"
```

At return time, pass that exact 64-character hexadecimal digest (replace
`EXPECTED_SHA256` with the recorded value):

```sh
python scripts/csv_handoff.py verify returned.xlsx \
  --contract handoff/contract.json --expected-contract-sha256 EXPECTED_SHA256 \
  --output-dir check
```

A mismatch or invalid digest stops verification with exit 2 before reading the
returned file or writing a comparison. Even harmless reformatting of the JSON
changes its digest. Omitting the option preserves the existing comparison
behavior. Do not compute the expected digest from the incoming contract itself:
that would not detect a wrong baseline. A matching digest proves only that the
contract bytes match the independently recorded bytes; it does not prove the
issuer, record identity, approval, or whether a newer version exists.

## Match returned rows after sorting (optional)

Select the text key column(s) **before the handoff**. No identifier is guessed. Repeat `--key` for an ordered composite key:

```sh
python scripts/csv_handoff.py pack examples/keyed/source.csv \
  --delimiter ',' --key Region --key AccountID --number Amount \
  --output-dir keyed-handoff
python scripts/csv_handoff.py verify examples/keyed/returned-sorted.csv \
  --contract keyed-handoff/contract.json --output-dir sorted-check
```

The sorted-only example exits **1** because row positions changed, but reports `content_status: unchanged`, zero changed records, and two separate row movements. For sorting plus edits, additions, and removals, replace the returned path with `examples/keyed/returned-edited-added-removed.csv`. [Inspect the fictional receipts and rejected-input examples](examples/keyed/README.md).

- Keys must use text columns. Each component must be nonempty, and the full tuple must be unique on **both** sides. Duplicate/empty keys stop the entire check with exit 2; no ambiguous rows are ignored
- Leading zeros, case, whitespace, and Unicode code points are exact. `00123` is different from `123`; `A` from `a`; composed and decomposed accents are different. Whitespace-only text is nonempty and retained
- Returned XLSX keys must still use string storage. A numeric, blank, date, boolean, or error key blocks matching rather than being coerced. Original headers and column order must be unchanged
- Added/removed records and matched cell/type changes are distinct from `row_movements`. Movement means a different worksheet row number, including shifts from insertions/deletions. A modified key is removed + added; intent is never inferred
- `record_summary.changed` counts matched records with any cell observation; type/representation counts overlap it. Added records receive numeric/type contract checks too. CSV has no native storage-type information
- Keys are bound into a `csv-handoff/v2` contract and `csv-handoff-diff/v2` report. Existing v1 contracts remain positional. Older tool versions reject v2 rather than silently comparing by position; `verify` cannot override the chosen mode

Keep the original trusted contract. This is not fuzzy reconciliation, a database merge, or proof of record identity. Use an independently trusted, stable row identity when the business identifier itself may be edited or corrupted. If there is no such key, or the source has changed since the export, do not approve a merge from this report alone: retain the original handoff baseline, then resolve identity ambiguity or concurrent source changes separately. A returned XLSX is not evidence that a native target application's CSV import will preserve the same values. Details and report fields: [keyed matching contract](docs/keyed-matching.md).

[Try the five-case return-review lab](examples/return-review-lab.md): compare actual observations against a fictional work order when row totals, sorted positions, or exit codes can mislead.

## Numeric contract

Only plain decimal syntax is accepted: `12.50`, `-3.75`, `0`. Empty values are allowed. No currency symbols, grouping, percentages, exponents, surrounding whitespace, leading `+`, ambiguous leading zeros, or negative zero. Reject values with more than 15 significant digits (including trailing zeros after the first nonzero), values outside the supported finite range, or failure to round-trip at 15 decimal digits. Numeric source spelling and trailing zeros are not preserved as workbook formatting.

**The field separator is not a number locale.** In a semicolon-delimited file, `1.000` may mean either one or one thousand according to the source. This tool always parses it as **1** if the column is explicitly selected as numeric; `1.234,56` is rejected. Do not select a numeric column unless its source meaning is confirmed to follow the dot-decimal contract. If it is ambiguous or uses a different convention, keep exact text; any normalization should be a separate, explicitly authorized and verified step using the source's documented convention.

This is a conservative decimal round-trip rule, not arbitrary-precision spreadsheet arithmetic. Decimal fractions can still have binary floating-point approximations inside spreadsheet applications. Use text for values requiring exact digit strings or greater precision. The CLI refuses risky coercions; it never claims to repair digits already lost upstream.

## Scope and limits

- UTF-8 CSV, optional initial BOM; unique nonempty headers; rectangular rows; explicit printable one-character delimiter and quote character
- 10 MiB input file; 10,000 total rows including header; 256 columns; 250,000 cells; 32,767 UTF-16 code units per field
- XLSX: at most 128 ZIP entries, 20 MiB per expanded part, 40 MiB total expansion, ratio at most 1,000; at most 1,000,000 XML nodes per part and depth 64; UTF-8 OOXML only. An otherwise in-limit CSV is rejected if generated OOXML exceeds these budgets; split the source
- No DTD/entity declarations, formulas, active content, network access, or execution of input; bounded ZIP reads without extracting paths
- Ordinary shared strings and rich-text runs can be read; phonetic annotations are ignored; ambiguous duplicate/mixed strings and unsupported escape/control sequences are rejected. This is a bounded supported-subset verifier, not a complete OOXML conformance validator
- Reader interoperability edge: openpyxl 3.1.5 exposes the raw escape prefix for inline literals such as `_x0041_`; the tool and the tested LibreOfficeDev build decode them correctly. See the validation record before using this with another reader
- The risk labels are heuristics and are not a complete detector of application behavior
- Exactness covers decoded field values, not original CSV bytes, quote choices, row terminators, formatting, authorship, or editing intent
- Raw CSV reopened in spreadsheet software can still be coerced or interpreted as formulas. The generated, explicitly typed XLSX is the supported handoff
- XLSX structure and independent openpyxl 3.1.5 readback of the main ID/formula/numeric fixtures are tested. One **LibreOfficeDev 26.8.0.0.alpha0** headless XLSX save preserved the standard fixture; a separate CR→LF normalization was detected. In v0.2.0, an escape-like-key fixture imports correctly in that development build, but XLSX save changes some literals; the verifier blocks the resulting duplicate keys (see [validation](docs/validation.md)). **Microsoft Excel and stable LibreOffice releases have not been tested**

## New: CSV Key Audit Skill

[CSV Key Audit](skills/csv-key-audit/README.md) is a separate, read-only Skill for checking duplicate or empty row identifiers before a keyed CSV comparison. It also explores inclusion-minimal composite keys among explicitly selected candidate columns across one or two files. It uses only Python standard-library modules, prints source record locations, and hides cell values by default. It does not choose a business key, deduplicate rows, or replace the returned-file diff below. [Skill entrypoint](skills/csv-key-audit/SKILL.md).

## Use as a skill

Point an agent at [`SKILL.md`](SKILL.md) and this repository directory. It resolves the script relative to the skill and runs locally. No global installation is needed. The skill requires explicit numeric-column and optional key-column choices, preserves the all-text/fixed-order defaults, and distinguishes rejection from a completed return check.

## Why this experiment?

Real export workflows describe these hazards: [Expensify documents scientific notation and lost leading zeros](https://github.com/Expensify/App/blob/main/docs/articles/new-expensify/reports-and-expenses/How-to-Export-Expenses.md); [AWS's billing-adjustment sample warns about spreadsheet-mangled IDs](https://github.com/aws-samples/aws-marketplace-reference-code/blob/main/applications/billing-adjustments/README.md); [Microsoft explains automatic conversions and its 15-digit numeric precision limit](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers).

Conversion itself is established. [FileGizmo](https://filegizmo.com/csv/csv-to-excel/), [Looty](https://lootytools.com/guides/preserve-leading-zeros-csv-to-excel), and [csv-data-tools](https://github.com/lyrasis/csv-data-tools/) are existing alternatives. This experiment focuses on the **explicit column contract + per-cell risk receipt + returned-file diff** workflow. Demand for that combination is a hypothesis, not demonstrated adoption or a claim of unique conversion technology.

Keyed CSV comparison is also established: [simonw/csv-diff](https://github.com/simonw/csv-diff) and [agardiner/csv-diff-report](https://github.com/agardiner/csv-diff-report) are alternatives. Historical csv-diff issues about [duplicate keys](https://github.com/simonw/csv-diff/issues/31) and [multiple key fields](https://github.com/simonw/csv-diff/issues/23) illustrate correctness concerns, not demand from this project's users. The incremental workflow here is an explicit typed handoff followed by verification after row sorting. There is no novelty or proven-adoption claim.

## Tests and license

```sh
python -m unittest discover -s tests -v
# Optional independent-reader test dependency in an isolated environment:
python -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests -v
```

Without openpyxl, the three independent-reader tests are visibly skipped; the stdlib tests still run. Test coverage and known limits are recorded in [`docs/validation.md`](docs/validation.md). Code, skill text, fixtures, workbook template, and illustrated preview were written for this project and are under [MIT](LICENSE). Development, documentation, and validation were AI-assisted; the test record states what was actually checked and does not imply manual authoring or comprehensive application compatibility. No vendor documentation or third-party templates are bundled. Python is provided separately under its own license; optional test dependencies keep their upstream licenses (openpyxl: MIT; et-xmlfile: MIT).

---

## 中文说明

**先约定列类型，再交接；文件返回后，逐单元格比较。**

这是一个本地运行的小型实验，不需要账号、联网或全局安装。默认把所有列写成真正的文本单元格；只有通过 `--number Amount` 明确指定的列才转成数字。中文、前导零、20 位编号、`1E10`、`SEPT2` 和 `=1+1` 都可保留为文本。它不是通用表格编辑器，也不能恢复已经丢失的数字。

- 按上面的示例运行 `pack`，生成工作簿、列约定、逐单元格风险提示和可读回执
- 保留原始 `contract.json`，收到文件后运行 `verify`。默认按原行序比较；需要允许排序时，必须在交接前用 `--key` 明确选择文本键列
- 退出码 `0` 表示约定范围内一致，`1` 表示有差异，`2` 表示拒绝或未完成检查。差异也可能是有意修改，不应一概称为损坏
- 数字 `12.50` 变成 `12.5` 会标明“表示方式变化、数值相等”。文本列按实际字符比较
- 返回的 XLSX 必须只有名为 `Data` 的工作表且没有公式；新增 `SUM` 也会被拒绝，不能用缓存结果代替验证
- 约定、风险报告和差异文件含原始数据，真实业务使用时应按敏感文件保管。本工具不自动上传，也不收集遥测
- 支持明确分隔符的 UTF-8 CSV，最多 10 MiB、10,000 行、256 列、250,000 个单元格；完整边界见英文说明
- 生成的 XLSX 使用明确的字符串类型。直接把 CSV 再次交给表格软件打开，仍可能发生类型或公式推断
- 不要用前几行的外观判断整列是数字：后续可能出现前导零、`+` 或有实际含义的字面 `NA`。应根据字段业务含义明确指定数值列，并确认原字段以点作小数点。分号分隔文件中的 `1.000` 若被明确选作数值，会转换成 1，而不是 1000；格式不明或采用其他地区约定时保留原文本
- 已验证 OOXML、独立读取器和一次 LibreOfficeDev 26.8.0.0.alpha0 回存；另一个例子中的回车变换被正确报告。v0.2.0 的转义外观键能正确导入，但该开发版 XLSX 回存会改变部分字面文本；验证器正确阻止由此产生的重复键。Microsoft Excel 和稳定版 LibreOffice 尚未测试

### 可选：排序后按精确键匹配

上面的新例子使用 `--key Region --key AccountID`，把两列组成有顺序的复合键。默认模式和旧版 v1 约定仍按行序比较；新键模式采用 v2，旧工具会拒绝而不会悄悄忽略匹配规则。

- 原表和返回表的每个键分量都必须是非空文本，完整复合键不能重复。任何空键、重复键或 XLSX 数值型键都会中止检查，退出码为 `2`
- 不去空格、不转换大小写、不统一 Unicode。`00123`、`123`、`A`、`a` 是不同键；只有空格的文本不算空串
- 表头名称和列顺序必须保持不变。修改键值只报告“删除 + 新增”，不猜测是不是同一个人或记录
- 新增、删除、单元格值/类型变化与行位置变化分别报告。仅排序时内容显示 `unchanged`，但行位置有差异，所以整体退出码仍为 `1`
- 行移动指工作表行号发生变化，也包括插入/删除造成的位置偏移；不代表推断了编辑操作。`changed` 是有单元格观察项的匹配记录数，类型和数字表示变化是可重叠子集
- 合同、回执、差异文件中的键和数据也可能敏感，请保留可信原件。完整示例见 [`examples/keyed/`](examples/keyed/README.md)
- 如果业务编号本身可能被修改，应优先使用独立可信且稳定的行标识；没有可靠键或源数据已在交接期间变更时，不要仅凭本报告批准合并，应保留原始交接基线并单独核对冲突。XLSX 核对通过也不代表目标应用的原生 CSV 导入一定正确

按键比较已有成熟工具。本次扩展只改善“明确列类型交接 → 返回后排序核对”的组合流程，不声称首创或已有用户需求验证。
