"""Mộc Sáng Data Analytics Agent — 4 Modular Python Skills."""

from .skill_1_data_prep import REQUIRED_COLUMNS, run_data_prep
from .skill_2_eda_hypothesis import run_eda_and_hypothesis
from .skill_3_kpi_diagnostic import run_kpi_diagnostic
from .skill_4_qa_testing import run_qa_suite

__all__ = [
    "REQUIRED_COLUMNS",
    "run_data_prep",
    "run_eda_and_hypothesis",
    "run_kpi_diagnostic",
    "run_qa_suite",
]
