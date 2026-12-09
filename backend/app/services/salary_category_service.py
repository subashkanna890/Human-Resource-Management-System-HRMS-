"""
Salary Rule Category hierarchy and anti-double-counting running accumulator.
"""
from decimal import Decimal
from typing import Any, Dict, List, Optional


class FormulaValidationError(ValueError):
    """Raised when a formula, script, or dependency validation fails."""


class DecimalVal(Decimal):
    """
    Decimal subclass exposing Odoo-style .total, .amount, .quantity, .rate, .ytd, .name
    attributes so both `categories.BASIC` and `categories.BASIC.total` evaluate cleanly.
    """

    def __new__(
        cls,
        value: Any = "0",
        *,
        amount: Any = None,
        quantity: Any = "1",
        rate: Any = "100",
        ytd: Any = None,
        name: str = "",
    ):
        base = Decimal(str(value if value is not None else "0"))
        obj = super().__new__(cls, base)
        obj._meta_total = base
        obj._meta_amount = Decimal(str(amount if amount is not None else base))
        obj._meta_quantity = Decimal(str(quantity if quantity is not None else "1"))
        obj._meta_rate = Decimal(str(rate if rate is not None else "100"))
        obj._meta_ytd = Decimal(str(ytd if ytd is not None else base))
        obj._meta_name = str(name or "")
        return obj

    @property
    def total(self) -> Decimal:
        return self._meta_total

    @property
    def amount(self) -> Decimal:
        return self._meta_amount

    @property
    def quantity(self) -> Decimal:
        return self._meta_quantity

    @property
    def rate(self) -> Decimal:
        return self._meta_rate

    @property
    def ytd(self) -> Decimal:
        return self._meta_ytd

    @property
    def name(self) -> str:
        return self._meta_name


DEFAULT_CATEGORY_META = {
    "BASIC": {"parent": "GROSS", "type": "earning"},
    "ALLOWANCE": {"parent": "GROSS", "type": "earning"},
    "BONUS": {"parent": "GROSS", "type": "earning"},
    "REIMBURSEMENT": {"parent": "GROSS", "type": "earning"},
    "GROSS": {"parent": None, "type": "subtotal"},
    "EMPLOYEE_DEDUCTION": {"parent": "DEDUCTION", "type": "employee_deduction"},
    "TAX": {"parent": "DEDUCTION", "type": "employee_deduction"},
    "DEDUCTION": {"parent": None, "type": "subtotal"},
    "EMPLOYER_CONTRIBUTION": {"parent": None, "type": "employer_contribution"},
    "NET": {"parent": None, "type": "net"},
}


class CategoryAccumulator:
    """
    Maintains running category totals across rule executions while guaranteeing
    parent categories aggregate child categories at most once.
    """

    def __init__(self, categories: Optional[List[Any]] = None):
        self.parent_map: Dict[str, Optional[str]] = {}
        self.type_map: Dict[str, str] = {}
        self.totals: Dict[str, Decimal] = {}
        self.amounts: Dict[str, Decimal] = {}

        for code, meta in DEFAULT_CATEGORY_META.items():
            self.parent_map[code] = meta["parent"]
            self.type_map[code] = meta["type"]
            self.totals[code] = Decimal("0")
            self.amounts[code] = Decimal("0")

        by_id = {c.id: c for c in (categories or []) if getattr(c, "id", None)}
        for c in (categories or []):
            ccode = str(getattr(c, "code", "") or "").upper().strip()
            if not ccode:
                continue
            p_obj = by_id.get(getattr(c, "parent_id", None))
            p_code = str(p_obj.code).upper().strip() if p_obj else self.parent_map.get(ccode)
            self.parent_map[ccode] = p_code if p_code != ccode else None
            self.type_map[ccode] = getattr(c, "category_type", None) or self.type_map.get(ccode, "earning")
            self.totals.setdefault(ccode, Decimal("0"))
            self.amounts.setdefault(ccode, Decimal("0"))

    def record(
        self,
        cat_code: str,
        rule_category: str,
        amount: Decimal,
        total: Decimal,
        exclude_from_net: bool = False,
    ) -> None:
        code = (cat_code or "").upper().strip()
        if not code:
            if rule_category == "employee_deduction":
                code = "EMPLOYEE_DEDUCTION"
            elif rule_category == "employer_contribution":
                code = "EMPLOYER_CONTRIBUTION"
            else:
                code = "ALLOWANCE"

        ctype = self.type_map.get(code, rule_category or "earning")

        # Subtotal/Net categories explicitly set by a summary rule replace rather than accumulate
        if ctype in ("subtotal", "net") or code in ("GROSS", "NET"):
            self.totals[code] = total
            self.amounts[code] = amount
            if code == "GROSS":
                self._sync_net()
            return

        visited = set()
        cur: Optional[str] = code
        while cur and cur not in visited:
            visited.add(cur)
            self.totals[cur] = self.totals.get(cur, Decimal("0")) + total
            self.amounts[cur] = self.amounts.get(cur, Decimal("0")) + amount
            cur = self.parent_map.get(cur)

        # Roll unparented earning/deduction custom categories cleanly into GROSS / DEDUCTION once
        if rule_category == "earning" and "GROSS" not in visited:
            self.totals["GROSS"] = self.totals.get("GROSS", Decimal("0")) + total
            self.amounts["GROSS"] = self.amounts.get("GROSS", Decimal("0")) + amount
        elif rule_category == "employee_deduction" and not exclude_from_net and "DEDUCTION" not in visited:
            self.totals["DEDUCTION"] = self.totals.get("DEDUCTION", Decimal("0")) + total
            self.amounts["DEDUCTION"] = self.amounts.get("DEDUCTION", Decimal("0")) + amount

        self._sync_net()

    def _sync_net(self) -> None:
        gross = self.totals.get("GROSS", Decimal("0"))
        ded = self.totals.get("DEDUCTION", Decimal("0"))
        self.totals["NET"] = max(Decimal("0"), gross - ded)
        self.amounts["NET"] = self.totals["NET"]

    def get_total(self, code: str) -> Decimal:
        return self.totals.get(code.upper(), Decimal("0"))

    def export_context(self) -> Dict[str, DecimalVal]:
        return {
            code: DecimalVal(
                tot,
                amount=self.amounts.get(code, tot),
                quantity=Decimal("1"),
                rate=Decimal("100"),
                ytd=tot,
            )
            for code, tot in self.totals.items()
        }
