"""
Pure-Python Vector PDF (%PDF-1.4), Excel SpreadsheetML (.xls), and CSV export generators.
Generates corporate Salary Slip PDF matching the structured side-by-side Earnings/Deductions layout.
"""
import csv
import io
import json
from datetime import datetime
from html import escape
from typing import Any, Dict, List, Optional, Tuple


def _pdf_escape(text: str) -> str:
    safe = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in str(text or ""))
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _fmt_money_2(val: Any) -> str:
    try:
        return f"{float(val or 0):,.2f}"
    except Exception:
        return "0.00"


def _fmt_date_dmy(val: Any) -> str:
    s = str(val or "").strip()
    if not s:
        return "—"
    try:
        dt = datetime.strptime(s[:10], "%Y-%m-%d")
        return dt.strftime("%d %b %Y")
    except Exception:
        return s


def _hex_to_rgb(hex_color: str, fallback: Tuple[float, float, float] = (0.06, 0.09, 0.16)) -> Tuple[float, float, float]:
    h = (hex_color or "").strip().lstrip("#")
    if len(h) == 6:
        try:
            return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)
        except Exception:
            pass
    return fallback


def _to_rupees_prefix_words(raw_words: str) -> str:
    w = (raw_words or "").strip()
    if not w:
        return "Rupees Zero Only"
    if w.endswith("Rupees Only"):
        core = w[: -len("Rupees Only")].strip()
        return f"Rupees {core} Only"
    return w


def _rounded_rect_path(x: float, y: float, w: float, h: float, r: float) -> str:
    """Emit cubic-Bezier approximated rounded rectangle PDF path (bottom-left x,y)."""
    k = 0.5522847498 * r
    x2, y2 = x + w, y + h
    return (
        f"{x + r:.2f} {y:.2f} m "
        f"{x2 - r:.2f} {y:.2f} l "
        f"{x2 - r + k:.2f} {y:.2f} {x2:.2f} {y + r - k:.2f} {x2:.2f} {y + r:.2f} c "
        f"{x2:.2f} {y2 - r:.2f} l "
        f"{x2:.2f} {y2 - r + k:.2f} {x2 - r + k:.2f} {y2:.2f} {x2 - r:.2f} {y2:.2f} c "
        f"{x + r:.2f} {y2:.2f} l "
        f"{x + r - k:.2f} {y2:.2f} {x:.2f} {y2 - r + k:.2f} {x:.2f} {y2 - r:.2f} c "
        f"{x:.2f} {y + r:.2f} l "
        f"{x:.2f} {y + r - k:.2f} {x + r - k:.2f} {y:.2f} {x + r:.2f} {y:.2f} c h"
    )


def _top_rounded_rect_path(x: float, y: float, w: float, h: float, r: float) -> str:
    k = 0.5522847498 * r
    x2, y2 = x + w, y + h
    return (
        f"{x:.2f} {y:.2f} m "
        f"{x2:.2f} {y:.2f} l "
        f"{x2:.2f} {y2 - r:.2f} l "
        f"{x2:.2f} {y2 - r + k:.2f} {x2 - r + k:.2f} {y2:.2f} {x2 - r:.2f} {y2:.2f} c "
        f"{x + r:.2f} {y2:.2f} l "
        f"{x + r - k:.2f} {y2:.2f} {x:.2f} {y2 - r + k:.2f} {x:.2f} {y2 - r:.2f} c "
        f"{x:.2f} {y:.2f} l h"
    )


def _bottom_rounded_rect_path(x: float, y: float, w: float, h: float, r: float) -> str:
    k = 0.5522847498 * r
    x2, y2 = x + w, y + h
    return (
        f"{x + r:.2f} {y:.2f} m "
        f"{x2 - r:.2f} {y:.2f} l "
        f"{x2 - r + k:.2f} {y:.2f} {x2:.2f} {y + r - k:.2f} {x2:.2f} {y + r:.2f} c "
        f"{x2:.2f} {y2:.2f} l "
        f"{x:.2f} {y2:.2f} l "
        f"{x:.2f} {y + r:.2f} l "
        f"{x:.2f} {y + r - k:.2f} {x + r - k:.2f} {y:.2f} {x + r:.2f} {y:.2f} c h"
    )


def _draw_rupee_glyph(ops: List[str], x: float, y: float, size: float, rgb: Tuple[float, float, float]) -> None:
    """Draw a vector Indian Rupee (₹) glyph cleanly independent of Helvetica Type1 encoding."""
    s = size
    lw = max(0.85, s * 0.115)
    ops.append(f"q {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} RG {lw:.2f} w 1 J 1 j")
    # Top bar & middle bar
    ops.append(f"{x:.2f} {y + s:.2f} m {x + s * 0.68:.2f} {y + s:.2f} l S")
    ops.append(f"{x:.2f} {y + s * 0.72:.2f} m {x + s * 0.68:.2f} {y + s * 0.72:.2f} l S")
    # Curved bowl from top bar down to middle stem + diagonal stroke
    ops.append(
        f"{x + s * 0.25:.2f} {y + s:.2f} m "
        f"{x + s * 0.60:.2f} {y + s:.2f} {x + s * 0.60:.2f} {y + s * 0.44:.2f} {x + s * 0.14:.2f} {y + s * 0.44:.2f} c "
        f"{x + s * 0.56:.2f} {y:.2f} l S"
    )
    ops.append("Q")


def _draw_text(
    ops: List[str],
    x: float,
    y: float,
    text: str,
    *,
    font: str = "/F1",
    size: float = 10.0,
    rgb: Tuple[float, float, float] = (0.06, 0.09, 0.16),
    align: str = "left",
    underline: bool = False,
) -> None:
    esc = _pdf_escape(text)
    approx_w = len(str(text or "")) * size * (0.50 if font == "/F1" else 0.53)
    tx = x
    if align == "right":
        tx = x - approx_w
    elif align == "center":
        tx = x - (approx_w / 2.0)
    ops.append(f"BT {font} {size:.1f} Tf {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} rg {tx:.2f} {y:.2f} Td ({esc}) Tj ET")
    if underline and text:
        ops.append(f"q {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} RG 0.6 w {tx:.2f} {y - 2.0:.2f} m {tx + approx_w:.2f} {y - 2.0:.2f} l S Q")


def _assemble_pdf_pages(page_streams: List[str], page_w: float, page_h: float) -> bytes:
    """Assemble multi-page %PDF-1.4 document with F1 Regular, F2 Bold, F3 Italic, F4 Courier."""
    objects: List[bytes] = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"",  # 2: Pages placeholder
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>\nendobj\n",
        b"6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
    ]
    page_ids: List[int] = []
    next_id = 7
    for stream in page_streams:
        sbytes = stream.encode("latin-1", errors="replace")
        cid = next_id
        pid = next_id + 1
        next_id += 2
        page_ids.append(pid)
        objects.append(
            f"{cid} 0 obj\n<< /Length {len(sbytes)} >>\nstream\n".encode("ascii")
            + sbytes
            + b"\nendstream\nendobj\n"
        )
        objects.append(
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {int(page_w)} {int(page_h)}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents {cid} 0 R >>\nendobj\n".encode("ascii")
        )
    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[1] = f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>\nendobj\n".encode("ascii")

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))
    return bytes(out)


def build_simple_pdf(lines: List[str], title: str = "NexusHRMS Document") -> bytes:
    """Build a valid multi-line A4 portrait PDF-1.4 binary document for tabular reports."""
    pages_lines: List[List[str]] = []
    chunk_size = 52
    for i in range(0, max(1, len(lines)), chunk_size):
        pages_lines.append(lines[i : i + chunk_size])
    streams: List[str] = []
    for p_lines in pages_lines:
        ops = ["BT", "/F4 11 Tf", "40 800 Td", f"({_pdf_escape(title)}) Tj", "/F1 9.5 Tf", "0 -22 Td"]
        for idx, line in enumerate(p_lines):
            if idx > 0:
                ops.append("0 -14 Td")
            ops.append(f"({_pdf_escape(line)}) Tj")
        ops.append("ET")
        streams.append("\n".join(ops))
    return _assemble_pdf_pages(streams, 595, 842)


def generate_payslip_pdf(
    payslip: Any,
    lines: List[Any],
    company: Any,
    period: Any = None,
    settings: Optional[Dict[str, Any]] = None,
) -> bytes:
    """
    Render the corporate vector Salary Slip PDF matching the Aixo-style 3-column header,
    employee info panel, side-by-side Earnings & Deductions tables, Net Payable banner,
    Notes bullets, and Authorized Signatory footer.
    """
    cfg = settings or {}
    det: Dict[str, Any] = {}
    try:
        det = json.loads(getattr(company, "statutory_config_json", "{}") or "{}").get("company_details", {})
    except Exception:
        det = {}

    comp_name = (cfg.get("company_display_name") or "").strip() or (
        getattr(company, "name", "Nexus Tech India Pvt Ltd") if company else "Nexus Tech India Pvt Ltd"
    )
    addr_parts = [det.get("street", ""), det.get("city", ""), det.get("state", ""), det.get("zip", "")]
    addr_auto = ", ".join([p for p in addr_parts if p]) or getattr(company, "country_name", "India")
    company_address = (cfg.get("company_address") or "").strip() or addr_auto
    hr_email = (cfg.get("hr_email") or "").strip() or det.get("email", "") or "hr@nexushrms.com"
    website = (cfg.get("company_website") or "").strip() or det.get("website", "") or "www.nexushrms.com"
    payment_mode = (cfg.get("default_payment_mode") or "").strip() or "Bank Transfer"
    signatory_title = (cfg.get("signatory_title") or "").strip() or "Authorized Signatory"
    signatory_subtitle = (cfg.get("signatory_subtitle") or "").strip() or "HR Department"
    notes = cfg.get("slip_notes") or [
        "This is a computer-generated salary slip and does not require a signature.",
        "All amounts are in Indian Rupees (INR).",
        f"For any queries, please contact the HR department at {hr_email}.",
    ]
    show_zero = bool(cfg.get("show_zero_lines_on_pdf", True))

    period_name = getattr(period, "name", "") if period else ""
    if not period_name:
        period_name = getattr(payslip, "period_code", "December 2026")
    date_start = _fmt_date_dmy(getattr(period, "date_start", "2026-12-01") if period else "2026-12-01")
    date_end = _fmt_date_dmy(getattr(period, "date_end", "2026-12-31") if period else "2026-12-31")
    pay_date = _fmt_date_dmy(getattr(period, "deadline_date", "") if period else "")
    if pay_date == "—":
        pay_date = date_end

    # Filter payslip lines according to Display Policy & Appears on Payslip
    def _visible(ln: Any) -> bool:
        if hasattr(ln, "appears_on_payslip") and not getattr(ln, "appears_on_payslip", True):
            return False
        dp = getattr(ln, "display_policy", "always") or "always"
        if dp == "never":
            return False
        amt = float(getattr(ln, "prorated_amount", 0) or 0)
        if dp == "non_zero" and amt == 0.0 and not show_zero:
            return False
        return True

    earnings = [l for l in lines if l.category == "earning" and _visible(l)]
    deductions = [l for l in lines if l.category == "employee_deduction" and _visible(l)]
    if not deductions and show_zero:
        # Provide clean empty placeholders only if zero deductions exist at all
        deductions = []

    W, H = 842.0, 595.0  # A4 Landscape matching reference slip layout
    BLUE_DARK = (0.071, 0.235, 0.451)     # #123C73
    BLUE_HEADER = (0.090, 0.369, 0.659)   # #175EA8
    BLUE_PILL = (0.855, 0.918, 0.976)     # #DAEAF9
    BLUE_FOOT = (0.843, 0.910, 0.980)     # #D7E8FA
    BLUE_BANNER = (0.882, 0.933, 0.984)   # #E1EEFB
    CARD_BG = (0.973, 0.984, 1.000)       # #F8FBFF
    BORDER = (0.796, 0.835, 0.882)        # #CBD5E1
    NAVY = (0.059, 0.090, 0.165)          # #0F172A
    SLATE = (0.278, 0.333, 0.412)         # #475569
    DIVIDER = (0.886, 0.910, 0.941)       # #E2E8F0

    ops: List[str] = []
    # Page white canvas
    ops.append(f"0.984 0.990 1.000 rg 0 0 {W:.0f} {H:.0f} re f")

    # 1. Header Band (3 columns)
    # Geometric two-tone 'A' emblem
    ops.append(f"q {BLUE_DARK[0]:.3f} {BLUE_DARK[1]:.3f} {BLUE_DARK[2]:.3f} rg 38 516 m 54 552 l 59 542 l 48 516 l h f Q")
    ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} rg 54 552 m 72 516 l 62 516 l 54 534 l h f Q")
    ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} rg 49 524 m 63 524 l 60 530 l 51 530 l h f Q")
    _draw_text(ops, 80, 526, comp_name[:26], font="/F2", size=17.5, rgb=BLUE_DARK)

    # Center title + rounded period pill
    _draw_text(ops, 421, 531, "Salary Slip", font="/F2", size=20.0, rgb=NAVY, align="center")
    ops.append(f"q {BLUE_PILL[0]:.3f} {BLUE_PILL[1]:.3f} {BLUE_PILL[2]:.3f} rg {_rounded_rect_path(348, 498, 146, 21, 10)} f Q")
    _draw_text(ops, 421, 504, period_name, font="/F2", size=10.5, rgb=BLUE_DARK, align="center")

    # Right info block + icons
    ops.append(f"q {BORDER[0]:.3f} {BORDER[1]:.3f} {BORDER[2]:.3f} RG 1.0 w 586 498 m 586 554 l S Q")
    # Pin dot, mail box, globe circle
    ops.append(f"q {SLATE[0]:.3f} {SLATE[1]:.3f} {SLATE[2]:.3f} RG 0.9 w 604 544 m 608 544 608 538 604 538 c 600 538 600 544 604 544 c S Q")
    ops.append(f"q {SLATE[0]:.3f} {SLATE[1]:.3f} {SLATE[2]:.3f} RG 0.9 w 599 521 10 7 re S 599 528 m 604 524 l 609 528 l S Q")
    ops.append(f"q {SLATE[0]:.3f} {SLATE[1]:.3f} {SLATE[2]:.3f} RG 0.9 w 604 503 m 609 503 609 512 604 512 c 599 512 599 503 604 503 c S 599 507.5 m 609 507.5 l S Q")
    _draw_text(ops, 616, 539, company_address[:36], font="/F1", size=9.0, rgb=NAVY)
    _draw_text(ops, 616, 522, hr_email[:36], font="/F1", size=9.0, rgb=NAVY)
    _draw_text(ops, 616, 505, website[:36], font="/F1", size=9.0, rgb=NAVY)

    # 2. Employee & Pay Card
    ops.append(f"q {CARD_BG[0]:.3f} {CARD_BG[1]:.3f} {CARD_BG[2]:.3f} rg {BORDER[0]:.3f} {BORDER[1]:.3f} {BORDER[2]:.3f} RG 0.9 w {_rounded_rect_path(36, 376, 770, 106, 9)} B Q")
    ops.append(f"q {BORDER[0]:.3f} {BORDER[1]:.3f} {BORDER[2]:.3f} RG 0.8 w 421 388 m 421 470 l S Q")

    # Left Avatar Circle
    ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} RG 1.4 w {_rounded_rect_path(52, 434, 30, 30, 15)} S Q")
    ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} RG 1.2 w {_rounded_rect_path(62, 450, 10, 10, 5)} S Q")
    ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} RG 1.2 w 58 438 m 62 446 72 446 76 438 c S Q")

    _draw_text(ops, 96, 454, str(payslip.employee_name or ""), font="/F2", size=12.5, rgb=NAVY)
    left_rows = [
        ("Employee ID", payslip.employee_code or "—"),
        ("Designation", payslip.designation or "Employee"),
        ("Department", payslip.department_name or "General"),
        ("Joining Date", _fmt_date_dmy(payslip.joining_date)),
    ]
    ly = 436.0
    for lbl, val in left_rows:
        _draw_text(ops, 96, ly, lbl, font="/F1", size=9.5, rgb=SLATE)
        _draw_text(ops, 184, ly, ":", font="/F1", size=9.5, rgb=SLATE)
        _draw_text(ops, 198, ly, str(val)[:32], font="/F1", size=9.5, rgb=NAVY)
        ly -= 16.5

    # Right Pay Info Icons & Rows
    right_rows = [
        ("Pay Period", f"{date_start} - {date_end}"),
        ("Pay Date", pay_date),
        ("Payment Mode", payment_mode),
        ("Bank Account", payslip.masked_bank or "—"),
    ]
    ry = 452.0
    for idx, (lbl, val) in enumerate(right_rows):
        ops.append(f"q {SLATE[0]:.3f} {SLATE[1]:.3f} {SLATE[2]:.3f} RG 0.8 w {442:.2f} {ry - 1:.2f} 9 8 re S Q")
        _draw_text(ops, 460, ry, lbl, font="/F1", size=9.5, rgb=SLATE)
        _draw_text(ops, 566, ry, ":", font="/F1", size=9.5, rgb=SLATE)
        _draw_text(ops, 580, ry, str(val)[:32], font="/F1", size=9.5, rgb=NAVY)
        ry -= 19.5

    # 3. Side-by-Side Earnings & Deductions Tables
    max_rows = max(len(earnings), len(deductions), 4)
    row_pitch = 23.0 if max_rows <= 6 else (19.0 if max_rows <= 8 else 16.0)
    header_h = 28.0
    footer_h = 28.0
    body_h = max(112.0, max_rows * row_pitch + 14.0)
    tbl_top = 360.0
    tbl_bottom = max(146.0, tbl_top - header_h - body_h - footer_h)
    tbl_h = tbl_top - tbl_bottom

    def _draw_side_table(x: float, w: float, title_left: str, rows_list: List[Any], footer_label: str, footer_amt: Any):
        # Card background + outer border
        ops.append(f"q 1.0 1.0 1.0 rg {BORDER[0]:.3f} {BORDER[1]:.3f} {BORDER[2]:.3f} RG 0.9 w {_rounded_rect_path(x, tbl_bottom, w, tbl_h, 8)} B Q")
        # Blue header bar
        ops.append(f"q {BLUE_HEADER[0]:.3f} {BLUE_HEADER[1]:.3f} {BLUE_HEADER[2]:.3f} rg {_top_rounded_rect_path(x, tbl_top - header_h, w, header_h, 8)} f Q")
        _draw_text(ops, x + 16, tbl_top - 18.5, title_left, font="/F2", size=11.0, rgb=(1.0, 1.0, 1.0))
        _draw_text(ops, x + w - 34, tbl_top - 18.5, "Amount (", font="/F2", size=10.5, rgb=(1.0, 1.0, 1.0), align="right")
        _draw_rupee_glyph(ops, x + w - 31, tbl_top - 18.5, 8.2, (1.0, 1.0, 1.0))
        _draw_text(ops, x + w - 21, tbl_top - 18.5, ")", font="/F2", size=10.5, rgb=(1.0, 1.0, 1.0))

        # Rows
        cur_y = tbl_top - header_h - 19.0
        for idx, r in enumerate(rows_list):
            if cur_y < tbl_bottom + footer_h + 6:
                break
            if getattr(r, "space_above", False) and idx > 0:
                cur_y -= 4.0
            indent = 12.0 if getattr(r, "is_indented", False) else 0.0
            is_bold = bool(getattr(r, "is_bold", False))
            is_italic = bool(getattr(r, "is_italic", False))
            font_use = "/F2" if is_bold else ("/F3" if is_italic else "/F1")
            color_use = _hex_to_rgb(getattr(r, "display_color", ""), fallback=NAVY)
            _draw_text(
                ops,
                x + 16 + indent,
                cur_y,
                str(getattr(r, "component_name", "") or getattr(r, "rule_name", ""))[:36],
                font=font_use,
                size=9.5,
                rgb=color_use,
                underline=bool(getattr(r, "is_underline", False)),
            )
            if not getattr(r, "is_title_only", False):
                _draw_text(
                    ops,
                    x + w - 16,
                    cur_y,
                    _fmt_money_2(getattr(r, "prorated_amount", 0)),
                    font=font_use,
                    size=9.5,
                    rgb=color_use,
                    align="right",
                )
            if idx < len(rows_list) - 1:
                sep_y = cur_y - (row_pitch * 0.36)
                ops.append(f"q {DIVIDER[0]:.3f} {DIVIDER[1]:.3f} {DIVIDER[2]:.3f} RG 0.6 w {x + 12:.2f} {sep_y:.2f} m {x + w - 12:.2f} {sep_y:.2f} l S Q")
            cur_y -= row_pitch

        # Bottom Totals Footer Strip
        ops.append(f"q {BLUE_FOOT[0]:.3f} {BLUE_FOOT[1]:.3f} {BLUE_FOOT[2]:.3f} rg {_bottom_rounded_rect_path(x, tbl_bottom, w, footer_h, 8)} f Q")
        _draw_text(ops, x + 16, tbl_bottom + 9.5, footer_label, font="/F2", size=10.5, rgb=NAVY)
        _draw_text(ops, x + w - 16, tbl_bottom + 9.5, _fmt_money_2(footer_amt), font="/F2", size=10.5, rgb=NAVY, align="right")

    _draw_side_table(36.0, 373.0, "Earnings", earnings, "Total Earnings (A)", payslip.gross_earnings)
    _draw_side_table(433.0, 373.0, "Deductions", deductions, "Total Deductions (B)", payslip.total_deductions)

    # 4. Net Payable (A - B) Banner
    banner_y = 84.0
    banner_h = 46.0
    ops.append(f"q {BLUE_BANNER[0]:.3f} {BLUE_BANNER[1]:.3f} {BLUE_BANNER[2]:.3f} rg 0.745 0.835 0.941 RG 0.9 w {_rounded_rect_path(36, banner_y, 770, banner_h, 9)} B Q")
    # Wallet icon
    ops.append(f"q {NAVY[0]:.3f} {NAVY[1]:.3f} {NAVY[2]:.3f} RG 1.1 w {_rounded_rect_path(54, banner_y + 13, 22, 16, 3)} S {68:.2f} {banner_y + 18:.2f} 8 6 re S Q")
    _draw_text(ops, 86, banner_y + 18, "Net Payable (A - B)", font="/F2", size=11.5, rgb=NAVY)
    ops.append(f"q 0.68 0.78 0.90 RG 0.9 w 234 {banner_y + 9:.2f} m 234 {banner_y + banner_h - 9:.2f} l S Q")

    # Vector ₹ + Big Blue Net Amount
    _draw_rupee_glyph(ops, 258, banner_y + 15.5, 14.5, BLUE_HEADER)
    _draw_text(ops, 276, banner_y + 15.5, _fmt_money_2(payslip.net_payable), font="/F2", size=18.5, rgb=BLUE_HEADER)
    ops.append(f"q 0.68 0.78 0.90 RG 0.9 w 464 {banner_y + 9:.2f} m 464 {banner_y + banner_h - 9:.2f} l S Q")

    # Amount in Words
    _draw_text(ops, 484, banner_y + 27, "Amount in Words", font="/F2", size=9.0, rgb=NAVY)
    words_line = _to_rupees_prefix_words(payslip.amount_in_words)
    _draw_text(ops, 484, banner_y + 12, words_line[:62], font="/F3", size=9.5, rgb=NAVY)

    # 5. Footer: Notes & Signature
    _draw_text(ops, 38, 62, "Notes:", font="/F2", size=9.0, rgb=NAVY)
    ny = 49.0
    for nline in list(notes)[:3]:
        _draw_text(ops, 42, ny, f"-  {str(nline)}", font="/F1", size=8.3, rgb=SLATE)
        ny -= 12.0

    # Vector cursive signature curve + Authorized Signatory block
    ops.append(
        f"q {NAVY[0]:.3f} {NAVY[1]:.3f} {NAVY[2]:.3f} RG 1.2 w "
        f"668 50 m 678 72 686 44 696 62 c 702 72 706 48 716 58 c 724 66 734 52 752 60 c S Q"
    )
    ops.append(f"q {SLATE[0]:.3f} {SLATE[1]:.3f} {SLATE[2]:.3f} RG 0.8 w 648 42 m 792 42 l S Q")
    _draw_text(ops, 720, 30, signatory_title, font="/F2", size=9.5, rgb=NAVY, align="center")
    _draw_text(ops, 720, 18, signatory_subtitle, font="/F1", size=8.5, rgb=SLATE, align="center")

    return _assemble_pdf_pages(["\n".join(ops)], W, H)


def generate_report_pdf(title: str, headers: List[str], rows: List[List[Any]]) -> bytes:
    lines = [" | ".join(str(h) for h in headers), "-" * 84]
    for r in rows:
        lines.append(" | ".join(str(c) for c in r))
    if not rows:
        lines.append("No records matched the selected filter.")
    return build_simple_pdf(lines, title=f"NexusHRMS Report - {title}")


def generate_report_csv(headers: List[str], rows: List[List[Any]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for r in rows:
        writer.writerow(r)
    return buf.getvalue()


def generate_report_xls(title: str, headers: List[str], rows: List[List[Any]]) -> bytes:
    xml_rows = ['<Row>' + ''.join(f'<Cell><Data ss:Type="String">{escape(str(h))}</Data></Cell>' for h in headers) + '</Row>']
    for r in rows:
        cells = []
        for c in r:
            if isinstance(c, (int, float)):
                cells.append(f'<Cell><Data ss:Type="Number">{c}</Data></Cell>')
            else:
                cells.append(f'<Cell><Data ss:Type="String">{escape(str(c))}</Data></Cell>')
        xml_rows.append('<Row>' + ''.join(cells) + '</Row>')
    xml = (
        '<?xml version="1.0"?>'
        '<?mso-application progid="Excel.Sheet"?>'
        '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" '
        'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
        f'<Worksheet ss:Name="{escape(title[:30])}"><Table>'
        + "".join(xml_rows)
        + '</Table></Worksheet></Workbook>'
    )
    return xml.encode("utf-8")
