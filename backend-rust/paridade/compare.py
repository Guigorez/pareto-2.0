#!/usr/bin/env python3
"""Compara respostas HTTP com status e contratos declarados em fixtures."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def request(base: str, case: dict[str, Any]) -> dict[str, Any]:
    method = case.get("method", "GET").upper()
    path = case["path"]
    headers = {key: _expand(value) for key, value in case.get("headers", {}).items()}
    body = case.get("json")
    data = None if body is None else json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
    if data is not None:
        headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(base.rstrip("/") + path, data=data, headers=headers, method=method)
    try:
        response = _OPENER.open(req, timeout=case.get("timeout_seconds", 20))
    except urllib.error.HTTPError as error:
        response = error
    with response:
        raw = response.read()
        response_headers = {key.lower(): value for key, value in response.headers.items()}
        status = response.status
    text = raw.decode("utf-8", errors="replace")
    try:
        content = json.loads(text)
    except json.JSONDecodeError:
        content = text
    return {"status": status, "body": content, "headers": response_headers}


def _expand(value: str) -> str:
    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name not in os.environ:
            raise RuntimeError(f"variável necessária ausente: {name}")
        return os.environ[name]
    return re.sub(r"\$\{([A-Za-z_][A-Za-z0-9_]*)\}", replace, value)


def _at_path(value: Any, path: str) -> tuple[bool, Any]:
    if not path.startswith("$"):
        return False, None
    current = value
    tokens = re.findall(r"\.([A-Za-z_][A-Za-z0-9_-]*)|\[(\d+)\]", path[1:])
    consumed = "".join((f".{key}" if key else f"[{index}]") for key, index in tokens)
    if consumed != path[1:]:
        return False, None
    for key, index in tokens:
        try:
            current = current[key] if key else current[int(index)]
        except (KeyError, IndexError, TypeError):
            return False, None
    return True, current


def _equal(actual: Any, expected: Any, tolerance: str | None = None) -> bool:
    if tolerance is not None and type(actual) in (int, float) and type(expected) in (int, float):
        try:
            return abs(Decimal(str(actual)) - Decimal(str(expected))) <= Decimal(tolerance)
        except InvalidOperation:
            return False
    return type(actual) is type(expected) and actual == expected


def _assertions(body: Any, case: dict[str, Any], label: str) -> list[str]:
    issues = []
    tolerances = case.get("decimal_tolerances", {})
    for assertion in case.get("assertions", []):
        path = assertion["path"]
        exists, actual = _at_path(body, path)
        if "exists" in assertion:
            if exists != assertion["exists"]:
                issues.append(f"{label} {path}: presença diferente do esperado")
        elif "equals" in assertion:
            expected = assertion["equals"]
            if not exists or not _equal(actual, expected, tolerances.get(path)):
                issues.append(f"{label} {path}: valor ausente ou diferente do esperado")
        else:
            issues.append(f"{label} {path}: assertiva sem 'exists' ou 'equals'")
    return issues


def differences(left: Any, right: Any, path: str = "$", out: list[str] | None = None,
                tolerances: dict[str, str] | None = None,
                ignored_paths: set[str] | None = None) -> list[str]:
    """Lista caminhos divergentes sem imprimir valores de payload potencialmente sensíveis."""
    out = [] if out is None else out
    tolerances = tolerances or {}
    ignored_paths = ignored_paths or set()
    if path in ignored_paths:
        return out
    if type(left) in (int, float) and type(right) in (int, float) and path in tolerances:
        try:
            if abs(Decimal(str(left)) - Decimal(str(right))) <= Decimal(tolerances[path]):
                return out
        except InvalidOperation:
            pass
    if type(left) is not type(right):
        out.append(f"{path}: tipos diferentes ({type(left).__name__} vs {type(right).__name__})")
    elif isinstance(left, dict):
        for key in sorted(set(left) | set(right)):
            if key not in left or key not in right:
                out.append(f"{path}.{key}: chave ausente em um servidor")
            else:
                differences(left[key], right[key], f"{path}.{key}", out, tolerances, ignored_paths)
    elif isinstance(left, list):
        if len(left) != len(right):
            out.append(f"{path}: tamanhos diferentes ({len(left)} vs {len(right)})")
        for index, (a, b) in enumerate(zip(left, right)):
            differences(a, b, f"{path}[{index}]", out, tolerances, ignored_paths)
    elif left != right:
        out.append(f"{path}: valores diferentes")
    return out


def compare_case(py: dict[str, Any], rs: dict[str, Any], case: dict[str, Any],
                 repeat_index: int = 0) -> list[str]:
    issues: list[str] = []
    expected_status = case["expected_status"]
    for label, response in (("Python", py), ("Rust", rs)):
        if response["status"] != expected_status:
            issues.append(f"status esperado={expected_status}; {label}={response['status']}")
        issues.extend(_assertions(response["body"], case, label))
    if py["status"] != rs["status"]:
        issues.append(f"status: Python={py['status']}; Rust={rs['status']}")
    expected_repeat_differences = case.get("expected_repeat_differences", {}) if repeat_index > 0 else {}
    for path, expected in expected_repeat_differences.items():
        for label, response in (("python", py), ("rust", rs)):
            exists, actual = _at_path(response["body"], path)
            if not exists or actual != expected.get(label):
                issues.append(f"{label} {path}: valor de diferença repetida não corresponde ao contrato")
    issues.extend(differences(
        py["body"], rs["body"], tolerances=case.get("decimal_tolerances", {}),
        ignored_paths=set(expected_repeat_differences),
    ))
    for name in case.get("contract_headers", []):
        key = name.lower()
        left, right = py["headers"].get(key), rs["headers"].get(key)
        if left != right:
            issues.append(f"header {key}: ausente ou diferente entre servidores")
    for name, expected in case.get("expected_headers", {}).items():
        key = name.lower()
        for label, response in (("Python", py), ("Rust", rs)):
            if response["headers"].get(key) != expected:
                issues.append(f"header {key}: {label} diferente do esperado")
    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixtures", type=Path, help="JSON: lista de casos com status e assertivas esperadas")
    parser.add_argument("--python", required=True, help="base URL local da API Python")
    parser.add_argument("--rust", required=True, help="base URL local da API Rust")
    args = parser.parse_args()
    cases = json.loads(args.fixtures.read_text(encoding="utf-8"))
    failures = 0
    for case in cases:
        name = case.get("name", case["path"])
        if "expected_status" not in case or not case.get("assertions"):
            failures += 1
            print(f"INVÁLIDA {name}: expected_status e assertions são obrigatórios")
            continue
        case_failed = False
        for repeat_index in range(case.get("repeat", 1)):
            try:
                py, rs = request(args.python, case), request(args.rust, case)
            except Exception as error:
                # Exception strings can include URLs; never print request data or headers.
                print(f"NÃO EXECUTADO {name}: falha de transporte ({type(error).__name__})")
                failures += 1
                case_failed = True
                break
            issues = compare_case(py, rs, case, repeat_index)
            if issues:
                failures += 1
                case_failed = True
                suffix = f" repetição={repeat_index + 1}" if case.get("repeat", 1) > 1 else ""
                print(f"DIVERGENTE {name}{suffix}")
                print("\n".join(f"  {issue}" for issue in issues))
        if not case_failed:
            print(f"IGUAL {name} status={case['expected_status']} repetições={case.get('repeat', 1)}")
    print(f"Resumo: {len(cases)-failures}/{len(cases)} casos aprovados; {failures} divergentes, inválidos ou não executados")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
