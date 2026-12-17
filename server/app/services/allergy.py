"""Allergy & duplicate/interaction checking against a patient's local record."""

from __future__ import annotations

from ..models import Patient, Prescription
from ..schemas import PrescriptionWarning

# Common drug-class synonyms / cross-reactivity groups for primary care safety alerts
ALLERGY_GROUPS: dict[str, set[str]] = {
    "penicillin": {"penicillin", "amoxicillin", "augmentin", "ampicillin", "piperacillin", "penicilline", "amoxicilline"},
    "cephalosporin": {"cephalexin", "cefixime", "ceftriaxone", "cefuroxime", "cephalosporin"},
    "sulfa": {"sulfa", "sulfamethoxazole", "bactrim", "cotrimoxazole", "sulfonamide"},
    "nsaid": {"ibuprofen", "naproxen", "diclofenac", "aspirin", "ketoprofen", "piroxicam", "ains", "ibuprofène", "aspirine"},
    "macrolide": {"azithromycin", "erythromycin", "clarithromycin", "azithromycine"},
    "fluoroquinolone": {"ciprofloxacin", "levofloxacin", "moxifloxacin", "ofloxacin", "ciprofloxacine"},
    "latex": {"latex"},
    "iodine": {"iodine", "povidone", "iode", "contrast"},
}

KNOWN_INTERACTIONS: list[tuple[set[str], set[str], str]] = [
    (
        {"warfarin", "coumadin", "acenocoumarol", "sintrom"},
        {"ibuprofen", "aspirin", "naproxen", "diclofenac", "ketoprofen", "ibuprofène", "aspirine"},
        "Increased bleeding risk when combining anticoagulant with NSAID.",
    ),
    (
        {"metformin", "metformine", "glucophage"},
        {"contrast", "iodine", "iode"},
        "Risk of lactic acidosis when combining metformin with iodinated contrast.",
    ),
    (
        {"lisinopril", "ramipril", "enalapril", "perindopril"},
        {"spironolactone", "potassium"},
        "Risk of hyperkalemia when combining ACE inhibitor with potassium-sparing agent.",
    ),
]


def _expand_terms(raw: str) -> set[str]:
    norm = raw.strip().lower()
    if not norm:
        return set()
    terms = {norm}
    for group_name, members in ALLERGY_GROUPS.items():
        if norm in members or norm == group_name or any(m in norm for m in members):
            terms |= members
            terms.add(group_name)
    return terms


def check_prescription_safety(
    patient: Patient,
    drug: str,
    active_prescriptions: list[Prescription],
) -> list[PrescriptionWarning]:
    warnings: list[PrescriptionWarning] = []
    drug_norm = drug.strip().lower()
    if not drug_norm:
        return warnings

    drug_terms = _expand_terms(drug_norm)

    # 1. Hard allergy alert (patient recorded allergies vs drug & cross-reactive class)
    for allergy in patient.allergies or []:
        allergy_norm = str(allergy).strip().lower()
        if not allergy_norm:
            continue
        allergy_terms = _expand_terms(allergy_norm)
        overlap = drug_terms & allergy_terms
        direct_substring = allergy_norm in drug_norm or drug_norm in allergy_norm
        if overlap or direct_substring:
            warnings.append(
                PrescriptionWarning(
                    severity="danger",
                    type="allergy",
                    matched_term=str(allergy),
                    message=f"Allergy alert: '{drug}' conflicts with recorded allergy '{allergy}'.",
                )
            )

    # 2. Active medication duplicate / interaction check
    for rx in active_prescriptions:
        if rx.status != "active":
            continue
        existing_norm = rx.drug.strip().lower()
        if existing_norm == drug_norm or existing_norm in drug_norm or drug_norm in existing_norm:
            warnings.append(
                PrescriptionWarning(
                    severity="warning",
                    type="duplicate_active",
                    matched_term=rx.drug,
                    message=f"Duplicate warning: patient already has an active prescription for '{rx.drug}'.",
                )
            )
            continue

        for group_a, group_b, msg in KNOWN_INTERACTIONS:
            if (any(t in drug_norm for t in group_a) and any(t in existing_norm for t in group_b)) or (
                any(t in drug_norm for t in group_b) and any(t in existing_norm for t in group_a)
            ):
                warnings.append(
                    PrescriptionWarning(
                        severity="warning",
                        type="interaction",
                        matched_term=rx.drug,
                        message=f"Interaction warning with active '{rx.drug}': {msg}",
                    )
                )

    return warnings
