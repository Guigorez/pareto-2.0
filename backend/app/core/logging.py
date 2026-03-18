import logging
import sys

import structlog

def setup_logging(json_logs: bool = False, log_level: str = "INFO"):
    """
    Configure strict structlog logging for the FastAPI application.
    - JSON logs are used for production (easily parsed by Datadog/ELK).
    - Pretty Console logs are used for local development.
    - Captures Request IDs (Correlation IDs) across async contexts.
    """

    # Configure the standard logging library (which Uvicorn uses)
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=getattr(logging, log_level.upper(), logging.INFO),
    )

    # Clear existing handlers
    root_logger = logging.getLogger()
    for handler in root_logger.handlers[:]:
        root_logger.removeHandler(handler)

    handler = logging.StreamHandler(sys.stdout)
    # Correlation ID filter removed due to dependency restrictions
    root_logger.addHandler(handler)

    # Base processors applied to all logs
    processors = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
    ]

    if json_logs:
        # Production mode: Pure JSON
        processors.append(structlog.processors.dict_tracebacks)
        processors.append(structlog.processors.JSONRenderer())
    else:
        # Development mode: Colorful output
        processors.append(structlog.dev.ConsoleRenderer(colors=True))

    structlog.configure(
        processors=processors,
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

def get_logger(name: str) -> structlog.BoundLogger:
    """Return a structlog logger instance."""
    return structlog.get_logger(name)
