"""Explicit baseline pinning: reject the wrong bytes before comparing any return."""
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from test_handoff import ROOT, csv_bytes, h


class ContractDigestTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / 'source.csv'
        self.source.write_bytes(csv_bytes([['Ref', 'Amount'], ['0007', '12.50']]))
        self.other = self.root / 'other.csv'
        self.other.write_bytes(b'\xef\xbb\xbf' + self.source.read_bytes())
        self.contracts = {}
        for mode, keys in (('fixed', []), ('keyed', ['Ref'])):
            for source_name, source in (('original', self.source), ('other', self.other)):
                out = self.root / f'{mode}-{source_name}'
                h.pack(source, out, ',', numbers=['Amount'], keys=keys)
                self.contracts[mode, source_name] = out / 'contract.json'

    @staticmethod
    def digest(contract):
        return hashlib.sha256(contract.read_bytes()).hexdigest()

    def cli(self, contract, expected, name, returned=None):
        args = [sys.executable, str(ROOT / 'scripts/csv_handoff.py'), 'verify',
                str(returned or self.source), '--contract', str(contract),
                '--output-dir', str(self.root / name)]
        if expected is not None:
            args += ['--expected-contract-sha256', expected]
        return subprocess.run(args, capture_output=True, text=True)

    def test_matching_digest_keeps_reports_identical_in_both_modes(self):
        for mode in ('fixed', 'keyed'):
            with self.subTest(mode=mode):
                contract = self.contracts[mode, 'original']
                self.assertEqual(self.cli(contract, None, f'{mode}-legacy').returncode, 0)
                self.assertEqual(self.cli(contract, self.digest(contract).upper(),
                                          f'{mode}-pinned').returncode, 0)
                self.assertEqual((self.root / f'{mode}-legacy/diff.json').read_bytes(),
                                 (self.root / f'{mode}-pinned/diff.json').read_bytes())
                self.assertEqual(self.cli(contract, self.digest(contract), f'{mode}-xlsx',
                                          returned=contract.parent / 'handoff.xlsx').returncode, 0)

    def test_another_contract_can_have_same_values_but_is_rejected_when_pinned(self):
        for mode in ('fixed', 'keyed'):
            with self.subTest(mode=mode):
                contract = self.contracts[mode, 'original']
                other = self.contracts[mode, 'other']
                self.assertNotEqual(self.digest(contract), self.digest(other))
                self.assertEqual(self.cli(other, None, f'{mode}-legacy').returncode, 0)
                result = self.cli(other, self.digest(contract), f'{mode}-mismatch')
                self.assertEqual(result.returncode, 2)
                self.assertIn('SHA-256 does not match', result.stderr)
                self.assertFalse((self.root / f'{mode}-mismatch').exists())

    def test_reformatted_json_is_rejected_before_return_read_or_contract_parse(self):
        original = self.contracts['keyed', 'original']
        changed = self.root / 'changed.json'
        changed.write_bytes(original.read_bytes() + b'\n')
        with patch.object(h, 'load_contract') as load:
            with self.assertRaisesRegex(h.HandoffError, 'SHA-256 does not match'):
                h.verify(changed, self.root / 'missing.csv', self.root / 'no-output',
                         expected_contract_sha256=self.digest(original))
            load.assert_not_called()
        self.assertFalse((self.root / 'no-output').exists())

    def test_invalid_digest_is_rejected(self):
        contract = self.contracts['fixed', 'original']
        for digest in ('', 'f' * 63, 'f' * 65, 'g' * 64, 'f' * 63 + ' ', 'f' * 64 + '\n', 42):
            with self.subTest(digest=digest):
                with self.assertRaisesRegex(h.HandoffError, 'exactly 64 hexadecimal'):
                    h.verify(contract, self.source, self.root / 'no-output',
                             expected_contract_sha256=digest)
                self.assertFalse((self.root / 'no-output').exists())
        self.assertEqual(self.cli(contract, 'g' * 64, 'invalid-CLI').returncode, 2)
        self.assertFalse((self.root / 'invalid-CLI').exists())

    def test_matching_pin_still_reports_a_changed_value(self):
        contract = self.contracts['keyed', 'original']
        returned = self.root / 'changed.csv'
        returned.write_bytes(csv_bytes([['Ref', 'Amount'], ['0007', '13.50']]))
        result = self.cli(contract, self.digest(contract), 'changed-return', returned)
        self.assertEqual(result.returncode, 1)
        report = json.loads((self.root / 'changed-return/diff.json').read_text())
        self.assertEqual(len(report['differences']), 1)
        self.assertEqual(report['differences'][0]['kind'], 'numeric_value_change')

    def test_matching_digest_does_not_bypass_contract_validation(self):
        invalid = self.root / 'invalid.json'
        invalid.write_text('{"schema": "unsupported"}', encoding='utf-8')
        result = self.cli(invalid, self.digest(invalid), 'invalid-contract')
        self.assertEqual(result.returncode, 2)
        self.assertIn('Unsupported contract schema', result.stderr)
        self.assertFalse((self.root / 'invalid-contract').exists())

    def test_identical_contract_bytes_are_not_context_identity(self):
        contract = self.contracts['fixed', 'original']
        copy = self.root / 'another-event.json'
        copy.write_bytes(contract.read_bytes())
        self.assertEqual(self.cli(copy, self.digest(contract), 'same-bytes').returncode, 0)
