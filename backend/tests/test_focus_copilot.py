from app.modules.tasks.focus_copilot import _normalize_suggestion


def test_copilot_normalizes_output_without_accepting_fabricated_evidence() -> None:
    suggestion = _normalize_suggestion(
        42,
        {
            "objective": "  Entrega pronta e validada  ",
            "next_action": "Abrir o briefing final",
            "completion_criteria": [
                {"title": "Validar conteúdo", "required": True},
                {"title": "Validar conteúdo", "required": True},
                {"title": "Registrar decisão", "required": False},
            ],
            "evidence": [{"title": "A IA não pode inventar isto", "url": "https://example.com"}],
            "rationale": "O contexto indica uma revisão final antes da entrega.",
            "risks": ["Aprovação externa", "Aprovação externa"],
        },
    )

    assert suggestion.task_id == 42
    assert suggestion.next_action == "Abrir o briefing final"
    assert [item.title for item in suggestion.completion_criteria] == [
        "Validar conteúdo",
        "Registrar decisão",
    ]
    assert all(not item.completed for item in suggestion.completion_criteria)
    assert suggestion.evidence == []
    assert suggestion.risks == ["Aprovação externa"]
