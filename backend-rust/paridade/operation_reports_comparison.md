# Operation report parity comparison

Generated from the same synthetic operation and two containers by the Python and Rust generators.
Compared populated cell values, formulas, sheet order, merged ranges, and embedded image bytes. The fixture contains two active containers, three line items, one spare-parts row, and the local PNG `backend/app/modules/reports/assets/mold_tool_photo.png`.

## Python generator failures

- `summary`: `AttributeError: 'MergedCell' object has no attribute 'column_letter'`
- `commercial_invoice`: `AttributeError: type object 'datetime.datetime' has no attribute 'datetime'`
- `unit_cost`: `AttributeError: 'MergedCell' object has no attribute 'column_letter'`

## Why the Python generators fail

- `summary` and `unit_cost`: the shared `_set_column_width` in `backend/app/modules/reports/xlsx/common.py` calls `column_letter` on a merged cell after the templates create merged headings. This reproduces with the supplied fixture and follows from the helper implementation, so it is a template defect, not missing fixture data.
- `commercial_invoice`: the generator calls `datetime.datetime.now()` although `common.py` exports `datetime` as the datetime class. It fails before saving with the supplied fixture, so this is a template import defect, not missing fixture data.
- Diagnostic comparisons use in-memory shims for only those Python defects; they do not edit Python source and are not recorded as native Python execution success.

## summary

- Sheet names: match
- Sheets with cell/layout differences: 0; differing non-empty cells: 0
- Embedded image differences: 0
- Diagnostic comparison shim: width helper skips MergedCell failures; Python source remains unchanged
- Embedded images counted: none

## commercial_invoice

- Sheet names: match
- Sheets with cell/layout differences: 0; differing non-empty cells: 0
- Embedded image differences: 0
- Diagnostic comparison shim: datetime import binding corrected in memory; Python source remains unchanged
- Embedded images counted: none

## packing_list

- Sheet names: match
- Sheets with cell/layout differences: 0; differing non-empty cells: 0
- Embedded image differences: 0
- Embedded images counted: Spare Parts Details: Python 1, Rust 1

## spare_parts

- Sheet names: match
- Sheets with cell/layout differences: 0; differing non-empty cells: 0
- Embedded image differences: 0
- Embedded images counted: Spare Parts Details: Python 1, Rust 1

## unit_cost

- Sheet names: match
- Sheets with cell/layout differences: 0; differing non-empty cells: 0
- Embedded image differences: 0
- Diagnostic comparison shim: width helper skips MergedCell failures; Python source remains unchanged
- Embedded images counted: none
