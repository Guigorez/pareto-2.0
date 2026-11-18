"""Regression tests for the explicit administrator transition."""

from app.core.superuser import is_explicit_superuser_email


def test_only_explicit_emergency_administrators_are_unrestricted() -> None:
    assert is_explicit_superuser_email("guilherme.andrade@animoshop.com.br")
    assert is_explicit_superuser_email("GUILHERME.ANDRADE@ANIMOSHOP.COM.BR")
    assert is_explicit_superuser_email("caio.nunes@animoshop.com.br")
    assert is_explicit_superuser_email("CAIO.NUNES@ANIMOSHOP.COM.BR")

    # A legacy administrator label or company role is deliberately not part of
    # the identity decision; only the explicit identity can use the bypass.
    assert not is_explicit_superuser_email("bruno.pena@animoshop.com.br")
    assert not is_explicit_superuser_email("admin@animoshop.com.br")
    assert not is_explicit_superuser_email(None)
