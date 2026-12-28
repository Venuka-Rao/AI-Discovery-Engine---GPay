"""Local research pipeline for the Google Pay India discovery engine.

Processes approved private archives on the researcher's laptop only.
Never sends feedback to external APIs. Never prints raw feedback text.
"""

__version__ = "0.4.0"

MAPPING_VERSION = "1.0"
HISTORICAL_RULES = "historical_v1"
FRESH_RULES = "fresh_v1"
DEFAULT_DB = "private/runs.sqlite"
