# Assistant (NLQ) Module Context

## Overview
The Assistant module provides a "Natural Language Query" (NLQ) interface for users to interact with the database using plain language (e.g., "What were our top-selling products last month?"). It leverages a Large Language Model (LLM) to translate the user's intent into executable SQL.

## Core Domain & Logic
1. **Natural Language to SQL:** The user submits a prompt, and the service uses an LLM to generate an SQL query against the system's database schema.
2. **Schema Definition (`prompts.py`):** The LLM is provided with a curated, sanitized version of the database schema to understand the available tables (e.g., `sales`, `inventory`) and relationships.
3. **Safety Validator (`safety.py`):** This is a critical component. Before executing any LLM-generated SQL, it passes through `is_safe_sql`. This validator strictly enforces read-only access by requiring the presence of `SELECT` and explicitly blocking mutation keywords like `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, and `TRUNCATE`. This prevents accidental or malicious data modification.
4. **Execution & Results:** The validated query is executed against the database, and the raw results (rows and columns) are returned to the user, potentially formatted by the frontend.

## Key Components
- `prompts.py`: Defines the context and schema for the LLM.
- `safety.py`: The security gatekeeper for generated SQL.
- `service.py`: Orchestrates the LLM call, validation, and database execution.
