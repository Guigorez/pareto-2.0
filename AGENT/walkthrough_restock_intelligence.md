# Walkthrough: Restock Intelligence (Import)

I have added a "Repurchase Intelligence" section to the Product Details sheet to assist with import planning.

## Features

### 1. "Worth It?" Algorithm (Veredito)
Answers the question: *Should I re-import this item?*
- **Importar (Green)**: High relevance (Class A/B) AND Stable/Growing demand.
- **Descontinuar (Gray)**: Low relevance (Class C) AND Declining demand.
- **Revisar (Amber)**: Mixed signals (e.g., High class but declining, or Low class but growing).

### 2. "When to Buy?" Calculator (Timing)
Answers the question: *When should I place the order to arrive before stockout?*
- **Formula**: `Order Date = Today + (Days of Stock - Lead Time)`
- **Assumption**: Lead Time = **60 Days** (Typical for imports).
- **Actions**:
    - **PEDIR AGORA**: If stock coverage < 60 days.
    - **Pedir em X dias**: If coverage is slightly above 60 days.
    - **Aguardar**: If stock coverage is plentiful.

## Visuals
- Integrated a new card with a distinct blue border to signify "Planning/Future".
- Uses clear color coding (Red/Amber/Emerald) for urgency and recommendations.
