# app/services/mapping_service.py

from rapidfuzz import fuzz


def fuzzy_score(a: str, b: str) -> float:
    """
    Returns a similarity score (0-100) using token_set_ratio then partial ratio
    """
    if not a or not b:
        return 0.0
    s1 = fuzz.token_set_ratio(a, b)
    s2 = fuzz.partial_ratio(a, b)
    # weighted average
    return 0.7 * s1 + 0.3 * s2
